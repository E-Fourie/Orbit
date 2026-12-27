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
  /** Preferences accessible in the `orbit` command */
  export type Orbit = ExtensionPreferences & {}
  /** Preferences accessible in the `switch-to` command */
  export type SwitchTo = ExtensionPreferences & {}
  /** Preferences accessible in the `move-tab-to` command */
  export type MoveTabTo = ExtensionPreferences & {}
  /** Preferences accessible in the `next-space` command */
  export type NextSpace = ExtensionPreferences & {}
  /** Preferences accessible in the `previous-space` command */
  export type PreviousSpace = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `orbit` command */
  export type Orbit = {}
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
  /** Arguments passed to the `next-space` command */
  export type NextSpace = {}
  /** Arguments passed to the `previous-space` command */
  export type PreviousSpace = {}
}

