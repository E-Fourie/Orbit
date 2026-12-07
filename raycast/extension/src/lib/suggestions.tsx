import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { getFavicon } from "@raycast/utils";
import { Suggestion, host, run } from "./orbit";

export const openUrl = (url: string, current = false) => run("openUrl", { url, current }, { front: true });

export function SuggestionItem({ s }: { s: Suggestion }) {
  return (
    <List.Item
      title={s.title || s.url}
      subtitle={host(s.url)}
      icon={getFavicon(s.url, { fallback: Icon.Globe })}
      keywords={[s.url]}
      actions={
        <ActionPanel>
          <Action title="Open in New Tab" icon={Icon.ArrowRight} onAction={() => openUrl(s.url)} />
          <Action
            title="Open in Current Tab"
            icon={Icon.Window}
            shortcut={{ modifiers: ["cmd"], key: "return" }}
            onAction={() => openUrl(s.url, true)}
          />
          <Action.CopyToClipboard title="Copy URL" content={s.url} />
        </ActionPanel>
      }
    />
  );
}
