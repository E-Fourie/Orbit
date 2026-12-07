import { Action, ActionPanel, Icon, List } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useState } from "react";
import { NotConnected } from "./lib/not-connected";
import { Suggestion, call, looksLikeUrl, run } from "./lib/orbit";
import { SuggestionItem, openUrl } from "./lib/suggestions";

export default function OpenOrSearch() {
  const [text, setText] = useState("");
  const q = text.trim();
  const url = looksLikeUrl(q);

  const { data, isLoading, error, revalidate } = usePromise(
    async (query: string) => (query.length >= 2 ? call<Suggestion[]>("suggest", { q: query }) : []),
    [q],
    { onError: () => {} },
  );

  const open = openUrl;
  const web = (current = false) => (url ? open(url, current) : run("search", { text: q, current }, { front: true }));

  const bookmarks = (data || []).filter((s) => s.bookmark);
  const history = (data || []).filter((s) => !s.bookmark);

  const suggestion = (s: Suggestion) => <SuggestionItem key={s.url} s={s} />;

  return (
    <List isLoading={isLoading} filtering={false} throttle onSearchTextChange={setText} searchBarPlaceholder="Type a URL or search the web…">
      {error ? (
        <NotConnected message={error.message} retry={revalidate} />
      ) : !q ? (
        <List.EmptyView icon={Icon.Globe} title="Open or Search" description="Type a URL, a search, or part of a bookmark or page you visited." />
      ) : (
        <>
          <List.Section title={url ? "Open" : "Search"}>
            <List.Item
              title={url ? url : `Search the web for “${q}”`}
              icon={url ? Icon.Globe : Icon.MagnifyingGlass}
              actions={
                <ActionPanel>
                  <Action title="Open in New Tab" icon={Icon.ArrowRight} onAction={() => web()} />
                  <Action
                    title="Open in Current Tab"
                    icon={Icon.Window}
                    shortcut={{ modifiers: ["cmd"], key: "return" }}
                    onAction={() => web(true)}
                  />
                </ActionPanel>
              }
            />
          </List.Section>
          {bookmarks.length > 0 && <List.Section title="Bookmarks">{bookmarks.map(suggestion)}</List.Section>}
          {history.length > 0 && <List.Section title="History">{history.map(suggestion)}</List.Section>}
        </>
      )}
    </List>
  );
}

