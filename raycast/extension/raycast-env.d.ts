/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Browser app name - Brought to the front after tab and space actions. Use "Brave Browser Beta" or "Brave Browser Nightly" for those builds. */
  "browserApp": string
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `search-tabs` command */
  export type SearchTabs = ExtensionPreferences & {}
  /** Preferences accessible in the `switch-space` command */
  export type SwitchSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `move-tab` command */
  export type MoveTab = ExtensionPreferences & {}
  /** Preferences accessible in the `browser-commands` command */
  export type BrowserCommands = ExtensionPreferences & {}
  /** Preferences accessible in the `open-or-search` command */
  export type OpenOrSearch = ExtensionPreferences & {}
  /** Preferences accessible in the `search-bookmarks` command */
  export type SearchBookmarks = ExtensionPreferences & {}
  /** Preferences accessible in the `search-history` command */
  export type SearchHistory = ExtensionPreferences & {}
  /** Preferences accessible in the `switch-to` command */
  export type SwitchTo = ExtensionPreferences & {}
  /** Preferences accessible in the `move-tab-to` command */
  export type MoveTabTo = ExtensionPreferences & {}
  /** Preferences accessible in the `new-space` command */
  export type NewSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `rename-space` command */
  export type RenameSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `next-space` command */
  export type NextSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `previous-space` command */
  export type PreviousSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `bookmark-space` command */
  export type BookmarkSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `new-tab` command */
  export type NewTab = ExtensionPreferences & {}
  /** Preferences accessible in the `new-window` command */
  export type NewWindow = ExtensionPreferences & {}
  /** Preferences accessible in the `reopen-closed-tab` command */
  export type ReopenClosedTab = ExtensionPreferences & {}
  /** Preferences accessible in the `close-tab` command */
  export type CloseTab = ExtensionPreferences & {}
  /** Preferences accessible in the `duplicate-tab` command */
  export type DuplicateTab = ExtensionPreferences & {}
  /** Preferences accessible in the `reload-tab` command */
  export type ReloadTab = ExtensionPreferences & {}
  /** Preferences accessible in the `hard-reload-tab` command */
  export type HardReloadTab = ExtensionPreferences & {}
  /** Preferences accessible in the `toggle-pin` command */
  export type TogglePin = ExtensionPreferences & {}
  /** Preferences accessible in the `toggle-mute` command */
  export type ToggleMute = ExtensionPreferences & {}
  /** Preferences accessible in the `toggle-bookmark` command */
  export type ToggleBookmark = ExtensionPreferences & {}
  /** Preferences accessible in the `copy-link` command */
  export type CopyLink = ExtensionPreferences & {}
  /** Preferences accessible in the `copy-markdown-link` command */
  export type CopyMarkdownLink = ExtensionPreferences & {}
  /** Preferences accessible in the `close-duplicate-tabs` command */
  export type CloseDuplicateTabs = ExtensionPreferences & {}
  /** Preferences accessible in the `sleep-other-tabs` command */
  export type SleepOtherTabs = ExtensionPreferences & {}
  /** Preferences accessible in the `toggle-fullscreen` command */
  export type ToggleFullscreen = ExtensionPreferences & {}
  /** Preferences accessible in the `zoom-in` command */
  export type ZoomIn = ExtensionPreferences & {}
  /** Preferences accessible in the `zoom-out` command */
  export type ZoomOut = ExtensionPreferences & {}
  /** Preferences accessible in the `reset-zoom` command */
  export type ResetZoom = ExtensionPreferences & {}
  /** Preferences accessible in the `view-source` command */
  export type ViewSource = ExtensionPreferences & {}
  /** Preferences accessible in the `print-page` command */
  export type PrintPage = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `search-tabs` command */
  export type SearchTabs = {}
  /** Arguments passed to the `switch-space` command */
  export type SwitchSpace = {}
  /** Arguments passed to the `move-tab` command */
  export type MoveTab = {}
  /** Arguments passed to the `browser-commands` command */
  export type BrowserCommands = {}
  /** Arguments passed to the `open-or-search` command */
  export type OpenOrSearch = {}
  /** Arguments passed to the `search-bookmarks` command */
  export type SearchBookmarks = {}
  /** Arguments passed to the `search-history` command */
  export type SearchHistory = {}
  /** Arguments passed to the `switch-to` command */
  export type SwitchTo = {
  /** Space */
  "space": string
}
  /** Arguments passed to the `move-tab-to` command */
  export type MoveTabTo = {
  /** Space */
  "space": string
}
  /** Arguments passed to the `new-space` command */
  export type NewSpace = {
  /** Name */
  "name": string,
  /** Emoji */
  "emoji": string
}
  /** Arguments passed to the `rename-space` command */
  export type RenameSpace = {
  /** New name */
  "name": string,
  /** Emoji */
  "emoji": string
}
  /** Arguments passed to the `next-space` command */
  export type NextSpace = {}
  /** Arguments passed to the `previous-space` command */
  export type PreviousSpace = {}
  /** Arguments passed to the `bookmark-space` command */
  export type BookmarkSpace = {}
  /** Arguments passed to the `new-tab` command */
  export type NewTab = {}
  /** Arguments passed to the `new-window` command */
  export type NewWindow = {}
  /** Arguments passed to the `reopen-closed-tab` command */
  export type ReopenClosedTab = {}
  /** Arguments passed to the `close-tab` command */
  export type CloseTab = {}
  /** Arguments passed to the `duplicate-tab` command */
  export type DuplicateTab = {}
  /** Arguments passed to the `reload-tab` command */
  export type ReloadTab = {}
  /** Arguments passed to the `hard-reload-tab` command */
  export type HardReloadTab = {}
  /** Arguments passed to the `toggle-pin` command */
  export type TogglePin = {}
  /** Arguments passed to the `toggle-mute` command */
  export type ToggleMute = {}
  /** Arguments passed to the `toggle-bookmark` command */
  export type ToggleBookmark = {}
  /** Arguments passed to the `copy-link` command */
  export type CopyLink = {}
  /** Arguments passed to the `copy-markdown-link` command */
  export type CopyMarkdownLink = {}
  /** Arguments passed to the `close-duplicate-tabs` command */
  export type CloseDuplicateTabs = {}
  /** Arguments passed to the `sleep-other-tabs` command */
  export type SleepOtherTabs = {}
  /** Arguments passed to the `toggle-fullscreen` command */
  export type ToggleFullscreen = {}
  /** Arguments passed to the `zoom-in` command */
  export type ZoomIn = {}
  /** Arguments passed to the `zoom-out` command */
  export type ZoomOut = {}
  /** Arguments passed to the `reset-zoom` command */
  export type ResetZoom = {}
  /** Arguments passed to the `view-source` command */
  export type ViewSource = {}
  /** Arguments passed to the `print-page` command */
  export type PrintPage = {}
}

