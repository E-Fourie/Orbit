import { execFile } from "node:child_process";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { closeMainWindow, Color, getPreferenceValues, showToast, Toast } from "@raycast/api";

const SOCKET = path.join(os.homedir(), ".orbit", "bridge.sock");

export const NOT_CONNECTED =
  "Orbit isn't connected. Open Brave; if it's already open, reload Orbit at brave://extensions.";
const STALE_SOCKET = "Orbit's connection is stale (Brave probably quit). Open Brave and try again.";

export interface TabInfo {
  id?: number; // missing for saved tabs of a closed space
  title?: string;
  url?: string;
  favIconUrl?: string;
  active?: boolean;
}

export interface Space {
  id: string;
  name: string;
  emoji: string;
  color: string;
  open: boolean; // false = closed, restored from saved tabs when you switch to it
  current: boolean;
  tabs: TabInfo[];
  pins: TabInfo[];
}

export interface CurrentTab {
  id: number;
  pinned: boolean;
  url?: string;
  title?: string;
  bookmarked: boolean;
  muted: boolean;
  audible: boolean;
}

export interface State {
  spaces: Space[];
  cur: CurrentTab | null;
}

export interface Suggestion {
  url: string;
  title: string;
  bookmark: boolean;
}

let seq = 0;

/** One request/response round trip to Orbit through the local bridge socket. */
export function call<T = unknown>(type: string, payload: Record<string, unknown> = {}, timeoutMs = 10000): Promise<T> {
  return new Promise((resolve, reject) => {
    const rid = ++seq;
    const sock = net.createConnection(SOCKET);
    sock.setEncoding("utf8");
    let buf = "";
    let done = false;

    const finish = (fn: () => void) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      sock.destroy();
      fn();
    };
    const timer = setTimeout(() => finish(() => reject(new Error("Orbit didn't answer in time."))), timeoutMs);

    sock.on("connect", () => sock.write(JSON.stringify({ rid, type, ...payload }) + "\n"));
    sock.on("data", (chunk: string) => {
      buf += chunk;
      const nl = buf.indexOf("\n");
      if (nl < 0) return;
      try {
        const msg = JSON.parse(buf.slice(0, nl)) as { ok: boolean; data?: T; error?: string };
        finish(() => (msg.ok ? resolve(msg.data as T) : reject(new Error(msg.error || "Orbit reported an error."))));
      } catch (e) {
        finish(() => reject(e as Error));
      }
    });
    sock.on("error", (e: NodeJS.ErrnoException) =>
      finish(() =>
        reject(new Error(e.code === "ENOENT" ? NOT_CONNECTED : e.code === "ECONNREFUSED" ? STALE_SOCKET : e.message)),
      ),
    );
    sock.on("close", () => finish(() => reject(new Error(NOT_CONNECTED))));
  });
}

export const getState = () => call<State>("bridgeState");

export function browserApp(): string {
  return getPreferenceValues<Preferences>().browserApp?.trim() || "Brave Browser";
}

/** Bring the browser to the front (macOS), optionally opening a URL in it. */
export function frontBrowser(url?: string): Promise<void> {
  return new Promise((resolve) => {
    execFile("/usr/bin/open", ["-a", browserApp(), ...(url ? [url] : [])], () => resolve());
  });
}

/** Tab-group colour names (as Orbit stores them) mapped to Raycast colours. */
export function spaceColor(c: string): Color.ColorLike {
  const map: Record<string, Color.ColorLike> = {
    grey: Color.SecondaryText,
    blue: Color.Blue,
    red: Color.Red,
    yellow: Color.Yellow,
    green: Color.Green,
    pink: Color.Magenta,
    purple: Color.Purple,
    cyan: "#3BB5C7",
    orange: Color.Orange,
  };
  return map[c] ?? Color.SecondaryText;
}

/**
 * Run an Orbit request, close Raycast, and optionally bring the browser forward. No success message:
 * the browser itself shows what happened. Failures show a toast and keep Raycast open.
 */
export async function run(
  type: string,
  payload: Record<string, unknown> = {},
  opts: { front?: boolean; keepOpen?: boolean } = {},
): Promise<boolean> {
  try {
    await call(type, payload);
  } catch (e) {
    await showToast({ style: Toast.Style.Failure, title: "Orbit", message: (e as Error).message });
    return false;
  }
  if (!opts.keepOpen) await closeMainWindow({ clearRootSearch: true });
  if (opts.front) await frontBrowser();
  return true;
}

const plain = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .toLowerCase();

/**
 * Find a space from what the user typed: its id, its position (1 = first), its emoji, or its name
 * (exact, then prefix, then substring; case, accents and punctuation ignored).
 */
export function findSpace(spaces: Space[], query: string): Space {
  const q = query.trim();
  if (!q) throw new Error("Type a space name.");
  const p = plain(q);
  const n = /^\d+$/.test(q) ? spaces[Number(q) - 1] : undefined;
  const hit =
    spaces.find((s) => s.id === q) ||
    n ||
    spaces.find((s) => s.emoji === q || spaceName(s) === q) ||
    (p ? spaces.find((s) => plain(s.name) === p) : undefined) ||
    (p ? spaces.find((s) => plain(s.name).startsWith(p)) : undefined) ||
    (p ? spaces.find((s) => plain(s.name).includes(p)) : undefined);
  if (!hit) throw new Error(`No space matches "${q}".`);
  return hit;
}

export const spaceName = (s: Pick<Space, "emoji" | "name">) => `${s.emoji} ${s.name}`;

export function host(url?: string): string {
  try {
    return new URL(url || "").host;
  } catch {
    return url || "";
  }
}

/** Port of the palette's own URL detection, so typing "nas:8080" or "example.com" behaves the same here. */
export function looksLikeUrl(q: string): string | null {
  if (/\s/.test(q)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(q)) return q;
  if (/^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d+)?(\/\S*)?$/i.test(q)) return "http://" + q;
  const v6 = q.match(/^\[([0-9a-f:.]+)\](:\d+)?(\/\S*)?$/i);
  if (v6 && v6[1].includes(":")) return "http://" + q;
  if (/^([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}$/i.test(q)) return `http://[${q}]`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*:\d{1,5}(\/\S*)?$/i.test(q)) return "http://" + q;
  if (/^[^\s/]+\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(q)) return "https://" + q;
  return null;
}
