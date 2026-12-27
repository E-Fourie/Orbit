# Orbit ⇄ Raycast

Find anything in Brave from any app: tabs in every space, bookmarks, history, commands and the web.

## Install

Needs [Raycast](https://raycast.com) and Node.js 22+ (`brew install node`). From the Orbit folder:

```bash
raycast/install.sh
```

The script:

1. installs a small native host into `~/.orbit` and registers it with Brave (no need to look up Orbit's ID);
2. waits for Orbit to connect, opening `brave://extensions` if Orbit needs loading or a reload;
3. builds the Raycast extension and imports it into Raycast. Press Ctrl-C when it says it's ready; it stays installed;
4. sets Brave's shortcuts and icon, asking first because Brave closes for a moment ([what changes](../README.md#shortcuts-and-icon-on-a-mac)).

It is safe to re-run at any time (after moving the Orbit folder, switching Python, or pulling changes).

| | |
| --- | --- |
| `raycast/install.sh --check` | Is Orbit reachable right now? |
| `raycast/install.sh --host-only` | Reinstall just the native host. |
| `raycast/install.sh --uninstall` | Remove the native host. Remove the commands in Raycast → Settings → Extensions. |

## Orbit: one search

For when you're *not* in Brave (inside Brave, Orbit's own palette is quicker). Open **Orbit** in Raycast and type:

- a **tab or site** (`gmail`, `heatmap`) goes to that tab, in any space
- a **space** (`work`) switches to it
- a **command** (`mute`, `close tab`, `copy link`) acts on the tab showing in Brave
- an **address** opens it; **anything else** searches the web, with bookmarks and history underneath

Before you type it lists what's playing sound, your most recent tabs and your spaces. Enter follows the same rules as
Orbit's palette; ⌘Enter searches the web whatever is selected. Narrow it with `@` tabs, `/` spaces, `:` commands,
`#` bookmarks, `!` history or `?` web, and `+ 🎮 Games` makes a space. With Brave closed, a search still opens there.

Make it quick to reach (Raycast → Settings → Extensions → Orbit):

- give **Orbit** a hotkey
- turn it on under **Manage Fallback Commands**, and whatever you type in Raycast's own search can go straight to it
- on a space, ⇧⌘H makes a **Quicklink** you can bind a hotkey to

Four small ones exist only for hotkeys: **Switch to Space**, and **Move Tab to Space**, **Next Space** and
**Previous Space** (these three are off until you turn them on).

## How it works

```
Raycast extension  ──unix socket──▶  orbit_host.py  ──native messaging──▶  Orbit (bridge.js)  ──▶  Brave
   (extension/)      ~/.orbit/bridge.sock  (host/, launched by Brave)
```

- Brave starts the host when Orbit starts. If the host wasn't installed yet, Orbit picks it up the next
  time you switch tabs, so a reload is only needed the first time Orbit gets the bridge code.
- Only the newest Brave profile/instance to start owns the socket.
- Access is limited to your user (`~/.orbit` is 0700, the socket 0600), and Orbit only answers the message
  types listed in `BRIDGE_ALLOWED` in `bridge.js`. Extension management, settings, renaming or deleting spaces,
  diagnostics and relaunch are deliberately not exposed.
- For Brave Beta/Nightly the host is registered too; set the "Browser app name" preference in Raycast.

## Troubleshooting

- **"Can't reach Orbit"** in Raycast: run `raycast/install.sh --check`. If it fails, reload Orbit at
  `brave://extensions`.
- **`TypeError: … union is not a function`** from `npm run dev`: your `node` is older than 22. The install
  script finds a newer one automatically; to run the dev server yourself use `nvm use` in `extension/`.

## Developing the extension

```bash
cd raycast/extension
nvm use          # or any Node 22+
npm install
npm run dev      # live reload in Raycast
```

`npm run lint` will complain that `author` isn't a Raycast username; that only matters for publishing.
