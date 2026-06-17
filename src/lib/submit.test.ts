import assert from "assert/strict";
import { createPR, updatePRBase } from "./submit.js";

suite("submit GitHub PR calls", () => {
  test("creates new pull requests as drafts when requested", async () => {
    const createCalls: unknown[] = [];
    const octokit = {
      rest: {
        pulls: {
          create: async (params: unknown) => {
            createCalls.push(params);
            return { data: { number: 123 } };
          },
        },
      },
    };

    await createPR(
      octokit as never,
      "owner",
      "repo",
      "feature-branch",
      "main",
      "Feature title",
      true,
    );

    assert.deepStrictEqual(createCalls, [
      {
        owner: "owner",
        repo: "repo",
        title: "Feature title",
        head: "feature-branch",
        base: "main",
        draft: true,
      },
    ]);
  });

  test("does not change draft state when updating existing pull request bases", async () => {
    const updateCalls: unknown[] = [];
    const octokit = {
      rest: {
        pulls: {
          update: async (params: unknown) => {
            updateCalls.push(params);
            return { data: { number: 123 } };
          },
        },
      },
    };

    await updatePRBase(octokit as never, "owner", "repo", 123, "stack-parent");

    assert.deepStrictEqual(updateCalls, [
      {
        owner: "owner",
        repo: "repo",
        pull_number: 123,
        base: "stack-parent",
      },
    ]);
  });
});