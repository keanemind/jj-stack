import assert from "assert/strict";
import {
  extractHostname,
  detectPlatform,
  isPlatformRemote,
  filterPlatformRemotes,
  parseRepoInfo,
} from "./platform.js";

suite("extractHostname", () => {
  test("extracts hostname from HTTPS URLs", () => {
    assert.equal(extractHostname("https://github.com/owner/repo.git"), "github.com");
    assert.equal(extractHostname("https://gitlab.com/owner/repo.git"), "gitlab.com");
    assert.equal(extractHostname("https://my.gitlab.example.com/owner/repo"), "my.gitlab.example.com");
  });

  test("extracts hostname from SSH URLs", () => {
    assert.equal(extractHostname("git@github.com:owner/repo.git"), "github.com");
    assert.equal(extractHostname("git@gitlab.com:owner/repo.git"), "gitlab.com");
    assert.equal(extractHostname("git@my.gitlab.example.com:owner/repo"), "my.gitlab.example.com");
  });

  test("returns null for invalid URLs", () => {
    assert.equal(extractHostname(""), null);
    assert.equal(extractHostname("invalid-url"), null);
    assert.equal(extractHostname("file:///path/to/repo"), null);
  });
});

suite("detectPlatform", () => {
  test("detects GitHub URLs", () => {
    assert.equal(detectPlatform("https://github.com/owner/repo.git"), "github");
    assert.equal(detectPlatform("git@github.com:owner/repo.git"), "github");
    assert.equal(detectPlatform("https://company.github.com/owner/repo.git"), "github");
    assert.equal(detectPlatform("git@company.github.com:owner/repo.git"), "github");
  });

  test("detects GitLab URLs", () => {
    assert.equal(detectPlatform("https://gitlab.com/owner/repo.git"), "gitlab");
    assert.equal(detectPlatform("git@gitlab.com:owner/repo.git"), "gitlab");
    assert.equal(detectPlatform("https://company.gitlab.com/owner/repo.git"), "gitlab");
    assert.equal(detectPlatform("git@company.gitlab.com:owner/repo.git"), "gitlab");
  });

  test("detects self-hosted GitLab via GITLAB_HOST", () => {
    const originalHost = process.env.GITLAB_HOST;
    try {
      process.env.GITLAB_HOST = "git.mycompany.com";
      assert.equal(detectPlatform("https://git.mycompany.com/owner/repo.git"), "gitlab");
      assert.equal(detectPlatform("git@git.mycompany.com:owner/repo.git"), "gitlab");
    } finally {
      if (originalHost === undefined) {
        delete process.env.GITLAB_HOST;
      } else {
        process.env.GITLAB_HOST = originalHost;
      }
    }
  });

  test("detects GitHub Enterprise via GH_HOST", () => {
    const originalHost = process.env.GH_HOST;
    try {
      process.env.GH_HOST = "github.mycompany.com";
      assert.equal(detectPlatform("https://github.mycompany.com/owner/repo.git"), "github");
      assert.equal(detectPlatform("git@github.mycompany.com:owner/repo.git"), "github");
    } finally {
      if (originalHost === undefined) {
        delete process.env.GH_HOST;
      } else {
        process.env.GH_HOST = originalHost;
      }
    }
  });

  test("returns null for unsupported platforms", () => {
    assert.equal(detectPlatform("https://bitbucket.org/owner/repo.git"), null);
    assert.equal(detectPlatform("git@bitbucket.org:owner/repo.git"), null);
    assert.equal(detectPlatform(""), null);
    assert.equal(detectPlatform("invalid-url"), null);
  });
});

suite("isPlatformRemote", () => {
  test("returns true for supported platforms", () => {
    assert.ok(isPlatformRemote("https://github.com/owner/repo.git"));
    assert.ok(isPlatformRemote("git@github.com:owner/repo.git"));
    assert.ok(isPlatformRemote("https://gitlab.com/owner/repo.git"));
    assert.ok(isPlatformRemote("git@gitlab.com:owner/repo.git"));
  });

  test("returns false for unsupported platforms", () => {
    assert.ok(!isPlatformRemote("https://bitbucket.org/owner/repo.git"));
    assert.ok(!isPlatformRemote("git@bitbucket.org:owner/repo.git"));
    assert.ok(!isPlatformRemote(""));
    assert.ok(!isPlatformRemote("invalid-url"));
  });
});

suite("filterPlatformRemotes", () => {
  test("filters to supported platforms", () => {
    const remotes = [
      { name: "origin", url: "https://github.com/owner/repo.git" },
      { name: "upstream", url: "git@github.com:upstream/repo.git" },
      { name: "gitlab", url: "https://gitlab.com/owner/repo.git" },
      { name: "bitbucket", url: "https://bitbucket.org/owner/repo.git" },
      { name: "enterprise", url: "https://company.github.com/owner/repo.git" },
    ];

    const platformRemotes = filterPlatformRemotes(remotes);

    assert.equal(platformRemotes.length, 4);
    assert.equal(platformRemotes[0].name, "origin");
    assert.equal(platformRemotes[1].name, "upstream");
    assert.equal(platformRemotes[2].name, "gitlab");
    assert.equal(platformRemotes[3].name, "enterprise");
  });

  test("handles empty list", () => {
    assert.equal(filterPlatformRemotes([]).length, 0);
  });

  test("handles no supported remotes", () => {
    const remotes = [
      { name: "bitbucket", url: "https://bitbucket.org/owner/repo.git" },
      { name: "custom", url: "https://custom.example.com/owner/repo.git" },
    ];
    assert.equal(filterPlatformRemotes(remotes).length, 0);
  });
});

suite("parseRepoInfo", () => {
  test("parses HTTPS URLs", () => {
    assert.deepEqual(parseRepoInfo("https://github.com/owner/repo.git"), { owner: "owner", repo: "repo" });
    assert.deepEqual(parseRepoInfo("https://gitlab.com/owner/repo"), { owner: "owner", repo: "repo" });
  });

  test("parses SSH URLs", () => {
    assert.deepEqual(parseRepoInfo("git@github.com:owner/repo.git"), { owner: "owner", repo: "repo" });
    assert.deepEqual(parseRepoInfo("git@gitlab.com:owner/repo"), { owner: "owner", repo: "repo" });
  });

  test("handles repo names with hyphens and dots", () => {
    assert.deepEqual(parseRepoInfo("https://github.com/my-org/my-repo.js.git"), { owner: "my-org", repo: "my-repo.js" });
  });

  test("supports nested GitLab groups", () => {
    assert.deepEqual(parseRepoInfo("https://gitlab.com/group/subgroup/repo.git"), { owner: "group/subgroup", repo: "repo" });
    assert.deepEqual(parseRepoInfo("git@gitlab.com:group/subgroup/repo.git"), { owner: "group/subgroup", repo: "repo" });
    assert.deepEqual(parseRepoInfo("https://gitlab.com/a/b/c/repo.git"), { owner: "a/b/c", repo: "repo" });
  });

  test("returns null for invalid URLs", () => {
    assert.equal(parseRepoInfo(""), null);
    assert.equal(parseRepoInfo("invalid"), null);
  });
});
