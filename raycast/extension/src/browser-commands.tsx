import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { ACTIONS, OrbitAction, moveTabTo, perform, switchTo } from "./lib/actions";
import { NotConnected } from "./lib/not-connected";
import { State, getState, host, spaceName } from "./lib/orbit";

interface Cmd {
  key: string;
  title: string;
  subtitle?: string;
  icon: Icon;
  section: string;
  action: OrbitAction;
}

function build(state: State): Cmd[] {
  const cur = state.cur;
  const currentSpace = state.spaces.find((s) => s.current);
  const out: Cmd[] = [];
  const add = (section: string, key: string, title: string, icon: Icon, action: OrbitAction, subtitle?: string) =>
    out.push({ section, key, title, icon, action, subtitle });

  if (cur) {
    const where = host(cur.url);
    const s = "Current Tab";
    add(s, "reload", "Reload", Icon.ArrowClockwise, ACTIONS.reloadTab, where);
    add(s, "hardReload", "Hard Reload", Icon.ArrowClockwise, ACTIONS.hardReloadTab, where);
    add(s, "duplicate", "Duplicate", Icon.CopyClipboard, ACTIONS.duplicateTab, where);
    add(s, "pin", cur.pinned ? "Unpin Tab" : "Pin Tab", Icon.Pin, ACTIONS.togglePin, "Pins belong to the current space");
    add(
      s,
      "mute",
      cur.muted ? "Unmute Tab" : "Mute Tab",
      cur.muted ? Icon.SpeakerOn : Icon.SpeakerOff,
      ACTIONS.toggleMute,
      cur.audible ? "Playing audio" : where,
    );
    add(s, "close", "Close Tab", Icon.XMarkCircle, ACTIONS.closeTab, where);
    add(s, "zoomIn", "Zoom In", Icon.Plus, ACTIONS.zoomIn);
    add(s, "zoomOut", "Zoom Out", Icon.Minus, ACTIONS.zoomOut);
    add(s, "zoomReset", "Reset Zoom", Icon.MagnifyingGlass, ACTIONS.zoomReset);
    add(s, "source", "View Source", Icon.Code, ACTIONS.viewSource);
    add(s, "print", "Print", Icon.Print, ACTIONS.print);

    const p = "Page";
    add(p, "bookmark", cur.bookmarked ? "Remove Bookmark" : "Bookmark This Page", Icon.Star, ACTIONS.toggleBookmark, where);
    if (cur.url) {
      add(p, "copyLink", "Copy Link", Icon.Link, ACTIONS.copyLink, where);
      add(p, "copyMd", "Copy Link as Markdown", Icon.Link, ACTIONS.copyMarkdownLink, where);
    }
  }

  add("Spaces", "next", "Next Space", Icon.ArrowRight, ACTIONS.nextSpace);
  add("Spaces", "prev", "Previous Space", Icon.ArrowLeft, ACTIONS.previousSpace);
  if (currentSpace)
    add(
      "Spaces",
      "bookmarkSpace",
      "Bookmark All Tabs in This Space",
      Icon.Star,
      ACTIONS.bookmarkSpace,
      `Creates a folder named ${spaceName(currentSpace)}`,
    );
  for (const s of state.spaces.filter((x) => !x.current))
    add("Switch to Space", `switch:${s.id}`, `Switch to ${spaceName(s)}`, Icon.ArrowRight, switchTo(s.id));
  if (cur)
    for (const s of state.spaces.filter((x) => !x.current))
      add("Move Current Tab", `move:${s.id}`, `Move Tab to ${spaceName(s)}`, Icon.ArrowNe, moveTabTo(s.id));

  const b = "Browser";
  add(b, "newTab", "New Tab", Icon.Plus, ACTIONS.newTab);
  add(b, "reopen", "Reopen Closed Tab", Icon.Undo, ACTIONS.reopenClosedTab);
  add(b, "newWindow", "New Window", Icon.Window, ACTIONS.newWindow);
  add(b, "sleep", "Sleep Other Tabs", Icon.Moon, ACTIONS.sleepOtherTabs);
  add(b, "dupes", "Close Duplicate Tabs", Icon.XMarkCircle, ACTIONS.closeDuplicateTabs);
  add(b, "fullscreen", "Toggle Fullscreen", Icon.Maximize, ACTIONS.toggleFullscreen);
  return out;
}

export default function BrowserCommands() {
  const { data, isLoading, error, revalidate } = usePromise(getState, [], { onError: () => {} });
  const cmds = data ? build(data) : [];
  const sections = [...new Set(cmds.map((c) => c.section))];

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Run a browser command…">
      {error ? (
        <NotConnected message={error.message} retry={revalidate} />
      ) : (
        sections.map((section) => (
          <List.Section key={section} title={section}>
            {cmds
              .filter((c) => c.section === section)
              .map((c) => (
                <List.Item
                  key={c.key}
                  title={c.title}
                  subtitle={c.subtitle}
                  icon={c.icon}
                  actions={
                    <ActionPanel>
                      <Action title="Run" onAction={() => perform(c.action)} />
                    </ActionPanel>
                  }
                />
              ))}
          </List.Section>
        ))
      )}
    </List>
  );
}
