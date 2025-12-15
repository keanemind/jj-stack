import { execFile } from "child_process";
import { promisify } from "util";
import { Gitlab } from "@gitbeaker/rest";
import { logger } from "../logger.js";

const execFileAsync = promisify(execFile);

export interface GitLabAuthConfig {
  token: string;
  source: "glab-cli" | "env-var";
}

export interface GitLabAuthSuccess {
  kind: "success";
  config: GitLabAuthConfig;
}

export interface GitLabAuthFailure {
  kind: "failure";
  reason: "no-auth-found" | "invalid-token";
}

async function getGLabCLIAuth(): Promise<string | null> {
  try {
    await execFileAsync("glab", ["--version"]);
    await execFileAsync("glab", ["auth", "status"]);
    const result = await execFileAsync("glab", ["auth", "token"]);
    const token = result.stdout.trim();
    if (token) {
      logger.debug("Found GitLab CLI authentication");
      return token;
    }
  } catch {
    // GitLab CLI not available or not authenticated
    return null;
  }
  return null;
}

function getEnvironmentToken(): string | null {
  const token = process.env.GITLAB_TOKEN || process.env.GL_TOKEN;
  if (token) {
    logger.debug("Found GitLab token in environment variable");
    return token;
  }
  return null;
}

/**
 * Validate that a token works by making a test API call
 */
async function validateToken(
  token: string,
  host: string | undefined,
): Promise<boolean> {
  try {
    const api = new Gitlab({
      token,
      host: host ? `https://${host}` : "https://gitlab.com",
    });
    await api.Users.showCurrentUser();
    return true;
  } catch {
    return false;
  }
}

export interface GitLabAuthDetails {
  username: string;
  name: string | null;
  email: string | null;
}

export async function getGitLabAuthDetails(
  authConfig: GitLabAuthConfig,
): Promise<GitLabAuthDetails> {
  const gitlabHost = process.env.GITLAB_HOST;
  const api = new Gitlab({
    token: authConfig.token,
    host: gitlabHost ? `https://${gitlabHost}` : "https://gitlab.com",
  });
  const user = await api.Users.showCurrentUser();
  return {
    username: user.username,
    name: user.name ?? null,
    email: user.email ?? null,
  };
}

export async function getGitLabAuth(): Promise<
  GitLabAuthSuccess | GitLabAuthFailure
> {
  const gitlabHost = process.env.GITLAB_HOST;

  // 1. Try GitLab CLI first
  const glabToken = await getGLabCLIAuth();
  if (glabToken) {
    return {
      kind: "success",
      config: { token: glabToken, source: "glab-cli" },
    };
  }

  // 2. Try environment variables
  const envToken = getEnvironmentToken();
  if (envToken) {
    // Validate the token
    if (await validateToken(envToken, gitlabHost)) {
      return {
        kind: "success",
        config: { token: envToken, source: "env-var" },
      };
    } else {
      logger.debug("GitLab token from environment variable is invalid");
      return {
        kind: "failure",
        reason: "invalid-token",
      };
    }
  }

  // 3. No valid authentication found
  return { kind: "failure", reason: "no-auth-found" };
}
