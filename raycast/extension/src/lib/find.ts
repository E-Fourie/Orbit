// What the Orbit search shows for what you've typed. The matching is the palette's own (palette-core.js), so the same
// words find the same things in both. No Raycast in here, so it can be tested.
import type { State, Suggestion } from "./orbit";

export type Row =
  | { kind: "web"; title: string; url: string | null; text: string }
  | { kind: "tab"; title: string; url: string; space: string; spaceId: string; tabId?: number; pinned: boolean; audible: boolean; at: number; here: boolean }
  | { kind: "space"; title: string; name: string; id: string; count: number; color: string; open: boolean }
  | { kind: "command"; title: string; key: string; hint: string }
  | { kind: "bookmark" | "history"; title: string; url: string }
  | { kind: "new-space"; title: string; name: string; emoji: string };

/** Longer titles (shop listings, mostly) hold so many words that they match nearly anything. */
const LONG = 60;
const EMOJI = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u;
const PREFIX: Record<string, Row["kind"][]> = { "@": ["tab"], "/": ["space"], ":": ["command"], "#": ["bookmark"], "!": ["history"], "?": ["web"] };
const words = (q: string) => q.toLowerCase().split(/\s+/).filter(Boolean);

export function host(url?: string): string {
  try {
    return new URL(url || "").host;
  } catch {
    return url || "";
  }
}

