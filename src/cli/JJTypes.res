type logEntry = {
  commitId: string,
  changeId: string,
  authorName: string,
  authorEmail: string,
  descriptionFirstLine: string,
  parents: array<string>,
  localBookmarks: array<string>,
  remoteBookmarks: array<string>,
  isCurrentWorkingCopy: bool,
  authoredAt: Date.t,
  committedAt: Date.t,
}

type bookmark = {
  name: string,
  commitId: string,
  changeId: string,
  hasRemote: bool,
  isSynced: bool,
}

type bookmarkSegment = {
  bookmarks: array<bookmark>,
  changes: array<logEntry>,
}

// AIDEV-NOTE: Narrowed segment type for submission planning
type narrowedBookmarkSegment = {
  bookmark: bookmark,
  changes: array<logEntry>,
}

type branchStack = {segments: array<bookmarkSegment>}

type changeGraph = {
  bookmarks: Map.t<string, bookmark>,
  bookmarkToChangeId: Map.t<string, string>,
  bookmarkedChangeAdjacencyList: Map.t<string, string>,
  bookmarkedChangeIdToSegment: Map.t<string, array<logEntry>>,
  stackLeafs: Set.t<string>,
  stackRoots: Set.t<string>,
  stacks: array<branchStack>,
  excludedBookmarkCount: int, // AIDEV-NOTE: Count of bookmarks excluded due to merge commits
}

// AIDEV-NOTE: Types for three-phase submission approach (mirrors TypeScript types)

type submissionAnalysis = {
  targetBookmark: string,
  changeGraph: changeGraph,
  relevantSegments: array<bookmarkSegment>,
}

// AIDEV-NOTE: Configuration for JJ binary and other settings
type jjConfig = {binaryPath: string}

type gitRemote = {
  name: string,
  url: string,
}

// AIDEV-NOTE: A bookmark whose remote position has diverged from local (or
// has no local counterpart at all) - see StaleRemoteBookmark in jjTypes.ts
type staleRemoteBookmark = {
  name: string,
  remote: string,
  remoteCommitId: string,
  remoteDescription: string,
  localCommitId: option<string>,
  localDescription: option<string>,
  hasLocalBookmark: bool,
}

// AIDEV-NOTE: JJ function interface for dependency injection
type jjFunctions = {
  gitFetch: unit => promise<unit>,
  getMyBookmarks: unit => promise<array<bookmark>>,
  getBranchChangesPaginated: (string, string, option<string>) => promise<array<logEntry>>,
  getGitRemoteList: unit => promise<array<gitRemote>>,
  getDefaultBranch: unit => promise<string>,
  pushBookmark: (string, string) => promise<unit>,
  findStaleRemoteBookmarks: string => promise<array<staleRemoteBookmark>>,
  deleteRemoteBookmark: (string, string) => promise<unit>,
}
