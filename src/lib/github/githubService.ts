import { Octokit } from "octokit";
import type {
  PlatformService,
  PullRequest,
  PlatformConfig,
} from "../platformService.js";

export class GitHubService implements PlatformService {
  constructor(
    private octokit: Octokit,
    private owner: string,
    private repo: string,
  ) {}

  async findExistingPR(headBranch: string): Promise<PullRequest | null> {
    const result = await this.octokit.rest.pulls.list({
      owner: this.owner,
      repo: this.repo,
      head: `${this.owner}:${headBranch}`,
      state: "open",
    });
    if (result.data.length === 0) return null;
    const pr = result.data[0];
    return {
      number: pr.number,
      html_url: pr.html_url,
      base: { ref: pr.base.ref },
      head: { ref: pr.head.ref },
      title: pr.title,
    };
  }

  async createPR(
    head: string,
    base: string,
    title: string,
  ): Promise<PullRequest> {
    const result = await this.octokit.rest.pulls.create({
      owner: this.owner,
      repo: this.repo,
      title,
      head,
      base,
    });
    return {
      number: result.data.number,
      html_url: result.data.html_url,
      base: { ref: result.data.base.ref },
      head: { ref: result.data.head.ref },
      title: result.data.title,
    };
  }

  async updatePRBase(prNumber: number, newBase: string): Promise<PullRequest> {
    const result = await this.octokit.rest.pulls.update({
      owner: this.owner,
      repo: this.repo,
      pull_number: prNumber,
      base: newBase,
    });
    return {
      number: result.data.number,
      html_url: result.data.html_url,
      base: { ref: result.data.base.ref },
      head: { ref: result.data.head.ref },
      title: result.data.title,
    };
  }

  async listPRComments(prNumber: number) {
    const result = await this.octokit.rest.issues.listComments({
      owner: this.owner,
      repo: this.repo,
      issue_number: prNumber,
    });
    return result.data.map((c) => ({ id: c.id, body: c.body || "" }));
  }

  async createPRComment(prNumber: number, body: string) {
    await this.octokit.rest.issues.createComment({
      owner: this.owner,
      repo: this.repo,
      issue_number: prNumber,
      body,
    });
  }

  async updatePRComment(_prNumber: number, commentId: number, body: string) {
    // GitHub doesn't need prNumber, but interface requires it for GitLab
    await this.octokit.rest.issues.updateComment({
      owner: this.owner,
      repo: this.repo,
      comment_id: commentId,
      body,
    });
  }

  getConfig(): PlatformConfig {
    return { owner: this.owner, repo: this.repo };
  }
}
