// Orbit – Raycast bridge (loaded by background.js via importScripts).
// Opens a native-messaging port to the local host (raycast/host/orbit_host.py), which exposes a Unix socket for Raycast.
// Set it up with raycast/install.sh.
// Only the message types listed in BRIDGE_ALLOWED can be called from outside the browser.

const BRIDGE_HOST = 'com.orbit.raycast';
const BRIDGE_ALLOWED = new Set([
  'bridgeState', 'focusTab', 'switch', 'cycle', 'moveTab', 'moveCurrent', 'closeTab', 'togglePin',
  'tabAction', 'openUrl', 'search', 'suggest', 'bookmarkCurrent', 'unbookmarkCurrent', 'bookmarkSpace',
  'reopenClosed', 'newWindow', 'createSpace', 'renameSpace',
]);

// Spaces + the active tab's state, without the palette's theme lookup.
handlers.bridgeState = async () => {
  const view = await enqueue(getView);
  const win = await mainWindowId();
  const [t] = await chrome.tabs.query({ active: true, windowId: win });
  let bookmarked = false;
  if (t?.url) bookmarked = (await chrome.bookmarks.search({ url: t.url }).catch(() => [])).length > 0;
  return {
    spaces: view.spaces,
    cur: t
      ? { id: t.id, pinned: t.pinned, url: t.url, title: t.title, bookmarked, muted: !!t.mutedInfo?.muted, audible: !!t.audible }
      : null,
  };
};
// Move any tab (not just the active one) to a space.
handlers.moveTab = ({ tabId, id }) => enqueue(() => moveTab(tabId, id));
// Narrow versions of create/update: only name and emoji can be set from outside (no delete).
handlers.createSpace = ({ name, emoji }) => enqueue(() => createSpace({ name: String(name || ''), emoji: String(emoji || '') }));
handlers.renameSpace = ({ id, name, emoji }) => {
  const patch = {};
  if (typeof name === 'string' && name.trim()) patch.name = name;
  if (typeof emoji === 'string' && emoji.trim()) patch.emoji = emoji;
  return enqueue(() => updateSpace(String(id), patch));
};

let bridgePort = null;
let bridgeFails = 0;
let bridgeTimer = null;

async function onBridgeRequest(msg) {
  if (!msg || msg.rid == null) return; // events such as host-ready
  const respond = (r) => {
    try {
      bridgePort?.postMessage({ rid: msg.rid, ...r });
    } catch {}
  };
  if (!BRIDGE_ALLOWED.has(msg.type)) return respond({ ok: false, error: `not allowed: ${msg.type}` });
  try {
    const data = await handlers[msg.type](msg, null);
    respond({ ok: true, data: data ?? null });
  } catch (e) {
    respond({ ok: false, error: String(e?.message || e) });
  }
}

function bridgeConnect() {
  if (bridgePort) return;
  clearTimeout(bridgeTimer);
  let port;
  try {
    port = chrome.runtime.connectNative(BRIDGE_HOST);
  } catch {
    return;
  }
  bridgePort = port;
  port.onMessage.addListener((msg) => {
    if (msg?.event === 'host-ready') bridgeFails = 0;
    onBridgeRequest(msg);
  });
  port.onDisconnect.addListener(() => {
    void chrome.runtime.lastError; // reading it silences "host not found" noise
    if (bridgePort === port) bridgePort = null;
    // Host missing or exited: retry a few times with backoff, then wait for the next service-worker start.
    if (++bridgeFails <= 5) bridgeTimer = setTimeout(bridgeConnect, Math.min(30000, 1000 * 2 ** bridgeFails));
  });
}

// After the backoff gives up (host not installed yet, or it crashed), try again now and then when the
// user does something in the browser, so installing the host later doesn't need an Orbit reload.
let bridgeLastPoke = 0;
function bridgePoke() {
  if (bridgePort || bridgeFails <= 5 || Date.now() - bridgeLastPoke < 15000) return;
  bridgeLastPoke = Date.now();
  bridgeFails = 5; // one more attempt; a failure goes straight back to waiting
  bridgeConnect();
}

bridgeConnect();
chrome.runtime.onStartup.addListener(bridgeConnect);
chrome.runtime.onInstalled.addListener(bridgeConnect);
chrome.tabs.onActivated.addListener(bridgePoke);
chrome.windows.onFocusChanged.addListener(bridgePoke);
