import { Icon } from "@raycast/api";
import { ACTIONS, OrbitAction, moveTabTo } from "./actions";
import { host } from "./find";
import { State, spaceName } from "./orbit";

export interface Cmd {
  kind: "command";
  key: string;
  title: string;
  hint: string;
  icon: Icon;
  action: OrbitAction;
}

/** Browser commands worth running from another app. The tab they act on is the one showing in Brave. */
export function commands({ cur, spaces }: State): Cmd[] {
  const out: Cmd[] = [];
  const add = (key: string, title: string, icon: Icon, action: OrbitAction, hint = "") => out.push({ kind: "command", key, title, hint, icon, action });
  add("newTab", "New Tab", Icon.Plus, ACTIONS.newTab);
  if (cur) {
    const where = host(cur.url);
    add("mute", cur.muted ? "Unmute Tab" : "Mute Tab", cur.muted ? Icon.SpeakerOn : Icon.SpeakerOff, ACTIONS.toggleMute, cur.audible ? "Playing sound" : where);
    if (cur.url) {
      add("copyLink", "Copy Link", Icon.Link, ACTIONS.copyLink, where);
      add("copyMd", "Copy Link as Markdown", Icon.Link, ACTIONS.copyMarkdownLink, where);
      add("bookmark", cur.bookmarked ? "Remove Bookmark" : "Bookmark This Page", Icon.Star, ACTIONS.toggleBookmark, where);
    }
    add("close", "Close Tab", Icon.XMarkCircle, ACTIONS.closeTab, where);
    add("reload", "Reload Tab", Icon.ArrowClockwise, ACTIONS.reloadTab, where);
    add("hardReload", "Hard Reload Tab", Icon.ArrowClockwise, ACTIONS.hardReloadTab, where);
    add("duplicate", "Duplicate Tab", Icon.CopyClipboard, ACTIONS.duplicateTab, where);
    add("pin", cur.pinned ? "Unpin Tab" : "Pin Tab", Icon.Pin, ACTIONS.togglePin, where);
    for (const s of spaces.filter((x) => !x.current)) add(`move:${s.id}`, `Move Tab to ${spaceName(s)}`, Icon.ArrowNe, moveTabTo(s.id), where);
  }
  add("next", "Next Space", Icon.ArrowRight, ACTIONS.nextSpace);
  add("prev", "Previous Space", Icon.ArrowLeft, ACTIONS.previousSpace);
  if (spaces.some((s) => s.current)) add("bookmarkSpace", "Bookmark All Tabs in This Space", Icon.Star, ACTIONS.bookmarkSpace);
  add("reopen", "Reopen Closed Tab", Icon.Undo, ACTIONS.reopenClosedTab);
  add("newWindow", "New Window", Icon.Window, ACTIONS.newWindow);
  add("sleep", "Sleep Other Tabs", Icon.Moon, ACTIONS.sleepOtherTabs);
  add("dupes", "Close Duplicate Tabs", Icon.XMarkCircle, ACTIONS.closeDuplicateTabs);
  add("fullscreen", "Toggle Fullscreen", Icon.Maximize, ACTIONS.toggleFullscreen);
  return out;
}
