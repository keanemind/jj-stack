// AIDEV-NOTE: `jj-stack prune` - find and optionally delete remote bookmarks
// that have diverged from (or have no) local counterpart. These accumulate
// whenever a local bookmark is renamed/consolidated without its old remote
// branch being deleted, or when something outside jj-stack (a manual push,
// GitHub's stack "unstack" action, etc.) rewrites a branch JJ still tracks.
// Because every remote bookmark's ancestry is immutable to JJ by default,
// leaving these around risks exactly the kind of rebase corruption this
// command exists to prevent.

@module("../lib/prompt.js") external confirmPrompt: string => promise<bool> = "confirmPrompt"

let formatCandidate = (candidate: JJTypes.staleRemoteBookmark): string => {
  let remoteLine = `   remote (${candidate.remote}): ${candidate.remoteCommitId} "${candidate.remoteDescription}"`
  switch (candidate.hasLocalBookmark, candidate.localCommitId, candidate.localDescription) {
  | (true, Some(localCommitId), Some(localDescription)) =>
    `📌 ${candidate.name}\n   local: ${localCommitId} "${localDescription}"\n${remoteLine}\n   ⚠️  remote is not an ancestor of local - they've diverged`
  | _ =>
    `📌 ${candidate.name}\n   (no local bookmark)\n${remoteLine}`
  }
}

let deleteNames = async (
  jjFunctions: JJTypes.jjFunctions,
  ~remote: string,
  ~candidateNames: Set.t<string>,
  ~names: array<string>,
): unit => {
  for i in 0 to names->Array.length - 1 {
    let name = names->Array.getUnsafe(i)
    if !(candidateNames->Set.has(name)) {
      Console.error(
        `❌ '${name}' was not found among the stale bookmarks listed above - refusing to delete it. (Re-run without --delete to see the current list.)`,
      )
    } else {
      Console.log(`🗑️  Deleting remote bookmark '${name}' on '${remote}'...`)
      try {
        await jjFunctions.deleteRemoteBookmark(name, remote)
        Console.log(`✅ Deleted '${name}' on '${remote}'.`)
      } catch {
      | Exn.Error(error) =>
        Console.error(
          `❌ Failed to delete '${name}': ${error->Exn.message->Option.getOr("Unknown error")}`,
        )
      }
    }
  }
}

let pruneCommand = async (
  jjFunctions: JJTypes.jjFunctions,
  ~remote: string,
  ~namesToDelete: array<string>,
  ~deleteAll: bool,
  ~skipConfirmation: bool,
): unit => {
  Console.log(`🔎 Looking for stale bookmarks tracked on remote '${remote}'...`)
  let candidates = await jjFunctions.findStaleRemoteBookmarks(remote)

  if candidates->Array.length == 0 {
    Console.log("✅ No stale remote bookmarks found.")
  } else {
    Console.log(
      `Found ${candidates->Array.length->Int.toString} bookmark(s) whose remote position has diverged from (or has no) local counterpart:\n`,
    )
    candidates->Array.forEach(candidate => {
      Console.log(formatCandidate(candidate))
      Console.log("")
    })

    let candidateNames = candidates->Array.map(c => c.name)->Set.fromArray

    if deleteAll {
      let proceed = if skipConfirmation {
        true
      } else {
        await confirmPrompt(
          `Delete all ${candidates->Array.length->Int.toString} remote branch(es) listed above on '${remote}'? This cannot be undone.`,
        )
      }

      if proceed {
        await deleteNames(jjFunctions, ~remote, ~candidateNames, ~names=candidates->Array.map(c => c.name))
      } else {
        Console.log("Aborted - nothing was deleted.")
      }
    } else if namesToDelete->Array.length > 0 {
      await deleteNames(jjFunctions, ~remote, ~candidateNames, ~names=namesToDelete)
    } else {
      Console.log(
        "These are safe to review manually. To delete specific remote branches (and their matching local bookmarks, if any), re-run with:",
      )
      Console.log(`  jst prune --delete <name> [--delete <name> ...]`)
      Console.log("Or to delete everything listed above:")
      Console.log(`  jst prune --delete-all`)
    }
  }
}
