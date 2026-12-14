/* Address autocomplete for any <input data-addr>. Suggestions come from /api/places (Google Places).
   data-addr="street"  fills the street only, and puts the suburb into the input named by data-addr-suburb (an id).
   data-addr="full"    fills the whole address (street, suburb, state). */
(function () {
  if (window.__ccAddr) return; window.__ccAddr = true;
  var css = '.cc-addr{position:absolute;z-index:9999;background:var(--solid,#fff);color:var(--text,#1E1D1B);border:1px solid var(--line,rgba(30,29,27,.12));border-radius:14px;box-shadow:0 14px 36px rgba(20,18,14,.16);padding:6px;margin:0;list-style:none;font:15px/1.35 Arial,"Helvetica Neue",Helvetica,sans-serif;max-height:300px;overflow:auto}' +
    '.cc-addr li{padding:10px 12px;border-radius:10px;cursor:pointer}.cc-addr li small{display:block;color:var(--mute,#6f6b64);font-size:13px;margin-top:1px}' +
    '.cc-addr li[aria-selected=true],.cc-addr li:hover{background:var(--soft,rgba(30,29,27,.06))}';
  var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
  var box = document.createElement('ul'); box.className = 'cc-addr'; box.setAttribute('role', 'listbox'); box.hidden = true;
  document.body.appendChild(box);
  var input = null, items = [], sel = -1, timer = null, session = null, seq = 0;
  function tok() { return session || (session = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2))); }
  function place() {
    if (!input) return; var r = input.getBoundingClientRect();
    box.style.left = (r.left + scrollX) + 'px'; box.style.top = (r.bottom + scrollY + 6) + 'px'; box.style.width = r.width + 'px';
  }
  function hide() { box.hidden = true; items = []; sel = -1; }
  function show() {
    box.innerHTML = '';
    items.forEach(function (it, i) {
      var li = document.createElement('li'); li.setAttribute('role', 'option'); li.setAttribute('aria-selected', i === sel);
      li.textContent = it.main; var sm = document.createElement('small'); sm.textContent = it.rest; li.appendChild(sm);
      li.addEventListener('mousedown', function (e) { e.preventDefault(); pick(i); });
      box.appendChild(li);
    });
    box.hidden = !items.length; place();
  }
  function set(el, v) { el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
  function pick(i) {
    var it = items[i]; if (!it || !input) return;
    if (input.dataset.addr === 'street') {
      set(input, it.main);
      var subId = input.dataset.addrSuburb, sub = subId && document.getElementById(subId);
      if (sub && it.suburb) set(sub, it.suburb);
    } else set(input, it.full);
    session = null; hide();
  }
  document.addEventListener('input', function (e) {
    var el = e.target; if (!el.matches || !el.matches('input[data-addr]') || !e.isTrusted) return;
    input = el; clearTimeout(timer);
    var q = el.value.trim(); if (q.length < 3) { hide(); return; }
    timer = setTimeout(function () {
      var my = ++seq;
      fetch('/api/places?q=' + encodeURIComponent(q) + '&s=' + tok(), { credentials: 'same-origin' })
        .then(function (r) { return r.json(); }).then(function (d) {
          if (my !== seq || input !== el || document.activeElement !== el) return;
          items = (d.results || []).slice(0, 5); sel = -1; show();
        }).catch(function () {});
    }, 220);
  });
  document.addEventListener('keydown', function (e) {
    if (box.hidden || e.target !== input) return;
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); show(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); show(); e.preventDefault(); }
    else if (e.key === 'Enter' && sel >= 0) { pick(sel); e.preventDefault(); }
    else if (e.key === 'Escape') hide();
  });
  document.addEventListener('focusout', function (e) { if (e.target === input) setTimeout(hide, 120); });
  addEventListener('resize', place); addEventListener('scroll', place, true);
})();
