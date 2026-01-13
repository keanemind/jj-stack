import {
  generatePRTitle,
  generatePRBody,
  validatePRContent,
  checkForkRelationship,
} from "./submit.js";
import type { NarrowedBookmarkSegment } from "./jjTypes.js";
import assert from "assert/strict";
import type { Octokit } from "octokit";

// Helper to create a mock segment
function createMockSegment(
  bookmarkName: string,
  descriptionFirstLine: string,
  description: string,
): NarrowedBookmarkSegment {
  return {
    bookmark: {
      name: bookmarkName,
      commitId: `commit_${bookmarkName}`,
      changeId: `change_${bookmarkName}`,
      hasRemote: false,
      isSynced: false,
    },
    changes: [
      {
        commitId: `commit_${bookmarkName}`,
        changeId: `change_${bookmarkName}`,
        authorName: "Test",
        authorEmail: "test@example.com",
        descriptionFirstLine,
        description,
        parents: [],
        localBookmarks: [bookmarkName],
        remoteBookmarks: [],
        isCurrentWorkingCopy: false,
        authoredAt: new Date(),
        committedAt: new Date(),
      },
    ],
  };
}

suite("generatePRTitle", () => {
  test("returns first line of description", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Add new feature",
        "Add new feature\n\nThis is the body",
      ),
    ];

    const title = generatePRTitle("my-feature", segments);
    assert.equal(title, "Add new feature");
  });

  test("falls back to bookmark name if description is empty", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment("my-feature", "", ""),
    ];

    const title = generatePRTitle("my-feature", segments);
    assert.equal(title, "my-feature");
  });

  test("throws if bookmark not found", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment("other-feature", "Other", "Other"),
    ];

    assert.throws(
      () => generatePRTitle("my-feature", segments),
      /Segment not found for bookmark my-feature/,
    );
  });
});

suite("generatePRBody", () => {
  test("returns body after first line", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Add new feature",
        "Add new feature\n\nThis is the body\nWith multiple lines",
      ),
    ];

    const body = generatePRBody("my-feature", segments);
    assert.equal(body, "This is the body\nWith multiple lines");
  });

  test("returns undefined for single-line description", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment("my-feature", "Add new feature", "Add new feature"),
    ];

    const body = generatePRBody("my-feature", segments);
    assert.equal(body, undefined);
  });

  test("returns undefined for empty description", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment("my-feature", "", ""),
    ];

    const body = generatePRBody("my-feature", segments);
    assert.equal(body, undefined);
  });

  test("trims whitespace from body", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Add new feature",
        "Add new feature\n\n  Body with whitespace  \n\n",
      ),
    ];

    const body = generatePRBody("my-feature", segments);
    assert.equal(body, "Body with whitespace");
  });

  test("returns undefined if body is only whitespace", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Add new feature",
        "Add new feature\n\n   \n\n",
      ),
    ];

    const body = generatePRBody("my-feature", segments);
    assert.equal(body, undefined);
  });

  test("handles description with empty line after title", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Add new feature",
        "Add new feature\n\nDetailed description here",
      ),
    ];

    const body = generatePRBody("my-feature", segments);
    assert.equal(body, "Detailed description here");
  });

  test("throws if bookmark not found", () => {
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment("other-feature", "Other", "Other"),
    ];

    assert.throws(
      () => generatePRBody("my-feature", segments),
      /Segment not found for bookmark my-feature/,
    );
  });
});

