// Shift + Space + , / .  →  previous / next space
// (Browser extension commands can't use Shift+Space chords, so this listens in the page.)
let spaceHeld = false;

const isEditable = (el) =>
  !!el &&
  (el.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

window.addEventListener(
  'keydown',
  (e) => {
    if (e.code === 'Space') {
      spaceHeld = true;
      // stop Shift+Space (page-up) auto-repeating while you hold it for the chord
      if (e.shiftKey && !isEditable(e.target)) e.preventDefault();
      return;
    }
    if (
      spaceHeld &&
      e.shiftKey &&
      (e.code === 'Comma' || e.code === 'Period') &&
      !isEditable(e.target)
    ) {
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      chrome.runtime
        .sendMessage({ type: 'cycle', dir: e.code === 'Period' ? 1 : -1 })
        .catch(() => {});
    }
  },
  true
);

window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') spaceHeld = false;
}, true);
window.addEventListener('blur', () => (spaceHeld = false));
document.addEventListener('visibilitychange', () => (spaceHeld = false));

// Messages from the background: liveness ping and "show the palette here".
chrome.runtime.onMessage.addListener((m, _s, send) => {
  if (m?.type === 'ping') send(true);
  else if (m?.type === 'togglePalette') {
    window.__orbitTogglePalette?.();
    send(true);
  } else if (m?.type === 'mini') showMini(m);
});

// ---------- peek ----------
// Shift+click a link to look at it in a small window. A page that uses Shift+click itself (to select several things,
// say) has already claimed the click by the time it gets here, and is left alone.
window.addEventListener('click', (e) => {
  if (!e.isTrusted || e.defaultPrevented || e.button !== 0 || !e.shiftKey || e.metaKey || e.ctrlKey || e.altKey) return;
  const a = e.composedPath().find((n) => n.tagName === 'A' && n.href);
  if (!a || !/^https?:/.test(a.href) || a.hasAttribute('download')) return;
  e.preventDefault();
  chrome.runtime.sendMessage({ type: 'peek', url: a.href }).catch(() => {});
});

// ---------- inside a mini window or peek ----------
let mini = null;
const miniSend = (type) => chrome.runtime.sendMessage({ type }).catch(() => {});
function showMini({ kind, space }) {
  if (!mini?.isConnected) {
    mini = document.createElement('div');
    mini.dataset.orbit = '';
    mini.style.cssText = 'all: initial; position: fixed; z-index: 2147483647; right: 16px; bottom: 16px;';
    const root = mini.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      button { all: unset; cursor: pointer; padding: 9px 14px; border-radius: 99px; background: #16213a; color: #f3ead2;
        font: 600 13px -apple-system, BlinkMacSystemFont, system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.35), 0 0 0 1px rgba(255,255,255,.14); }
      button:hover { background: #22325a; } button:focus-visible { outline: 2px solid #e8b84a; outline-offset: 2px; }
      span { opacity: .6; font-weight: 500; margin-left: 8px; }</style><button></button>`;
    root.querySelector('button').onclick = () => miniSend('miniKeep');
    document.documentElement.append(mini);
  }
  mini.__kind = kind;
  const key = document.createElement('span');
  key.textContent = navigator.platform.startsWith('Mac') ? '⌘O' : 'Ctrl+O';
  mini.shadowRoot.querySelector('button').replaceChildren(space ? `Keep in ${space}` : 'Keep as a tab', key);
}
window.addEventListener('keydown', (e) => {
  if (!mini || e.defaultPrevented) return;
  if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.code === 'KeyO') {
    e.preventDefault();
    miniSend('miniKeep');
  } else if (e.key === 'Escape' && mini.__kind === 'peek' && !isEditable(e.target)) miniSend('miniClose');
});
