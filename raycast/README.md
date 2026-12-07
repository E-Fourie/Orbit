# Orbit ⇄ Raycast

Use Raycast as the front end for Orbit. Tabs, spaces and browser commands come from Orbit itself, so
Raycast sees your spaces (including closed ones) instead of just Brave's raw tab list.

## Install

Needs [Raycast](https://raycast.com) and Node.js 22+ (`brew install node`). From the Orbit folder:

```bash
raycast/install.sh
```

The script:

1. installs a small native host into `~/.orbit` and registers it with Brave (no need to look up Orbit's ID);
2. waits for Orbit to connect, opening `brave://extensions` if Orbit needs loading or a reload;
3. builds the Raycast extension and imports it into Raycast. Press Ctrl-C once the Orbit commands
   appear in Raycast; they stay installed.

It is safe to re-run at any time (after moving the Orbit folder, switching Python, or pulling changes).

| | |
| --- | --- |
| `raycast/install.sh --check` | Is Orbit reachable right now? |
| `raycast/install.sh --host-only` | Reinstall just the native host. |
| `raycast/install.sh --uninstall` | Remove the native host. Remove the commands in Raycast → Settings → Extensions. |

## Commands

Everything shows up in Raycast's root search, so any of these can get a hotkey or alias
(Raycast → Settings → Extensions → Orbit).

**Spaces**

| Command | What it does |
| --- | --- |
| Switch to *space* | Type a name, number or emoji: `work`, `2`, `🔬`. Partial names work. |
| Move Tab to *space* | Moves the current tab there and follows it. |
| Switch Space / Move Tab to Space | Pick from a list. ⌘N on a row creates a **Quicklink** such as "Switch to 💼 Work", which becomes its own root item you can bind to a hotkey. |
| Next Space / Previous Space | Silent; bind them to hotkeys. |
| New Space *name* *emoji* | Creates a space and switches to it. |
| Rename Space *name* *emoji* | Renames the current space. |
| Bookmark Space | Bookmarks every tab in the current space into a folder. |

**Tabs and browser**

| Command | What it does |
| --- | --- |
| Search Tabs | Every tab in every space. Enter goes to it, ⌘P pin, ⌘M move to space, ⌃X close, ⌘C copy URL. |
| Open or Search | URL, web search, bookmarks and history (⌘Enter opens in the current tab). |
| Search Bookmarks / Search History | Search one or the other. |
| Browser Commands | Every command below in one searchable list, plus "Switch to …" and "Move Tab to …" for each space. |
| New Tab, New Window, Reopen Closed Tab | |
| Close, Duplicate, Reload, Hard Reload Tab | |
| Pin or Unpin, Mute or Unmute Tab | |
| Bookmark or Unbookmark Page, Copy Link, Copy Markdown Link | |
| Close Duplicate Tabs, Sleep Other Tabs, Toggle Fullscreen | |
| Zoom in, Zoom out, Reset Zoom, View Source, Print Page | |

Commands finish quietly. The only ones that show a brief message are copying, bookmarking, and errors,
because nothing in the browser shows they worked.

## How it works

```
Raycast extension  ──unix socket──▶  orbit_host.py  ──native messaging──▶  Orbit (bridge.js)  ──▶  Brave
   (extension/)      ~/.orbit/bridge.sock  (host/, launched by Brave)
```

- Brave starts the host when Orbit starts. If the host wasn't installed yet, Orbit picks it up the next
  time you switch tabs, so a reload is only needed the first time Orbit gets the bridge code.
- Only the newest Brave profile/instance to start owns the socket.
- Access is limited to your user (`~/.orbit` is 0700, the socket 0600), and Orbit only answers the message
  types listed in `BRIDGE_ALLOWED` in `bridge.js`. Extension management, settings, deleting spaces,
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