suite("validatePRContent", () => {
  // Helper to create a mock PR - using 'as any' since we only need title/body/number for tests
  function createMockPR(title: string, body: string | null) {
    return {
      number: 1,
      title,
      body,
    } as any;
  }

  test("detects title mismatch", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map([
      ["my-feature", createMockPR("Old title", "Body")],
    ]);
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "New title",
        "New title\n\nBody",
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 1);
    assert.equal(mismatches[0].currentTitle, "Old title");
    assert.equal(mismatches[0].expectedTitle, "New title");
  });

  test("detects body mismatch", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map([
      ["my-feature", createMockPR("Title", "Old body")],
    ]);
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Title",
        "Title\n\nNew body",
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 1);
    assert.equal(mismatches[0].currentBody, "Old body");
    assert.equal(mismatches[0].expectedBody, "New body");
  });

  test("returns empty array when title and body match", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map([
      ["my-feature", createMockPR("Title", "Body")],
    ]);
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Title",
        "Title\n\nBody",
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 0);
  });

  test("treats null and undefined body as equivalent", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map([
      ["my-feature", createMockPR("Title", null)],
    ]);
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Title",
        "Title", // No body in description
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 0);
  });

  test("treats empty string body as equivalent to undefined", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map([
      ["my-feature", createMockPR("Title", "")],
    ]);
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Title",
        "Title", // No body in description
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 0);
  });

  test("ignores whitespace differences in body", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map([
      ["my-feature", createMockPR("Title", "  Body  ")],
    ]);
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Title",
        "Title\n\nBody",
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 0);
  });

  test("skips bookmarks without existing PRs", () => {
    const bookmarks = [
      {
        name: "my-feature",
        commitId: "commit_1",
        changeId: "change_1",
        hasRemote: true,
        isSynced: true,
      },
    ];
    const existingPRs = new Map<string, any>(); // No PRs
    const segments: NarrowedBookmarkSegment[] = [
      createMockSegment(
        "my-feature",
        "Title",
        "Title\n\nBody",
      ),
    ];

    const mismatches = validatePRContent(bookmarks, existingPRs, segments);
    assert.equal(mismatches.length, 0);
  });
});

suite("checkForkRelationship", () => {
  // Helper to create a mock Octokit with customizable repo.get response
  function createMockOctokit(repoData: {
    fork?: boolean;
    parent?: { owner: { login: string }; name: string } | null;
  } | Error): Octokit {
    return {
      rest: {
        repos: {
          get: async () => {
            if (repoData instanceof Error) {
              throw repoData;
            }
            return { data: repoData };
          },
        },
      },
    } as unknown as Octokit;
  }

  test("returns undefined when origin and target are the same", async () => {
    const octokit = createMockOctokit({ fork: false });
    const result = await checkForkRelationship(
      octokit,
      "myuser",
      "myrepo",
      "myuser",
      "myrepo",
    );
    assert.equal(result, undefined);
  });

  test("returns undefined when origin and target are same (case insensitive)", async () => {
    const octokit = createMockOctokit({ fork: false });
    const result = await checkForkRelationship(
      octokit,
      "MyUser",
      "MyRepo",
      "myuser",
      "myrepo",
    );
    assert.equal(result, undefined);
  });

  test("returns origin owner when origin is a fork of target", async () => {
    const octokit = createMockOctokit({
      fork: true,
      parent: { owner: { login: "upstream" }, name: "mainrepo" },
    });
    const result = await checkForkRelationship(
      octokit,
      "myuser",
      "myrepo",
      "upstream",
      "mainrepo",
    );
    assert.equal(result, "myuser");
  });

  test("returns origin owner when fork parent matches target (case insensitive)", async () => {
    const octokit = createMockOctokit({
      fork: true,
      parent: { owner: { login: "Upstream" }, name: "MainRepo" },
    });
    const result = await checkForkRelationship(
      octokit,
      "myuser",
      "myrepo",
      "upstream",
      "mainrepo",
    );
    assert.equal(result, "myuser");
  });

  test("returns undefined when repo is not a fork", async () => {
    const octokit = createMockOctokit({
      fork: false,
      parent: null,
    });
    const result = await checkForkRelationship(
      octokit,
      "myuser",
      "myrepo",
      "upstream",
      "mainrepo",
    );
    assert.equal(result, undefined);
  });

  test("returns undefined when fork parent does not match target", async () => {
    const octokit = createMockOctokit({
      fork: true,
      parent: { owner: { login: "other-owner" }, name: "other-repo" },
    });
    const result = await checkForkRelationship(
      octokit,
      "myuser",
      "myrepo",
      "upstream",
      "mainrepo",
    );
    assert.equal(result, undefined);
  });

  test("returns undefined when API call fails", async () => {
    const octokit = createMockOctokit(new Error("API Error"));
    const result = await checkForkRelationship(
      octokit,
      "myuser",
      "myrepo",
      "upstream",
      "mainrepo",
    );
    assert.equal(result, undefined);
  });
});
