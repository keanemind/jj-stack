import { Gitlab } from "@gitbeaker/rest";
import type {
  PlatformService,
  PullRequest,
  PlatformConfig,
} from "../platformService.js";

export class GitLabService implements PlatformService {
  private api: InstanceType<typeof Gitlab>;
  private projectPath: string;
  private owner: string;
  private repo: string;

  constructor(token: string, owner: string, repo: string, host?: string) {
    this.api = new Gitlab({
      token,
      host: host ? `https://${host}` : "https://gitlab.com",
    });
    this.projectPath = `${owner}/${repo}`;
    this.owner = owner;
    this.repo = repo;
  }

  async findExistingPR(headBranch: string): Promise<PullRequest | null> {
    // GitLab calls these "Merge Requests" but we use PR terminology
    const mrs = await this.api.MergeRequests.all({
      projectId: this.projectPath,
      sourceBranch: headBranch,
      state: "opened",
    });
    if (mrs.length === 0) return null;
    const mr = mrs[0];
    // String() needed: GitBeaker types these as `string | Camelize<unknown>`
    return {
      number: mr.iid,
      html_url: String(mr.web_url),
      base: { ref: String(mr.target_branch) },
      head: { ref: String(mr.source_branch) },
      title: String(mr.title),
    };
  }

  async createPR(
    head: string,
    base: string,
    title: string,
  ): Promise<PullRequest> {
    const mr = await this.api.MergeRequests.create(
      this.projectPath,
      head, // source_branch
      base, // target_branch
      title,
    );
    // String() needed: GitBeaker types these as `string | Camelize<unknown>`
    return {
      number: mr.iid,
      html_url: String(mr.web_url),
      base: { ref: String(mr.target_branch) },
      head: { ref: String(mr.source_branch) },
      title: String(mr.title),
    };
  }

  async updatePRBase(prNumber: number, newBase: string): Promise<PullRequest> {
    const mr = await this.api.MergeRequests.edit(this.projectPath, prNumber, {
      targetBranch: newBase,
    });
    // String() needed: GitBeaker types these as `string | Camelize<unknown>`
    return {
      number: mr.iid,
      html_url: String(mr.web_url),
      base: { ref: String(mr.target_branch) },
      head: { ref: String(mr.source_branch) },
      title: String(mr.title),
    };
  }

  async listPRComments(prNumber: number) {
    const notes = await this.api.MergeRequestNotes.all(
      this.projectPath,
      prNumber,
    );
    return notes.map((n) => ({ id: n.id, body: n.body || "" }));
  }

  async createPRComment(prNumber: number, body: string) {
    await this.api.MergeRequestNotes.create(this.projectPath, prNumber, body);
  }

  async updatePRComment(prNumber: number, commentId: number, body: string) {
    await this.api.MergeRequestNotes.edit(
      this.projectPath,
      prNumber,
      commentId,
      { body },
    );
  }

  getConfig(): PlatformConfig {
    return { owner: this.owner, repo: this.repo };
  }
}
