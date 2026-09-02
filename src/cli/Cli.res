@scope("process") @val external argv: array<string> = "argv"
@scope("process") @val external exit: int => unit = "exit"

// AIDEV-NOTE: Main CLI entry point implementing all jj-stack commands:
// - Default (no args): Interactive change graph analysis and stack selection
// - submit <bookmark> [--dry-run]: Submit bookmark stack as PRs
// - auth test: Validate GitHub authentication setup
// - auth help: Show authentication setup instructions
// - help/--help/-h: Display command usage information

// AIDEV-NOTE: Central jjFunctions initialization for dependency injection pattern
@module("../lib/jjUtils.js")
external createJjFunctions: JJTypes.jjConfig => JJTypes.jjFunctions = "createJjFunctions"
@module("../lib/jjUtils.js")
external isGitHubRemote: string => bool = "isGitHubRemote"

// AIDEV-NOTE: Pull out every value passed for a repeatable `--flag value` option
// directly from raw argv, since the shared parseArgs binding below isn't set
// up for node:util's `multiple: true` (which changes the value's shape).
let collectRepeatedOption = (rawArgv: array<string>, flag: string): array<string> => {
  let values = []
  rawArgv->Array.forEachWithIndex((arg, i) => {
    if arg == flag {
      switch rawArgv->Array.get(i + 1) {
      | Some(value) => values->Array.push(value)->ignore
      | None => ()
      }
    }
  })
  values
}

@unboxed type argumentValue = String(string) | Boolean(bool)

type parseArgsResult = {"values": Js.Dict.t<argumentValue>, "positionals": array<string>}

@module("node:util")
external parseArgs: Js.t<{..}> => parseArgsResult = "parseArgs"

let help = `🔧 jj-stack - Jujutsu Git workflow automation
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

USAGE:
  jj-stack [COMMAND] [OPTIONS]

COMMANDS:
  submit <bookmark>     Submit a bookmark and all downstack bookmarks as PRs
    --dry-run           Show what would be done without making changes
    --remote <name>     Use the specified Git remote (must be a GitHub remote)

  prune                 Find remote bookmarks that have diverged from (or have
                         no) local counterpart, so they can be cleaned up
                         before they poison a future rebase
    --delete <name>      Delete the named bookmark's remote branch (repeatable)
    --delete-all         Delete every bookmark found, after confirming
    --yes                Skip the confirmation prompt for --delete-all
    --remote <name>      Use the specified Git remote

  auth test             Test GitHub authentication
  auth help              Show authentication help

  help, --help, -h      Show this help message

DEFAULT BEHAVIOR:
  Running jj-stack without arguments analyzes and displays the current
  graph of stacked bookmarks.

EXAMPLES:
  jj-stack                        # Show change graph
  jj-stack submit feature-branch  # Submit feature-branch and downstack as PRs
  jj-stack submit feature-branch --dry-run  # Preview what would be done
  jj-stack submit feature-branch --remote upstream  # Use a specific remote
  jj-stack prune                   # List stale/diverged remote bookmarks
  jj-stack prune --delete old-name # Delete a specific stale remote bookmark
  jj-stack prune --delete-all      # Delete everything found, after confirming
  jj-stack prune --delete-all --yes # Same, without the confirmation prompt
  jj-stack auth test              # Test GitHub authentication

For more information, visit: https://github.com/keanemind/jj-stack
`

// AIDEV-NOTE: Phase 5 - Async remote resolution with interactive selection for multiple GitHub remotes
let resolveRemoteName = async (
  remotes: array<JJTypes.gitRemote>,
  userSpecified: option<string>,
): string => {
  switch userSpecified {
  | Some(remoteName) => {
      let foundRemote = remotes->Array.find(r => r.name == remoteName)
      switch foundRemote {
      | Some(remote) => {
          if !isGitHubRemote(remote.url) {
            Console.error(
              `❌ Remote '${remoteName}' is not a GitHub remote. Only GitHub remotes are supported.`,
            )
            exit(1)
            Js.Exn.raiseError("") // unreachable
          }
          remoteName
        }
      | None => {
          Console.error(`❌ Remote '${remoteName}' does not exist.`)
          exit(1)
          Js.Exn.raiseError("")
        }
      }
    }
  | None => {
      let githubRemotes = remotes->Array.filter(r => isGitHubRemote(r.url))
      switch githubRemotes->Array.length {
      | 0 => {
          Console.error("❌ No GitHub remotes found. At least one GitHub remote is required.")
          exit(1)
          Js.Exn.raiseError("")
        }
      | 1 => Belt.Array.getExn(githubRemotes, 0).name
      | _ => {
          // AIDEV-NOTE: Multiple GitHub remotes - use interactive selection
          Console.log(`🔀 Multiple GitHub remotes found, opening interactive selector...`)
          Console.log() // add space before the component

          await Promise.make((resolve, _reject) => {
            let inkInstanceRef: ref<option<InkBindings.inkInstance>> = ref(None)

            let component =
              <RemoteSelectionComponent
                remotes={githubRemotes}
                onComplete={selectedRemoteName => {
                  // Clean up the component first
                  switch inkInstanceRef.contents {
                  | Some(instance) => instance.unmount()
                  | None => ()
                  }
                  resolve(selectedRemoteName)
                }}
              />

            let inkInstance = InkBindings.render(component)
            inkInstanceRef := Some(inkInstance)
          })
        }
      }
    }
  }
}