export function looksLikeUrl(q: string): string | null {
  if (/\s/.test(q)) return null;
  if (/^[a-z][a-z0-9+.-]*:\/\/\S+$/i.test(q)) return q;
  if (/^(localhost|(\d{1,3}\.){3}\d{1,3})(:\d+)?(\/\S*)?$/i.test(q)) return "http://" + q;
  const v6 = q.match(/^\[([0-9a-f:.]+)\](:\d+)?(\/\S*)?$/i);
  if (v6 && v6[1].includes(":")) return "http://" + q;
  if (/^([0-9a-f]{0,4}:){2,7}[0-9a-f]{0,4}$/i.test(q)) return `http://[${q}]`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)*:\d{1,5}(\/\S*)?$/i.test(q)) return "http://" + q;
  if (/^[^\s/]+\.[a-z]{2,}(:\d+)?([/?#]\S*)?$/i.test(q)) return "https://" + q;
  return null;
}

const detail = (r: Row) => (r.kind === "tab" ? `${r.url} ${r.space}` : r.kind === "command" ? r.hint : "");

/** Every word must match; in the title beats elsewhere, the start of a word beats the middle. -1 is no match. */
function score(toks: string[], r: Row): number {
  const title = r.title.toLowerCase(), rest = `${detail(r)} ${r.kind}`.toLowerCase();
  let total = r.kind === "tab" ? (r.here ? 30 : 10) : r.kind === "space" ? 25 : 15;
  for (const t of toks) {
    const i = title.indexOf(t);
    if (i >= 0) total += 100 - Math.min(i, 50) + (i === 0 || /\W/.test(title[i - 1]) ? 30 : 0);
    else if (rest.includes(t)) total += 40;
    else return -1;
  }
  return total;
}

/** Clearly what was typed, so Enter goes there rather than searching the web. */
function strong(toks: string[], r: Row): boolean {
  const title = r.title.toLowerCase();
  if (r.kind === "tab") {
    const labels = host(r.url).replace(/:\d+$/, "").split(".");
    if ((labels.length > 1 ? labels.slice(0, -1) : labels).some((l) => l !== "www" && l.startsWith(toks.join("")))) return true;
    if (title.split(/\s[-–—|·]\s/).pop()!.startsWith(toks.join(" "))) return true;
  }
  if (title.length > LONG) return false;
  const all = title.split(/[^\p{L}\p{N}]+/u);
  return toks.every((t) => all.some((w) => w.startsWith(t)));
}

function everything(state: State): { tabs: Extract<Row, { kind: "tab" }>[]; spaces: Row[] } {
  const tabs = state.spaces.flatMap((s) =>
    [...s.pins.map((t) => ({ t, pinned: true })), ...s.tabs.map((t) => ({ t, pinned: false }))]
      .filter(({ t }) => t.url && !/^chrome-extension:/.test(t.url))
      .map(({ t, pinned }) => {
        const use = t.id == null ? undefined : state.use?.[t.id];
        return { kind: "tab" as const, title: t.title || t.url!, url: t.url!, space: `${s.emoji} ${s.name}`, spaceId: s.id, tabId: t.id, pinned, audible: !!use?.audible, at: use?.at ?? 0, here: s.current };
      }),
  );
  const spaces = state.spaces.map((s) => ({ kind: "space" as const, title: `${s.emoji} ${s.name}`, name: s.name, id: s.id, count: s.tabs.length + s.pins.length, color: s.color, open: s.open }));
  return { tabs, spaces };
}

export interface Section {
  title: string;
  rows: Row[];
}

export function find(text: string, state: State | undefined, commands: Extract<Row, { kind: "command" }>[], suggestions: Suggestion[]): Section[] {
  const typed = text.trim(), prefix = PREFIX[typed[0]], q = prefix ? typed.slice(1).trim() : typed;
  const { tabs, spaces } = state ? everything(state) : { tabs: [], spaces: [] };
  const recent = [...tabs].sort((a, b) => b.at - a.at);

  if (typed.startsWith("+")) {
    const rest = typed.slice(1).trim(), emoji = rest.match(EMOJI)?.[1] ?? "", name = rest.replace(EMOJI, "").trim();
    return [{ title: "New space", rows: name ? [{ kind: "new-space", title: `Create ${emoji ? emoji + " " : ""}${name}`, name, emoji }] : [] }];
  }
  if (!q) {
    // Before typing: where you'd most likely go next
    const want = (k: Row["kind"]) => !prefix || prefix.includes(k);
    return [
      { title: "Playing sound", rows: prefix ? [] : recent.filter((t) => t.audible) },
      { title: state?.use ? "Recent tabs" : "Tabs", rows: want("tab") ? (prefix ? recent : recent.filter((t) => !t.audible).slice(0, 8)) : [] },
      { title: "Spaces", rows: want("space") ? spaces : [] },
      { title: "Commands", rows: prefix && want("command") ? commands : [] },
    ].filter((s) => s.rows.length);
  }

  const toks = words(q), url = looksLikeUrl(q), open = new Set(tabs.map((t) => t.url));
  const ranked = [...tabs, ...spaces, ...commands]
    .filter((r) => !prefix || prefix.includes(r.kind))
    .map((r) => ({ r, s: score(toks, r), top: strong(toks, r) }))
    .filter((x) => x.s >= 0)
    .sort((a, b) => b.s - a.s || (b.r.kind === "tab" && a.r.kind === "tab" ? b.r.at - a.r.at : 0));
  const web: Row[] = prefix && !prefix.includes("web") ? [] : [{ kind: "web", title: url ?? `Search for “${q}”`, url, text: q }];
  const best = prefix ? ranked : ranked.filter((x) => x.top), others = prefix ? [] : ranked.filter((x) => !x.top);
  const list = (k: "bookmark" | "history"): Row[] =>
    prefix && !prefix.includes(k) ? [] : suggestions.filter((s) => s.bookmark === (k === "bookmark") && !open.has(s.url)).map((s) => ({ kind: k, title: s.title || s.url, url: s.url }));
  const top = { title: "Best match", rows: best.slice(0, prefix ? 50 : 6).map((x) => x.r) }, go = { title: url ? "Open" : "Web", rows: web };
  return [
    ...(url ? [go, top] : [top, go]),
    { title: "Bookmarks", rows: list("bookmark") },
    { title: "History", rows: list("history") },
    { title: "Also matching", rows: others.slice(0, 20).map((x) => x.r) },
  ].filter((s) => s.rows.length);
}
