import { Action, ActionPanel, Color, Icon, Keyboard, List } from "@raycast/api";
import { getFavicon, usePromise } from "@raycast/utils";
import { NotConnected } from "./lib/not-connected";
import { Space, TabInfo, getState, host, run, spaceName } from "./lib/orbit";

const isOrbitPage = (u?: string) => /^chrome-extension:\/\//.test(u || "");

export default function SearchTabs() {
  const { data, isLoading, error, revalidate } = usePromise(getState, [], { onError: () => {} });

  const row = (space: Space, t: TabInfo, i: number, pinned: boolean) => {
    const saved = t.id == null;
    const accessories: List.Item.Accessory[] = [];
    if (pinned) accessories.push({ icon: Icon.Pin, tooltip: "Pinned" });
    if (t.active && space.current) accessories.push({ tag: { value: "Active", color: Color.Green } });
    if (!space.open) accessories.push({ icon: Icon.Moon, tooltip: "Space is closed. Switching restores it." });
    return (
      <List.Item
        key={`${space.id}:${pinned ? "p" : "t"}:${t.id ?? i}`}
        title={t.title || t.url || "New tab"}
        subtitle={host(t.url)}
        icon={t.url ? getFavicon(t.url, { fallback: Icon.Globe }) : Icon.Globe}
        keywords={[space.name, t.url || ""]}
        accessories={accessories}
        actions={
          <ActionPanel>
            <Action
              title={saved ? `Switch to ${spaceName(space)}` : "Go to Tab"}
              icon={Icon.ArrowRight}
              onAction={() =>
                saved
                  ? run("switch", { id: space.id }, { front: true })
                  : run("focusTab", { tabId: t.id }, { front: true })
              }
            />
            {t.url && <Action.CopyToClipboard title="Copy URL" content={t.url} shortcut={Keyboard.Shortcut.Common.Copy} />}
            {!saved && (
              <>
                <Action
                  title={pinned ? "Unpin Tab" : "Pin Tab"}
                  icon={Icon.Pin}
                  shortcut={{ modifiers: ["cmd"], key: "p" }}
                  onAction={async () => {
                    if (await run("togglePin", { tabId: t.id }, { keepOpen: true })) revalidate();
                  }}
                />
                <ActionPanel.Submenu title="Move to Space" icon={Icon.ArrowNe} shortcut={{ modifiers: ["cmd"], key: "m" }}>
                  {data?.spaces
                    .filter((s) => s.id !== space.id)
                    .map((s) => (
                      <Action
                        key={s.id}
                        title={spaceName(s)}
                        onAction={() => run("moveTab", { tabId: t.id, id: s.id }, { front: true })}
                      />
                    ))}
                </ActionPanel.Submenu>
                <Action
                  title="Close Tab"
                  icon={Icon.XMarkCircle}
                  style={Action.Style.Destructive}
                  shortcut={Keyboard.Shortcut.Common.Remove}
                  onAction={async () => {
                    if (await run("closeTab", { tabId: t.id }, { keepOpen: true })) revalidate();
                  }}
                />
              </>
            )}
          </ActionPanel>
        }
      />
    );
  };

  return (
    <List isLoading={isLoading} searchBarPlaceholder="Search tabs in all spaces…">
      {error ? (
        <NotConnected message={error.message} retry={revalidate} />
      ) : (
        data?.spaces.map((space) => {
          const pins = space.pins.filter((t) => !isOrbitPage(t.url));
          const tabs = space.tabs.filter((t) => !isOrbitPage(t.url));
          if (!pins.length && !tabs.length) return null;
          return (
            <List.Section
              key={space.id}
              title={spaceName(space)}
              subtitle={space.current ? "Current" : space.open ? undefined : "Closed"}
            >
              {pins.map((t, i) => row(space, t, i, true))}
              {tabs.map((t, i) => row(space, t, i, false))}
            </List.Section>
          );
        })
      )}
    </List>
  );
}
