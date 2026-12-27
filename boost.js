// Your own look for a site: font, dark colours, tint, hidden parts and custom CSS. Set from the palette's "Restyle this site…".
(() => {
  if (window.__orbitBoost || !/^https?:$/.test(location.protocol)) return;
  window.__orbitBoost = true;
  const FONTS = {
    system: '-apple-system, BlinkMacSystemFont, system-ui, sans-serif',
    rounded: 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif',
    serif: 'ui-serif, "New York", Georgia, serif',
    mono: 'ui-monospace, "SF Mono", Menlo, monospace',
  };
  const TINTS = { red: '#e5484d', orange: '#f2851c', yellow: '#e8b84a', green: '#30a46c', teal: '#2aa5a0', blue: '#3e7bfa', purple: '#8e4ec6', pink: '#d6409f' };
  let boost = {};
  let sheet = null;

  function css({ font, dark, tint, hide, css: own }) {
    const out = [];
    // Icon fonts draw their icons as letters, so they keep their own font
    if (FONTS[font]) out.push(`body, body *:not(i, code, pre, kbd, samp, code *, pre *, [class*="icon" i], [class*="symbol" i], [data-orbit]) { font-family: ${FONTS[font]} !important; }`);
    // Turn light to dark, then turn pictures back to how they were
    if (dark) out.push(`html { background: #fff; filter: invert(.92) hue-rotate(180deg) !important; }
      :is(img, video, canvas, picture, iframe, embed, object, [style*="background-image"], [data-orbit]):not(picture *) { filter: invert(1) hue-rotate(180deg) !important; }`);
    if (TINTS[tint]) out.push(`html::before { content: "" !important; position: fixed !important; inset: 0 !important; z-index: 2147483646 !important; pointer-events: none !important; background: ${TINTS[tint]} !important; mix-blend-mode: color !important; opacity: .45 !important; }`);
    for (const s of hide || []) out.push(`${s} { display: none !important; }`);
    if (own) out.push(own);
    return out.join('\n');
  }

  function draw() {
    const text = css(boost);
    if (!text) return void sheet?.remove();
    sheet ||= document.createElement('style');
    if (sheet.textContent !== text) sheet.textContent = text;
    // last in the page, so it wins over the site's own styles
    const at = document.head || document.documentElement;
    if (at && at.lastElementChild !== sheet) at.append(sheet);
  }
  const load = (boosts) => {
    boost = boosts?.[location.hostname] || {};
    draw();
  };
  chrome.storage.local.get('boosts').then(({ boosts }) => {
    load(boosts);
    // The head doesn't exist yet at the very start, and some sites rebuild it
    document.addEventListener('DOMContentLoaded', draw);
    window.addEventListener('load', draw);
  }).catch(() => {});
  chrome.storage.onChanged.addListener((c, area) => {
    if (area === 'local' && c.boosts) load(c.boosts.newValue);
  });

  // ---------- hide things by clicking them ----------
  const steady = (s) => s && !/\d{3,}|[:_]r|^css-|--/i.test(s); // not a name made up afresh on each visit
  function selectorFor(node) {
    const parts = [];
    for (let n = node; n && n !== document.documentElement && n !== document.body; n = n.parentElement) {
      if (steady(n.id)) {
        parts.unshift(`#${CSS.escape(n.id)}`);
        break;
      }
      const tag = CSS.escape(n.localName);
      const same = [...(n.parentElement?.children || [])].filter((x) => x.localName === n.localName);
      const cls = [...n.classList].filter(steady).slice(0, 3).map((c) => `.${CSS.escape(c)}`).join('');
      const alone = same.length === 1 || (cls && same.filter((x) => x.matches(tag + cls)).length === 1);
      parts.unshift(tag + cls + (alone ? '' : `:nth-of-type(${same.indexOf(n) + 1})`));
      if (cls && document.querySelectorAll(parts.join(' > ')).length === 1) break;
    }
    return parts.join(' > ');
  }

  let zapping = false;
  function zap() {
    if (zapping) return;
    zapping = true;
    const ui = document.createElement('div');
    ui.dataset.orbit = '';
    ui.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';
    const root = ui.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>
      .o { position: fixed; border: 2px solid #e8b84a; background: rgba(232,184,74,.22); border-radius: 4px; }
      .b { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); padding: 10px 16px; border-radius: 99px; background: #16213a; color: #f3ead2;
        font: 600 13px -apple-system, BlinkMacSystemFont, system-ui, sans-serif; box-shadow: 0 6px 24px rgba(0,0,0,.35); white-space: nowrap; }
    </style><div class="o" hidden></div><div class="b"></div>`;
    const box = root.querySelector('.o');
    const bar = root.querySelector('.b');
    const undo = navigator.platform.startsWith('Mac') ? '⌘Z' : 'Ctrl+Z';
    let added = 0;
    const say = () => (bar.textContent = `Click anything to hide it${added ? ` · ${undo} to undo` : ''} · Esc when done`);
    say();
    document.documentElement.append(ui);
    let over = null;
    const save = (hide) => chrome.runtime.sendMessage({ type: 'boostSet', patch: { hide } }).catch(() => {});
    const on = {
      mousemove(e) {
        over = document.elementFromPoint(e.clientX, e.clientY);
        if (!over || over === document.body || over === document.documentElement) over = null;
        box.hidden = !over;
        if (!over) return;
        const r = over.getBoundingClientRect();
        box.style.cssText = `left:${r.left - 2}px;top:${r.top - 2}px;width:${r.width}px;height:${r.height}px`;
      },
      click(e) {
        stop(e);
        if (!over) return;
        added++;
        save([...(boost.hide || []), selectorFor(over)]);
        over = null;
        box.hidden = true;
        say();
      },
      keydown(e) {
        stop(e);
        if (e.key === 'Escape' || e.key === 'Enter') return end();
        if ((e.metaKey || e.ctrlKey) && e.code === 'KeyZ' && added) {
          added--;
          save((boost.hide || []).slice(0, -1));
          say();
        }
      },
    };
    function stop(e) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    for (const t of ['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'auxclick', 'dblclick']) on[t] = stop;
    for (const [t, f] of Object.entries(on)) window.addEventListener(t, f, true);
    function end() {
      for (const [t, f] of Object.entries(on)) window.removeEventListener(t, f, true);
      ui.remove();
      zapping = false;
    }
  }
  chrome.runtime.onMessage.addListener((m) => {
    if (m?.type === 'zap') zap();
  });
})();
