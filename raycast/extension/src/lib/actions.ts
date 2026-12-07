import { Clipboard, closeMainWindow, showHUD } from "@raycast/api";
import { CurrentTab, State, call, findSpace, frontBrowser, getState } from "./orbit";

/**
 * One Orbit action. `go` returns a short message only when there's nothing visible to show for it
 * (copying, bookmarking); everything else finishes silently.
 */
export interface OrbitAction {
  go: () => Promise<string | void>;
  /** bring the browser to the front afterwards */
  front?: boolean;
}

async function currentTab(): Promise<CurrentTab> {
  const { cur } = await getState();
  if (!cur) throw new Error("No active tab.");
  return cur;
}

async function currentSpace(state?: State) {
  const s = (state ?? (await getState())).spaces.find((x) => x.current);
  if (!s) throw new Error("The current tab isn't in a space.");
  return s;
}

const tab =
  (action: string): OrbitAction["go"] =>
  async () => {
    await call("tabAction", { action });
  };

export const markdownLink = (title: string, url: string) => `[${title.replace(/([[\]])/g, "\\$1")}](${url})`;

export const ACTIONS = {
  // tabs
  reloadTab: { go: tab("reload") },
  hardReloadTab: { go: tab("hardReload") },
  duplicateTab: { go: tab("duplicate"), front: true },
  togglePin: {
    go: async () => {
      await call("togglePin", { tabId: (await currentTab()).id });
    },
  },
  toggleMute: { go: tab("mute") },
  closeTab: {
    go: async () => {
      await call("closeTab", { tabId: (await currentTab()).id });
    },
  },
  toggleBookmark: {
    go: async () => {
      const c = await currentTab();
      await call(c.bookmarked ? "unbookmarkCurrent" : "bookmarkCurrent");
      return c.bookmarked ? "Bookmark removed" : "Bookmarked";
    },
  },
  copyLink: {
    go: async () => {
      const c = await currentTab();
      if (!c.url) throw new Error("This tab has no link.");
      await Clipboard.copy(c.url);
      return "Copied link";
    },
  },
  copyMarkdownLink: {
    go: async () => {
      const c = await currentTab();
      if (!c.url) throw new Error("This tab has no link.");
      await Clipboard.copy(markdownLink(c.title || c.url, c.url));
      return "Copied Markdown link";
    },
  },
  zoomIn: { go: tab("zoomIn"), front: true },
  zoomOut: { go: tab("zoomOut"), front: true },
  zoomReset: { go: tab("zoomReset"), front: true },
  viewSource: { go: tab("source"), front: true },
  print: { go: tab("print"), front: true },
  // browser
  newTab: {
    go: async () => {
      await call("openUrl", { url: null });
    },
    front: true,
  },
  newWindow: {
    go: async () => {
      await call("newWindow");
    },
    front: true,
  },
  reopenClosedTab: {
    go: async () => {
      await call("reopenClosed");
    },
    front: true,
  },
  closeDuplicateTabs: { go: tab("closeDuplicates") },
  sleepOtherTabs: { go: tab("sleepOthers") },
  toggleFullscreen: { go: tab("fullscreen"), front: true },
  // spaces
  nextSpace: {
    go: async () => {
      await call("cycle", { dir: 1 });
    },
    front: true,
  },
  previousSpace: {
    go: async () => {
      await call("cycle", { dir: -1 });
    },
    front: true,
  },
  bookmarkSpace: {
    go: async () => {
      await call("bookmarkSpace", { id: (await currentSpace()).id });
      return "Bookmarked all tabs in this space";
    },
  },
} satisfies Record<string, OrbitAction>;

export const switchTo = (query: string): OrbitAction => ({
  go: async () => {
    await call("switch", { id: findSpace((await getState()).spaces, query).id });
  },
  front: true,
});

export const moveTabTo = (query: string): OrbitAction => ({
  go: async () => {
    const state = await getState();
    const target = findSpace(state.spaces, query);
    if (!state.cur) throw new Error("No active tab.");
    await call("moveCurrent", { id: target.id });
  },
  front: true,
});

export const newSpace = (name: string, emoji?: string): OrbitAction => ({
  go: async () => {
    await call("createSpace", { name: name.trim(), emoji: emoji?.trim() || "" });
  },
  front: true,
});

export const renameSpace = (name: string, emoji?: string): OrbitAction => ({
  go: async () => {
    const s = await currentSpace();
    await call("renameSpace", { id: s.id, name: name.trim(), emoji: emoji?.trim() || "" });
  },
});

/**
 * Run an action from a no-view command or a list: close Raycast straight away, do it, and stay quiet
 * unless it has something to say (or failed).
 */
export async function perform(action: OrbitAction): Promise<void> {
  await closeMainWindow({ clearRootSearch: true });
  try {
    const msg = await action.go();
    if (action.front) await frontBrowser();
    if (msg) await showHUD(msg);
  } catch (e) {
    await showHUD(`Orbit: ${(e as Error).message}`);
  }
}
