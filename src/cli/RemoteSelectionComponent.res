// AIDEV-NOTE: Interactive UI component for remote selection when multiple platform remotes exist
// Shows list of supported remotes (GitHub/GitLab) with their URLs and extracted repo info
// Allows user to navigate and select which remote to use

@module("process") external exit: int => unit = "exit"
@module("../lib/platform.js")
external parseRepoInfo: string => Nullable.t<{"owner": string, "repo": string}> = "parseRepoInfo"

module Text = InkBindings.Text

// AIDEV-NOTE: Internal state for tracking user selection and navigation
type selectionState = {
  // Index into the remotes array for currently focused remote
  focusedRemoteIndex: int,
}

@react.component
let make = (~remotes: array<JJTypes.gitRemote>, ~onComplete: string => unit) => {
  // AIDEV-NOTE: Initialize selection state
  let (selectionState, setSelectionState) = React.useState(() => {
    {focusedRemoteIndex: 0}
  })

  // AIDEV-NOTE: Handle keyboard navigation
  InkBindings.Hooks.useInput((_, key) => {
    if key.return {
      // User pressed Enter - select the currently focused remote
      let selectedRemote = remotes[selectionState.focusedRemoteIndex]->Option.getExn
      onComplete(selectedRemote.name)
    } else if key.upArrow {
      // Move focus up (to previous remote)
      setSelectionState(state => {
        if state.focusedRemoteIndex > 0 {
          {focusedRemoteIndex: state.focusedRemoteIndex - 1}
        } else {
          state
        }
      })
    } else if key.downArrow {
      // Move focus down (to next remote)
      setSelectionState(state => {
        if state.focusedRemoteIndex < remotes->Array.length - 1 {
          {focusedRemoteIndex: state.focusedRemoteIndex + 1}
        } else {
          state
        }
      })
    }
    ()
  }, None)

  // AIDEV-NOTE: Render the remote selection interface
  <React.Fragment>
    <Text> {React.string("Multiple supported remotes found. Please select one:\n\n")} </Text>
    {React.array(
      remotes->Array.mapWithIndex((remote, remoteIndex) => {
        let isFocused = remoteIndex == selectionState.focusedRemoteIndex

        let focusIndicator = if isFocused {
          <Text color="red"> {React.string("▶ ")} </Text>
        } else {
          <Text> {React.string("  ")} </Text>
        }

        // Extract repo info for better UX
        let repoInfoDisplay = switch parseRepoInfo(remote.url)->Nullable.toOption {
        | Some(info) => <Text color="cyan"> {React.string(` (${info["owner"]}/${info["repo"]})`)} </Text>
        | None => <Text> {React.string("")} </Text>
        }

        let remoteName = if isFocused {
          <Text color="red" bold=true> {React.string(remote.name)} </Text>
        } else {
          <Text bold=true> {React.string(remote.name)} </Text>
        }

        let remoteUrl = if isFocused {
          <Text color="yellow"> {React.string(remote.url)} </Text>
        } else {
          <Text color="gray"> {React.string(remote.url)} </Text>
        }

        <Text key={remoteIndex->Int.toString}>
          {focusIndicator}
          {remoteName}
          {repoInfoDisplay}
          {React.string("\n")}
          <Text> {React.string("    ")} </Text>
          {remoteUrl}
          {React.string("\n")}
        </Text>
      }),
    )}
    <Text> {React.string("\nUse ↑↓ to navigate, Enter to select\n")} </Text>
  </React.Fragment>
}
