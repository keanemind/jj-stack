// Unified PR representation for GitHub PRs and GitLab MRs
export interface PullRequest {
  number: number; // GitHub: PR number, GitLab: MR iid (internal project ID)
  html_url: string; // GitHub: html_url, GitLab: web_url
  base: { ref: string };
  head: { ref: string };
  title: string;
}

export interface PlatformConfig {
  owner: string;
  repo: string;
}

export interface PlatformService {
  // PR operations (PR = Pull Request on GitHub, Merge Request on GitLab)
  findExistingPR(headBranch: string): Promise<PullRequest | null>;
  createPR(head: string, base: string, title: string): Promise<PullRequest>;
  updatePRBase(prNumber: number, newBase: string): Promise<PullRequest>;

  // Comment operations
  listPRComments(
    prNumber: number,
  ): Promise<Array<{ id: number; body: string }>>;
  createPRComment(prNumber: number, body: string): Promise<void>;
  updatePRComment(
    prNumber: number,
    commentId: number,
    body: string,
  ): Promise<void>;

  // Config
  getConfig(): PlatformConfig;
}
