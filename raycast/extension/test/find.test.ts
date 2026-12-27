import assert from "node:assert/strict";
import { test } from "node:test";
import { find, Row } from "../src/lib/find";
import type { State } from "../src/lib/orbit";

const tab = (id: number, title: string, url: string) => ({ id, title, url });
const space = (id: string, name: string, emoji: string, current: boolean, tabs: object[]) => ({ id, name, emoji, color: "blue", open: true, current, tabs, pins: [] });
const state = {
  spaces: [
    space("a", "Home", "🏠", true, [
      tab(1, "USB C Cable 100W Fast Charging Type C Cable For Samsung Xiaomi Huawei MacBook Laptop - AliExpress", "https://www.aliexpress.com/item/1.html"),
      tab(2, "Inbox (3) - Gmail", "https://mail.google.com/mail/u/0/"),
      tab(3, "Baseline heatmap fix", "https://github.com/x/y/pull/4"),
    ]),
    space("b", "Work", "💼", false, [tab(4, "Song – Spotify", "https://open.spotify.com/")]),
  ],
  cur: null,
  use: { 1: { at: 1, audible: false }, 2: { at: 9, audible: false }, 3: { at: 5, audible: false }, 4: { at: 2, audible: true } },
} as unknown as State;
const cmds = [{ kind: "command" as const, key: "close", title: "Close Tab", hint: "" }, { kind: "command" as const, key: "dup", title: "Duplicate Tab", hint: "" }];
const past = [{ url: "https://weather.test/", title: "Perth weather", bookmark: false }, { url: "https://github.com/x/y/pull/4", title: "Open already", bookmark: true }];
const first = (q: string): Row => find(q, state, cmds, past)[0]?.rows[0];

test("Enter goes where the palette would", () => {
  const want: Record<string, string> = {
    "weather perth": "web", "best pizza": "web", "usb c cable": "web", "how to fix a tap": "web", cable: "web", rate: "web",
    ali: "tab", aliexpress: "tab", gmail: "tab", github: "tab", heatmap: "tab", spotify: "tab",
    "close tab": "command", duplicate: "command", work: "space", "example.com": "web", "nas:8080": "web", "@cable": "tab", "?ali": "web", "/ho": "space", "+🎮 Games": "new-space",
  };
  for (const [q, kind] of Object.entries(want)) assert.equal(first(q)?.kind, kind, q);
});
test("the web search is always there, unless narrowed to something else", () => {
  for (const q of ["ali", "work", "zzz", "close tab"]) assert.ok(find(q, state, cmds, []).some((s) => s.rows.some((r) => r.kind === "web")), q);
  assert.equal(find("@zzz", state, cmds, []).length, 0);
});
test("nothing typed: what's playing, then tabs by last use, then spaces", () => {
  const s = find("", state, cmds, []);
  assert.deepEqual(s.map((x) => x.title), ["Playing sound", "Recent tabs", "Spaces"]);
  assert.deepEqual(s[1].rows.map((r) => (r as { tabId: number }).tabId), [2, 3, 1]);
});
test("pages already open aren't repeated from bookmarks and history", () => {
  const rows = find("weather", state, cmds, past).flatMap((s) => s.rows);
  assert.ok(rows.some((r) => r.kind === "history") && !rows.some((r) => r.kind === "bookmark"));
});
test("with Brave closed you can still search", () => assert.deepEqual(find("pizza", undefined, [], []).map((s) => s.title), ["Web"]));
test("a new space takes its emoji first", () => {
  const r = first("+ 🎮 Games");
  assert.ok(r.kind === "new-space" && r.name === "Games" && r.emoji === "🎮");
});
