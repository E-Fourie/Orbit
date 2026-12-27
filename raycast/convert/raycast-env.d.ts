/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** Image quality - For JPG, WebP, HEIC and AVIF. */
  "quality": "97" | "90" | "75"
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `convert` command */
  export type Convert = ExtensionPreferences & {}
  /** Preferences accessible in the `to-pdf` command */
  export type ToPdf = ExtensionPreferences & {}
  /** Preferences accessible in the `to-jpg` command */
  export type ToJpg = ExtensionPreferences & {}
  /** Preferences accessible in the `to-png` command */
  export type ToPng = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `convert` command */
  export type Convert = {}
  /** Arguments passed to the `to-pdf` command */
  export type ToPdf = {}
  /** Arguments passed to the `to-jpg` command */
  export type ToJpg = {}
  /** Arguments passed to the `to-png` command */
  export type ToPng = {}
}

