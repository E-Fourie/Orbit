import { Icon, List } from "@raycast/api";
import { usePromise } from "@raycast/utils";
import { useState } from "react";
import { NotConnected } from "./not-connected";
import { Suggestion, call } from "./orbit";
import { SuggestionItem } from "./suggestions";

/** Bookmarks-only or history-only search, using Orbit's own suggestion ranking. */
export function SuggestList({ only }: { only: "bookmark" | "history" }) {
  const [text, setText] = useState("");
  const q = text.trim();
  const { data, isLoading, error, revalidate } = usePromise(
    async (query: string, kind: string) => (query ? call<Suggestion[]>("suggest", { q: query, only: kind }) : []),
    [q, only],
    { onError: () => {} },
  );
  const what = only === "bookmark" ? "bookmarks" : "history";
  return (
    <List
      isLoading={isLoading}
      filtering={false}
      throttle
      onSearchTextChange={setText}
      searchBarPlaceholder={`Search ${what}…`}
    >
      {error ? (
        <NotConnected message={error.message} retry={revalidate} />
      ) : !q ? (
        <List.EmptyView
          icon={only === "bookmark" ? Icon.Star : Icon.Clock}
          title={`Search ${what}`}
          description="Start typing a title or address."
        />
      ) : (
        (data ?? []).map((s) => <SuggestionItem key={s.url} s={s} />)
      )}
    </List>
  );
}
