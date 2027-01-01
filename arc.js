// Orbit – the parts borrowed from Arc (loaded by background.js via importScripts):
// mini windows for links from other apps, link peek, tidying away old tabs, and per-site styles (drawn by boost.js).

const orbitSettings = async () => (await chrome.storage.local.get('settings')).settings || {};
const isWeb = (u) => /^https?:/.test(u || '');

// ---------- mini windows and peek ----------
// Both are a small window over the browser that belongs to no space. "Keep" turns one into a tab in the current space.
const getMinis = async () => (await chrome.storage.session.get('minis')).minis || {}; // tab id -> 'link' | 'peek'
async function editMinis(fn) {
  const minis = await getMinis();
  fn(minis);
  await chrome.storage.session.set({ minis });
}

async function openMini({ url, tabId }, kind) {
  const w = await chrome.windows.get(await mainWindowId());
  const [ww, wh] = [w.width ?? 1280, w.height ?? 800];
  const width = Math.round(Math.max(480, Math.min(1100, ww * (kind === 'peek' ? 0.8 : 0.65))));
  const height = Math.round(Math.max(400, wh * 0.85));
  const what = { ...(tabId != null ? { tabId } : { url }), type: 'popup', focused: true, width, height };
  const middle = { left: Math.round((w.left ?? 0) + (ww - width) / 2), top: Math.round((w.top ?? 0) + (wh - height) / 2) };
  // A browser window hanging off the edge of the screen has its middle out of sight, which is refused
  const made = await chrome.windows.create({ ...what, ...middle }).catch(() => chrome.windows.create(what));
  const id = made.tabs?.[0]?.id ?? tabId;
  await editMinis((m) => (m[id] = kind));
  await tellMini(id);
}

// Ask the page to show its Keep button. It may not be listening yet, so it's asked again as the page loads.
async function tellMini(id) {
  const kind = (await getMinis())[id];
  if (!kind) return;
  const { spaces } = await getState();
  const cur = await currentSpaceId(await mainWindowId(), spaces);
  const s = spaces.find((x) => x.id === cur);
  await chrome.tabs.sendMessage(id, { type: 'mini', kind, space: s ? label(s) : '' }).catch(() => {});
}

async function keepMini(tab) {
  const win = await mainWindowId();
  const url = tab.url || tab.pendingUrl;
  const cur = await currentSpaceId(win, (await getState()).spaces);
  await editMinis((m) => delete m[tab.id]);
  let id = tab.id;
  try {
    await chrome.tabs.move(tab.id, { windowId: win, index: -1 });
  } catch {
    // Browsers only move tabs between ordinary windows: open it there instead
    id = (await chrome.tabs.create({ windowId: win, url, active: true })).id;
    await chrome.tabs.remove(tab.id).catch(() => {});
  }
  const { spaces } = await getState();
  const space = spaces.find((s) => s.id === cur);
  if (space) await putTab(id, space, win);
  await chrome.tabs.update(id, { active: true });
  await chrome.windows.update(win, { focused: true });
}

handlers.peek = async ({ url }) => {
  if (!isWeb(url)) throw new Error('not a web link');
  await openMini({ url }, 'peek');
};
handlers.miniKeep = (_m, sender) => enqueue(() => keepMini(sender.tab));
handlers.miniClose = (_m, sender) => chrome.tabs.remove(sender.tab.id);

chrome.tabs.onRemoved.addListener(async (id) => {
  if ((await getMinis())[id]) await editMinis((m) => delete m[id]);
});
chrome.tabs.onUpdated.addListener((id, ci) => {
  if (ci.status || ci.title) tellMini(id);
});

// A link clicked in another app opens as a tab in the current space, like any new tab, or in a mini window if you've
// chosen that. It arrives as a new tab marked "start page". So do the tabs of a browser that is just starting, so
// nothing is moved in its first few seconds.
const bootReady = chrome.storage.session.get('bootAt').then(async ({ bootAt }) => {
  if (bootAt) return bootAt;
  await chrome.storage.session.set({ bootAt: Date.now() });
  return Date.now();
});
chrome.webNavigation.onCommitted.addListener(async (d) => {
  if (d.frameId !== 0 || d.transitionType !== 'start_page' || !isWeb(d.url)) return;
  if (Date.now() - (await bootReady) < 15000 || (await orbitSettings()).outsideLinks !== 'mini') return;
  enqueue(() => miniFromOutside(d.tabId)).catch(() => {});
});
async function miniFromOutside(tabId) {
  const t = await chrome.tabs.get(tabId);
  const w = await chrome.windows.get(t.windowId);
  const others = (await chrome.tabs.query({ windowId: t.windowId })).filter((x) => x.id !== tabId);
  if (w.type !== 'normal' || t.pinned || !others.length) return;
  // go back to the tab that was showing, not whichever is next to the one being moved
  const prev = others.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0))[0];
  await chrome.tabs.update(prev.id, { active: true });
  await openMini({ tabId }, 'link');
}

