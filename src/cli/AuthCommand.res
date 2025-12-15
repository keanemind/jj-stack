// AIDEV-NOTE: Authentication command implementations
// Supports GitHub CLI, GitLab CLI and environment variables only (no persistence)
// Commands: github test/help, gitlab test/help

// GitHub types
type githubSource = [#"gh-cli" | #"env-var"]

type githubAuthConfig = {
  token: string,
  source: githubSource,
}

type githubAuthDetails = {
  username: string,
  name: option<string>,
  email: option<string>,
  scopes: array<string>,
}

type githubAuthResult =
  | Success({config: githubAuthConfig})
  | Failure({reason: string})

// GitLab types
type gitlabSource = [#"glab-cli" | #"env-var"]

type gitlabAuthConfig = {
  token: string,
  source: gitlabSource,
}

type gitlabAuthResult =
  | Success({config: gitlabAuthConfig})
  | Failure({reason: string})

// GitHub external bindings
@module("../lib/auth.js") external getGitHubAuthRaw: unit => promise<{..}> = "getGitHubAuth"
@module("../lib/auth.js")
external getGitHubAuthDetails: githubAuthConfig => promise<githubAuthDetails> = "getAuthDetails"

// GitLab external bindings
@module("../lib/gitlab/gitlabAuth.js")
external getGitLabAuthRaw: unit => promise<{..}> = "getGitLabAuth"

type gitlabAuthDetails = {
  username: string,
  name: Nullable.t<string>,
  email: Nullable.t<string>,
}

@module("../lib/gitlab/gitlabAuth.js")
external getGitLabAuthDetails: gitlabAuthConfig => promise<gitlabAuthDetails> = "getGitLabAuthDetails"

// Convert the JS object to a proper ReScript variant
let getGitHubAuth = async (): githubAuthResult => {
  let result = await getGitHubAuthRaw()

  switch result["kind"] {
  | "success" =>
    Success({
      config: {
        token: result["config"]["token"],
        source: switch result["config"]["source"] {
        | "gh-cli" => #"gh-cli"
        | "env-var" => #"env-var"
        | _ => Exn.raiseError("Unexpected config source")
        },
      },
    })
  | "failure" => Failure({reason: result["reason"]})
  | _ => Failure({reason: "unknown"})
  }
}

let getGitLabAuth = async (): gitlabAuthResult => {
  let result = await getGitLabAuthRaw()

  switch result["kind"] {
  | "success" =>
    Success({
      config: {
        token: result["config"]["token"],
        source: switch result["config"]["source"] {
        | "glab-cli" => #"glab-cli"
        | "env-var" => #"env-var"
        | _ => Exn.raiseError("Unexpected config source")
        },
      },
    })
  | "failure" => Failure({reason: result["reason"]})
  | _ => Failure({reason: "unknown"})
  }
}

let githubAuthInstructions = `🔐 GitHub Authentication Required
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
To create and manage pull requests, jj-stack needs access to GitHub.

Please set up authentication using one of these methods:
1. Install GitHub CLI and run: gh auth login
2. Set environment variable: export GITHUB_TOKEN=your_token
   (Create a token at: https://github.com/settings/tokens/new)

Required token permissions:
• repo (Full control of private repositories)
• pull_requests (Create and update pull requests)`

let gitlabAuthInstructions = `🔐 GitLab Authentication Required
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
To create and manage merge requests, jj-stack needs access to GitLab.

Please set up authentication using one of these methods:
1. Install GitLab CLI and run: glab auth login
2. Set environment variable: export GITLAB_TOKEN=your_token
   or: export GL_TOKEN=your_token
   (Create a token at: https://gitlab.com/-/user_settings/personal_access_tokens)

Required token scopes:
• api (Full API access)`

// CLI wrapper that provides user-facing messaging
let getGitHubAuthCli = async () => {
  let result = await getGitHubAuth()

  switch result {
  | Success({config}) => {
      let sourceMessage = switch config.source {
      | #"gh-cli" => "✅ Using GitHub CLI authentication"
      | #"env-var" => "✅ Using GitHub token from environment variable"
      }
      Console.log(sourceMessage)
      config
    }
  | Failure({reason}) => {
      if reason == "invalid-token" {
        Console.warn("⚠️  GitHub token from environment variable is invalid")
      }
      Console.error("\n" ++ githubAuthInstructions)
      Exn.raiseError("GitHub authentication required. Please set up authentication and try again.")
    }
  }
}

let getGitLabAuthCli = async () => {
  let result = await getGitLabAuth()

  switch result {
  | Success({config}) => {
      let sourceMessage = switch config.source {
      | #"glab-cli" => "✅ Using GitLab CLI authentication"
      | #"env-var" => "✅ Using GitLab token from environment variable"
      }
      Console.log(sourceMessage)
      config
    }
  | Failure({reason}) => {
      if reason == "invalid-token" {
        Console.warn("⚠️  GitLab token from environment variable is invalid")
      }
      Console.error("\n" ++ gitlabAuthInstructions)
      Exn.raiseError("GitLab authentication required. Please set up authentication and try again.")
    }
  }
}

let githubTestCommand = async () => {
  Console.log("🔐 Testing GitHub Authentication...\n")

  let authConfig = await getGitHubAuthCli()

  // Test the authentication by making a simple API call
  let authDetails = await getGitHubAuthDetails(authConfig)

  let nameStr = switch authDetails.name {
  | Some(name) => name
  | None => "No name set"
  }
  Console.log(`👤 Authenticated as: ${authDetails.username} (${nameStr})`)

  let emailStr = switch authDetails.email {
  | Some(email) => email
  | None => "Not public"
  }
  Console.log(`📧 Email: ${emailStr}`)

  let scopesStr =
    authDetails.scopes->Array.length > 0 ? authDetails.scopes->Array.join(", ") : "None detected"
  Console.log(`📋 Token scopes: ${scopesStr}`)

  if authDetails.scopes->Array.includes("repo") {
    Console.log("✅ Token has repo access (required for creating PRs)")
  } else {
    Console.log("⚠️  Token may not have sufficient permissions for creating PRs")
  }
}

let gitlabTestCommand = async () => {
  Console.log("🔐 Testing GitLab Authentication...\n")

  let authConfig = await getGitLabAuthCli()

  // Test the authentication by making a simple API call
  let authDetails = await getGitLabAuthDetails(authConfig)

  let nameStr = switch authDetails.name->Nullable.toOption {
  | Some(name) => name
  | None => "(not set)"
  }
  let emailStr = switch authDetails.email->Nullable.toOption {
  | Some(email) => email
  | None => "(not set)"
  }

  Console.log("✅ GitLab authentication is configured correctly\n")
  Console.log(`👤 Authenticated as: ${authDetails.username}`)
  Console.log(`   Name: ${nameStr}`)
  Console.log(`   Email: ${emailStr}`)
}

let githubHelpCommand = () => {
  Console.log(`🔐 GitHub Authentication Help
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
jj-stack supports the following authentication methods (in priority order):

1. 🛠️  GitHub CLI (recommended)
   Install: https://cli.github.com/
   Setup: gh auth login

2. 🌍 Environment Variables
   export GITHUB_TOKEN=your_token_here
   export GH_TOKEN=your_token_here  # Alternative name

   Create a Personal Access Token at: https://github.com/settings/tokens/new
   Required scopes: repo, pull_requests

Commands:
  jj-stack auth github test - Test GitHub authentication
  jj-stack auth github help - Show this help
`)
}

let gitlabHelpCommand = () => {
  Console.log(`🔐 GitLab Authentication Help
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
jj-stack supports the following authentication methods (in priority order):

1. 🛠️  GitLab CLI (recommended)
   Install: https://gitlab.com/gitlab-org/cli
   Setup: glab auth login

2. 🌍 Environment Variables
   export GITLAB_TOKEN=your_token_here
   export GL_TOKEN=your_token_here  # Alternative name

   Create a Personal Access Token at: https://gitlab.com/-/user_settings/personal_access_tokens
   Required scope: api

3. 🏢 Self-hosted GitLab
   Set GITLAB_HOST environment variable to your GitLab hostname.
   Example: export GITLAB_HOST=gitlab.mycompany.com

Commands:
  jj-stack auth gitlab test - Test GitLab authentication
  jj-stack auth gitlab help - Show this help
`)
}

let generalHelpCommand = () => {
  Console.log(`🔐 Authentication Help
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
jj-stack supports GitHub and GitLab for pull/merge requests.

Commands:
  jj-stack auth github test  - Test GitHub authentication
  jj-stack auth github help  - Show GitHub authentication help
  jj-stack auth gitlab test  - Test GitLab authentication
  jj-stack auth gitlab help  - Show GitLab authentication help
`)
}

// Legacy exports for backwards compatibility
let authTestCommand = githubTestCommand
let authHelpCommand = generalHelpCommand
