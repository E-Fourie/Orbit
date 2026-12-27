import { useState } from "react";
import { Action, ActionPanel, Icon, Keyboard, LaunchProps, List } from "@raycast/api";
import { createDeeplink, getFavicon, useCachedPromise, usePromise } from "@raycast/utils";
import { moveTabTo, newSpace, perform, switchTo } from "./lib/actions";
import { commands } from "./lib/commands";
import { find, host, looksLikeUrl, Row } from "./lib/find";
import { call, frontBrowser, getState, run, spaceColor, Suggestion } from "./lib/orbit";

const TIPS = "Narrow it: @ tabs, / spaces, : commands, # bookmarks, ! history, ? web. + name makes a space.";
const favicon = (url: string) => (/^https?:/.test(url) ? getFavicon(url, { fallback: Icon.Globe }) : Icon.Globe);

export default function Orbit(props: LaunchProps) {
  const [text, setText] = useState(props.fallbackText ?? "");
  // Last time's tabs show at once, then the current ones replace them.
  const { data: state, isLoading, error, revalidate } = useCachedPromise(getState, [], { keepPreviousData: true, onError: () => {} });
  const live = error ? undefined : state;
  const only = text[0] === "#" ? "bookmark" : text[0] === "!" ? "history" : undefined;
  const q = (/^[@/:?+]/.test(text) ? "" : only ? text.slice(1) : text).trim();
  const { data: suggestions } = usePromise(async (q: string, only?: string) => (q ? call<Suggestion[]>("suggest", { q, only }) : []), [q, only], { onError: () => {} });

  const cmds = live ? commands(live) : [];
  const sections = find(text, live, cmds, suggestions ?? []);

  /** Without Orbit (Brave closed, say), the page still opens in Brave. */
  const goWeb = (typed: string) => {
    const url = looksLikeUrl(typed);
    if (!live) return perform({ go: () => frontBrowser(url ?? `https://www.google.com/search?q=${encodeURIComponent(typed)}`) });
    return url ? openUrl(url) : run("search", { text: typed }, { front: true });
  };
  const openUrl = (url: string, current = false) => run("openUrl", { url, current }, { front: true });
  const typed = text.replace(/^[@/:#!?]/, "").trim();
  const searchInstead = typed ? <Action title="Search the Web Instead" icon={Icon.MagnifyingGlass} onAction={() => goWeb(typed)} /> : null;

  const item = (r: Row) => {
    switch (r.kind) {
      case "web":
        return (
          <List.Item
            key="web"
            title={r.title}
            icon={r.url ? Icon.Globe : Icon.MagnifyingGlass}
            actions={
              <ActionPanel>
                <Action title={r.url ? "Open" : "Search"} icon={Icon.ArrowRight} onAction={() => goWeb(r.text)} />
              </ActionPanel>
            }
          />
        );
      case "tab": {
        const saved = r.tabId == null;
        return (
          <List.Item
            key={`${r.spaceId}:${r.pinned}:${r.tabId ?? r.url}`}
            title={r.title}
            subtitle={host(r.url)}
            icon={favicon(r.url)}
            accessories={[
              ...(r.audible ? [{ icon: Icon.SpeakerOn, tooltip: "Playing sound" }] : []),
              ...(r.pinned ? [{ icon: Icon.Pin, tooltip: "Pinned" }] : []),
              ...(saved ? [{ icon: Icon.Moon, tooltip: "In a closed space. Enter opens the space." }] : []),
              { text: r.space },
            ]}
            actions={
              <ActionPanel>
                <Action
                  title={saved ? `Open ${r.space}` : "Go to Tab"}
                  icon={Icon.ArrowRight}
                  onAction={() => (saved ? run("switch", { id: r.spaceId }, { front: true }) : run("focusTab", { tabId: r.tabId }, { front: true }))}
                />
                {searchInstead}
                <Action.CopyToClipboard title="Copy Link" content={r.url} shortcut={Keyboard.Shortcut.Common.Copy} />
                {!saved && live && (
                  <>
                    <ActionPanel.Submenu title="Move to Space" icon={Icon.ArrowNe} shortcut={{ modifiers: ["cmd"], key: "m" }}>
                      {live.spaces
                        .filter((s) => s.id !== r.spaceId)
                        .map((s) => (
                          <Action key={s.id} title={`${s.emoji} ${s.name}`} onAction={() => run("moveTab", { tabId: r.tabId, id: s.id }, { front: true })} />
                        ))}
                    </ActionPanel.Submenu>
                    <Action
                      title="Close Tab"
                      icon={Icon.XMarkCircle}
                      style={Action.Style.Destructive}
                      shortcut={Keyboard.Shortcut.Common.Remove}
                      onAction={async () => {
                        if (await run("closeTab", { tabId: r.tabId }, { keepOpen: true })) revalidate();
                      }}
                    />
                  </>
                )}
              </ActionPanel>
            }
          />
        );
      }
      case "space": {
        const here = live?.spaces.find((s) => s.id === r.id)?.current;
        return (
          <List.Item
            key={r.id}
            title={r.title}
            subtitle={`${r.count} ${r.count === 1 ? "tab" : "tabs"}`}
            icon={{ source: Icon.CircleFilled, tintColor: spaceColor(r.color) }}
            accessories={here ? [{ text: "Current" }] : []}
            actions={
              <ActionPanel>
                <Action title={`Switch to ${r.name}`} icon={Icon.ArrowRight} onAction={() => perform(switchTo(r.id))} />
                {searchInstead}
                {!here && <Action title="Move Current Tab Here" icon={Icon.ArrowNe} shortcut={{ modifiers: ["cmd"], key: "m" }} onAction={() => perform(moveTabTo(r.id))} />}
                <Action.CreateQuicklink
                  title="Give It a Hotkey…"
                  shortcut={{ modifiers: ["cmd", "shift"], key: "h" }}
                  quicklink={{ name: r.title, link: createDeeplink({ command: "switch-to", arguments: { space: r.name } }) }}
                />
              </ActionPanel>
            }
          />
        );
      }
      case "command": {
        const c = cmds.find((x) => x.key === r.key)!;
        return (
          <List.Item
            key={r.key}
            title={r.title}
            subtitle={r.hint}
            icon={c.icon}
            actions={
              <ActionPanel>
                <Action title={r.title} icon={c.icon} onAction={() => perform(c.action)} />
                {searchInstead}
              </ActionPanel>
            }
          />
        );
      }
      case "new-space":
        return (
          <List.Item
            key="new-space"
            title={r.title}
            icon={Icon.Plus}
            actions={
              <ActionPanel>
                <Action title="Create Space" icon={Icon.Plus} onAction={() => perform(newSpace(r.name, r.emoji))} />
              </ActionPanel>
            }
          />
        );
      default:
        return (
          <List.Item
            key={r.kind + r.url}
            title={r.title}
            subtitle={host(r.url)}
            icon={favicon(r.url)}
            actions={
              <ActionPanel>
                <Action title="Open" icon={Icon.ArrowRight} onAction={() => openUrl(r.url)} />
                {searchInstead}
                <Action title="Open in Current Tab" icon={Icon.Window} shortcut={{ modifiers: ["cmd"], key: "o" }} onAction={() => openUrl(r.url, true)} />
                <Action.CopyToClipboard title="Copy Link" content={r.url} shortcut={Keyboard.Shortcut.Common.Copy} />
              </ActionPanel>
            }
          />
        );
    }
  };

  return (
    <List isLoading={isLoading} filtering={false} searchText={text} onSearchTextChange={setText} searchBarPlaceholder="Find a tab, space or page, or search the web…">
      {sections.map((s) => (
        <List.Section key={s.title} title={s.title}>
          {s.rows.map(item)}
        </List.Section>
      ))}
      {error && (
        <List.Section title="Only web search works right now">
          <List.Item
            title="Orbit isn't connected"
            subtitle={error.message}
            icon={Icon.Plug}
            actions={
              <ActionPanel>
                <Action title="Try Again" icon={Icon.ArrowClockwise} onAction={revalidate} />
                <Action title="Open Brave Extensions" icon={Icon.Globe} onAction={() => frontBrowser("brave://extensions")} />
              </ActionPanel>
            }
          />
        </List.Section>
      )}
      <List.EmptyView icon={Icon.MagnifyingGlass} title={text ? "Nothing found" : "Search Brave"} description={TIPS} />
    </List>
  );
}
