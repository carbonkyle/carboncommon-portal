"""Clash detection for the portal: overlapping text, text under controls, clipped text,
elements spilling out of their card, floating controls on top of cards, sideways scroll."""
import json, re, sys
from playwright.sync_api import sync_playwright

BASE = 'http://localhost:8777/'
SIZES = [(1920, 1080), (1440, 900), (1280, 800), (390, 844)]
THEMES = ['light', 'dark']

DETECT = r"""
() => {
  const vis = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity < 0.05) return false; } return true; };
  const label = el => { const t = (el.innerText || el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 40); const c = (el.className && el.className.baseVal === undefined ? el.className : '').toString().split(' ').filter(Boolean).slice(0, 2).join('.'); return `${el.tagName.toLowerCase()}${c ? '.' + c : ''} "${t}"`; };
  const inter = (a, b) => { const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)), y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)); return x * y; };
  const out = [];
  const root = document.querySelector('#gal') || document.body;
  // 1. text boxes (one per text node, line by line)
  const texts = [];
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.textContent.trim() ? 1 : 2 });
  for (let n; (n = tw.nextNode());) {
    const el = n.parentElement; if (!el || !vis(el) || el.closest('svg, script, style, .sr-only, .sr, .mapwrap, details:not([open]) > :not(summary), [aria-hidden="true"] svg')) continue;
    if (el.closest('.um-pop, .um-pill, #toast, #dlg, .tabbar, .more')) continue;   // overlays sit on top on purpose
    const r = document.createRange(); r.selectNodeContents(n);
    let clip = null;
    for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/hidden|clip|auto|scroll/.test(cs.overflowX + cs.overflowY)) { const cb = e.getBoundingClientRect(); clip = clip ? { left: Math.max(clip.left, cb.left), right: Math.min(clip.right, cb.right), top: Math.max(clip.top, cb.top), bottom: Math.min(clip.bottom, cb.bottom) } : { left: cb.left, right: cb.right, top: cb.top, bottom: cb.bottom }; } }
    const ellip = (() => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.textOverflow === 'ellipsis' || /-webkit-box/.test(cs.display)) return true; } return false; })();
    const scroller = el.closest('.list, .g-scroll, .ig-track, .eco-g, .um-pop, .mapwrap');
    for (const b0 of r.getClientRects()) { if (clip && !ellip && !scroller && b0.width > 4) { const cutX = Math.max(0, clip.left - b0.left) + Math.max(0, b0.right - clip.right), cutY = Math.max(0, clip.top - b0.top) + Math.max(0, b0.bottom - clip.bottom); if ((cutY > 2 && cutY < b0.height) || (cutX > 3 && cutX < b0.width)) out.push({ type: 'text cut off by its frame', a: `"${n.textContent.trim().slice(0, 30)}"`, b: label(el) }); }
      const b = clip ? { left: Math.max(b0.left, clip.left), right: Math.min(b0.right, clip.right), top: Math.max(b0.top, clip.top), bottom: Math.min(b0.bottom, clip.bottom) } : b0; b.width = b.right - b.left; b.height = b.bottom - b.top; if (b.width > 2 && b.height > 2) texts.push({ el, n, b, t: n.textContent.trim().slice(0, 30) }); }
  }
  // text over text (different elements, not one inside the other)
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const A = texts[i], B = texts[j]; if (A.n === B.n) continue;
    const a = inter(A.b, B.b); if (a > Math.min(A.b.width * A.b.height, B.b.width * B.b.height) * 0.12 && a > 12) out.push({ type: 'text over text', a: `"${A.t}"`, b: `"${B.t}"` });
  }
  // text under a control it doesn't belong to
  const ctrls = [...root.querySelectorAll('button, a, input, select, textarea, .um-t, .tl-m span')].filter(vis).filter(el => !el.closest('.um-pop, .um-pill, .tabbar, .more, .mapwrap, .mapc, details:not([open]) > :not(summary)')).map(el => ({ el, b: el.getBoundingClientRect() })).filter(x => x.b.width > 4 && x.b.height > 4);
  for (const T of texts) for (const C of ctrls) {
    if (C.el.contains(T.el) || T.el.contains(C.el)) continue;
    const a = inter(T.b, C.b); if (a > T.b.width * T.b.height * 0.25 && a > 20) out.push({ type: 'text under control', a: `"${T.t}"`, b: label(C.el) });
  }
  // 2. clipped text: overflow hidden, content wider/taller than the box, and no ellipsis
  for (const el of root.querySelectorAll('*')) {
    if (!vis(el) || el.closest('svg, .mapwrap, .sr, .sr-only')) continue;
    const cs = getComputedStyle(el); if (!/hidden|clip/.test(cs.overflowX + cs.overflowY)) continue;
    if (!el.innerText || !el.innerText.trim() || el.matches('.list, .g-scroll, .ig-track, .tl, .um-pop, .mz-cover, .hfeat, .hero, .tl-wrap, .tl-body, .seg, .adseg, textarea, .chart')) continue;
    if (el.querySelector('img') && el.innerText.trim().length < 2) continue;
    const ell = cs.textOverflow === 'ellipsis' || /-webkit-box/.test(cs.display);
    if (!ell && (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 3) && el.clientWidth > 0) out.push({ type: 'clipped text', a: label(el), b: `${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight}` });
  }
  // 3. spilling out of its card
  for (const card of root.querySelectorAll('.card, .tray, .inset, .side, .um-pop')) {
    if (!vis(card)) continue; const cb = card.getBoundingClientRect();
    for (const el of card.querySelectorAll('p, span, b, a, button, img, h1, h2, h3, small, strong, em, li, input, label')) {
      if (!vis(el) || el.closest('.tl-marks, .tl-m, .sr, .sr-only, details:not([open]) > :not(summary)') || el.closest('.ig-track, .g-scroll, .list, .tl-wrap')) continue;
      const sc = el.closest('.eco-g'); if (sc && getComputedStyle(sc).overflowX === 'auto') continue;
      const b = el.getBoundingClientRect(); if (b.width < 2 || b.height < 2) continue;
      if (b.left < cb.left - 2 || b.right > cb.right + 2 || b.top < cb.top - 2 || b.bottom > cb.bottom + 2) { out.push({ type: 'spills out of card', a: label(el), b: label(card) }); }
    }
  }
  for (const T of texts) {
    const card = T.el.closest('.card, .tray, .inset, .side, .um-pop'); if (!card || T.el.closest('.tl-marks, .tl-m, .ig-track, .g-scroll, .list, .tl-wrap')) continue;
    const sc = T.el.closest('.eco-g'); if (sc && getComputedStyle(sc).overflowX === 'auto') continue;
    const cb = card.getBoundingClientRect(), b = T.b;
    if (b.left < cb.left - 2 || b.right > cb.right + 2 || b.top < cb.top - 2 || b.bottom > cb.bottom + 2) out.push({ type: 'text runs out of card', a: `"${T.t}"`, b: label(card) });
  }
  // 4. floating things on top of cards (menu button, its pill)
  for (const f of document.querySelectorAll('.umenu .um-t, .umenu.open .um-pill')) {
    if (!vis(f)) continue; const fb = f.getBoundingClientRect();
    for (const c of document.querySelectorAll('#view .card, #view .tray, #view .hero, #view .hfeat')) {
      if (!vis(c)) continue; const a = inter(fb, c.getBoundingClientRect()); if (a > 30) out.push({ type: 'floating control on content', a: label(f), b: label(c) });
    }
    for (const T of texts) { if (T.el.closest('.umenu')) continue; const a = inter(fb, T.b); if (a > 10) out.push({ type: 'floating control on text', a: label(f), b: `"${T.t}"` }); }
  }
  // the dots against the sidebar card
  const dots = document.querySelector('.brand-out svg'), side = document.querySelector('.side');
  if (dots && side && vis(dots) && vis(side) && inter(dots.getBoundingClientRect(), side.getBoundingClientRect()) > 4) out.push({ type: 'logo on sidebar card', a: 'two dots', b: 'sidebar card' });
  // 5. sideways scroll
  if (document.documentElement.scrollWidth > innerWidth + 1) out.push({ type: 'sideways scroll', a: `page ${document.documentElement.scrollWidth}px`, b: `window ${innerWidth}px` });
  // unique
  const seen = new Set(); return out.filter(x => { const k = x.type + x.a + x.b; if (seen.has(k)) return false; seen.add(k); return true; });
}
"""

