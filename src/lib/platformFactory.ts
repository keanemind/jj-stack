import type { JjFunctions } from "./jjUtils.js";
import type { PlatformService } from "./platformService.js";
import {
  detectPlatform,
  parseRepoInfo,
  extractHostname,
  type Platform,
} from "./platform.js";
import { getGitHubAuth } from "./auth.js";
import { getGitLabAuth } from "./gitlab/gitlabAuth.js";
import { GitHubService } from "./github/githubService.js";
import { GitLabService } from "./gitlab/gitlabService.js";
import { Octokit } from "octokit";

export interface PlatformResult {
  platform: Platform;
  service: PlatformService;
  owner: string;
  repo: string;
}

export async function createPlatformService(
  jj: JjFunctions,
  remoteName: string,
): Promise<PlatformResult> {
  const remotes = await jj.getGitRemoteList();
  const remote = remotes.find((r) => r.name === remoteName);
  if (!remote) throw new Error(`Remote '${remoteName}' not found`);

  const platform = detectPlatform(remote.url);
  if (!platform)
    throw new Error(`Unsupported platform for remote: ${remote.url}`);

  const repoInfo = parseRepoInfo(remote.url);
  if (!repoInfo)
    throw new Error(`Cannot parse repo info from: ${remote.url}`);

  const hostname = extractHostname(remote.url);
  if (!hostname)
    throw new Error(`Cannot extract hostname from: ${remote.url}`);

  if (platform === "github") {
    const auth = await getGitHubAuth();
    if (auth.kind !== "success")
      throw new Error(`GitHub auth failed: ${auth.reason}`);
    // Pass custom baseUrl for GitHub Enterprise instances
    const isGitHubEnterprise =
      hostname !== "github.com" && !hostname.endsWith(".github.com");
    const octokit = new Octokit({
      auth: auth.config.token,
      baseUrl: isGitHubEnterprise ? `https://${hostname}/api/v3` : undefined,
    });
    return {
      platform,
      service: new GitHubService(octokit, repoInfo.owner, repoInfo.repo),
      ...repoInfo,
    };
  } else {
    const auth = await getGitLabAuth();
    if (auth.kind !== "success")
      throw new Error(`GitLab auth failed: ${auth.reason}`);
    // Pass hostname for self-hosted GitLab instances (not gitlab.com or subdomains)
    const isGitLabSelfHosted =
      hostname !== "gitlab.com" && !hostname.endsWith(".gitlab.com");
    return {
      platform,
      service: new GitLabService(
        auth.config.token,
        repoInfo.owner,
        repoInfo.repo,
        isGitLabSelfHosted ? hostname : undefined,
      ),
      ...repoInfo,
    };
  }
}
