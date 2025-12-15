export type Platform = "github" | "gitlab";

export function extractHostname(remoteUrl: string): string | null {
  // SSH: git@hostname:owner/repo.git
  const sshMatch = remoteUrl.match(/^git@([^:]+):/);
  if (sshMatch) return sshMatch[1];
  // HTTPS: https://hostname/owner/repo.git
  const httpsMatch = remoteUrl.match(/^https?:\/\/([^/]+)/);
  if (httpsMatch) return httpsMatch[1];
  return null;
}

export function detectPlatform(remoteUrl: string): Platform | null {
  const hostname = extractHostname(remoteUrl);
  if (!hostname) return null;

  // GitHub (github.com, subdomains, or self-hosted via GH_HOST env)
  if (hostname === "github.com" || hostname.endsWith(".github.com")) {
    return "github";
  }
  const ghHost = process.env.GH_HOST;
  if (ghHost && hostname === ghHost) {
    return "github";
  }

  // GitLab (gitlab.com, subdomains, or self-hosted via GITLAB_HOST env)
  if (hostname === "gitlab.com" || hostname.endsWith(".gitlab.com")) {
    return "gitlab";
  }

  // Self-hosted GitLab via GITLAB_HOST env var
  const gitlabHost = process.env.GITLAB_HOST;
  if (gitlabHost && hostname === gitlabHost) {
    return "gitlab";
  }

  return null;
}

export function isPlatformRemote(remoteUrl: string): boolean {
  return detectPlatform(remoteUrl) !== null;
}

export function filterPlatformRemotes(
  remotes: Array<{ name: string; url: string }>,
): Array<{ name: string; url: string }> {
  return remotes.filter((remote) => isPlatformRemote(remote.url));
}

// Parse owner/repo from URL (supports nested GitLab groups)
export function parseRepoInfo(
  remoteUrl: string,
): { owner: string; repo: string } | null {
  // SSH: git@hostname:path/to/repo.git - path comes after ':'
  // Supports nested groups: git@gitlab.com:group/subgroup/repo.git
  const sshMatch = remoteUrl.match(/^git@[^:]+:(.+?)\/([^/]+?)(?:\.git)?$/);
  if (sshMatch) {
    const [, owner, repo] = sshMatch;
    return { owner, repo };
  }

  // HTTPS: https://hostname/path/to/repo.git
  // Supports nested groups: https://gitlab.com/group/subgroup/repo.git
  const httpsMatch = remoteUrl.match(
    /^https?:\/\/[^/]+\/(.+?)\/([^/]+?)(?:\.git)?$/,
  );
  if (httpsMatch) {
    const [, owner, repo] = httpsMatch;
    return { owner, repo };
  }

  return null;
}