// ---------- tidying a space ----------
// Only when asked ("Tidy this space now"): Orbit never closes a tab because of its age. What's put away is listed under
// "Tidied tabs". Pinned tabs are never touched.
const ARCHIVE_DAYS = 30;
const ARCHIVE_MAX = 500;

async function addToArchive(items) {
  const { archive = [] } = await chrome.storage.local.get('archive');
  const urls = new Set(items.map((x) => x.url));
  const cutoff = Date.now() - ARCHIVE_DAYS * 864e5;
  await chrome.storage.local.set({
    archive: [...items, ...archive.filter((x) => !urls.has(x.url) && x.tidied > cutoff)].slice(0, ARCHIVE_MAX),
  });
}

// Puts away every tab in a space but the one you're on.
async function tidy(spaceId) {
  await snapshotAll();
  const { spaces } = await getState();
  const live = await liveTabs(spaces);
  const best = bestWindows(spaces, live);
  const away = [];
  const close = [];
  for (const s of spaces) {
    if (s.id !== spaceId) continue;
    const put = (e) => away.push({ url: e.url, title: e.title, favIconUrl: e.favIconUrl, space: label(s), spaceId: s.id, tidied: Date.now() });
    const old = (e) => isWeb(e?.url);
    const open = live.get(best.get(s.id)?.win)?.get(s.id) || [];
    const saved = s.tabs || [];
    if (open.length && !s.parked) {
      const byUrl = new Map(saved.map((e) => [e.url, e]));
      let left = open.length;
      const gone = new Set();
      for (const t of open) {
        const e = byUrl.get(t.url || t.pendingUrl);
        if (t.active || t.audible || !old(e) || left === 1) continue;
        left--;
        close.push(t.id);
        if (!gone.has(e)) put(e);
        gone.add(e);
      }
      const at = open.find((t) => t.active);
      s.tabs = saved.filter((e) => !gone.has(e) || e.url === at?.url);
      s.activeIdx = Math.max(0, s.tabs.findIndex((e) => e.url === at?.url));
    } else if (!open.length) {
      const stay = saved[Math.min(s.activeIdx || 0, saved.length - 1)];
      s.tabs = saved.filter((e) => {
        if (e === stay || !old(e)) return true;
        put(e);
        return false;
      });
      s.activeIdx = Math.max(0, s.tabs.indexOf(stay));
    }
  }
  if (!away.length) return 0;
  // listed first, closed after: nothing can be lost in between
  await addToArchive(away);
  await chrome.storage.local.set({ spaces });
  if (close.length) await chrome.tabs.remove(close).catch(() => {});
  dlog(`tidied ${away.length} tabs (${close.length} open)`);
  return away.length;
}
handlers.tidyNow = () =>
  enqueue(async () => {
    const win = await mainWindowId();
    const spaceId = await currentSpaceId(win, (await getState()).spaces);
    return spaceId ? tidy(spaceId) : 0;
  });
handlers.archiveList = async () => (await chrome.storage.local.get('archive')).archive || [];
handlers.archiveOpen = async ({ url }) => {
  const { archive = [] } = await chrome.storage.local.get('archive');
  await handlers.openUrl({ url });
  await chrome.storage.local.set({ archive: archive.filter((x) => x.url !== url) });
};

// Until 0.18.1 a timer closed tabs you hadn't looked at for a day
chrome.alarms.clear('tidy');

// ---------- per-site styles ----------
// storage.local.boosts = { host: { font, dark, tint, hide: [selectors], css } }. boost.js draws them, and redraws on change.
const boostHost = (url) => (isWeb(url) ? new URL(url).hostname : null);
async function currentTab() {
  const [t] = await chrome.tabs.query({ active: true, windowId: await mainWindowId() });
  return t;
}
handlers.boostSet = async ({ patch }) => {
  const host = boostHost((await currentTab())?.url);
  if (!host) throw new Error('not a web page');
  const { boosts = {} } = await chrome.storage.local.get('boosts');
  const b = patch ? { ...boosts[host], ...patch } : {};
  for (const k of Object.keys(b)) if (!b[k] || (Array.isArray(b[k]) && !b[k].length)) delete b[k];
  if (Object.keys(b).length) boosts[host] = b;
  else delete boosts[host];
  await chrome.storage.local.set({ boosts });
  return boosts[host] || {};
};
handlers.boostZap = async () => {
  await chrome.tabs.sendMessage((await currentTab()).id, { type: 'zap' });
};

// What the palette needs to show for all this
async function arcData(cur) {
  const [settings, { boosts = {}, archive = [] }] = await Promise.all([orbitSettings(), chrome.storage.local.get(['boosts', 'archive'])]);
  const host = boostHost(cur?.url);
  return { host, boost: (host && boosts[host]) || {}, tidied: archive.length, outsideLinks: settings.outsideLinks || 'tab' };
}
