import assert from "assert/strict";
import { GitLabService } from "./gitlabService.js";

// Mock GitBeaker API responses
const mockMergeRequest = {
  iid: 42,
  web_url: "https://gitlab.com/owner/repo/-/merge_requests/42",
  target_branch: "main",
  source_branch: "feature-branch",
  title: "Add new feature",
};

const mockNote = {
  id: 123,
  body: "This is a comment",
};

interface MockOverrides {
  MergeRequests?: {
    all?: () => Promise<typeof mockMergeRequest[]>;
    create?: () => Promise<typeof mockMergeRequest>;
    edit?: () => Promise<typeof mockMergeRequest>;
  };
  MergeRequestNotes?: {
    all?: () => Promise<typeof mockNote[]>;
    create?: () => Promise<typeof mockNote>;
    edit?: () => Promise<typeof mockNote>;
  };
}

// Create a mock Gitlab instance
function createMockGitlab(overrides: MockOverrides = {}) {
  return {
    MergeRequests: {
      all: async () => [mockMergeRequest],
      create: async () => mockMergeRequest,
      edit: async () => mockMergeRequest,
      ...overrides.MergeRequests,
    },
    MergeRequestNotes: {
      all: async () => [mockNote],
      create: async () => mockNote,
      edit: async () => mockNote,
      ...overrides.MergeRequestNotes,
    },
  };
}

suite("GitLabService", () => {
  test("findExistingPR returns null when no MRs exist", async () => {
    const service = new GitLabService("token", "owner", "repo");
    // Override the api with mock
    (service as unknown as { api: unknown }).api = createMockGitlab({
      MergeRequests: { all: async () => [] },
    });

    const result = await service.findExistingPR("feature-branch");
    assert.equal(result, null);
  });

  test("findExistingPR returns PR when MR exists", async () => {
    const service = new GitLabService("token", "owner", "repo");
    (service as unknown as { api: unknown }).api = createMockGitlab();

    const result = await service.findExistingPR("feature-branch");
    assert.deepEqual(result, {
      number: 42,
      html_url: "https://gitlab.com/owner/repo/-/merge_requests/42",
      base: { ref: "main" },
      head: { ref: "feature-branch" },
      title: "Add new feature",
    });
  });

  test("createPR returns correct PR structure", async () => {
    const service = new GitLabService("token", "owner", "repo");
    (service as unknown as { api: unknown }).api = createMockGitlab();

    const result = await service.createPR("feature-branch", "main", "Add new feature");
    assert.equal(result.number, 42);
    assert.equal(result.base.ref, "main");
    assert.equal(result.head.ref, "feature-branch");
  });

  test("updatePRBase returns updated PR", async () => {
    const updatedMR = { ...mockMergeRequest, target_branch: "develop" };
    const service = new GitLabService("token", "owner", "repo");
    (service as unknown as { api: unknown }).api = createMockGitlab({
      MergeRequests: { edit: async () => updatedMR },
    });

    const result = await service.updatePRBase(42, "develop");
    assert.equal(result.base.ref, "develop");
  });

  test("listPRComments returns formatted comments", async () => {
    const service = new GitLabService("token", "owner", "repo");
    (service as unknown as { api: unknown }).api = createMockGitlab();

    const result = await service.listPRComments(42);
    assert.deepEqual(result, [{ id: 123, body: "This is a comment" }]);
  });

  test("getConfig returns owner and repo", () => {
    const service = new GitLabService("token", "myowner", "myrepo");
    assert.deepEqual(service.getConfig(), { owner: "myowner", repo: "myrepo" });
  });

  test("supports nested GitLab groups in projectPath", () => {
    const service = new GitLabService("token", "group/subgroup", "repo");
    assert.deepEqual(service.getConfig(), { owner: "group/subgroup", repo: "repo" });
    // Verify projectPath is correctly constructed
    assert.equal(
      (service as unknown as { projectPath: string }).projectPath,
      "group/subgroup/repo"
    );
  });

  test("supports self-hosted GitLab", () => {
    const service = new GitLabService("token", "owner", "repo", "gitlab.mycompany.com");
    // Just verify it constructs without error - actual API calls would need integration tests
    assert.deepEqual(service.getConfig(), { owner: "owner", repo: "repo" });
  });
});