def run(pages, label_suffix=''):
    report = {}
    with sync_playwright() as p:
        b = p.chromium.launch()
        for (w, h) in SIZES:
            for theme in THEMES:
                ctx = b.new_context(viewport={'width': w, 'height': h}, color_scheme=theme)
                pg = ctx.new_page(); pg.add_init_script("sessionStorage.setItem('cc-hi','1')")
                errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
                for name, url, setup in pages:
                    pg.goto(BASE + url); pg.wait_for_timeout(1300)
                    if setup: pg.evaluate(setup); pg.wait_for_timeout(700)
                    # check the whole page, scrolled section by section
                    total = pg.evaluate("document.documentElement.scrollHeight")
                    found = []
                    for y in range(0, max(1, total), h - 100):
                        pg.evaluate(f"scrollTo(0,{y})"); pg.wait_for_timeout(150)
                        found += pg.evaluate(DETECT)
                        if pg.evaluate("!!document.getElementById('gal')"): break
                    key = f"{name} @ {w}x{h} {theme}"
                    uniq = []
                    for f in found:
                        if f not in uniq: uniq.append(f)
                    if uniq or errs: report[key] = uniq + [{'type': 'script error', 'a': e, 'b': ''} for e in errs]
                    errs.clear()
                ctx.close()
        b.close()
    return report

if __name__ == '__main__':
    pages = json.load(open(sys.argv[1]))
    rep = run(pages)
    json.dump(rep, open(sys.argv[2], 'w'), indent=1)
    by = {}
    for k, v in rep.items():
        for f in v: by.setdefault((f['type'], f['a'], f['b']), []).append(k)
    print(f"{sum(len(v) for v in rep.values())} findings, {len(by)} distinct")
    for (t, a, b), where in sorted(by.items()):
        print(f"- {t}: {a}  |  {b}   [{len(where)}x, e.g. {where[0]}]")
