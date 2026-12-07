import { Action, ActionPanel, Color, Icon, Keyboard, List } from "@raycast/api";
import { createDeeplink, usePromise } from "@raycast/utils";
import { NotConnected } from "./not-connected";
import { OrbitAction, perform } from "./actions";
import { Space, getState, spaceColor, spaceName } from "./orbit";

/**
 * A list of spaces with one main action. "Create Quicklink" turns a row into its own Raycast root item
 * (e.g. "Switch to 💼 Work") that can have a hotkey and alias.
 */
export function SpaceList(props: {
  placeholder: string;
  verb: string;
  command: "switch-to" | "move-tab-to";
  icon: Icon;
  skipCurrent?: boolean;
  action: (s: Space) => OrbitAction;
}) {
  const { data, isLoading, error, revalidate } = usePromise(getState, [], { onError: () => {} });
  const spaces = (data?.spaces ?? []).filter((s) => !(props.skipCurrent && s.current));
  return (
    <List isLoading={isLoading} searchBarPlaceholder={props.placeholder}>
      {error ? (
        <NotConnected message={error.message} retry={revalidate} />
      ) : (
        spaces.map((s, i) => {
          const count = s.tabs.length + s.pins.length;
          return (
            <List.Item
              key={s.id}
              title={spaceName(s)}
              subtitle={`${count} ${count === 1 ? "tab" : "tabs"}`}
              keywords={[String(i + 1)]}
              icon={{ source: Icon.CircleFilled, tintColor: spaceColor(s.color) }}
              accessories={[
                ...(s.current ? [{ tag: { value: "Current", color: Color.Green } }] : []),
                ...(!s.open ? [{ icon: Icon.Moon, tooltip: "Closed. Switching restores its tabs." }] : []),
              ]}
              actions={
                <ActionPanel>
                  <Action title={props.verb} icon={props.icon} onAction={() => perform(props.action(s))} />
                  <Action.CreateQuicklink
                    title="Create Quicklink"
                    shortcut={Keyboard.Shortcut.Common.New}
                    quicklink={{
                      name: `${props.verb} ${spaceName(s)}`,
                      link: createDeeplink({ command: props.command, arguments: { space: s.name } }),
                    }}
                  />
                </ActionPanel>
              }
            />
          );
        })
      )}
    </List>
  );
}