@genType
let main = async () => {
  try {
    // AIDEV-NOTE: Initialize JJ functions once during CLI startup for efficiency
    let jjPathResult = await Utils.getJJPath()
    let jjConfig: JJTypes.jjConfig = {
      binaryPath: jjPathResult.filepath,
    }
    let jjFunctions = createJjFunctions(jjConfig)

    let parsed = parseArgs({
      "options": {
        "remote": {"type": "string"},
        "dry-run": {"type": "boolean", "default": false},
        "help": {"type": "boolean", "short": "h", "default": false},
        // AIDEV-NOTE: declared so parseArgs's strict mode doesn't reject it;
        // the actual repeated values are pulled from raw argv via
        // collectRepeatedOption, since this binding doesn't model
        // node:util's `multiple: true` value shape.
        "delete": {"type": "string", "multiple": true},
        "delete-all": {"type": "boolean", "default": false},
        "yes": {"type": "boolean", "default": false},
      },
      "allowPositionals": true,
    })

    let positionals = parsed["positionals"]
    let command = Belt.Array.get(positionals, 0)
    let subArg = Belt.Array.get(positionals, 1)

    let remoteOpt = switch Js.Dict.get(parsed["values"], "remote") {
    | Some(remote) =>
      switch remote {
      | String(b) => Some(b)
      | _ => Exn.raiseError("--remote was used as a boolean")
      }
    | None => None
    }
    let isDryRun = switch Js.Dict.get(parsed["values"], "dry-run") {
    | Some(dryRun) =>
      switch dryRun {
      | Boolean(b) => b
      | _ => Exn.raiseError("--dry-run was used as a string")
      }
    | None => false
    }
    let isHelp = switch Js.Dict.get(parsed["values"], "help") {
    | Some(help) =>
      switch help {
      | Boolean(b) => b
      | _ => Exn.raiseError("--help was used as a string")
      }
    | None => false
    }
    let readBooleanFlag = (flagName: string): bool =>
      switch Js.Dict.get(parsed["values"], flagName) {
      | Some(Boolean(b)) => b
      | Some(String(_)) => Exn.raiseError(`--${flagName} was used as a string`)
      | None => false
      }
    let isDeleteAll = readBooleanFlag("delete-all")
    let skipConfirmation = readBooleanFlag("yes")

    // AIDEV-NOTE: Always resolve remote name before command dispatch
    let remotes = await jjFunctions.getGitRemoteList()
    let remoteName = await resolveRemoteName(remotes, remoteOpt)

    switch command {
    | None =>
      if isHelp {
        Console.log(help)
      } else {
        await AnalyzeCommand.analyzeCommand(jjFunctions, ~remote=remoteName, ~dryRun=isDryRun)
      }
    | Some(cmd) =>
      switch cmd {
      | "auth" =>
        if isHelp {
          AuthCommand.authHelpCommand()
        } else {
          switch subArg {
          | Some("test") => await AuthCommand.authTestCommand()
          | _ => AuthCommand.authHelpCommand()
          }
        }
      | "submit" =>
        if isHelp {
          Console.error("Usage: jj-stack submit <bookmark-name> [--dry-run] [--remote <name>]")
        } else {
          switch subArg {
          | Some(bookmarkName) =>
            await SubmitCommand.submitCommand(
              jjFunctions,
              bookmarkName,
              ~options={dryRun: isDryRun, remote: remoteName},
            )
          | None => {
              Console.error("Usage: jj-stack submit <bookmark-name> [--dry-run] [--remote <name>]")
              exit(1)
            }
          }
        }
      | "prune" =>
        if isHelp {
          Console.error(
            "Usage: jj-stack prune [--delete <name> ...] [--delete-all [--yes]] [--remote <name>]",
          )
        } else {
          let namesToDelete = collectRepeatedOption(argv, "--delete")
          await PruneCommand.pruneCommand(
            jjFunctions,
            ~remote=remoteName,
            ~namesToDelete,
            ~deleteAll=isDeleteAll,
            ~skipConfirmation,
          )
        }
      | "help" => Console.log(help)
      | _ => {
          Console.error(`Unrecognized command: ${cmd}\n`)
          Console.log(help)
        }
      }
    }
  } catch {
  | Exn.Error(error) =>
    switch Exn.message(error) {
    | Some(message) => {
        Console.error("An error occurred: " ++ message)
        exit(1)
      }
    | None => {
        Console.error("An unknown error occurred.")
        exit(1)
      }
    }
  | _ => {
      Console.error("An unknown error occurred.")
      exit(1)
    }
  }
}
