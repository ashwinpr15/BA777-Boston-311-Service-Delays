/* Boston 311 Service Delays · Team B08 (BA777)
   Charts, filters and tables for index.html. Plain JavaScript, no libraries.
   All numbers come from assets/js/data.js, which holds the notebook's saved BigQuery results. */
(() => {
  'use strict';
  const B = window.B08;
  const CFG = window.B08_CONFIG || {};
  if (!B) return;

  // ---------- constants ----------
  const F = { cases: 0, targeted: 1, on_time: 2, open: 3, overdue: 4, eligible: 5, within: 6 };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAYS = { 2023: [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31], 2024: [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] };
  const YEARS = [2023, 2024];
  const C = {
    y2023: '#24679a', y2024: '#b5472e', up: '#b5472e', down: '#24679a',
    onTime: '#24679a', late: '#c8902a', open: '#b5472e',
    pub: '#24679a', staff: '#b88a1e', hi: '#b5472e', other: '#85919d', both: '#7d8995',
    ref: '#7d8995', ink: '#15283b', surface: '#fffdf8', link: '#cbbfad', navy: '#16324f'
  };
  const YC = { 2023: C.y2023, 2024: C.y2024 };
  const HIGHLIGHT = new Set(['Hyde Park', 'West Roxbury']);
  const SHORT = {
    'South Boston / South Boston Waterfront': 'South Boston',
    'Fenway / Kenmore / Audubon Circle / Longwood': 'Fenway / Kenmore',
    'Downtown / Financial District': 'Downtown'
  };
  const short = a => SHORT[a] || a;
  const CHANNEL = { All: 'all channels', Public: 'public reports', Staff: 'staff reports' };

  // ---------- formatting (round half away from zero, so 9.125 shows as 9.13 like BigQuery's ROUND) ----------
  const round = (x, d = 0) => { const p = 10 ** d; return Math.round(x * p + (x >= 0 ? 1e-7 : -1e-7)) / p; };
  const num = (x, d = 0) => round(x, d).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  const signed = (x, d = 0) => (round(x, d) > 0 ? '+' : round(x, d) < 0 ? '−' : '') + num(Math.abs(x), d);
  const pct = (a, b, d = 1) => (b ? num((100 * a) / b, d) + '%' : '—');
  const kfmt = v => (Math.abs(v) >= 10000 ? num(v / 1000, v % 1000 ? 1 : 0) + 'K' : num(v));
  const sum = a => a.reduce((p, q) => p + q, 0);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---------- DOM and SVG helpers ----------
  const $ = (s, r = document) => r.querySelector(s);
  const NS = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs, parent) => {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] != null) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };
  const text = (parent, x, y, s, cls, attrs) => {
    const t = svgEl('text', Object.assign({ x, y, class: cls || null }, attrs), parent);
    t.textContent = s;
    return t;
  };
  const newSvg = (host, w, h, label) => {
    host.textContent = '';
    return svgEl('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img', 'aria-label': label }, host);
  };
  const scale = (d0, d1, r0, r1) => v => r0 + ((v - d0) / (d1 - d0 || 1)) * (r1 - r0);
  function niceStep(span, count) {
    const raw = span / Math.max(1, count);
    const p = 10 ** Math.floor(Math.log10(raw));
    const m = raw / p;
    return (m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10) * p;
  }
  function niceDomain(lo, hi, count = 5) {
    if (hi <= lo) hi = lo + 1;
    const s = niceStep(hi - lo, count);
    const a = Math.floor(lo / s) * s, b = Math.ceil(hi / s) * s;
    const ticks = [];
    for (let v = a; v <= b + s / 2; v += s) ticks.push(round(v, 6));
    return { lo: a, hi: b, ticks };
  }
  // bars with 4px rounded corners on the data end only
  function vbar(x, w, y0, y1, r = 4) {
    const h = Math.abs(y1 - y0);
    if (h < 0.5) return '';
    r = Math.min(r, w / 2, h);
    if (y1 < y0) return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
    return `M${x},${y0}V${y1 - r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 - r}V${y0}Z`;
  }
  function hbar(x0, x1, y, h, r = 4) {
    const w = x1 - x0;
    if (w < 0.5) return '';
    r = Math.min(r, h / 2, w);
    return `M${x0},${y}H${x1 - r}Q${x1},${y} ${x1},${y + r}V${y + h - r}Q${x1},${y + h} ${x1 - r},${y + h}H${x0}Z`;
  }

  // ---------- June–December annotation: a soft band behind the marks and a short note ----------
  function surgeBand(svg, x0, x1, top, bot) {
    svgEl('rect', { class: 'surge-band', x: x0, y: top, width: Math.max(0, x1 - x0), height: Math.max(0, bot - top) }, svg);
    svgEl('line', { class: 'surge-line', x1: Math.round(x0) + 0.5, x2: Math.round(x0) + 0.5, y1: top, y2: bot }, svg);
  }
  function surgeNote(svg, x0, y, minX) {
    const t = text(svg, x0 - 6, y, 'June surge →', 'surge-lbl', { 'text-anchor': 'end' });
    let b;
    try { b = t.getBBox(); } catch (e) { return; }
    if (!b.width) return;
    if (b.x < minX) { t.remove(); return; }
    const box = { l: b.x - 3, r: b.x + b.width + 3, t: b.y - 2, b: b.y + b.height + 2 };
    for (const el of svg.querySelectorAll('text, path, circle')) {
      if (el === t || el.classList.contains('hit')) continue;
      const r = el.getBBox();
      if (r.width && r.x < box.r && r.x + r.width > box.l && r.y < box.b && r.y + r.height > box.t) { t.remove(); return; }
    }
  }

  // ---------- tooltip ----------
  const tip = $('#tip');
  const RMQ = matchMedia('(prefers-reduced-motion: reduce)');
  const SPRING_EASE = window.CSS && CSS.supports && CSS.supports('transition-timing-function', 'linear(0, 1)')
    ? 'linear(0, 0.012 2%, 0.064 5%, 0.144 8%, 0.240 11%, 0.343 14%, 0.445 17%, 0.543 20%, 0.660 24%, 0.759 28%, 0.839 32%, 0.902 36%, 0.948 40%, 0.987 45%, 1.010 50%, 1.023 56%, 1.025 63%, 1.019 72%, 1.010 84%, 1)'
    : 'cubic-bezier(0.22, 1, 0.36, 1)';
  const easeOut = t => 1 - (1 - t) ** 3;
  const tipPos = { x: 0, y: 0, tx: 0, ty: 0, raf: 0, last: 0, shown: false, hiddenAt: 0 };
  function showTip(title, rows, x, y) {
    if (tipPos.hiddenAt && performance.now() - tipPos.hiddenAt > 140) tipPos.shown = false;
    tipPos.hiddenAt = 0;
    tip.innerHTML = `<div class="t">${esc(title)}</div>` + rows.map(r =>
      `<div class="r">${r.c ? `<i style="--c:${r.c}"></i>` : ''}<span>${esc(r.k)}</span>${r.v != null ? ` <b>${esc(r.v)}</b>` : ''}</div>`).join('');
    tip.classList.add('on');
    placeTip(x, y);
  }
  const tipPaint = () => { tip.style.translate = `${Math.round(tipPos.x * 2) / 2}px ${Math.round(tipPos.y * 2) / 2}px`; };
  function tipStep(t) {
    const dt = Math.min(48, tipPos.last ? t - tipPos.last : 16.7);
    tipPos.last = t;
    const k = 1 - 0.68 ** (dt / 16.7);
    tipPos.x += (tipPos.tx - tipPos.x) * k;
    tipPos.y += (tipPos.ty - tipPos.y) * k;
    if (Math.abs(tipPos.tx - tipPos.x) < 0.4 && Math.abs(tipPos.ty - tipPos.y) < 0.4) { tipPos.x = tipPos.tx; tipPos.y = tipPos.ty; tipPos.raf = 0; tipPaint(); return; }
    tipPaint();
    tipPos.raf = requestAnimationFrame(tipStep);
  }
  function placeTip(x, y) {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let l = x + 16, t = y + 16;
    if (l + w > innerWidth - 8) l = x - w - 16;
    if (t + h > innerHeight - 8) t = y - h - 16;
    tipPos.tx = Math.max(8, l);
    tipPos.ty = Math.max(8, t);
    if (!tipPos.shown || RMQ.matches) {
      cancelAnimationFrame(tipPos.raf); tipPos.raf = 0;
      tipPos.x = tipPos.tx; tipPos.y = tipPos.ty; tipPos.shown = true;
      tipPaint();
      return;
    }
    if (!tipPos.raf) { tipPos.last = 0; tipPos.raf = requestAnimationFrame(tipStep); }
  }
  const hideTip = () => { tip.classList.remove('on'); tipPos.hiddenAt = performance.now(); };
  const tipAt = (el, title, rows) => { const r = el.getBoundingClientRect(); showTip(title, rows, r.left + r.width / 2, r.top + r.height / 2); };
  // hover + focus wiring for one mark
  function hover(el, title, rows, on, off) {
    el.addEventListener('pointerenter', e => { showTip(title, rows(), e.clientX, e.clientY); if (on) on(); });
    el.addEventListener('pointermove', e => placeTip(e.clientX, e.clientY));
    el.addEventListener('pointerleave', () => { hideTip(); if (off) off(); });
    el.addEventListener('focus', () => { tipAt(el, title, rows()); if (on) on(); });
    el.addEventListener('blur', () => { hideTip(); if (off) off(); });
  }
  addEventListener('scroll', hideTip, { passive: true });

  // ---------- responsive charts ----------
  const charts = [];
  const ro = new ResizeObserver(entries => {
    for (const e of entries) {
      const c = charts.find(k => k.host === e.target);
      const w = Math.floor(e.contentRect.width);
      if (c && w && w !== c.w) { if (c.morph) { cancelAnimationFrame(c.morph); c.morph = 0; } c.w = w; c.draw(w); fixRole(c.host); }
    }
  });
  function chart(host, draw) {
    const c = { host, draw, w: 0 };
    charts.push(c);
    ro.observe(host);
    return c;
  }
  // ---------- morph: when a filter redraws a chart, marks glide from where they were ----------
  // Marks are matched by area (data-area) or by order within their tag and class. Resizes redraw plainly.
  let morphOff = 0;
  const NUM_RE = /-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi;
  const TEXT_NUM = /^([^\d]*?)(\d[\d,]*(?:\.\d+)?)([^\d]*)$/;
  const springAt = t => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * (Math.cos(5.131 * t) + 1.1694 * Math.sin(5.131 * t)));
  const MORPH_ATTRS = { path: ['d'], rect: ['x', 'y', 'width', 'height'], circle: ['cx', 'cy', 'r'], line: ['x1', 'y1', 'x2', 'y2'], text: ['x', 'y'], g: [], polyline: ['points'], polygon: ['points'] };
  const NON_NEG = new Set(['width', 'height', 'r']);
  function parseColor(v) {
    if (!v) return null;
    v = v.trim();
    let m = /^#([0-9a-f]{6})$/i.exec(v);
    if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
    m = /^#([0-9a-f]{3})$/i.exec(v);
    if (m) return m[1].split('').map(h => parseInt(h + h, 16));
    m = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(v);
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  }
  function marksOf(root) {
    const out = new Map(), count = new Map();
    root.querySelectorAll('svg *').forEach(el => {
      const tag = el.tagName.toLowerCase();
      if (!(tag in MORPH_ATTRS)) return;
      const scope = el.closest('[data-k],[data-area]');
      const base = `${scope ? scope.getAttribute('data-k') || scope.getAttribute('data-area') : ''}|${tag}|${el.getAttribute('class') || ''}`;
      const i = (count.get(base) || 0) + 1;
      count.set(base, i);
      out.set(`${base}|${i}`, el);
    });
    return out;
  }
  function snapMarks(host) {
    const snap = new Map(), html = new Map(), card = host.closest('.card') || host;
    marksOf(host).forEach((el, k) => {
      const tag = el.tagName.toLowerCase(), a = {};
      for (const n of [...MORPH_ATTRS[tag], 'fill', 'stroke', 'transform']) a[n] = el.getAttribute(n);
      snap.set(k, { tag, a, text: tag === 'text' ? el.textContent : null });
    });
    card.querySelectorAll('[data-area]').forEach(el => {
      if (el.closest('svg')) return;
      const bar = el.querySelector('.bar > i'), val = el.querySelector('b');
      html.set(el.getAttribute('data-area'), { el, top: el.getBoundingClientRect().top, w: bar ? bar.style.width : '', v: val ? val.textContent : '' });
    });
    return { snap, html, card };
  }
  function textTween(el, from, to) {
    const a = TEXT_NUM.exec(from), b = TEXT_NUM.exec(to);
    if (!a || !b || a[1] !== b[1] || a[3] !== b[3]) return null;
    const va = Number(a[2].replace(/,/g, '')), vb = Number(b[2].replace(/,/g, ''));
    const dec = (b[2].split('.')[1] || '').length, group = a[2].includes(',') || b[2].includes(',');
    return k => {
      el.textContent = k >= 1 ? to : b[1] + (va + (vb - va) * easeOut(k)).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: group }) + b[3];
    };
  }
  function morphFrom(c, before) {
    const items = [];
    marksOf(c.host).forEach((el, k) => {
      const o = before.snap.get(k), tag = el.tagName.toLowerCase();
      if (!o) { if (before.snap.size) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out' }); return; }
      let movable = true;
      if (tag === 'text' && o.text !== el.textContent) {
        const tw = textTween(el, o.text, el.textContent);
        if (tw) items.push(tw); else movable = false;
      }
      if (movable) {
        for (const n of [...MORPH_ATTRS[tag], 'transform']) {
          const a = o.a[n], b = el.getAttribute(n);
          if (a == null || b == null || a === b) continue;
          const A = a.match(NUM_RE) || [], Bn = b.match(NUM_RE) || [];
          const parts = b.split(NUM_RE);
          if (a.replace(NUM_RE, '#') !== b.replace(NUM_RE, '#') || A.length !== Bn.length || parts.length !== Bn.length + 1) continue;
          const an = A.map(Number), bn = Bn.map(Number), clamp = NON_NEG.has(n);
          items.push(t => {
            if (t >= 1) { el.setAttribute(n, b); return; }
            const e = springAt(t);
            let out = parts[0];
            for (let i = 0; i < bn.length; i++) {
              let v = an[i] + (bn[i] - an[i]) * e;
              if (clamp && v < 0) v = 0;
              out += Math.round(v * 100) / 100 + parts[i + 1];
            }
            el.setAttribute(n, out);
          });
        }
      }
      for (const n of ['fill', 'stroke']) {
        const b0 = el.getAttribute(n);
        if (o.a[n] === b0) continue;
        const a = parseColor(o.a[n]), b = parseColor(b0);
        if (!a || !b) continue;
        items.push(t => {
          if (t >= 1) { el.setAttribute(n, b0); return; }
          const e = easeOut(t);
          el.setAttribute(n, `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * e)).join(',')})`);
        });
      }
    });
    // HTML rows keyed by area (the map's ranking): slide to the new place, grow the bar, roll the number
    before.card.querySelectorAll('[data-area]').forEach(el => {
      if (el.closest('svg')) return;
      const o = before.html.get(el.getAttribute('data-area'));
      if (!o || o.el === el) return;
      const dy = o.top - el.getBoundingClientRect().top;
      if (Math.abs(dy) > 0.5) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 560, easing: SPRING_EASE });
      const bar = el.querySelector('.bar > i');
      if (bar && o.w && o.w !== bar.style.width) bar.animate([{ width: o.w }, { width: bar.style.width }], { duration: 560, easing: SPRING_EASE });
      const val = el.querySelector('b');
      if (val && o.v && o.v !== val.textContent) { const tw = textTween(val, o.v, val.textContent); if (tw) items.push(tw); }
    });
    if (!items.length) return;
    const t0 = performance.now(), dur = 560;
    items.forEach(f => f(0));
    const tick = t => {
      const k = Math.min(1, (t - t0) / dur);
      items.forEach(f => f(k));
      c.morph = k < 1 ? requestAnimationFrame(tick) : 0;
    };
    c.morph = requestAnimationFrame(tick);
  }
  function redraw(c) {
    const w = Math.floor(c.host.clientWidth);
    if (!w) return;
    let before = null;
    if (!morphOff && !RMQ.matches && c.w === w && !document.hidden && c.host.querySelector('svg')) {
      const r = c.host.getBoundingClientRect();
      if (r.bottom > -200 && r.top < innerHeight + 200) before = snapMarks(c.host);
    }
    if (c.morph) { cancelAnimationFrame(c.morph); c.morph = 0; }
    c.w = w; c.draw(w); fixRole(c.host);
    if (before) morphFrom(c, before);
  }
  // range sliders show their fill up to the thumb
  function rangeFill(el) {
    if (!el) return;
    const lo = Number(el.min || 0), hi = Number(el.max || 100);
    el.style.setProperty('--p', `${((Number(el.value) - lo) / (hi - lo || 1)) * 100}%`);
  }
  function fixRole(host) { const s = host.querySelector(':scope > svg'); if (s && s.querySelector('[tabindex]')) s.setAttribute('role', 'group'); }

  // ---------- shared state ----------
  const state = { type: 'All', allTypes: false, year: 2024, channel: 'All', area: 'Hyde Park', compare: null, source: 'All', unit: 'day', metric: 'share', gap: 0 };

  // ---------- line chart (V1 and demand) ----------
  function lineChart(c, w, o) {
    const H = o.height || 260, m = { t: o.peaks ? 34 : 16, r: 16, b: 30, l: 54 };
    const iw = w - m.l - m.r, ih = H - m.t - m.b;
    const all = o.series.flatMap(s => s.values);
    const lo = Math.min(...all), hi = Math.max(...all);
    const pad = (hi - lo) * 0.15 || hi * 0.1 || 1;
    const dom = niceDomain(Math.max(0, lo - pad), hi + pad * 0.2, 4);
    const x = i => m.l + (iw * i) / 11;
    const y = scale(dom.lo, dom.hi, m.t + ih, m.t);
    const svg = newSvg(c.host, w, H, o.label);
    dom.ticks.forEach(t => {
      svgEl('line', { class: t === dom.lo ? 'baseline' : 'gridline', x1: m.l, x2: w - m.r, y1: y(t), y2: y(t) }, svg);
      text(svg, m.l - 8, y(t) + 4, o.tickFmt(t), 'tick', { 'text-anchor': 'end' });
    });
    MON.forEach((mn, i) => { if (w < 460 && i % 2) return; text(svg, x(i), H - 9, mn, 'tick', { 'text-anchor': 'middle' }); });
    const cross = svgEl('line', { y1: m.t, y2: m.t + ih, stroke: C.ink, 'stroke-opacity': 0.28, visibility: 'hidden' }, svg);
    o.series.forEach(s => {
      svgEl('path', {
        d: s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''),
        fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round'
      }, svg);
    });
    if (o.peaks) {
      const placed = [];
      o.series.forEach(s => {
        const i = s.values.indexOf(Math.max(...s.values));
        const cx = x(i), cy = y(s.values[i]);
        svgEl('circle', { cx, cy, r: 8, fill: 'none', stroke: s.color, 'stroke-width': 2 }, svg);
        let ly = cy - 14;
        if (placed.some(p => Math.abs(p.x - cx) < 120 && Math.abs(p.y - ly) < 16)) ly = cy + 26;
        const anchor = cx > w - 90 ? 'end' : cx < m.l + 70 ? 'start' : 'middle';
        text(svg, cx, ly, `${s.name} peak: ${MON[i]}`, 'lbl halo', { 'text-anchor': anchor });
        placed.push({ x: cx, y: ly });
      });
    }
    const dots = o.series.map(s => svgEl('circle', { r: 4.5, fill: s.color, stroke: C.surface, 'stroke-width': 2, visibility: 'hidden' }, svg));
    const hit = svgEl('rect', { class: 'hit', x: m.l - 12, y: m.t, width: iw + 24, height: ih, tabindex: 0, 'aria-label': 'Chart: use the left and right arrow keys to read each month' }, svg);
    let cur = -1;
    const set = (i, cx, cy) => {
      cur = i;
      cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
      dots.forEach((d, k) => { d.setAttribute('cx', x(i)); d.setAttribute('cy', y(o.series[k].values[i])); d.setAttribute('visibility', 'visible'); });
      showTip(o.tipTitle(i), o.tipRows(i), cx, cy);
      if (o.onIndex) o.onIndex(i);
    };
    const clear = () => {
      cur = -1; cross.setAttribute('visibility', 'hidden'); dots.forEach(d => d.setAttribute('visibility', 'hidden')); hideTip();
      if (o.onIndex) o.onIndex(-1);
    };
    const at = cx => { const r = svg.getBoundingClientRect(); return Math.max(0, Math.min(11, Math.round(((cx - r.left - m.l) / iw) * 11))); };
    hit.addEventListener('pointermove', e => set(at(e.clientX), e.clientX, e.clientY));
    hit.addEventListener('pointerdown', e => set(at(e.clientX), e.clientX, e.clientY));
    hit.addEventListener('pointerleave', clear);
    hit.addEventListener('blur', clear);
    hit.addEventListener('keydown', e => {
      if ((e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') || presenting) return;
      e.preventDefault();
      const i = cur < 0 ? 0 : Math.max(0, Math.min(11, cur + (e.key === 'ArrowRight' ? 1 : -1)));
      const r = svg.getBoundingClientRect();
      set(i, r.left + x(i), r.top + m.t + 20);
    });
    if (o.onIndex) o.onIndex(-1);
  }

  // =====================================================================
  // Backlog (Q1–Q3, dashboard page 1). Transportation Department only.
  // =====================================================================
  const T = B.transportation;
  const TYPES = Object.keys(T).filter(k => k !== 'All');
  const yearTotal = (type, yi, f) => { let s = 0; for (let mo = 0; mo < 12; mo++) s += T[type][yi * 12 + mo][f]; return s; };
  const otherTotal = (yi, f) => yearTotal('All', yi, f) - yearTotal('Parking Enforcement', yi, f);
  const change = type => yearTotal(type, 1, F.overdue) - yearTotal(type, 0, F.overdue);
  const typeLabel = t => (t === 'All' ? 'Transportation, all types' : t);

  const typeSelect = $('#type-select');
  (function fillTypes() {
    const opt = (v, l) => { const o = document.createElement('option'); o.value = v; o.textContent = l; return o; };
    typeSelect.appendChild(opt('All', 'All Transportation types'));
    const g1 = document.createElement('optgroup');
    g1.label = 'On the dashboard (top 5 increases)';
    B.dashboardTypes.forEach(t => g1.appendChild(opt(t, t)));
    const g2 = document.createElement('optgroup');
    g2.label = 'Other Transportation types';
    TYPES.filter(t => !B.dashboardTypes.includes(t)).sort((a, b) => a.localeCompare(b)).forEach(t => g2.appendChild(opt(t, t)));
    typeSelect.append(g1, g2);
    typeSelect.addEventListener('change', () => setType(typeSelect.value));
  })();
  function setType(t) {
    state.type = t;
    typeSelect.value = t;
    if (t !== 'All' && !B.dashboardTypes.includes(t)) state.allTypes = true;
    redraw(v8); drawV2(); drawV3(); redraw(v1); drawMonthTable(); updateChips();
  }

  // V8: change in overdue open requests by month opened
  const v8 = chart($('#v8'), w => {
    const rows = T[state.type];
    const d = MON.map((_, i) => rows[12 + i][F.overdue] - rows[i][F.overdue]);
    const total = sum(d);
    $('#v8-sub').textContent = `2024 minus 2023 · ${typeLabel(state.type)}`;
    const H = 330, m = { t: 22, r: 6, b: 30, l: 58 };
    const iw = w - m.l - m.r, ih = H - m.t - m.b;
    const lo = Math.min(0, ...d), hi = Math.max(0, ...d);
    const dom = niceDomain(lo, hi > lo ? hi : lo + 10, 5);
    const y = scale(dom.lo, dom.hi, m.t + ih, m.t);
    const svg = newSvg(v8.host, w, H, `Column chart of the change in overdue open requests by month opened, ${typeLabel(state.type)}. Net change ${signed(total)}.`);
    dom.ticks.forEach(t => {
      if (t !== 0) svgEl('line', { class: 'gridline', x1: m.l, x2: w - m.r, y1: y(t), y2: y(t) }, svg);
      text(svg, m.l - 8, y(t) + 4, signed(t), 'tick', { 'text-anchor': 'end' });
    });
    const band = iw / 12, bw = Math.min(24, band * 0.62);
    // mark June–December only when this type's data show it: every month from June up, January–May small
    const surge = d.slice(5).every(v => v > 0) && Math.max(...d.slice(0, 5)) < Math.min(...d.slice(5)) * 0.25 && sum(d.slice(5)) >= 50;
    if (surge) surgeBand(svg, m.l + band * 5, m.l + iw, m.t, m.t + ih);
    const big = d.map((v, i) => [Math.abs(v), i]).sort((a, b) => b[0] - a[0]).slice(0, 2).filter(o => o[0] > 0).map(o => o[1]);
    const readout = $('#v8-readout');
    const resetReadout = () => {
      readout.innerHTML = `January–May <b>${signed(sum(d.slice(0, 5)))}</b> · June–December <b>${signed(sum(d.slice(5)))}</b> · net <b>${signed(total)}</b> overdue open`;
    };
    d.forEach((v, i) => {
      const x0 = m.l + band * i, cx = x0 + band / 2;
      const g = svgEl('g', null, svg);
      svgEl('rect', { class: 'hover-band', x: x0, y: m.t, width: band, height: ih }, g);
      const p = vbar(cx - bw / 2, bw, y(0), y(v));
      if (p) svgEl('path', { d: p, fill: v >= 0 ? C.up : C.down }, g);
      if (big.includes(i)) text(g, cx, v >= 0 ? y(v) - 7 : y(v) + 16, signed(v), 'lbl', { 'text-anchor': 'middle' });
      text(svg, cx, H - 9, w < 460 ? MON[i][0] : MON[i], 'tick', { 'text-anchor': 'middle' });
      const hit = svgEl('rect', { class: 'hit', x: x0, y: m.t, width: band, height: ih }, svg);
      const a = rows[i][F.overdue], b = rows[12 + i][F.overdue];
      hover(hit, `${MONTH[i]} openings, overdue open`, () => [
        { k: '2023', v: num(a), c: C.y2023 }, { k: '2024', v: num(b), c: C.y2024 }, { k: 'Change', v: signed(v) }
      ], () => { g.classList.add('is-active'); readout.innerHTML = `${MONTH[i]}: <b>${num(a)}</b> in 2023 → <b>${num(b)}</b> in 2024 (${signed(v)})`; },
      () => { g.classList.remove('is-active'); resetReadout(); });
    });
    svgEl('line', { class: 'baseline', x1: m.l, x2: w - m.r, y1: y(0), y2: y(0) }, svg);
    if (surge) surgeNote(svg, m.l + band * 5, m.t + 13, m.l + 4);
    resetReadout();
  });

  // V2: change by request type
  function drawV2() {
    const host = $('#v2');
    const list = (state.allTypes ? TYPES : B.dashboardTypes).map(t => ({ t, d: change(t) })).sort((a, b) => b.d - a.d || a.t.localeCompare(b.t));
    const max = Math.max(1, ...list.map(o => Math.abs(o.d)));
    host.textContent = '';
    list.forEach(({ t, d }) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-pressed', String(state.type === t));
      const wp = d === 0 ? 0 : Math.max(0.8, (Math.abs(d) / max) * 100);
      b.innerHTML = `<span>${esc(t)}</span><span class="v">${signed(d)}</span><span class="bar" aria-hidden="true"><i style="--w:${wp}%;--c:${d >= 0 ? C.up : C.down}"></i></span>`;
      b.addEventListener('click', () => setType(state.type === t ? 'All' : t));
      host.appendChild(b);
    });
    $('#v2-more').textContent = state.allTypes ? 'Show only the dashboard’s list' : `Show all ${TYPES.length} Transportation types`;
    $('#v2-sub').textContent = state.allTypes
      ? `All ${TYPES.length} Transportation request types, 2024 minus 2023. Click a type to filter.`
      : 'The five largest increases among Transportation types, as on the dashboard. Click a type to filter.';
    const r = $('#v2-readout');
    if (state.type === 'All') {
      r.innerHTML = `Parking Enforcement alone added <b>${num(change('Parking Enforcement'))}</b>; all other Transportation types together changed by <b>${signed(otherTotal(1, F.overdue) - otherTotal(0, F.overdue))}</b>.`;
    } else {
      r.innerHTML = `${esc(state.type)}: <b>${num(yearTotal(state.type, 0, F.overdue))}</b> overdue open in 2023 → <b>${num(yearTotal(state.type, 1, F.overdue))}</b> in 2024. <button class="textbtn" type="button" id="v2-clear" style="padding:0 0 0 6px">Clear</button>`;
      $('#v2-clear').addEventListener('click', () => setType('All'));
    }
  }
  $('#v2-more').addEventListener('click', () => {
    state.allTypes = !state.allTypes;
    if (!state.allTypes && state.type !== 'All' && !B.dashboardTypes.includes(state.type)) setType('All');
    else drawV2();
  });

  // V3: outcome of requests with a target (tall segmented bars)
  const SEGS = [['On time', C.onTime, 'dark'], ['Closed late', C.late, 'light'], ['Open past target', C.open, 'dark']];
  function drawV3() {
    const host = $('#v3');
    host.textContent = '';
    $('#v3-sub').textContent = `${typeLabel(state.type)} · share of requests with a City target date, by year opened`;
    YEARS.forEach((yr, yi) => {
      const tg = yearTotal(state.type, yi, F.targeted), ot = yearTotal(state.type, yi, F.on_time), od = yearTotal(state.type, yi, F.overdue);
      const vals = [ot, tg - ot - od, od];
      const wrap = document.createElement('div');
      wrap.className = 'outcome';
      wrap.innerHTML = `<div class="outcome-head"><span><b>${yr}</b> · ${num(tg)} with a target</span><span>On time <b>${pct(ot, tg)}</b> · open past target <b>${pct(od, tg)}</b></span></div>`;
      const stack = document.createElement('div');
      stack.className = 'stack';
      if (!tg) stack.innerHTML = '<span class="note">No requests with a target</span>';
      else vals.forEach((v, k) => {
        if (v <= 0) return;
        const s = document.createElement('div');
        s.className = SEGS[k][2];
        s.style.flex = `${v} 1 0`;
        s.style.background = SEGS[k][1];
        s.tabIndex = 0;
        s.setAttribute('aria-label', `${yr}, ${SEGS[k][0]}: ${num(v)} of ${num(tg)}, ${pct(v, tg)}`);
        if (v / tg >= 0.07) s.textContent = pct(v, tg);
        hover(s, `${yr} openings · ${typeLabel(state.type)}`, () => [{ k: SEGS[k][0], v: pct(v, tg), c: SEGS[k][1] }, { k: 'Requests', v: `${num(v)} of ${num(tg)}` }]);
        stack.appendChild(s);
      });
      wrap.appendChild(stack);
      host.appendChild(wrap);
    });
    $('#v3-legend').innerHTML = SEGS.map(s => `<span><i style="--c:${s[1]}"></i>${s[0]}</span>`).join('');
    const tg = [0, 1].map(yi => yearTotal(state.type, yi, F.targeted));
    if (tg[0] && tg[1]) {
      const on = [0, 1].map(yi => (100 * yearTotal(state.type, yi, F.on_time)) / tg[yi]);
      const od = [0, 1].map(yi => (100 * yearTotal(state.type, yi, F.overdue)) / tg[yi]);
      const dir = round(on[1] - on[0], 1) < 0 ? 'fell' : 'rose';
      $('#v3-readout').innerHTML = `On time ${dir} <b>${num(Math.abs(on[1] - on[0]), 1)} points</b> (${num(on[0], 1)}% to ${num(on[1], 1)}%). Open past target went from <b>${num(od[0], 1)}%</b> to <b>${num(od[1], 1)}%</b>.`;
    } else $('#v3-readout').textContent = '';
  }

  // V1: monthly requests opened
  const v1 = chart($('#v1'), w => {
    const all = state.type === 'All';
    const rows = T[state.type];
    const a = all ? B.city.All.slice(0, 12) : rows.slice(0, 12).map(r => r[F.cases]);
    const b = all ? B.city.All.slice(12, 24) : rows.slice(12).map(r => r[F.cases]);
    const sa = sum(a), sb = sum(b);
    $('#v1-sub').textContent = all
      ? `All departments, citywide (the dashboard’s default). Volume was flat: ${num(sa)} requests in 2023 vs. ${num(sb)} in 2024.`
      : `${state.type}, Transportation Department: ${num(sa)} in 2023 vs. ${num(sb)} in 2024.`;
    const readout = $('#v1-readout');
    lineChart(v1, w, {
      height: 260,
      label: `Line chart of monthly requests opened, ${all ? 'all departments' : state.type}, 2023 and 2024.`,
      series: [{ name: '2023', color: C.y2023, values: a }, { name: '2024', color: C.y2024, values: b }],
      tickFmt: kfmt,
      tipTitle: i => `${MONTH[i]} openings`,
      tipRows: i => [{ k: '2023', v: num(a[i]), c: C.y2023 }, { k: '2024', v: num(b[i]), c: C.y2024 }, { k: 'Change', v: signed(b[i] - a[i]) }],
      onIndex: i => {
        readout.innerHTML = i < 0
          ? `Year totals: <b>${num(sa)}</b> in 2023 · <b>${num(sb)}</b> in 2024 · change <b>${signed(sb - sa)}</b>`
          : `${MONTH[i]}: <b>${num(a[i])}</b> in 2023 → <b>${num(b[i])}</b> in 2024`;
      }
    });
  });

  // Monthly table for the selected type
  function drawMonthTable() {
    const rows = T[state.type];
    const cell = (r, f) => num(r[f]);
    let html = `<table><caption>${esc(typeLabel(state.type))}, Transportation Department, by month opened. On time is a share of requests with a target.</caption>
      <thead><tr><th>Month</th><th>Requests 2023</th><th>Requests 2024</th><th>Overdue open 2023</th><th>Overdue open 2024</th><th>Change</th><th>On time 2023</th><th>On time 2024</th></tr></thead><tbody>`;
    MON.forEach((mn, i) => {
      const a = rows[i], b = rows[12 + i];
      html += `<tr><td>${MONTH[i]}</td><td>${cell(a, F.cases)}</td><td>${cell(b, F.cases)}</td><td>${cell(a, F.overdue)}</td><td>${cell(b, F.overdue)}</td><td>${signed(b[F.overdue] - a[F.overdue])}</td><td>${pct(a[F.on_time], a[F.targeted])}</td><td>${pct(b[F.on_time], b[F.targeted])}</td></tr>`;
    });
    const t = (yi, f) => yearTotal(state.type, yi, f);
    html += `<tr class="total"><th scope="row">Year</th><td>${num(t(0, F.cases))}</td><td>${num(t(1, F.cases))}</td><td>${num(t(0, F.overdue))}</td><td>${num(t(1, F.overdue))}</td><td>${signed(t(1, F.overdue) - t(0, F.overdue))}</td><td>${pct(t(0, F.on_time), t(0, F.targeted))}</td><td>${pct(t(1, F.on_time), t(1, F.targeted))}</td></tr></tbody></table>`;
    $('#month-table').innerHTML = html;
  }

  // Q3: recorded closure within 30 days (dumbbell). Fixed scope, not filtered.
  const thirty = chart($('#thirty'), w => {
    const groups = [
      ['Transportation, all types', yi => [yearTotal('All', yi, F.within), yearTotal('All', yi, F.eligible)]],
      ['Parking Enforcement', yi => [yearTotal('Parking Enforcement', yi, F.within), yearTotal('Parking Enforcement', yi, F.eligible)]],
      ['Other Transportation types', yi => [otherTotal(yi, F.within), otherTotal(yi, F.eligible)]]
    ];
    const narrow = w < 560;
    const lw = narrow ? 0 : 200, rowH = narrow ? 62 : 50, top = 6;
    const x0 = lw + 52, x1 = w - 52;
    const x = scale(50, 100, x0, x1);
    const H = top + rowH * 3 + 28;
    const svg = newSvg(thirty.host, w, H, 'Dot chart of the share of requests with a recorded closure within 30 days, 2023 vs. 2024.');
    [50, 60, 70, 80, 90, 100].forEach(t => {
      svgEl('line', { class: t === 50 ? 'baseline' : 'gridline', x1: x(t), x2: x(t), y1: top, y2: top + rowH * 3 }, svg);
      text(svg, x(t), H - 8, `${t}%`, 'tick', { 'text-anchor': 'middle' });
    });
    groups.forEach(([name, get], k) => {
      const [wa, ea] = get(0), [wb, eb] = get(1);
      const va = (100 * wa) / ea, vb = (100 * wb) / eb;
      const cy = top + rowH * k + (narrow ? 42 : rowH / 2);
      if (narrow) text(svg, 0, cy - 18, name, 'lbl-soft halo');
      else text(svg, 0, cy + 4, name, 'lbl-soft');
      svgEl('line', { x1: x(Math.min(va, vb)), x2: x(Math.max(va, vb)), y1: cy, y2: cy, stroke: C.link, 'stroke-width': 2 }, svg);
      [[va, C.y2023, wa, ea], [vb, C.y2024, wb, eb]].forEach(([v, col]) => svgEl('circle', { cx: x(v), cy, r: 6, fill: col, stroke: C.surface, 'stroke-width': 2 }, svg));
      const hiV = Math.max(va, vb), loV = Math.min(va, vb);
      text(svg, x(hiV) + 11, cy + 4, num(hiV, 1) + '%', 'lbl halo');
      text(svg, x(loV) - 11, cy + 4, num(loV, 1) + '%', 'lbl halo', { 'text-anchor': 'end' });
      const hit = svgEl('rect', { class: 'hit', x: 0, y: top + rowH * k, width: w, height: rowH }, svg);
      hover(hit, name, () => [
        { k: '2023', v: `${num(wa)} of ${num(ea)} (${num(va, 1)}%)`, c: C.y2023 },
        { k: '2024', v: `${num(wb)} of ${num(eb)} (${num(vb, 1)}%)`, c: C.y2024 }
      ]);
    });
  });

  // =====================================================================
  // Neighborhoods (Q4–Q5, dashboard page 2). Parking Enforcement, 17 areas.
  // =====================================================================
  // Each area has three rows per year: All, Public and Staff. All is already Public + Staff
  // (tools/check_data.py checks this), so a view reads exactly one channel and never sums them.
  function areaRows(year = state.year, channel = state.channel) {
    if (!CHANNEL[channel]) throw new Error(`Unknown channel: ${channel}`);
    const rows = B.areas.filter(a => a.year === year && a.channel === channel)
      .map(a => Object.assign({}, a, { name: short(a.area), share: a.targeted ? a.overdue / a.targeted : 0, onTime: a.targeted ? a.on_time / a.targeted : 0 }));
    [...rows].sort((a, b) => b.median_hours - a.median_hours).forEach((r, i) => { r.timeRank = i + 1; });
    [...rows].sort((a, b) => b.share - a.share).forEach((r, i) => { r.overdueRank = i + 1; });
    return rows;
  }
  const diamond = r => (r.timed < 300 ? ' ◆' : '');
  const areaTip = r => [
    { k: 'Median hours to close', v: `${num(r.median_hours, 2)} h` },
    { k: 'Overdue share', v: `${num(r.share * 100, 2)}% (${num(r.overdue)} of ${num(r.targeted)})` },
    { k: 'On time', v: pct(r.on_time, r.targeted) },
    { k: 'Timed closures', v: num(r.timed) + diamond(r) },
    { k: 'Rank', v: `#${r.timeRank} slowest · #${r.overdueRank} overdue share` }
  ];
  function pickArea(a) { state.area = a; drawInspect(); drawAreaTable(); markSelected(); updateChips(); }

  // label placement that avoids other labels and stays in the plot
  function placeLabel(svg, placed, cx, cy, r, str, cls, bounds, force, obstacles = []) {
    const t = text(svg, 0, 0, str, cls);
    const bb = t.getBBox();
    const cands = [[cx + r + 5, cy + 4, 'start'], [cx - r - 5, cy + 4, 'end'], [cx, cy - r - 6, 'middle'], [cx, cy + r + 15, 'middle']];
    const hits = box => placed.concat(obstacles).some(p => !(box.r < p.l || box.l > p.r || box.b < p.t || box.t > p.b));
    for (const [tx, ty, an] of cands) {
      const l = an === 'start' ? tx : an === 'end' ? tx - bb.width : tx - bb.width / 2;
      const box = { l: l - 3, r: l + bb.width + 3, t: ty - bb.height + 1, b: ty + 5 };
      if (box.l < bounds.l || box.r > bounds.r || box.t < bounds.t || box.b > bounds.b) continue;
      if (hits(box)) continue;
      t.setAttribute('x', tx); t.setAttribute('y', ty); t.setAttribute('text-anchor', an);
      placed.push(box);
      return t;
    }
    if (force) {
      const fit = cands.find(([tx, , an]) => { const l = an === 'start' ? tx : an === 'end' ? tx - bb.width : tx - bb.width / 2; return l >= bounds.l && l + bb.width <= bounds.r; }) || cands[0];
      t.setAttribute('x', fit[0]); t.setAttribute('y', fit[1]); t.setAttribute('text-anchor', fit[2]);
      return t;
    }
    t.remove();
    return null;
  }

  // V9: slow closures vs. overdue share
  let selRing = null, cmpRing = null, v9pos = {};
  const v9 = chart($('#v9'), w => {
    const rows = areaRows();
    const H = Math.round(Math.min(460, Math.max(340, w * 0.68))), m = { t: 22, r: 18, b: 46, l: 58 };
    const svg = newSvg(v9.host, w, H, `Bubble chart of median hours to close against overdue share for 17 areas, ${state.year}, ${CHANNEL[state.channel]}.`);
    const yd = niceDomain(0, Math.max(...rows.map(r => r.share * 100)), 5);
    // decimal ticks (e.g. 0.75%) are wider, so give them room before the rotated axis title
    const tickW = Math.max(...yd.ticks.map(t => { const e = text(svg, 0, 0, `${t}%`, 'tick'); const wd = e.getBBox().width; e.remove(); return wd; }));
    m.l = Math.max(m.l, Math.ceil(tickW) + 28);
    const iw = w - m.l - m.r, ih = H - m.t - m.b;
    const xd = niceDomain(0, Math.max(...rows.map(r => r.median_hours)), 5);
    const x = scale(0, xd.hi, m.l, m.l + iw), y = scale(0, yd.hi, m.t + ih, m.t);
    yd.ticks.forEach(t => {
      svgEl('line', { class: t === 0 ? 'baseline' : 'gridline', x1: m.l, x2: m.l + iw, y1: y(t), y2: y(t) }, svg);
      text(svg, m.l - 8, y(t) + 4, `${t}%`, 'tick', { 'text-anchor': 'end' });
    });
    xd.ticks.forEach(t => text(svg, x(t), m.t + ih + 18, num(t), 'tick', { 'text-anchor': 'middle' }));
    text(svg, m.l + iw / 2, H - 6, 'Median hours to close', 'axis-title', { 'text-anchor': 'middle' });
    text(svg, 0, 0, 'Overdue share', 'axis-title', { 'text-anchor': 'middle', transform: `translate(14 ${m.t + ih / 2}) rotate(-90)` });
    const ax = sum(rows.map(r => r.median_hours)) / rows.length, ay = sum(rows.map(r => r.share * 100)) / rows.length;
    svgEl('line', { x1: x(ax), x2: x(ax), y1: m.t, y2: m.t + ih, stroke: C.ref, 'stroke-width': 1 }, svg);
    svgEl('line', { x1: m.l, x2: m.l + iw, y1: y(ay), y2: y(ay), stroke: C.ref, 'stroke-width': 1 }, svg);
    const placed = [];
    const bounds = { l: m.l + 2, r: m.l + iw, t: 0, b: m.t + ih - 2 };
    const avgX = text(svg, x(ax) + 5, m.t - 8, `Average ${num(ax, 1)} h`, 'lbl-soft', { 'text-anchor': x(ax) > m.l + iw - 110 ? 'end' : 'start' });
    const bx = avgX.getBBox(); placed.push({ l: bx.x, r: bx.x + bx.width, t: bx.y, b: bx.y + bx.height });
    const avgY = text(svg, m.l + iw, y(ay) - 6, `Average ${num(ay, 1)}%`, 'lbl-soft halo', { 'text-anchor': 'end' });
    const by = avgY.getBBox(); placed.push({ l: by.x, r: by.x + by.width, t: by.y, b: by.y + by.height });
    const maxOd = Math.max(...rows.map(r => r.overdue)) || 1;
    const rad = r => 4 + 15 * Math.sqrt(r.overdue / maxOd);
    v9pos = {};
    const order = [...rows].sort((a, b) => (HIGHLIGHT.has(a.area) - HIGHLIGHT.has(b.area)) || b.overdue - a.overdue);
    order.forEach(r => {
      const cx = x(r.median_hours), cy = y(r.share * 100), rr = rad(r);
      v9pos[r.area] = { cx, cy, r: rr };
      svgEl('circle', { cx, cy, r: rr, fill: HIGHLIGHT.has(r.area) ? C.hi : C.other, 'fill-opacity': HIGHLIGHT.has(r.area) ? 0.95 : 0.9, stroke: C.surface, 'stroke-width': 1.5, 'data-area': r.area }, svg);
    });
    selRing = svgEl('circle', { fill: 'none', stroke: C.ink, 'stroke-width': 1.5, 'pointer-events': 'none' }, svg);
    cmpRing = svgEl('circle', { fill: 'none', stroke: C.ink, 'stroke-width': 1.5, 'stroke-dasharray': '3 3', 'pointer-events': 'none' }, svg);
    const labelled = ['Hyde Park', 'West Roxbury', 'South Boston / South Boston Waterfront', 'Jamaica Plain', 'Roslindale'];
    labelled.forEach(a => {
      const r = rows.find(o => o.area === a), p = v9pos[a];
      const obstacles = Object.keys(v9pos).filter(k => k !== a).map(k => { const q = v9pos[k], s = q.r * 0.8; return { l: q.cx - s, r: q.cx + s, t: q.cy - s, b: q.cy + s }; });
      if (r) placeLabel(svg, placed, p.cx, p.cy, p.r, r.name + diamond(r), HIGHLIGHT.has(a) ? 'lbl halo' : 'lbl-soft halo', bounds, HIGHLIGHT.has(a), obstacles);
    });
    // quadrant notes: tried in a few spots inside their quadrant, dropped if every spot touches a bubble or label
    const xa = x(ax), ya = y(ay);
    const quad = (str, cands, inside) => {
      const t = text(svg, 0, 0, str, 'quad halo');
      for (const [qx, qy, an] of cands) {
        t.setAttribute('x', qx); t.setAttribute('y', qy); t.setAttribute('text-anchor', an);
        const b = t.getBBox();
        if (!b.width) return;
        const box = { l: b.x - 3, r: b.x + b.width + 3, t: b.y - 2, b: b.y + b.height + 2 };
        const clash = !inside(box) || placed.some(o => o.l < box.r && o.r > box.l && o.t < box.b && o.b > box.t)
          || Object.values(v9pos).some(q => q.cx + q.r + 2 > box.l && q.cx - q.r - 2 < box.r && q.cy + q.r + 2 > box.t && q.cy - q.r - 2 < box.b);
        if (!clash) { placed.push(box); return; }
      }
      t.remove();
    };
    const L = m.l + 6, R = m.l + iw - 6, T0 = m.t + 15, B0 = m.t + ih - 8;
    quad('Slow & often overdue', [[R, T0, 'end'], [xa + 8, T0, 'start'], [R, ya - 10, 'end'], [xa + 8, ya - 10, 'start']],
      b => b.l >= xa + 2 && b.r <= m.l + iw && b.t >= m.t && b.b <= ya - 2);
    quad('Faster, lower share', [[L, B0, 'start'], [xa - 8, B0, 'end'], [L, ya + 18, 'start'], [xa - 8, ya + 18, 'end']],
      b => b.r <= xa - 2 && b.l >= m.l && b.t >= ya + 2 && b.b <= m.t + ih);
    order.slice().reverse().forEach(r => {
      const p = v9pos[r.area];
      const hit = svgEl('circle', { class: 'hit', cx: p.cx, cy: p.cy, r: Math.max(12, p.r + 3), tabindex: 0, 'aria-label': `${r.area}: ${num(r.median_hours, 2)} hours, ${num(r.share * 100, 2)}% overdue` }, svg);
      hover(hit, r.area, () => areaTip(r), () => crossHL(r.area), () => crossHL(null));
      hit.addEventListener('click', () => pickArea(r.area));
      hit.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickArea(r.area); } });
    });
    markSelected();
  });
  function markSelected() {
    const ring = (el, a) => {
      const p = a && v9pos[a];
      if (!el) return;
      if (!p) { el.setAttribute('r', 0); return; }
      el.setAttribute('cx', p.cx); el.setAttribute('cy', p.cy); el.setAttribute('r', p.r + 4);
    };
    ring(selRing, state.area);
    ring(cmpRing, state.compare && state.compare !== state.area ? state.compare : null);
    markTiles();
  }

  // Area inspector
  function drawInspect(focus) {
    const rows = areaRows();
    const r = rows.find(a => a.area === state.area) || rows[0];
    const c = state.compare && state.compare !== r.area ? rows.find(a => a.area === state.compare) : null;
    const opts = (cur, none) => (none ? `<option value="">Nothing</option>` : '') + [...rows].sort((a, b) => a.area.localeCompare(b.area))
      .map(a => `<option value="${esc(a.area)}"${a.area === cur ? ' selected' : ''}>${esc(a.area)}</option>`).join('');
    $('#inspect-sub').textContent = `${state.year} · ${CHANNEL[state.channel]}. Pick an area here or click a bubble${c ? '. The dashed ring marks the second area.' : '; add a second area to compare.'}`;
    const pick = `<div class="inspect-pick"><label class="field">Area <select id="area-select">${opts(r.area)}</select></label><label class="field">Compare with <select id="cmp-select">${opts(c ? c.area : '', true)}</select></label></div>`;
    if (!c) {
      $('#inspect').innerHTML = `${pick}
      <div class="row"><span>Median hours to close<small>${num(r.timed)} timed closures${r.timed < 300 ? ' ◆ fewer than 300' : ''} · #${r.timeRank} of 17 (1 = slowest)</small></span><b>${num(r.median_hours, 2)} h</b></div>
      <div class="row"><span>Overdue share<small>${num(r.overdue)} overdue of ${num(r.targeted)} with a target · #${r.overdueRank} of 17</small></span><b>${num(r.share * 100, 2)}%</b></div>
      <div class="row"><span>On-time rate<small>${num(r.on_time)} of ${num(r.targeted)} closed by the target</small></span><b>${pct(r.on_time, r.targeted)}</b></div>
      <div class="row"><span>Parking Enforcement requests<small>Opened in ${state.year}, ${CHANNEL[state.channel]}</small></span><b>${num(r.cases)}</b></div>`;
    } else {
      const M = [
        ['Median hours to close', a => `${num(a.median_hours, 2)} h`, a => `#${a.timeRank} of 17${a.timed < 300 ? ' ◆' : ''}`],
        ['Overdue share', a => `${num(a.share * 100, 2)}%`, a => `${num(a.overdue)} of ${num(a.targeted)}`],
        ['On-time rate', a => pct(a.on_time, a.targeted), a => `${num(a.on_time)} of ${num(a.targeted)}`],
        ['Parking Enforcement requests', a => num(a.cases), a => `opened in ${state.year}`]
      ];
      $('#inspect').innerHTML = `${pick}<div class="cmp-head"><span></span><b>${esc(short(r.area))}</b><b>${esc(short(c.area))}</b></div>`
        + M.map(([k, v, sm]) => `<div class="row cmp"><span>${k}</span><b>${v(r)}<small>${sm(r)}</small></b><b>${v(c)}<small>${sm(c)}</small></b></div>`).join('');
    }
    const sel = $('#area-select');
    sel.addEventListener('change', () => { pickArea(sel.value); $('#area-select').focus(); });
    $('#cmp-select').addEventListener('change', e => { state.compare = e.target.value || null; drawInspect(); markSelected(); updateChips(); $('#cmp-select').focus(); });
    if (focus) sel.focus();
  }

  // V6: on-time rate by area
  const v6 = chart($('#v6'), w => {
    const rows = areaRows().sort((a, b) => b.onTime - a.onTime);
    const narrow = w < 460, lw = narrow ? 124 : 172, rowH = 26, bh = 14, top = 4, right = 58;
    const H = top + rows.length * rowH + 26;
    const xd = niceDomain(0, Math.max(...rows.map(r => r.onTime * 100)), 4);
    const x = scale(0, xd.hi, lw, w - right);
    const svg = newSvg(v6.host, w, H, `Bar chart of on-time rate by area, ${state.year}, ${CHANNEL[state.channel]}.`);
    xd.ticks.forEach(t => {
      svgEl('line', { class: t === 0 ? 'baseline' : 'gridline', x1: x(t), x2: x(t), y1: top, y2: top + rows.length * rowH }, svg);
      text(svg, x(t), H - 8, `${t}%`, 'tick', { 'text-anchor': 'middle' });
    });
    rows.forEach((r, i) => {
      const y0 = top + i * rowH, mid = y0 + rowH / 2;
      const hl = HIGHLIGHT.has(r.area);
      const g = svgEl('g', { 'data-area': r.area }, svg);
      text(g, lw - 8, mid + 4, r.name + diamond(r), hl ? 'lbl' : 'lbl-soft', { 'text-anchor': 'end' });
      const p = hbar(x(0), x(r.onTime * 100), mid - bh / 2, bh);
      if (p) svgEl('path', { d: p, fill: hl ? C.hi : C.other }, g);
      text(g, x(r.onTime * 100) + 6, mid + 4, pct(r.on_time, r.targeted), 'lbl');
      const hit = svgEl('rect', { class: 'hit', x: 0, y: y0, width: w, height: rowH }, svg);
      hover(hit, r.area, () => [{ k: 'On time', v: `${pct(r.on_time, r.targeted)} (${num(r.on_time)} of ${num(r.targeted)})`, c: hl ? C.hi : C.other }, { k: 'Overdue open', v: num(r.overdue) }]);
      hit.addEventListener('click', () => pickArea(r.area));
    });
  });

  // V7: median hours, public vs. staff
  const v7 = chart($('#v7'), w => {
    const yr = state.year;
    const by = ch => Object.fromEntries(B.areas.filter(a => a.year === yr && a.channel === ch).map(a => [a.area, a]));
    const all = by('All'), pub = by('Public'), stf = by('Staff');
    const names = Object.keys(all).sort((a, b) => all[b].median_hours - all[a].median_hours);
    const narrow = w < 460, lw = narrow ? 124 : 172, rowH = 26, top = 4, right = 16;
    const H = top + names.length * rowH + 44;
    const xd = niceDomain(0, Math.max(...names.flatMap(n => [pub[n].median_hours, stf[n].median_hours])), 4);
    const x = scale(0, xd.hi, lw, w - right);
    const svg = newSvg(v7.host, w, H, `Dot chart of median hours to close for public and staff reports by area, ${yr}.`);
    xd.ticks.forEach(t => {
      svgEl('line', { class: t === 0 ? 'baseline' : 'gridline', x1: x(t), x2: x(t), y1: top, y2: top + names.length * rowH }, svg);
      text(svg, x(t), top + names.length * rowH + 18, num(t), 'tick', { 'text-anchor': 'middle' });
    });
    text(svg, lw + (w - right - lw) / 2, H - 4, 'Median hours to close', 'axis-title', { 'text-anchor': 'middle' });
    names.forEach((n, i) => {
      const p = pub[n], s = stf[n], mid = top + i * rowH + rowH / 2;
      const thin = p.timed < 300 || s.timed < 300;
      const g = svgEl('g', { 'data-area': n }, svg);
      text(g, lw - 8, mid + 4, short(n) + (thin ? ' ◆' : ''), HIGHLIGHT.has(n) ? 'lbl' : 'lbl-soft', { 'text-anchor': 'end' });
      svgEl('line', { x1: x(Math.min(p.median_hours, s.median_hours)), x2: x(Math.max(p.median_hours, s.median_hours)), y1: mid, y2: mid, stroke: C.link, 'stroke-width': 2 }, g);
      svgEl('circle', { cx: x(s.median_hours), cy: mid, r: 5, fill: C.staff, stroke: C.surface, 'stroke-width': 2 }, g);
      svgEl('circle', { cx: x(p.median_hours), cy: mid, r: 5, fill: C.pub, stroke: C.surface, 'stroke-width': 2 }, g);
      const hit = svgEl('rect', { class: 'hit', x: 0, y: mid - rowH / 2, width: w, height: rowH }, svg);
      hover(hit, n, () => [
        { k: 'Public', v: `${num(p.median_hours, 2)} h · ${num(p.timed)} timed${diamond(p)}`, c: C.pub },
        { k: 'Staff', v: `${num(s.median_hours, 2)} h · ${num(s.timed)} timed${diamond(s)}`, c: C.staff }
      ]);
      hit.addEventListener('click', () => pickArea(n));
    });
  });

  // Area table
  const areaSort = { key: 'timeRank', dir: 1 };
  const AREA_COLS = [
    ['area', 'Area', r => esc(r.area) + (r.timed < 300 ? ' <span class="flag" title="Fewer than 300 timed closures">◆</span>' : '')],
    ['cases', 'Requests', r => num(r.cases)],
    ['timed', 'Timed closures', r => num(r.timed)],
    ['median_hours', 'Median hours', r => num(r.median_hours, 2)],
    ['timeRank', 'Time rank', r => r.timeRank],
    ['targeted', 'With a target', r => num(r.targeted)],
    ['onTime', 'On time', r => pct(r.on_time, r.targeted)],
    ['overdue', 'Overdue open', r => num(r.overdue)],
    ['share', 'Overdue share', r => num(r.share * 100, 2) + '%'],
    ['overdueRank', 'Overdue rank', r => r.overdueRank]
  ];
  function drawAreaTable() {
    const rows = areaRows().sort((a, b) => {
      const k = areaSort.key;
      return (typeof a[k] === 'string' ? a[k].localeCompare(b[k]) : a[k] - b[k]) * areaSort.dir;
    });
    let html = `<table><caption>Transportation Parking Enforcement, ${state.year}, ${CHANNEL[state.channel]}. Rank 1 = slowest median or highest overdue share. ◆ = fewer than 300 timed closures.</caption><thead><tr>`;
    AREA_COLS.forEach(([k, l]) => {
      const on = areaSort.key === k;
      html += `<th scope="col"${on ? ` aria-sort="${areaSort.dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-k="${k}"${on ? ' aria-sort="true"' : ''}>${l}</button></th>`;
    });
    html += '</tr></thead><tbody>';
    rows.forEach(r => { html += `<tr${r.area === state.area ? ' class="is-picked"' : ''}>${AREA_COLS.map(([, , f], i) => (i ? `<td>${f(r)}</td>` : `<th scope="row">${f(r)}</th>`)).join('')}</tr>`; });
    html += '</tbody></table>';
    const host = $('#area-table');
    host.innerHTML = html;
    host.querySelectorAll('th button').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.k;
      if (areaSort.key === k) areaSort.dir *= -1;
      else { areaSort.key = k; areaSort.dir = /Rank|area/.test(k) ? 1 : -1; }
      drawAreaTable();
      host.querySelector(`th button[data-k="${k}"]`).focus();
    }));
  }

  function drawHoods() { redraw(carto); redraw(v9); drawInspect(); redraw(v6); redraw(v7); drawAreaTable(); updateChips(); }
  $('#year-select').addEventListener('change', e => { state.year = Number(e.target.value); drawHoods(); });
  $('#channel-select').addEventListener('change', e => { state.channel = e.target.value; drawHoods(); });

  // =====================================================================
  // Demand (Q6–Q7). Citywide, all departments.
  // =====================================================================
  const demand = chart($('#demand-chart'), w => {
    const src = B.city[state.source], perDay = state.unit === 'day';
    const vals = yi => src.slice(yi * 12, yi * 12 + 12).map((v, i) => (perDay ? v / DAYS[YEARS[yi]][i] : v));
    const a = vals(0), b = vals(1), d = perDay ? 2 : 0;
    const unit = perDay ? ' a day' : '';
    $('#demand-chart-title').textContent = perDay ? 'Requests opened per day, by month' : 'Requests opened per month';
    const peak = arr => arr.indexOf(Math.max(...arr));
    const pa = peak(a), pb = peak(b);
    const readout = $('#demand-readout');
    lineChart(demand, w, {
      height: 280, peaks: true,
      label: `Line chart of requests opened ${perDay ? 'per day' : 'per month'}, ${CHANNEL[state.source]}, 2023 and 2024.`,
      series: [{ name: '2023', color: C.y2023, values: a }, { name: '2024', color: C.y2024, values: b }],
      tickFmt: perDay ? v => num(v) : kfmt,
      tipTitle: i => `${MONTH[i]} · ${CHANNEL[state.source]}`,
      tipRows: i => [
        { k: '2023', v: `${num(a[i], d)}${unit}${perDay ? ` (${num(src[i])})` : ''}`, c: C.y2023 },
        { k: '2024', v: `${num(b[i], d)}${unit}${perDay ? ` (${num(src[12 + i])})` : ''}`, c: C.y2024 }
      ],
      onIndex: i => {
        readout.innerHTML = i < 0
          ? `Peak month, ${CHANNEL[state.source]}: <b>${MONTH[pa]} 2023</b> (${num(a[pa], d)}${unit}) and <b>${MONTH[pb]} 2024</b> (${num(b[pb], d)}${unit})`
          : `${MONTH[i]}: <b>${num(a[i], d)}</b> in 2023 · <b>${num(b[i], d)}</b> in 2024${unit}`;
      }
    });
  });
  $('#source-select').addEventListener('change', e => { state.source = e.target.value; redraw(demand); updateChips(); });
  document.querySelectorAll('#unit-seg button').forEach(btn => btn.addEventListener('click', () => {
    state.unit = btn.dataset.unit;
    document.querySelectorAll('#unit-seg button').forEach(o => o.setAttribute('aria-pressed', String(o === btn)));
    redraw(demand); updateChips();
  }));

  // Q7: hot days vs. matched normal days
  const hotHost = $('#hot-tiles');
  hotHost.classList.add('chart');
  const hot = chart(hotHost, w => {
    const rows = B.hotDays;
    const names = { 2023: '2023', 2024: '2024', Both: 'Both years' };
    const cols = { 2023: C.y2023, 2024: C.y2024, Both: C.both };
    const top = 22, rowH = 74, right = 64;
    const H = top + rows.length * rowH + 22;
    const x = scale(0, 8, 0, w - right);
    const svg = newSvg(hot.host, w, H, 'Bar chart of the hot-day change in requests per day against matched normal days, with the 5% planning cutoff.');
    [0, 2, 4, 6, 8].forEach(t => {
      svgEl('line', { class: t === 0 ? 'baseline' : 'gridline', x1: x(t), x2: x(t), y1: top, y2: top + rows.length * rowH }, svg);
      text(svg, x(t), H - 6, `${t}%`, 'tick', { 'text-anchor': t === 0 ? 'start' : 'middle' });
    });
    svgEl('line', { x1: x(5), x2: x(5), y1: top - 6, y2: top + rows.length * rowH, stroke: C.navy, 'stroke-width': 2 }, svg);
    text(svg, x(5), 12, '+5% cutoff', 'lbl', { 'text-anchor': 'middle' });
    rows.forEach((r, i) => {
      const y0 = top + i * rowH;
      const t1 = text(svg, 0, y0 + 16, '', 'lbl halo');
      t1.textContent = names[r.period];
      const t2 = svgEl('tspan', { class: 'lbl-soft', 'font-weight': 400 }, t1);
      t2.textContent = ` · ${r.hot_days} hot day${r.hot_days === 1 ? '' : 's'}`;
      const p = hbar(x(0), x(Math.max(0, r.change_pct)), y0 + 24, 18);
      if (p) svgEl('path', { d: p, fill: cols[r.period] }, svg);
      text(svg, x(Math.max(0, r.change_pct)) + 7, y0 + 38, signed(r.change_pct, 1) + '%', 'lbl halo');
      text(svg, 0, y0 + 60, `${num(r.hot_daily, 1)} a day vs. ${num(r.usual_daily, 1)} on matched normal days`, 'lbl-soft halo', { 'font-size': '12px' });
      const hit = svgEl('rect', { class: 'hit', x: 0, y: y0, width: w, height: rowH }, svg);
      hover(hit, `${names[r.period]}: hot days (90°F or more)`, () => [
        { k: 'Hot days matched', v: `${r.matched} of ${r.hot_days}`, c: cols[r.period] },
        { k: 'Requests on hot days', v: num(r.hot_requests) },
        { k: 'Per hot day', v: num(r.hot_daily, 1) },
        { k: 'Matched normal days', v: `${num(r.usual_daily, 1)} (${r.normal_days} days)` },
        { k: 'Change', v: signed(r.change_pct, 1) + '%' }
      ]);
    });
  });

  // Tables in the demand section
  function drawDemandTables() {
    const c = B.city;
    let html = '<table><caption>Requests opened per month, all departments. Per-day figures divide by days in the month (29 for February 2024).</caption><thead><tr><th>Month</th><th>All 2023</th><th>All 2024</th><th>Public 2023</th><th>Public 2024</th><th>Staff 2023</th><th>Staff 2024</th></tr></thead><tbody>';
    MON.forEach((mn, i) => {
      html += `<tr><td>${MONTH[i]}</td>${['All', 'Public', 'Staff'].map(k => `<td>${num(c[k][i])}</td><td>${num(c[k][12 + i])}</td>`).join('')}</tr>`;
    });
    html += `<tr class="total"><th scope="row">Year</th>${['All', 'Public', 'Staff'].map(k => `<td>${num(sum(c[k].slice(0, 12)))}</td><td>${num(sum(c[k].slice(12)))}</td>`).join('')}</tr></tbody></table>`;
    $('#city-table').innerHTML = html;
    let wt = '<table><caption>Weather days vs. matched normal days, 2023–2024, all departments.</caption><thead><tr><th>Weather</th><th>Days (weekend)</th><th>Requests per day vs. normal</th><th>Requests with a target</th><th>Late share</th><th>Late share, normal days</th><th>Difference</th></tr></thead><tbody>';
    B.weather.forEach(r => {
      wt += `<tr><th scope="row">${esc(r.type)}</th><td>${r.days} (${r.weekend_days})</td><td>${signed(r.volume_diff_pct, 1)}%</td><td>${num(r.targeted)}</td><td>${num(r.late_pct, 1)}%</td><td>${num(r.baseline_late_pct, 1)}%</td><td>${signed(r.late_diff_pp, 1)} pts</td></tr>`;
    });
    $('#weather-table').innerHTML = wt + '</tbody></table>';
  }

  // =====================================================================
  // Dashboards, dialogs, navigation
  // =====================================================================
  // =====================================================================
  // Headline cards: count-up numbers and small charts
  // =====================================================================
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmtCount = (el, v) => (el.dataset.prefix || '') + num(v, Number(el.dataset.dec || 0)) + (el.dataset.suffix || '');
  (function countUp() {
    if (reduceMotion || !('IntersectionObserver' in window)) return;
    const run = el => {
      const end = Number(el.dataset.count), t0 = performance.now(), dur = 900;
      const step = t => {
        const k = Math.min(1, (t - t0) / dur);
        el.textContent = fmtCount(el, k < 1 ? end * (1 - (1 - k) ** 3) : end);
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    const seen = new IntersectionObserver(es => es.forEach(en => {
      if (en.isIntersecting) { seen.unobserve(en.target); run(en.target); }
    }), { threshold: 0.5 });
    document.querySelectorAll('[data-count]').forEach(el => seen.observe(el));
  })();

  // monthly change in Transportation overdue open, Jan to Dec
  const monthChange = mo => T.All[12 + mo][F.overdue] - T.All[mo][F.overdue];
  const spark = chart($('#spark-months'), w => {
    const vals = MON.map((_, i) => monthChange(i));
    const H = Math.max(96, Math.min(150, spark.host.clientHeight || 120)), top = 18, base = H - 20;
    const y = scale(0, Math.max(...vals), base, top);
    const svg = newSvg(spark.host, w, H, '');
    const bw = w / 12, gap = Math.max(2, bw * 0.22);
    surgeBand(svg, 5 * bw, w, 0, base);
    svgEl('line', { x1: 0, x2: w, y1: base + 0.5, y2: base + 0.5, stroke: '#cfc5b3' }, svg);
    vals.forEach((v, i) => {
      const x0 = i * bw + gap / 2, h = Math.max(1.5, Math.abs(y(v) - base));
      svgEl('path', { d: vbar(x0, bw - gap, base, v >= 0 ? base - h : base + Math.min(h, 4), 2), fill: v > 100 ? C.up : C.other }, svg);
    });
    const peak = vals.indexOf(Math.max(...vals));
    text(svg, peak * bw + bw / 2, top - 5, `${MON[peak]} ${signed(vals[peak])}`, '', { 'text-anchor': 'middle' });
    [0, 5, 11].forEach(i => text(svg, i * bw + bw / 2, H - 4, MON[i], '', { 'text-anchor': 'middle' }));
    surgeNote(svg, 5 * bw, top - 5, 2);
  });

  function miniBars(id, rows, max) {
    const c = chart($(id), w => {
      const lw = 78, vw = 62, rh = 24;
      const svg = newSvg(c.host, w, rows.length * rh, '');
      const x = scale(0, max, lw, w - vw);
      rows.forEach((r, i) => {
        const top = i * rh + 6;
        text(svg, 0, top + 10, r.label);
        svgEl('rect', { x: lw, y: top, width: Math.max(0, w - vw - lw), height: 12, rx: 2, fill: '#f1ece2' }, svg);
        svgEl('path', { d: hbar(lw, Math.max(lw + 2, x(Math.abs(r.value))), top, 12, 3), fill: r.color }, svg);
        text(svg, w, top + 10, r.text, '', { 'text-anchor': 'end' });
      });
    });
  }
  const ontimeRate = yi => (100 * yearTotal('All', yi, F.on_time)) / yearTotal('All', yi, F.targeted);
  miniBars('#mini-ontime', YEARS.map((y, i) => ({ label: String(y), value: ontimeRate(i), text: num(ontimeRate(i), 1) + '%', color: YC[y] })), 100);
  miniBars('#mini-parking', [
    { label: 'Parking', value: change('Parking Enforcement'), text: signed(change('Parking Enforcement')), color: C.up },
    { label: 'All others', value: change('All') - change('Parking Enforcement'), text: signed(change('All') - change('Parking Enforcement')), color: C.down }
  ], change('Parking Enforcement'));
  const pe30 = yi => (100 * yearTotal('Parking Enforcement', yi, F.within)) / yearTotal('Parking Enforcement', yi, F.eligible);
  miniBars('#mini-thirty', YEARS.map((y, i) => ({ label: String(y), value: pe30(i), text: num(pe30(i), 1) + '%', color: YC[y] })), 100);

  // =====================================================================
  // "?" definitions, with the SQL rule behind each measure
  // =====================================================================
  const DEFS = {
    overdue: ['Overdue open', 'A request still open after its City target date, at the end of September 18, 2026. Requests with no target date are never counted as overdue.',
      "overdue_open = NOT is_closed AND has_target\n  AND target_dt < DATETIME '2026-09-19 00:00:00'\n\nCOUNTIF(overdue_open)"],
    ontime: ['On-time rate', 'Requests closed by their City target date, divided by all requests that have a target date. A request still open with a target counts against the rate.',
      'COUNTIF(is_on_time) / COUNTIF(has_target)'],
    thirty: ['Closed within 30 days', 'A recorded closure within exactly 30 days of opening, divided by every request whose 30 days had passed by the snapshot. Open requests and requests without a target stay in the denominator.',
      'COUNTIF(observed_30d AND closed_30d)\n  / COUNTIF(observed_30d)'],
    thin: ['Thin group (◆)', 'An area with fewer than 300 timed closures, so its median rests on few records. To be compared at all, an area needs 100+ requests, 100+ with a target and 30+ timed closures.',
      'COUNT(days_to_close) < 300']
  };
  const pop = $('#defpop');
  const native = typeof pop.showPopover === 'function';
  let popBtn = null;
  function fillPop(btn) {
    const [t, p, code] = DEFS[btn.dataset.def];
    pop.innerHTML = `<button type="button" class="close" aria-label="Close"${native ? ' popovertarget="defpop" popovertargetaction="hide"' : ''}>×</button><h4>${esc(t)}</h4><p>${esc(p)}</p><code>${esc(code)}</code><p class="from">From the <code>case_outcomes</code> view in our notebook.</p>`;
    pop.setAttribute('aria-label', t);
    if (!native) pop.querySelector('.close').addEventListener('click', () => { const b = popBtn; closePop(); if (b) b.focus(); });
    document.querySelectorAll('.info[data-def]').forEach(b => b.setAttribute('aria-expanded', String(b === btn)));
    popBtn = btn;
  }
  function placePop() {
    if (!popBtn) return;
    const r = popBtn.getBoundingClientRect(), pw = pop.offsetWidth || Math.min(360, document.documentElement.clientWidth - 24);
    pop.style.top = `${r.bottom + scrollY + 8}px`;
    pop.style.left = `${Math.max(12, Math.min(r.left + scrollX - 16, scrollX + document.documentElement.clientWidth - pw - 12))}px`;
  }
  function closePop() {
    if (!popBtn) return;
    if (native) { if (pop.matches(':popover-open')) pop.hidePopover(); }
    else pop.hidden = true;
    popBtn.setAttribute('aria-expanded', 'false'); popBtn = null;
  }
  document.querySelectorAll('.info[data-def]').forEach(b => {
    b.setAttribute('aria-expanded', 'false');
    b.setAttribute('aria-haspopup', 'dialog');
    b.setAttribute('aria-controls', 'defpop');
  });
  if (native) {
    // popover="auto": the browser handles Esc, clicks outside and focus; the "?" buttons are its invokers
    pop.removeAttribute('hidden');
    pop.setAttribute('popover', 'auto');
    document.querySelectorAll('.info[data-def]').forEach(b => {
      b.setAttribute('popovertarget', 'defpop');
      b.addEventListener('click', e => {
        if (pop.matches(':popover-open') && popBtn !== b) { e.preventDefault(); fillPop(b); placePop(); }
        else if (!pop.matches(':popover-open')) fillPop(b);
      });
    });
    pop.addEventListener('beforetoggle', e => { if (e.newState === 'open') placePop(); });
    pop.addEventListener('toggle', e => {
      if (e.newState === 'open') placePop();
      else if (popBtn) { popBtn.setAttribute('aria-expanded', 'false'); popBtn = null; }
    });
  } else {
    document.querySelectorAll('.info[data-def]').forEach(b => b.addEventListener('click', e => {
      e.stopPropagation();
      if (popBtn === b) { closePop(); return; }
      closePop(); fillPop(b); pop.hidden = false; placePop();
    }));
    document.addEventListener('click', e => { if (popBtn && !pop.contains(e.target)) closePop(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && popBtn) { const b = popBtn; closePop(); b.focus(); } });
  }
  addEventListener('resize', placePop);

  // =====================================================================
  // Quick views dock: presets and a summary of what is filtered
  // =====================================================================
  const SB = 'South Boston / South Boston Waterfront';
  const presetBtns = [...document.querySelectorAll('[data-preset]')];
  const goTo = el => { if (el) el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); };
  function setHoods(o) {
    Object.assign(state, o);
    $('#year-select').value = String(state.year);
    $('#channel-select').value = state.channel;
    drawHoods();
  }
  function pulse(el) { el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
  const PRESETS = {
    surge: () => { state.allTypes = false; setType('Parking Enforcement'); goTo($('#backlog')); },
    slow: () => { setHoods({ year: 2024, channel: 'All', area: 'Hyde Park', compare: 'West Roxbury' }); goTo($('#neighborhoods')); },
    volume: () => {
      setHoods({ year: 2024, channel: 'All', area: SB, compare: null });
      goTo($('#neighborhoods'));
      const card = $('#inspect').closest('.card'); setTimeout(() => pulse(card), reduceMotion ? 0 : 600);
    },
    reset: () => {
      state.allTypes = false; setType('All');
      setHoods({ year: 2024, channel: 'All', area: 'Hyde Park', compare: null });
      state.source = 'All'; $('#source-select').value = 'All';
      const day = $('#unit-seg [data-unit="day"]'); if (state.unit !== 'day') day.click(); else redraw(demand);
      updateChips();
    }
  };
  presetBtns.forEach(b => b.addEventListener('click', () => PRESETS[b.dataset.preset]()));
  function updateChips() {
    const chips = [];
    if (state.type !== 'All') chips.push(['#backlog', 'Type', state.type]);
    if (state.year !== 2024) chips.push(['#neighborhoods', 'Year', state.year]);
    if (state.channel !== 'All') chips.push(['#neighborhoods', 'Channel', state.channel]);
    if (state.compare) chips.push(['#inspect', 'Comparing', `${short(state.area)} vs. ${short(state.compare)}`]);
    else if (state.area !== 'Hyde Park') chips.push(['#inspect', 'Area', short(state.area)]);
    if (state.source !== 'All') chips.push(['#demand', 'Demand', state.source]);
    if (state.metric !== 'share') chips.push(['#carto-card', 'Map', METRIC[state.metric].chip]);
    if (state.gap) chips.push(['#whatif', 'What-if', `${state.gap}%`]);
    const host = $('#active-chips');
    host.innerHTML = chips.map(([to, k, v]) => `<button type="button" class="chip" data-go="${to}">${k}: <b>${esc(v)}</b></button>`).join('');
    host.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => goTo($(c.dataset.go).closest('.card') || $(c.dataset.go))));
    presetBtns.forEach(b => b.setAttribute('aria-pressed', String(
      (b.dataset.preset === 'surge' && state.type === 'Parking Enforcement') ||
      (b.dataset.preset === 'slow' && state.year === 2024 && state.channel === 'All' && state.area === 'Hyde Park' && state.compare === 'West Roxbury') ||
      (b.dataset.preset === 'volume' && state.year === 2024 && state.channel === 'All' && state.area === SB && !state.compare))));
    syncURL();
  }

  // =====================================================================
  // Field-log audit planner
  // =====================================================================
  const PE = 'Parking Enforcement';
  const LENS = {
    spike: () => ({ by: 'month', scope: 'opened June to December 2024',
      strata: [5, 6, 7, 8, 9, 10, 11].map(mo => ({ key: mo + 1, name: `${MONTH[mo]} 2024`, pop: T[PE][12 + mo][F.overdue] })),
      step: 'Start with June, when the increase began, and compare it with May. Then check July and November, the two largest months: are more of their jobs finished but never closed?' }),
    delay: () => ({ by: 'neighborhood', scope: 'in Hyde Park and West Roxbury, opened in 2024',
      strata: ['Hyde Park', 'West Roxbury'].map(a => ({ key: a, name: a, pop: areaRows(2024, 'All').find(r => r.area === a).overdue })),
      step: 'Compare the two areas: is the delay in the field (job still pending) or in closing the record (job done, case open)?' }),
    volume: () => ({ by: 'neighborhood', scope: 'in the five areas with the most, opened in 2024',
      strata: [...areaRows(2024, 'All')].sort((a, b) => b.overdue - a.overdue).slice(0, 5).map(r => ({ key: r.area, name: short(r.area), pop: r.overdue })),
      step: 'For South Boston, check whether the large count is real open work or a closing backlog, since its overdue share is the lowest of the 17 areas.' })
  };
  // largest-remainder split, never more than a stratum holds
  function allocate(strata, n) {
    const total = sum(strata.map(s => s.pop));
    n = Math.min(n, total);
    const raw = strata.map(s => (n * s.pop) / total);
    const out = raw.map(Math.floor);
    let left = n - sum(out);
    raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || strata[b[1]].pop - strata[a[1]].pop)
      .forEach(([, i]) => { if (left > 0 && out[i] < strata[i].pop) { out[i]++; left--; } });
    return out;
  }
  let planText = '';
  function drawPlan() {
    const lens = document.querySelector('input[name="lens"]:checked').value;
    const n = Number($('#sample-size').value);
    $('#sample-out').textContent = n;
    const L = LENS[lens](), alloc = allocate(L.strata, n);
    const total = sum(L.strata.map(s => s.pop)), take = sum(alloc), maxPop = Math.max(...L.strata.map(s => s.pop));
    const unit = L.by === 'month' ? 'opening months' : L.strata.length === 2 ? 'areas' : 'areas';
    const title = `Review ${num(take)} records across ${L.strata.length} ${unit}`;
    const sub = `${pct(take, total)} of the ${num(total)} overdue open Parking Enforcement records ${L.scope}. Each ${L.by === 'month' ? 'month' : 'area'} gets a share in proportion to its overdue count.`;
    $('#plan-title').textContent = title;
    $('#plan-sub').textContent = sub;
    $('#plan-table').innerHTML = `<table><thead><tr><th>${L.by === 'month' ? 'Month opened' : 'Area'}</th><th>Overdue open</th><th>Sample</th><th style="text-align:left">Overdue open, relative</th></tr></thead><tbody>${
      L.strata.map((s, i) => `<tr><td>${esc(s.name)}</td><td>${num(s.pop)}</td><td><b>${num(alloc[i])}</b></td><td style="text-align:left"><span class="plan-bar"><i style="width:${(100 * s.pop / maxPop).toFixed(1)}%"></i></span></td></tr>`).join('')
    }</tbody><tfoot><tr><td><b>Total</b></td><td><b>${num(total)}</b></td><td><b>${num(take)}</b></td><td></td></tr></tfoot></table>`;
    const steps = [
      'Ask Transportation whether parking dispatch or case-closing steps changed around June 2024.',
      'For each record, pull the dispatch log, the work order and the recorded closure date.',
      'Sort each record: still pending in the field, done but not closed in 311, or needs more review.',
      L.step,
      'Decide: if most are pending, adjust crew assignments; if most are done, fix how records get closed.'
    ];
    $('#plan-checklist').innerHTML = steps.map(s => `<li>${esc(s)}</li>`).join('');
    const lit = s => (L.by === 'month' ? s.key : `'${String(s.key).replace(/'/g, "\\'")}'`);
    const picks = L.strata.map((s, i) => (alloc[i] ? `(${L.by} = ${lit(s)} AND pick <= ${alloc[i]})` : null)).filter(Boolean);
    const cond = L.by === 'month' ? 'month BETWEEN 6 AND 12' : `neighborhood IN (${L.strata.map(lit).join(', ')})`;
    const sql = `-- ${take} overdue open Parking Enforcement records, ${L.scope}
SELECT case_enquiry_id, open_date, month, neighborhood, channel
FROM (
  SELECT case_enquiry_id, open_date, month, neighborhood, channel,
         ROW_NUMBER() OVER (
           PARTITION BY ${L.by}
           ORDER BY FARM_FINGERPRINT(CAST(case_enquiry_id AS STRING))
         ) AS pick
  FROM \`ba777-apr.b08_phase2_sql.case_outcomes\`
  WHERE department_name = 'Transportation'
    AND type = 'Parking Enforcement'
    AND overdue_open
    AND year = 2024
    AND ${cond}
)
WHERE ${picks.join('\n   OR ')}
ORDER BY ${L.by}, pick;`;
    $('#plan-sql').textContent = sql;
    planText = [title, sub, '', ...L.strata.map((s, i) => `${s.name}: ${alloc[i]} of ${num(s.pop)}`), '', 'Checklist:', ...steps.map((s, i) => `${i + 1}. ${s}`), '', sql].join('\n');
    $('#plan-copied').textContent = '';
  }
  document.querySelectorAll('input[name="lens"]').forEach(r => r.addEventListener('change', drawPlan));
  $('#sample-size').addEventListener('input', drawPlan);
  $('#plan-copy').addEventListener('click', async () => {
    try { await copyText(planText); $('#plan-copied').textContent = 'Copied. Paste it into an email or BigQuery.'; }
    catch (e) { $('#plan-copied').textContent = 'Could not copy here. Open the BigQuery section and select the text.'; }
  });

  // =====================================================================
  // Tableau dashboards: tabs, live embed (Tableau Public) and saved image
  // =====================================================================
  const dlg = $('#zoom');
  function zoom(src, alt) { const img = dlg.querySelector('img'); img.src = src; img.alt = alt; openDialog(dlg); }
  dlg.addEventListener('click', e => { if (e.target === dlg) closeDialog(dlg); });
  $('#er-open').addEventListener('click', () => zoom('assets/img/er-diagram.png', 'Entity relationship diagram for the cleaned case view, the outcome view and daily weather.'));

  const DASH = {
    1: { name: 'Backlog growth', head: 'Transportation overdue requests rose 13×, starting with June 2024 openings',
      charts: ['Change in overdue open requests by month opened', 'Monthly requests opened, 2023 vs. 2024', 'Change by request type, top 5 increases (click a bar to filter)', 'Outcome of requests with a target, by year'],
      check: 'Overdue open 1,170 → 15,870 · on-time 64.2% → 48.9% · parking closed within 30 days 96.0% → 76.0%' },
    2: { name: 'Neighborhoods', head: 'Hyde Park and West Roxbury are both slow and often overdue',
      charts: ['Slow closures vs. overdue share, 17 areas', 'Parking requests closed on time, by area', 'Median hours to close, public vs. staff reports'],
      check: 'Hyde Park 30.62% overdue · West Roxbury 30.53% · South Boston 2,212 overdue open (2024, all channels)' }
  };
  const cfgUrl = (v, p) => (typeof v === 'string' ? v : (v && v['page' + p]) || '');
  const stage = $('#dash-stage'), dmeta = $('#dash-meta');
  const tabs = [...document.querySelectorAll('.tabs [role="tab"]')];
  const wideView = matchMedia('(min-width: 760px)');
  const frames = {};
  let page = 1, dashSeen = false;
  const VIZ_W = 1400, VIZ_H = 887;
  function fitStage() { stage.style.setProperty('--s', String(stage.clientWidth / VIZ_W)); }
  new ResizeObserver(fitStage).observe(stage);
  function liveImage(p) { const u = cfgUrl(CFG.tableauPublic, p); return u && CFG.liveImages ? `${u}.png?:showVizHome=no` : ''; }
  function showPage(p) {
    page = p;
    tabs.forEach(t => { const on = Number(t.dataset.page) === p; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    $('#dash-panel').setAttribute('aria-labelledby', `tab-${p}`);
    renderStage(); renderMeta(); syncURL();
  }
  function renderStage() {
    const p = page, d = DASH[p], pub = cfgUrl(CFG.tableauPublic, p), saved = cfgUrl(CFG.screenshots, p);
    const alt = `Tableau dashboard, page ${p}: ${d.name}`;
    Object.values(frames).forEach(f => { f.wrap.hidden = true; });
    stage.querySelectorAll('.shotwrap').forEach(n => n.remove());
    const src = liveImage(p) || saved;
    if (!src && !pub) {
      stage.insertAdjacentHTML('beforeend', `<div class="shotwrap"><div class="placeholder"><strong>Page ${p} · ${d.name}</strong>Dashboard image coming soon</div></div>`);
      return;
    }
    const shot = document.createElement('div');
    shot.className = 'shotwrap';
    shot.innerHTML = `<img alt="${esc(alt)}" width="1400" height="887"><div class="skeleton" aria-hidden="true"></div><button type="button" class="zoom" aria-label="Enlarge the page ${p} image"></button>`;
    const img = shot.querySelector('img'), sk = shot.querySelector('.skeleton');
    const useSaved = () => { if (saved && !img.src.endsWith(saved)) { img.src = saved; return true; } return false; };
    const lag = setTimeout(() => { if (!img.naturalWidth) useSaved(); }, 6000);
    img.addEventListener('load', () => { clearTimeout(lag); sk.remove(); });
    img.addEventListener('error', () => {
      if (useSaved()) return;
      clearTimeout(lag); sk.remove();
      shot.insertAdjacentHTML('beforeend', `<div class="placeholder"><strong>Page ${p} · ${esc(d.name)}</strong>The image did not load. Use the Tableau links below.</div>`);
    });
    img.src = src;
    shot.querySelector('.zoom').addEventListener('click', () => zoom(img.currentSrc || img.src, alt));
    stage.appendChild(shot);
    if (!pub || !wideView.matches || !dashSeen) return;
    // live, interactive copy on wide screens
    let f = frames[p];
    if (!f) {
      const wrap = document.createElement('div');
      wrap.className = 'livewrap';
      wrap.innerHTML = `<iframe title="${esc(alt)}, interactive" src="${esc(pub)}?:embed=y&:showVizHome=no&:tabs=no&:toolbar=yes&:display_count=no" allowfullscreen></iframe><span class="badge">Loading the live dashboard…</span>`;
      const badge = wrap.querySelector('.badge');
      // The iframe's load event also fires for an error page, so the saved image stays on top
      // until Tableau itself reports that the view has rendered ("tableau.completed").
      const timer = setTimeout(() => { if (!f.ready) badge.textContent = 'Live dashboard did not load. Showing the saved image.'; }, 15000);
      f = frames[p] = { wrap, ready: false, win: null, done() {
        if (f.ready) return;
        f.ready = true; clearTimeout(timer); wrap.classList.add('ready');
        badge.textContent = 'Live · Tableau Public';
        if (page === p) stage.querySelectorAll('.shotwrap').forEach(n => n.classList.add('under'));
      } };
      stage.appendChild(wrap);
      f.win = wrap.querySelector('iframe').contentWindow;
    }
    f.wrap.hidden = false;
    if (f.ready) shot.classList.add('under');
    fitStage();
  }
  addEventListener('message', e => {
    if (e.origin !== 'https://public.tableau.com' || typeof e.data !== 'string' || !e.data.startsWith('tableau.completed')) return;
    Object.values(frames).forEach(f => { if (f.win && f.win === e.source) f.done(); });
  });
  function renderMeta() {
    const p = page, d = DASH[p], cloud = cfgUrl(CFG.tableauCloud, p), pub = cfgUrl(CFG.tableauPublic, p), pubPage = cfgUrl(CFG.tableauPublicPage, p) || pub;
    const links = (cloud ? `<a class="btn solid" href="${esc(cloud)}" target="_blank" rel="noopener">Tableau Cloud <small>graded copy · BU sign-in</small></a>` : '')
      + (pub ? `<a class="btn" href="${esc(pubPage)}" target="_blank" rel="noopener">Tableau Public <small>public copy</small></a>` : '')
      + `<a class="btn" href="notebook.html#8.-Interactive-dashboard-and-front-end">Notebook <small>Section 8</small></a>`;
    dmeta.innerHTML = `<div><h3>Page ${p} · ${esc(d.name)}</h3><p class="title">${esc(d.head)}</p></div>
      <div><ul>${d.charts.map(c => `<li>${esc(c)}</li>`).join('')}</ul><p class="check">Check against the notebook: ${esc(d.check)}</p></div>
      <div class="dash-links">${links}</div>`;
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => { if (Number(t.dataset.page) !== page) slidePage(Number(t.dataset.page)); });
    t.addEventListener('keydown', e => {
      const k = e.key;
      if (presenting && (k === 'ArrowRight' || k === 'ArrowLeft')) return; // the story bar owns ← → in presenter mode
      const n = k === 'ArrowRight' || k === 'ArrowLeft' ? tabs[(i + (k === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]
        : k === 'Home' ? tabs[0] : k === 'End' ? tabs[tabs.length - 1] : null;
      if (!n) return;
      e.preventDefault();
      n.focus(); slidePage(Number(n.dataset.page));
    });
  });
  // load Tableau only when the section comes near the screen
  new IntersectionObserver((es, obs) => {
    if (es.some(e => e.isIntersecting)) { dashSeen = true; obs.disconnect(); renderStage(); }
  }, { rootMargin: '400px 0px' }).observe($('#dashboards'));
  wideView.addEventListener('change', renderStage);

  const toggle = $('.menu-toggle'), nav = $('#site-nav');
  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    toggle.setAttribute('aria-expanded', String(open));
    nav.classList.toggle('open', open);
  });
  nav.addEventListener('click', e => {
    if (e.target.closest('a')) { toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); }
  });
  const links = [...nav.querySelectorAll('a[href^="#"]')];
  const io = new IntersectionObserver(entries => {
    entries.forEach(en => {
      if (en.isIntersecting) links.forEach(a => a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + en.target.id)));
    });
  }, { rootMargin: '-40% 0px -55% 0px' });
  links.forEach(a => { const s = document.querySelector(a.getAttribute('href')); if (s) io.observe(s); });

  // =====================================================================
  // Small shared pieces for the tools below
  // =====================================================================
  const own = (o, k) => k != null && Object.prototype.hasOwnProperty.call(o, k);
  const AREAS = [...new Set(B.areas.map(a => a.area))].sort((a, b) => a.localeCompare(b));
  // soft cross-fade for tab and mode changes, where the browser supports it
  function vt(fn) {
    if (document.startViewTransition && !reduceMotion && !document.hidden) {
      try { document.startViewTransition(fn); return; } catch (e) { /* run it plainly below */ }
    }
    fn();
  }
  // clipboard, with a fallback for pages opened from disk or over plain http
  async function copyText(str) {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(str); return; }
    const host = (document.activeElement && document.activeElement.closest('dialog')) || document.body;
    const ta = document.createElement('textarea');
    ta.value = str; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0'; ta.style.top = '0';
    host.appendChild(ta); ta.select();
    const done = document.execCommand('copy');
    ta.remove();
    if (!done) throw new Error('copy blocked');
  }
  const toastEl = $('#toast');
  let toastTimer = 0;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('on'), 3400);
  }
  // light the same area in the tile map, its list and the three area charts
  function crossHL(a) {
    ['#carto', '#carto-side', '#v9', '#v6', '#v7'].forEach(sel => {
      const host = $(sel);
      if (!host) return;
      host.classList.toggle('xhl', !!a);
      host.querySelectorAll('[data-area]').forEach(el => el.classList.toggle('xon', el.dataset.area === a));
    });
  }

  // =====================================================================
  // Tile map of the 17 areas. Squares sit roughly where each area is; not to scale.
  // Reads areaRows() like the other area charts: one channel at a time, never summed.
  // =====================================================================
  const TILE = {
    'Charlestown': [3, 0, 'CH'], 'East Boston': [4, 0, 'EB'],
    'Allston / Brighton': [0, 1, 'AB'], 'Fenway / Kenmore / Audubon Circle / Longwood': [1, 1, 'FK'], 'Back Bay': [2, 1, 'BB'],
    'Beacon Hill': [3, 1, 'BH'], 'Downtown / Financial District': [4, 1, 'DT'],
    'Mission Hill': [1, 2, 'MH'], 'South End': [2, 2, 'SE'], 'South Boston / South Boston Waterfront': [3, 2, 'SB'],
    'Jamaica Plain': [1, 3, 'JP'], 'Roxbury': [2, 3, 'RX'], 'Dorchester': [3, 3, 'DO'],
    'West Roxbury': [0, 4, 'WR'], 'Roslindale': [1, 4, 'RS'], 'Greater Mattapan': [2, 4, 'MT'],
    'Hyde Park': [1, 5, 'HP']
  };
  const TILE_NAME = { 'Allston / Brighton': 'Allston-Brighton', 'Fenway / Kenmore / Audubon Circle / Longwood': 'Fenway', 'Downtown / Financial District': 'Downtown', 'South Boston / South Boston Waterfront': 'South Boston', 'Greater Mattapan': 'Mattapan' };
  // one hue per measure, light = lowest of the 17, dark = highest
  const RAMPS = {
    share: ['#f8e6de', '#eebba8', '#dc8467', '#b5472e', '#7c2c1b'],
    hours: ['#e3edf5', '#aecbe0', '#6f9fc4', '#24679a', '#163e5f'],
    count: ['#e5eaf0', '#b6c3d2', '#7d92ab', '#40597a', '#16324f']
  };
  const METRIC = {
    share: { chip: 'Overdue share', label: 'Overdue share', get: r => r.share * 100, fmt: v => num(v, 1) + '%', note: 'Overdue open requests divided by requests with a target date' },
    hours: { chip: 'Median hours', label: 'Median hours to close', get: r => r.median_hours, fmt: v => num(v, 1) + ' h', note: 'Median time to a recorded closure; open requests are not timed' },
    count: { chip: 'Overdue count', label: 'Overdue open requests', get: r => r.overdue, fmt: v => num(v), note: 'Requests still open after their target date on September 18, 2026' }
  };
  const hexRGB = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const rgbHex = c => '#' + c.map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
  function rampAt(stops, t) {
    t = Math.max(0, Math.min(1, t));
    const k = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(k)), f = k - i;
    const a = hexRGB(stops[i]), b = hexRGB(stops[i + 1]);
    return rgbHex(a.map((v, j) => v + (b[j] - v) * f));
  }
  const lum = h => {
    const c = hexRGB(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const inkOn = bg => (contrast(bg, '#ffffff') >= contrast(bg, C.ink) ? '#ffffff' : C.ink);

  let tilePos = {}, tileSel = null, tileCmp = null;
  const carto = chart($('#carto'), w => {
    const M = METRIC[state.metric], ramp = RAMPS[state.metric], rows = areaRows();
    const vals = rows.map(M.get), lo = Math.min(...vals), hi = Math.max(...vals);
    const cols = 5, nrows = 6, gap = 6;
    // in presenter mode the whole map fits above the story bar on a 720px-tall projector
    const maxSize = presenting ? Math.max(52, Math.min(86, Math.floor((innerHeight - 290 - gap * (nrows - 1)) / nrows))) : 86;
    const size = Math.floor(Math.max(46, Math.min(maxSize, (w - 8 - gap * (cols - 1)) / cols)));
    const W = cols * size + (cols - 1) * gap, H = nrows * size + (nrows - 1) * gap + 8;
    const ox = Math.max(4, Math.floor((w - W) / 2));
    const top = rows.reduce((a, b) => (M.get(b) > M.get(a) ? b : a));
    const svg = newSvg(carto.host, w, H, `Tile map of the 17 areas colored by ${M.label.toLowerCase()}, ${state.year}, ${CHANNEL[state.channel]}. Highest: ${top.area}, ${M.fmt(M.get(top))}.`);
    const fsVal = size < 60 ? 13.5 : size < 76 ? 15.5 : 17.5, fsCode = size < 60 ? 11 : 12.5;
    tilePos = {};
    // reading order (north to south, west to east) is also the order a screen reader meets them
    [...rows].sort((a, b) => TILE[a.area][1] - TILE[b.area][1] || TILE[a.area][0] - TILE[b.area][0]).forEach(r => {
      const [c, rr, code] = TILE[r.area];
      const x = ox + c * (size + gap), y = 4 + rr * (size + gap);
      const v = M.get(r), fill = rampAt(ramp, (v - lo) / (hi - lo || 1)), ink = inkOn(fill);
      const g = svgEl('g', {
        class: 'tile', 'data-area': r.area, role: 'button', tabindex: -1, 'aria-pressed': 'false',
        'aria-label': `${r.area}: ${M.label.toLowerCase()} ${M.fmt(v)}. ${num(r.overdue)} overdue of ${num(r.targeted)} with a target, median ${num(r.median_hours, 1)} hours to close${r.timed < 300 ? ', fewer than 300 timed closures' : ''}.`
      }, svg);
      svgEl('rect', { x, y, width: size, height: size, rx: 5, fill }, g);
      text(g, x + 8, y + 7 + fsCode, code, 'tile-code', { style: `fill:${ink};font-size:${fsCode}px` });
      if (r.timed < 300) text(g, x + size - 7, y + 7 + fsCode, '◆', 'tile-code', { style: `fill:${ink};font-size:${fsCode}px`, 'text-anchor': 'end' });
      text(g, x + size / 2, y + size / 2 + fsVal * 0.36 + (size >= 74 ? 1 : 4), M.fmt(v), 'tile-val', { style: `fill:${ink};font-size:${fsVal}px`, 'text-anchor': 'middle' });
      if (size >= 74) {
        const nm = text(g, x + size / 2, y + size - 9, TILE_NAME[r.area] || r.area, 'tile-name', { style: `fill:${ink}`, 'text-anchor': 'middle' });
        if (nm.getComputedTextLength() > size - 10) nm.remove();
      }
      tilePos[r.area] = { x, y, size, g, c, r: rr };
      hover(g, r.area, () => areaTip(r).concat([{ k: 'Requests', v: num(r.cases) }]), () => crossHL(r.area), () => crossHL(null));
      g.addEventListener('click', () => pickArea(r.area));
      g.addEventListener('keydown', e => tileKey(e, r.area));
    });
    tileSel = svgEl('rect', { fill: 'none', stroke: C.ink, 'stroke-width': 2.5, rx: 7, 'pointer-events': 'none' }, svg);
    tileCmp = svgEl('rect', { fill: 'none', stroke: C.ink, 'stroke-width': 2, 'stroke-dasharray': '4 3', rx: 7, 'pointer-events': 'none' }, svg);
    drawCartoSide(rows, M, ramp, lo, hi);
    markTiles();
  });
  // arrow keys move between tiles by direction; Enter or Space looks the area up
  function tileKey(e, area) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pickArea(area); return; }
    if (presenting && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) return; // the story bar owns ← → in presenter mode
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (!d) return;
    e.preventDefault();
    const p = tilePos[area];
    let best = null, score = Infinity;
    Object.entries(tilePos).forEach(([a, q]) => {
      const dx = q.c - p.c, dy = q.r - p.r, along = dx * d[0] + dy * d[1];
      if (a === area || along <= 0) return;
      const s = along + 2.5 * (Math.abs(dx * d[1]) + Math.abs(dy * d[0]));
      if (s < score) { score = s; best = a; }
    });
    if (!best) return;
    Object.values(tilePos).forEach(q => q.g.setAttribute('tabindex', '-1'));
    tilePos[best].g.setAttribute('tabindex', '0');
    tilePos[best].g.focus();
  }
  function markTiles() {
    const ring = (el, a) => {
      if (!el) return;
      const p = a && tilePos[a];
      if (!p) { el.setAttribute('visibility', 'hidden'); return; }
      el.setAttribute('visibility', 'visible');
      el.setAttribute('x', p.x - 3.5); el.setAttribute('y', p.y - 3.5);
      el.setAttribute('width', p.size + 7); el.setAttribute('height', p.size + 7);
    };
    ring(tileSel, state.area);
    ring(tileCmp, state.compare && state.compare !== state.area ? state.compare : null);
    const has = own(tilePos, state.area);
    Object.entries(tilePos).forEach(([a, p], i) => {
      const on = a === state.area;
      p.g.setAttribute('aria-pressed', String(on));
      p.g.setAttribute('tabindex', on || (!has && i === 0) ? '0' : '-1');
    });
    document.querySelectorAll('#carto-side button[data-area]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.area === state.area)));
  }
  function drawCartoSide(rows, M, ramp, lo, hi) {
    const sorted = [...rows].sort((a, b) => M.get(b) - M.get(a) || a.area.localeCompare(b.area));
    const max = Math.max(...rows.map(M.get)) || 1;
    const side = $('#carto-side');
    side.innerHTML = `<div class="ramp" aria-hidden="true"><span>${M.fmt(lo)}</span><i style="background:linear-gradient(90deg,${ramp.join(',')})"></i><span>${M.fmt(hi)}</span></div>
      <p class="ramp-note"><b>${M.label}</b>, ${state.year}, ${CHANNEL[state.channel]}. ${M.note}.</p>
      <ol class="carto-rank" aria-label="Areas ranked by ${M.label.toLowerCase()}">${sorted.map((r, i) => {
        const v = M.get(r);
        return `<li><button type="button" data-area="${esc(r.area)}" aria-pressed="${r.area === state.area}"><span class="i">${i + 1}</span><span class="nm">${esc(short(r.area))}${diamond(r)}</span><span class="bar" aria-hidden="true"><i style="width:${(100 * v / max).toFixed(1)}%;background:${ramp[3]}"></i></span><b>${M.fmt(v)}</b></button></li>`;
      }).join('')}</ol>`;
    side.querySelectorAll('button[data-area]').forEach(b => {
      b.addEventListener('click', () => pickArea(b.dataset.area));
      b.addEventListener('pointerenter', () => crossHL(b.dataset.area));
      b.addEventListener('pointerleave', () => crossHL(null));
      b.addEventListener('focus', () => crossHL(b.dataset.area));
      b.addEventListener('blur', () => crossHL(null));
    });
    $('#carto-sub').textContent = `Parking Enforcement requests, ${state.year}, ${CHANNEL[state.channel]}. Darker tiles are worse. Hover for counts; click a tile to look it up below.`;
  }
  const metricBtns = [...document.querySelectorAll('#metric-seg button')];
  function setMetric(m, soft = true) {
    if (!own(METRIC, m)) return;
    const run = () => {
      state.metric = m;
      metricBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.metric === m)));
      redraw(carto); updateChips();
    };
    run();
  }
  metricBtns.forEach(b => b.addEventListener('click', () => { if (b.dataset.metric !== state.metric) setMetric(b.dataset.metric); }));

  // =====================================================================
  // What-if: how much of the June–December 2024 parking backlog could be paperwork?
  // =====================================================================
  const GAP_MONTHS = [5, 6, 7, 8, 9, 10, 11];
  const gapBase = sum(GAP_MONTHS.map(mo => T[PE][12 + mo][F.overdue]));
  const overdueYear = yi => yearTotal('All', yi, F.overdue);
  function gapSplit(x = state.gap) { const n = Math.round((gapBase * x) / 100); return { n, rest: gapBase - n }; }
  // worst-case 95% margin of error for a share estimated from a simple random sample of m of the N records
  const moe = (m, N) => (m >= N ? 0 : 196 * Math.sqrt(0.25 / m) * Math.sqrt((N - m) / (N - 1)));
  let gapShown = null, gapRaf = 0;
  // pick the longest label that fits the segment's width (about 7.6 px per character at 14 px)
  function gapLabel(k, v, share, W) {
    const room = (W * share) / 100 - 26, fits = t => t.length * 7.6 <= room, tail = ` · ${share}%`;
    return fits(`${k} ${num(v)}${tail}`) ? `${k} <b>${num(v)}</b>${tail}` : fits(`${num(v)}${tail}`) ? `<b>${num(v)}</b>${tail}` : fits(`${share}%`) ? `${share}%` : '';
  }
  function paintGap(x) {
    const n = Math.round((gapBase * x) / 100), rest = gapBase - n, share = Math.round(x), t1 = overdueYear(1);
    const bar = $('#gap-bar'), st = $('#gap-stats');
    if (!bar.firstElementChild) {
      bar.innerHTML = '<div class="gap"><span></span></div><div class="rest"><span></span></div>';
      bar.setAttribute('aria-hidden', 'true');
    }
    const W = bar.clientWidth || 600, [g, r] = bar.children;
    g.style.flex = `${n} 1 0`; r.style.flex = `${rest} 1 0`;
    g.classList.toggle('zero', !n); r.classList.toggle('zero', !rest);
    g.firstElementChild.innerHTML = n ? gapLabel('Logging gap', n, share, W) : '';
    r.firstElementChild.innerHTML = rest ? gapLabel('Field backlog', rest, 100 - share, W) : '';
    st.querySelector('[data-v="n"]').textContent = num(n);
    st.querySelector('[data-v="rest"]').textContent = num(rest);
    st.querySelector('[data-v="open"]').textContent = `${num(t1)} → ${num(t1 - n)}`;
  }
  function drawGap() {
    const x = state.gap, m = Number($('#sample-size').value), st = $('#gap-stats');
    $('#gap-pct').value = String(x);
    rangeFill($('#gap-pct')); rangeFill($('#sample-size'));
    $('#gap-out').textContent = `${x}%`;
    $('#gap-base').textContent = num(gapBase);
    if (!st.querySelector('[data-v="n"]')) {
      st.innerHTML = `
      <div style="--c:#c8902a"><b data-v="n"></b><span>Administrative logging gap: done in the field, still open in 311</span></div>
      <div style="--c:#b5472e"><b data-v="rest"></b><span>Remaining field backlog: jobs still waiting for a crew</span></div>
      <div style="--c:#16324f"><b data-v="open"></b><span>Transportation overdue open, 2024 openings (2023 openings: ${num(overdueYear(0))})</span></div>
      <div style="--c:#7d8995"><b data-v="moe"></b><span data-v="moe-l"></span></div>`;
    }
    st.querySelector('[data-v="moe"]').textContent = `±${num(moe(m, gapBase), 1)} pts`;
    st.querySelector('[data-v="moe-l"]').textContent = `Margin of error if an audit checks ${num(m)} of these records drawn at random (95% confidence)`;
    cancelAnimationFrame(gapRaf);
    const from = gapShown;
    if (from == null || from === x || RMQ.matches) { gapShown = x; paintGap(x); st.removeAttribute('aria-busy'); return; }
    // numbers and the split bar roll to the new value; screen readers hear only the end state
    st.setAttribute('aria-busy', 'true');
    const t0 = performance.now(), dur = 320;
    const tick = t => {
      const k = Math.min(1, (t - t0) / dur);
      gapShown = k < 1 ? from + (x - from) * easeOut(k) : x;
      paintGap(gapShown);
      if (k < 1) gapRaf = requestAnimationFrame(tick); else st.removeAttribute('aria-busy');
    };
    gapRaf = requestAnimationFrame(tick);
  }
  $('#gap-pct').addEventListener('input', e => { state.gap = Number(e.target.value); drawGap(); updateChips(); });
  $('#sample-size').addEventListener('input', drawGap);
  if ('ResizeObserver' in window) {
    let gapW = 0;
    new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w && w !== gapW) { gapW = w; drawGap(); } }).observe($('#gap-bar'));
  }

  // =====================================================================
  // "Inspect SQL": the view, the numerator and denominator, and the notebook's own query
  // =====================================================================
  const SQL = window.B08_SQL || {};
  const DS = 'ba777-apr.b08_phase2_sql';
  const KW = new Set('SELECT FROM WHERE GROUP BY ORDER AS WITH JOIN LEFT USING ON AND OR NOT IN IS NULL CASE WHEN THEN ELSE END OVER PARTITION UNION ALL REPLACE CREATE VIEW INTERVAL DAY BETWEEN QUALIFY HAVING SETS ROLLUP DESC ASC LIMIT DISTINCT TRUE FALSE WINDOW TABLE SECOND'.split(' '));
  const FN = new Set('COUNT COUNTIF SUM ROUND SAFE_DIVIDE RANK ROW_NUMBER PERCENTILE_CONT MAX MIN AVG IF DATETIME DATETIME_ADD GROUPING EXTRACT CAST FARM_FINGERPRINT DAYOFWEEK STRING'.split(' '));
  function hiSQL(src) {
    let out = '', last = 0;
    src.replace(/(--[^\n]*)|('(?:[^'\\]|\\.)*')|(`[^`]*`)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_][A-Za-z0-9_]*\b)/g, (m, com, str, bt, n, w, i) => {
      out += esc(src.slice(last, i));
      last = i + m.length;
      const u = m.toUpperCase();
      const cls = com ? 'c' : str ? 's' : bt ? 't' : n ? 'n' : KW.has(u) ? 'k' : FN.has(u) ? 'f' : '';
      out += cls ? `<span class="${cls}">${esc(m)}</span>` : esc(m);
      return m;
    });
    return out + esc(src.slice(last));
  }
  const lit = s => `'${String(s).replace(/'/g, "\\'")}'`;
  const QNAME = { baseline: 'Baseline: volume and on-time rate', q1: 'Q1: who added the overdue records', q2: 'Q2: change by month opened', q3: 'Q3: closed within 30 days', q4: 'Q4: closure times by channel', q5: 'Q5: slowest vs. most overdue', q6: 'Q6: peak month per day', q7: 'Q7: hot days vs. matched normal days' };
  const ratio = (a, b, d = 1) => `${num(a)} / ${num(b)} = ${pct(a, b, d)}`;
  const PROV = {
    kpi: () => {
      const tg = yi => yearTotal('All', yi, F.targeted), ot = yi => yearTotal('All', yi, F.on_time);
      const pw = yi => yearTotal(PE, yi, F.within), pe = yi => yearTotal(PE, yi, F.eligible);
      const pc = change(PE), net = change('All'), c = B.city.All;
      return {
        title: 'Headline numbers', view: 'monthly_service', grain: 'One row per year, month, department, request type and channel',
        rules: [
          ['Requests opened', 'COUNT(*)', 'None, a count', `${num(sum(c.slice(0, 12)))} → ${num(sum(c.slice(12)))} (${num(sum(c))} in all)`],
          ['Overdue open, Transportation', 'SUM(overdue), from COUNTIF(overdue_open)', 'None, a count', `${num(overdueYear(0))} → ${num(overdueYear(1))}`],
          ['On-time rate, Transportation', 'SUM(on_time)', 'SUM(targeted): requests with a target date', `${ratio(ot(0), tg(0))} → ${ratio(ot(1), tg(1))}`],
          ['Parking share of the rise', 'Parking Enforcement change in overdue open', 'Net Transportation change', `${signed(pc)} / ${signed(net)} = ${pct(pc, net)}`],
          ['Parking closed within 30 days', 'SUM(within_30d)', 'SUM(eligible_30d): every request whose 30 days had passed', `${ratio(pw(0), pe(0))} → ${ratio(pw(1), pe(1))}`]
        ],
        queries: ['baseline', 'q1', 'q3'], views: ['monthly_service', 'case_outcomes']
      };
    },
    backlog: () => {
      const t = state.type, lab = typeLabel(t), yt = (yi, f) => yearTotal(t, yi, f);
      const where = `department_name = 'Transportation'${t === 'All' ? '' : `\n  AND type = ${lit(t)}`}`;
      const late = yi => yt(yi, F.targeted) - yt(yi, F.on_time) - yt(yi, F.overdue);
      return {
        title: `Backlog charts: ${lab}`, view: 'monthly_service', grain: 'One row per year, month, department, request type and channel', filter: where.replace('\n ', ''),
        rules: [
          ['Change in overdue open', 'SUM(overdue), 2024 openings', 'Minus the same month for 2023 openings', `${num(yt(0, F.overdue))} → ${num(yt(1, F.overdue))} (${signed(change(t))})`],
          ['On time', 'SUM(on_time)', 'SUM(targeted)', `${ratio(yt(0, F.on_time), yt(0, F.targeted))} → ${ratio(yt(1, F.on_time), yt(1, F.targeted))}`],
          ['Closed late', 'targeted − on_time − overdue', 'SUM(targeted)', `${ratio(late(0), yt(0, F.targeted))} → ${ratio(late(1), yt(1, F.targeted))}`],
          ['Open past target', 'SUM(overdue)', 'SUM(targeted)', `${ratio(yt(0, F.overdue), yt(0, F.targeted))} → ${ratio(yt(1, F.overdue), yt(1, F.targeted))}`],
          ['Monthly requests', 'SUM(cases)', 'None, a count', t === 'All' ? `All departments citywide with no type picked: ${num(sum(B.city.All.slice(0, 12)))} → ${num(sum(B.city.All.slice(12)))}` : `${num(yt(0, F.cases))} → ${num(yt(1, F.cases))}`]
        ],
        queries: ['q1', 'q2'], views: ['monthly_service', 'case_outcomes'],
        generated: `-- What the backlog charts read: ${lab}\nSELECT year, month,\n       SUM(cases) AS cases, SUM(targeted) AS targeted,\n       SUM(on_time) AS on_time, SUM(overdue) AS overdue\nFROM \`${DS}.monthly_service\`\nWHERE ${where}\nGROUP BY year, month\nORDER BY year, month;`
      };
    },
    thirty: () => {
      const g = [['Transportation, all types', yi => yearTotal('All', yi, F.within), yi => yearTotal('All', yi, F.eligible)],
        ['Parking Enforcement', yi => yearTotal(PE, yi, F.within), yi => yearTotal(PE, yi, F.eligible)],
        ['Other Transportation types', yi => otherTotal(yi, F.within), yi => otherTotal(yi, F.eligible)]];
      return {
        title: 'Closed within 30 days', view: 'monthly_service', grain: 'One row per year, month, department, request type and channel',
        rules: g.map(([k, wv, ev]) => [k, 'SUM(within_30d)', 'SUM(eligible_30d)', `${ratio(wv(0), ev(0))} → ${ratio(wv(1), ev(1))}`]).concat([
          ['Window', 'closed_30d: a recorded closure within 30 days of opening', 'observed_30d: the 30 days ended before the snapshot', 'Every 2023 and 2024 request has a full window']]),
        queries: ['q3'], views: ['monthly_service', 'case_outcomes']
      };
    },
    hoods: () => {
      const rows = areaRows(), r = rows.find(a => a.area === state.area) || rows[0];
      const thin = rows.filter(a => a.timed < 300).map(a => short(a.area));
      return {
        title: `Neighborhood charts: ${state.year}, ${CHANNEL[state.channel]}`, view: 'parking_by_area',
        grain: 'One row per year, area and channel. Public, Staff and All are separate rows',
        filter: `year = ${state.year} AND channel = ${lit(state.channel)}`,
        rules: [
          ['Overdue share', 'overdue', 'targeted: requests with a target date', `${short(r.area)}: ${num(r.overdue)} / ${num(r.targeted)} = ${num(r.share * 100, 2)}%`],
          ['Median hours to close', '24 × PERCENTILE_CONT(days_to_close, 0.5)', 'Recorded closures only (timed)', `${short(r.area)}: ${num(r.median_hours, 2)} h from ${num(r.timed)} timed closures${diamond(r)}`],
          ['On-time rate', 'on_time', 'targeted', `${short(r.area)}: ${ratio(r.on_time, r.targeted)}`],
          ['17 areas', 'cases ≥ 100, targeted ≥ 100, timed ≥ 30', 'Unknown, citywide “Boston” and Chestnut Hill left out', 'The same 17 areas in both years and every channel'],
          ['◆ thin group', 'COUNT(days_to_close) < 300', 'Median rests on few records', thin.length ? `In this view: ${thin.join(', ')}` : 'None in this view'],
          ['Channels', "channel = 'All' is its own row", 'Never added to Public + Staff', `This view reads channel = '${state.channel}' only`]
        ],
        queries: ['q5', 'q4'], views: ['parking_by_area', 'case_outcomes'],
        generated: `-- What the tile map and area charts read: ${state.year}, ${CHANNEL[state.channel]}\nSELECT neighborhood, cases, timed,\n       ROUND(24 * median_days, 2) AS median_hours,\n       targeted, on_time, overdue,\n       ROUND(100 * SAFE_DIVIDE(overdue, targeted), 2) AS overdue_pct,\n       timed < 300 AS thin_group\nFROM \`${DS}.parking_by_area\`\nWHERE year = ${state.year} AND channel = ${lit(state.channel)}\n  AND neighborhood IN (\n    SELECT neighborhood FROM \`${DS}.parking_by_area\`\n    WHERE year = 2024 AND channel = 'All' AND eligible)\nORDER BY median_hours DESC;`
      };
    },
    demand: () => {
      const src = B.city[state.source], per = yi => src.slice(yi * 12, yi * 12 + 12).map((v, i) => v / DAYS[YEARS[yi]][i]);
      const pk = yi => { const a = per(yi), i = a.indexOf(Math.max(...a)); return `${MONTH[i]} ${YEARS[yi]}: ${num(src[yi * 12 + i])} / ${DAYS[YEARS[yi]][i]} days = ${num(a[i], 2)} a day`; };
      return {
        title: `Citywide demand: ${CHANNEL[state.source]}`, view: 'monthly_service', grain: 'One row per year, month, department, request type and channel', filter: state.source === 'All' ? 'All departments, every channel' : `All departments, channel = '${state.source}'`,
        rules: [
          ['Requests per day', 'SUM(cases) in the month', 'Days in the month (29 in February 2024)', `Peaks: ${pk(0)}; ${pk(1)}`],
          ['Public channel', 'Citizens Connect App, Constituent Call, Self Service', '', ''],
          ['Staff channel', 'Employee Generated, City Worker App', '', ''],
          ['All channels', 'Every request', '', `Includes ${num(sum(B.city.All) - sum(B.city.Public) - sum(B.city.Staff))} from other sources, so it is a little more than Public + Staff`]
        ],
        queries: ['q6'], views: ['monthly_service', 'daily_requests']
      };
    },
    hot: () => {
      const h = Object.fromEntries(B.hotDays.map(r => [r.period, r]));
      return {
        title: 'Hot days vs. matched normal days', view: 'daily_requests', grain: 'One row per calendar day, Logan weather joined to requests opened that day',
        rules: [
          ['Hot day', 'tmax_f ≥ 90', '', `${h['2023'].hot_days} in 2023, ${h['2024'].hot_days} in 2024`],
          ['Change', 'Requests on matched hot days', 'Matched normal-day average × hot days (same year, month and weekday or weekend)', YEARS.map(y => `${y}: ${num(h[y].hot_daily, 1)} vs. ${num(h[y].usual_daily, 1)} a day, ${signed(h[y].change_pct, 1)}%`).join('; ')],
          ['Planning cutoff', '+5%', '', 'Our own cutoff, not a City staffing rule']
        ],
        queries: ['q7'], views: ['daily_requests']
      };
    },
    whatif: () => {
      const { n, rest } = gapSplit();
      return {
        title: 'What-if: the June–December 2024 parking backlog', view: 'monthly_service', grain: 'One row per year, month, department, request type and channel',
        filter: "department_name = 'Transportation' AND type = 'Parking Enforcement' AND year = 2024 AND month BETWEEN 6 AND 12",
        rules: [
          ['Backlog the slider splits', 'SUM(overdue)', 'None, a count', `${num(gapBase)} records opened June–December 2024`],
          ['Logging gap', `Backlog × ${state.gap}%`, 'The slider is a scenario, not data', `${num(n)} records`],
          ['Field backlog', 'Backlog − logging gap', '', `${num(rest)} records`],
          ['Transportation overdue open, 2024', `${num(overdueYear(1))} − logging gap`, '', `${num(overdueYear(1) - n)} (2023 openings: ${num(overdueYear(0))})`]
        ],
        queries: ['q2'], views: ['monthly_service', 'case_outcomes'],
        generated: `-- The backlog the what-if slider splits\nSELECT SUM(overdue) AS overdue_open\nFROM \`${DS}.monthly_service\`\nWHERE department_name = 'Transportation'\n  AND type = 'Parking Enforcement'\n  AND year = 2024 AND month BETWEEN 6 AND 12;`
      };
    }
  };
  const sqlx = $('#sqlx'), sqlBody = $('#sqlx-body');
  let sqlOpener = null, sqlTexts = [];
  function sqlBlock(title, code, note, href) {
    const k = sqlTexts.push(code) - 1;
    return `<section class="sql-block"><header><div><h4>${esc(title)}</h4>${note ? `<p>${note}</p>` : ''}</div><button type="button" class="btn sm copysql" data-k="${k}">Copy SQL</button></header>
      <pre><code>${hiSQL(code)}</code></pre>${href ? `<a class="nb-link" href="${esc(href)}">Open this cell’s section in the notebook</a>` : ''}</section>`;
  }
  function openSQL(key, opener) {
    const P = PROV[key] && PROV[key]();
    if (!P) return;
    sqlTexts = [];
    $('#sqlx-title').textContent = P.title;
    let html = `<dl class="prov-meta">
      <dt>BigQuery view</dt><dd><code>${DS}.${esc(P.view)}</code></dd>
      <dt>Rows</dt><dd>${esc(P.grain)}</dd>
      ${P.filter ? `<dt>This view</dt><dd><code>${esc(P.filter)}</code></dd>` : ''}
      <dt>Snapshot</dt><dd>City of Boston 311 data as of September 18, 2026. “Overdue” means still open at <code>DATETIME '2026-09-19 00:00:00'</code>.</dd>
    </dl>
    <div class="prov-rules scroll"><table><caption>Numerator and denominator for each number, with the values on screen now</caption>
      <thead><tr><th scope="col">Measure</th><th scope="col">Numerator</th><th scope="col">Denominator</th><th scope="col">On screen now</th></tr></thead>
      <tbody>${P.rules.map(r => `<tr><th scope="row">${esc(r[0])}</th><td data-l="Numerator">${esc(r[1])}</td><td data-l="Denominator">${esc(r[2])}</td><td data-l="On screen now">${esc(r[3])}</td></tr>`).join('')}</tbody></table></div>`;
    if (P.generated) html += sqlBlock('Query for the current filters', P.generated, 'Written for this page from the same view. Not a notebook cell.');
    P.queries.forEach(q => { if (SQL[q]) html += sqlBlock(`Notebook · ${QNAME[q] || q}`, SQL[q].sql, 'Copied word for word from the notebook.', SQL[q].href); });
    const defs = P.views.filter(v => SQL[v]);
    if (defs.length) html += `<details class="prov-defs"><summary>View definitions (${defs.map(esc).join(', ')})</summary>${defs.map(v => sqlBlock(`View · ${v}`, SQL[v].sql, '', SQL[v].href)).join('')}</details>`;
    sqlBody.innerHTML = html;
    sqlBody.querySelectorAll('.copysql').forEach(b => b.addEventListener('click', async () => {
      try { await copyText(sqlTexts[Number(b.dataset.k)]); b.textContent = 'Copied'; toast('SQL copied. Paste it into the BigQuery console.'); }
      catch (e) { b.textContent = 'Select and copy'; }
      setTimeout(() => { b.textContent = 'Copy SQL'; }, 1800);
    }));
    sqlOpener = opener || document.activeElement;
    hideTip();
    if (!sqlx.open) openDialog(sqlx);
    sqlBody.scrollTop = 0;
  }
  sqlx.querySelector('.drawer-close').addEventListener('click', () => closeDialog(sqlx));
  sqlx.addEventListener('click', e => { if (e.target === sqlx) closeDialog(sqlx); });
  sqlx.addEventListener('close', () => { if (sqlOpener && sqlOpener.isConnected) sqlOpener.focus(); sqlOpener = null; });
  document.querySelectorAll('.sqlbtn').forEach(b => {
    const card = b.closest('.card');
    if (card) card.classList.add('has-sql');
    b.addEventListener('click', () => openSQL(b.dataset.sql, b));
  });

  // =====================================================================
  // Shareable views: filters live in the address bar (replaceState, no new history entries)
  // =====================================================================
  const PARAM = { type: 'type', year: 'year', channel: 'channel', area: 'area', compare: 'vs', source: 'demand', unit: 'unit', metric: 'map', page: 'tableau', gap: 'gap' };
  const DEFAULT_VIEW = { type: 'All', year: 2024, channel: 'All', area: 'Hyde Park', compare: null, source: 'All', unit: 'day', metric: 'share', page: 1, gap: 0 };
  let urlReady = false;
  function syncURL() {
    if (!urlReady) return;
    const v = Object.assign({}, state, { page });
    const q = new URLSearchParams(location.search);
    Object.keys(PARAM).forEach(k => {
      if (v[k] == null || v[k] === DEFAULT_VIEW[k]) q.delete(PARAM[k]);
      else q.set(PARAM[k], String(v[k]));
    });
    const s = q.toString(), next = location.pathname + (s ? `?${s}` : '') + location.hash;
    if (next !== location.pathname + location.search + location.hash) {
      try { history.replaceState(history.state, '', next); } catch (e) { /* some previews block it */ }
    }
  }
  function readURL() {
    const q = new URLSearchParams(location.search), g = k => q.get(PARAM[k]);
    if (own(T, g('type'))) { state.type = g('type'); if (state.type !== 'All' && !B.dashboardTypes.includes(state.type)) state.allTypes = true; }
    if (g('year') === '2023' || g('year') === '2024') state.year = Number(g('year'));
    if (own(CHANNEL, g('channel'))) state.channel = g('channel');
    if (AREAS.includes(g('area'))) state.area = g('area');
    if (AREAS.includes(g('compare')) && g('compare') !== state.area) state.compare = g('compare');
    if (own(CHANNEL, g('source'))) state.source = g('source');
    if (g('unit') === 'day' || g('unit') === 'month') state.unit = g('unit');
    if (own(METRIC, g('metric'))) state.metric = g('metric');
    const gp = Number(g('gap'));
    if (gp > 0 && gp <= 100) state.gap = Math.round(gp / 5) * 5;
    typeSelect.value = state.type;
    $('#year-select').value = String(state.year);
    $('#channel-select').value = state.channel;
    $('#source-select').value = state.source;
    document.querySelectorAll('#unit-seg button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.unit === state.unit)));
    metricBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.metric === state.metric)));
    return g('page') === '2' ? 2 : 1;
  }
  async function copyLink() {
    syncURL();
    try { await copyText(location.href); toast('Link copied. It opens this page with the same filters.'); }
    catch (e) { toast('Could not copy here. The address bar has the same link.'); }
  }
  $('#copy-link').addEventListener('click', copyLink);

  // =====================================================================
  // CSV of what is on screen, straight from data.js
  // =====================================================================
  const csvCell = v => { const s = v == null ? '' : String(v); return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  const toCSV = (head, rows) => [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const fix = (x, d) => round(x, d).toFixed(d);
  const CSV = {
    backlog: () => {
      const head = ['department', 'type', 'year', 'month', 'cases', 'targeted', 'on_time', 'open_cases', 'overdue', 'eligible_30d', 'within_30d', 'on_time_pct', 'within_30d_pct'];
      const body = T[state.type].map((r, i) => ['Transportation', state.type === 'All' ? 'All types' : state.type, YEARS[Math.floor(i / 12)], (i % 12) + 1, ...r,
        r[F.targeted] ? fix((100 * r[F.on_time]) / r[F.targeted], 1) : '', r[F.eligible] ? fix((100 * r[F.within]) / r[F.eligible], 1) : '']);
      return [`b08-transportation-${slug(state.type === 'All' ? 'all types' : state.type)}-by-month.csv`, toCSV(head, body)];
    },
    areas: () => {
      const head = ['year', 'channel', 'area', 'cases', 'timed_closures', 'median_hours', 'targeted', 'on_time', 'overdue_open', 'overdue_share_pct', 'on_time_pct', 'time_rank', 'overdue_share_rank', 'thin_group_under_300_timed'];
      const body = areaRows().sort((a, b) => a.timeRank - b.timeRank).map(r => [r.year, r.channel, r.area, r.cases, r.timed, fix(r.median_hours, 2), r.targeted, r.on_time, r.overdue,
        fix(100 * r.share, 2), fix(100 * r.onTime, 1), r.timeRank, r.overdueRank, r.timed < 300 ? 'yes' : 'no']);
      return [`b08-parking-by-area-${state.year}-${slug(state.channel)}.csv`, toCSV(head, body)];
    },
    demand: () => {
      const src = B.city[state.source];
      const head = ['year', 'month', 'channel', 'days_in_month', 'requests', 'requests_per_day'];
      const body = src.map((v, i) => { const y = YEARS[Math.floor(i / 12)], d = DAYS[y][i % 12]; return [y, (i % 12) + 1, state.source === 'All' ? 'All channels' : state.source, d, v, fix(v / d, 2)]; });
      return [`b08-citywide-requests-${slug(state.source === 'All' ? 'all channels' : state.source)}-by-month.csv`, toCSV(head, body)];
    }
  };
  function downloadCSV(key) {
    const [name, body] = CSV[key]();
    const url = URL.createObjectURL(new Blob(['﻿' + body], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = name; a.hidden = true;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast(`Downloaded ${name}`);
  }
  document.querySelectorAll('[data-csv]').forEach(b => b.addEventListener('click', () => downloadCSV(b.dataset.csv)));

  // =====================================================================
  // Presenter mode (P): bigger type for the projector and a four-step story
  // =====================================================================
  const story = $('#story'), stepBtns = [...story.querySelectorAll('[data-step]')], presentBtn = $('#present-toggle');
  const STEPS = [
    { el: '#v1-card', prep: () => { if (state.type !== 'All') setType('All'); } },
    { el: '#v8-card', prep: () => {} },
    { el: '#carto-card', prep: () => { if (state.year !== 2024 || state.channel !== 'All') setHoods({ year: 2024, channel: 'All' }); } },
    { el: '#planner', prep: () => {} }
  ];
  let presenting = false, step = -1;
  function markStep() { stepBtns.forEach((b, k) => { if (k === step) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); }); }
  function setPresent(on) {
    if (on === presenting) return;
    vt(() => {
      presenting = on;
      document.documentElement.classList.toggle('presenting', on);
      story.hidden = !on;
      presentBtn.setAttribute('aria-pressed', String(on));
      if (!on) step = -1;
      markStep();
      morphOff++; charts.forEach(redraw); morphOff--;
    });
    toast(on ? 'Presenter mode. Use ← → to move through the story, P to leave.' : 'Presenter mode off.');
  }
  function goStep(i) {
    step = Math.max(0, Math.min(STEPS.length - 1, i));
    STEPS[step].prep();
    markStep();
    goTo($(STEPS[step].el));
  }
  presentBtn.addEventListener('click', () => setPresent(!presenting));
  $('#story-exit').addEventListener('click', () => setPresent(false));
  stepBtns.forEach((b, k) => b.addEventListener('click', () => goStep(k)));
  story.querySelectorAll('.story-arrow').forEach(b => b.addEventListener('click', () => goStep(step + Number(b.dataset.dir))));

  // =====================================================================
  // Command palette (Cmd/Ctrl + K)
  // =====================================================================
  const cmdk = $('#cmdk'), cq = $('#cmdk-q'), clist = $('#cmdk-list'), cpill = $('#cmdk-open');
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $('.cmdk-kbd').textContent = isMac ? '⌘K' : 'Ctrl K';
  let cItems = [], cShown = [], cActive = 0, cOpener = null;
  const focusTo = el => { if (!el) return; if (!el.matches('a, button, input, select, [tabindex]')) el.setAttribute('tabindex', '-1'); goTo(el); el.focus({ preventScroll: true }); };
  function paletteItems() {
    const items = [];
    const add = (group, label, hint, run, extra = '', searchOnly = false) => items.push({ group, label, hint, run, searchOnly, keys: `${label} ${hint} ${extra} ${group}`.toLowerCase() });
    document.querySelectorAll('.trail li').forEach((li, i) => add('Questions', `Q${i + 1}`, li.querySelector('.q').textContent, () => focusTo($(`#q${i + 1}`)), li.querySelector('.a').textContent));
    [['#brief', 'Summary', 'What we found'], ['#backlog', 'Backlog', 'Where the backlog grew'], ['#carto-card', 'Tile map', 'The 17 areas on one map'],
      ['#neighborhoods', 'Neighborhoods', 'Which neighborhoods to check first'], ['#demand', 'Demand', 'Is it just more requests?'], ['#next', 'Recommendations', 'Check field logs before moving crews'],
      ['#planner', 'Audit planner', 'Field-log audit planner'], ['#whatif', 'What-if', 'How much of the backlog could be paperwork?'],
      ['#dashboards', 'Tableau', 'The Tableau dashboards'], ['#notebook', 'Methods', 'Notebook, data and methods']]
      .forEach(([h, l, d]) => add('Sections', l, d, () => focusTo($(h))));
    AREAS.forEach(a => {
      const r = areaRows().find(o => o.area === a);
      add('Neighborhoods', short(a), `${num(r.share * 100, 1)}% overdue · ${num(r.median_hours, 1)} h · ${state.year}, ${CHANNEL[state.channel]}`, () => { pickArea(a); focusTo($('#carto-card')); }, `${a} ${TILE[a][2]}`);
    });
    add('Request types', 'All Transportation types', 'Clear the request type filter', () => { setType('All'); focusTo($('#v8-card')); });
    TYPES.slice().sort((a, b) => change(b) - change(a) || a.localeCompare(b)).forEach(t => add('Request types', t, `${signed(change(t))} overdue open, 2024 vs. 2023`, () => { setType(t); focusTo($('#v8-card')); }, '', !B.dashboardTypes.includes(t)));
    [1, 2].forEach(p => add('Tableau', `Dashboard page ${p}: ${DASH[p].name}`, DASH[p].head, () => { slidePage(p); focusTo($(`#tab-${p}`)); }));
    add('Notebook', 'Read the full notebook', 'All SQL, tables and charts (notebook.html)', () => { location.href = 'notebook.html'; }, 'ipynb colab');
    add('Actions', presenting ? 'Leave presenter mode' : 'Presenter mode', 'Bigger type and a four-step story · P', () => setPresent(!presenting), 'present projector slides');
    add('Actions', 'Copy view link', 'A link that opens this page with the same filters', copyLink, 'share url');
    add('Actions', 'Download CSV: backlog', `Monthly rows for ${typeLabel(state.type)}`, () => downloadCSV('backlog'), 'export');
    add('Actions', 'Download CSV: neighborhoods', `17 areas, ${state.year}, ${CHANNEL[state.channel]}`, () => downloadCSV('areas'), 'export');
    add('Actions', 'Download CSV: demand', `Monthly requests, ${CHANNEL[state.source]}`, () => downloadCSV('demand'), 'export');
    add('Actions', 'Print a one-page ops brief', 'Current filters, recommendations and sources', printBrief, 'pdf');
    add('Actions', 'Inspect SQL: headline numbers', 'Views, numerators and denominators', () => openSQL('kpi', cpill), 'provenance bigquery denominator');
    add('Actions', 'Reset all filters', 'Back to the default view', () => PRESETS.reset(), 'clear');
    return items;
  }
  function renderPalette() {
    const q = cq.value.trim().toLowerCase(), words = q.split(/\s+/).filter(Boolean);
    const score = it => {
      const l = it.label.toLowerCase();
      return l === q ? 0 : l.startsWith(q) ? 1 : l.split(/[\s/(),·:-]+/).some(w => w.startsWith(words[0])) ? 2 : 3;
    };
    cShown = !words.length ? cItems.filter(it => !it.searchOnly)
      : cItems.filter(it => words.every(w => it.keys.includes(w))).map((it, i) => [score(it), i, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]).slice(0, 40);
    cActive = Math.min(cActive, Math.max(0, cShown.length - 1));
    let html = '', last = '';
    cShown.forEach((it, i) => {
      if (it.group !== last) { html += `<li role="presentation" class="cmdk-group">${esc(it.group)}</li>`; last = it.group; }
      html += `<li role="option" id="cmdk-o${i}" data-i="${i}" aria-selected="${i === cActive}"><span class="l">${esc(it.label)}</span><span class="h">${esc(it.hint)}</span></li>`;
    });
    clist.innerHTML = html || `<li role="presentation" class="cmdk-empty">Nothing matches “${esc(cq.value)}”. Try an area, a request type or Q1–Q7.</li>`;
    cq.setAttribute('aria-activedescendant', cShown.length ? `cmdk-o${cActive}` : '');
  }
  function setActive(i) {
    if (!cShown.length) return;
    cActive = (i + cShown.length) % cShown.length;
    clist.querySelectorAll('[role="option"]').forEach(o => o.setAttribute('aria-selected', String(Number(o.dataset.i) === cActive)));
    cq.setAttribute('aria-activedescendant', `cmdk-o${cActive}`);
    const el = $(`#cmdk-o${cActive}`);
    if (el) el.scrollIntoView({ block: 'nearest' });
  }
  function runItem(it) {
    if (!it) return;
    cOpener = null;
    cmdk.close();
    it.run();
  }
  function openPalette() {
    if (cmdk.open) { closeDialog(cmdk); return; }
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    hideTip();
    cOpener = document.activeElement;
    cItems = paletteItems();
    cq.value = ''; cActive = 0;
    renderPalette();
    openDialog(cmdk);
    cq.focus();
  }
  cq.addEventListener('input', () => { cActive = 0; renderPalette(); });
  cq.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setActive(cActive + (e.key === 'ArrowDown' ? 1 : -1)); }
    else if (e.key === 'Home' && e.ctrlKey) { e.preventDefault(); setActive(0); }
    else if (e.key === 'End' && e.ctrlKey) { e.preventDefault(); setActive(cShown.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); runItem(cShown[cActive]); }
  });
  clist.addEventListener('pointermove', e => { const o = e.target.closest('[role="option"]'); if (o && Number(o.dataset.i) !== cActive) setActive(Number(o.dataset.i)); });
  clist.addEventListener('click', e => { const o = e.target.closest('[role="option"]'); if (o) runItem(cShown[Number(o.dataset.i)]); });
  cmdk.addEventListener('click', e => { if (e.target === cmdk) closeDialog(cmdk); });
  cmdk.addEventListener('close', () => { if (cOpener && cOpener.isConnected) cOpener.focus(); cOpener = null; });
  cpill.addEventListener('click', openPalette);
  $('.nav-search').addEventListener('click', () => { toggle.setAttribute('aria-expanded', 'false'); nav.classList.remove('open'); openPalette(); });

  // one keyboard listener for the page-wide shortcuts
  document.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) { e.preventDefault(); openPalette(); return; }
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
    if (document.querySelector('dialog[open]')) return;
    const t = e.target instanceof Element ? e.target : document.body;
    if (t.closest('input, select, textarea, [contenteditable=""], [contenteditable="true"]')) return;
    if ((e.key === 'p' || e.key === 'P') && !e.repeat) { e.preventDefault(); setPresent(!presenting); return; }
    if (e.key === '/') { e.preventDefault(); openPalette(); return; }
    if (!presenting) return;
    if (e.key === 'Escape') { if (!popBtn) setPresent(false); return; }
    const next = e.key === 'ArrowRight' || e.key === 'PageDown', prev = e.key === 'ArrowLeft' || e.key === 'PageUp';
    if (!next && !prev) return;
    if (t.closest('iframe')) return;
    e.preventDefault();
    goStep(step < 0 && next ? 0 : step + (next ? 1 : -1));
  });

  // =====================================================================
  // One-page ops brief for printing: current filters, recommendations, sources
  // =====================================================================
  const SITE = /^https?:$/.test(location.protocol) ? location.origin + location.pathname : 'https://b08-boston-311-delays.vercel.app/';
  function fillBrief() {
    syncURL();
    const tg = yi => yearTotal('All', yi, F.targeted), ot = yi => yearTotal('All', yi, F.on_time);
    const pw = yi => yearTotal(PE, yi, F.within), pe = yi => yearTotal(PE, yi, F.eligible), c = B.city.All;
    const a24 = areaRows(2024, 'All'), find = a => a24.find(r => r.area === a);
    const rows = areaRows(), r = rows.find(o => o.area === state.area) || rows[0];
    const cmp = state.compare ? rows.find(o => o.area === state.compare) : null;
    const { n, rest } = gapSplit();
    const view = [
      `Request type: <b>${esc(typeLabel(state.type))}</b>, overdue open ${num(yearTotal(state.type, 0, F.overdue))} → ${num(yearTotal(state.type, 1, F.overdue))} (${signed(change(state.type))})`,
      `Neighborhoods: <b>${state.year}, ${CHANNEL[state.channel]}</b>. ${esc(short(r.area))}: ${num(r.share * 100, 1)}% overdue (${num(r.overdue)} of ${num(r.targeted)}), median ${num(r.median_hours, 1)} h${diamond(r)}`
        + (cmp ? `; ${esc(short(cmp.area))}: ${num(cmp.share * 100, 1)}% (${num(cmp.overdue)} of ${num(cmp.targeted)}), ${num(cmp.median_hours, 1)} h${diamond(cmp)}` : ''),
      `Demand: <b>${CHANNEL[state.source]}</b>, per ${state.unit}`,
      state.gap ? `What-if: if <b>${state.gap}%</b> of the ${num(gapBase)} June–December 2024 parking records were done but never closed, ${num(n)} would be a logging gap and ${num(rest)} a field backlog (a scenario, not a finding)` : ''
    ].filter(Boolean);
    const plan = [...document.querySelectorAll('#plan-table tbody tr')].map(tr => [...tr.cells].slice(0, 3).map(td => td.textContent));
    const steps = [...document.querySelectorAll('#next .steps li')].map(li => `<li><b>${esc(li.querySelector('h3').textContent)}.</b> ${esc(li.querySelector('p').textContent)}</li>`).join('');
    const sources = [...document.querySelectorAll('#notebook .sources li')].slice(0, 3).map(li => {
      const a = li.querySelector('a');
      return `<li>${esc(li.textContent.trim())}${a ? ` <span class="url">${esc(a.href)}</span>` : ''}</li>`;
    }).join('');
    const pubPage = cfgUrl(CFG.tableauPublicPage, 1);
    const kpi = (v, k) => `<div><b>${v}</b><span>${k}</span></div>`;
    $('#print-brief').innerHTML = `
      <header class="pb-head">
        <p class="pb-kicker">Boston 311 service delays · Ops brief for Transportation supervisors</p>
        <h1>${esc($('#hero-title').textContent)}</h1>
        <p class="pb-meta">BA777 Team B08 · Boston 311 requests opened in 2023 and 2024, status as of September 18, 2026 · Printed ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
      </header>
      <section class="pb-kpis">
        ${kpi(`${num(overdueYear(0))} → ${num(overdueYear(1))}`, `Transportation overdue open, 2023 vs. 2024 openings (${signed(change('All'))})`)}
        ${kpi(`${pct(ot(0), tg(0))} → ${pct(ot(1), tg(1))}`, `On time, of requests with a target (${num(ot(0))} of ${num(tg(0))} → ${num(ot(1))} of ${num(tg(1))})`)}
        ${kpi(signed(change(PE)), `Parking Enforcement overdue added; all other Transportation ${signed(change('All') - change(PE))} (${pct(change(PE), change('All'))} of the rise)`)}
        ${kpi(`${pct(pw(0), pe(0))} → ${pct(pw(1), pe(1))}`, `Parking closed within 30 days (${num(pw(0))} of ${num(pe(0))} → ${num(pw(1))} of ${num(pe(1))})`)}
        ${kpi(num(sum(c)), `Requests opened citywide; intake was flat (${num(sum(c.slice(0, 12)))} in 2023, ${num(sum(c.slice(12)))} in 2024)`)}
      </section>
      <div class="pb-cols">
        <section>
          <h2>Check these areas first (Parking Enforcement, 2024, all channels)</h2>
          <table><thead><tr><th>Area</th><th>Overdue share</th><th>Overdue / with a target</th><th>Median hours</th></tr></thead><tbody>
            ${['Hyde Park', 'West Roxbury', SB].map(find).map(o => `<tr><td>${esc(short(o.area))}</td><td>${num(o.share * 100, 1)}%</td><td>${num(o.overdue)} / ${num(o.targeted)}</td><td>${num(o.median_hours, 1)}</td></tr>`).join('')}
          </tbody></table>
          <p class="pb-note">Hyde Park and West Roxbury are slow and often overdue. South Boston has the lowest overdue share of the 17 areas but the most overdue records.</p>
          <h2>Audit sample: ${esc($('#plan-title').textContent)}</h2>
          <p class="pb-note">${esc($('#plan-sub').textContent)}</p>
          <table><thead><tr><th>${esc(document.querySelector('#plan-table thead th').textContent)}</th><th>Overdue open</th><th>Sample</th></tr></thead><tbody>
            ${plan.map(p => `<tr><td>${esc(p[0])}</td><td>${esc(p[1])}</td><td>${esc(p[2])}</td></tr>`).join('')}
          </tbody></table>
          <h2>View this brief was printed from</h2>
          <ul>${view.map(v => `<li>${v}</li>`).join('')}</ul>
        </section>
        <section>
          <h2>Recommended steps</h2>
          <ol class="pb-steps">${steps}</ol>
          <h2>Limits</h2>
          <p class="pb-note">A recorded closure shows when the file was closed, not when the work was done. 2023 requests had an extra year to close, so the 30-day comparison gives both years the same window. One Logan station stands in for the whole city.</p>
        </section>
      </div>
      <footer class="pb-sources">
        <h2>Sources</h2>
        <ol>${sources}<li>Team B08, BA777 notebook (BigQuery project ba777-apr, views monthly_service and parking_by_area): ${esc(SITE.replace(/index\.html$/, ''))}notebook.html</li></ol>
        <p>This view: ${esc(SITE + location.search)}${pubPage ? ` · Tableau Public: ${esc(pubPage)}` : ''}</p>
      </footer>`;
  }
  function printBrief() { fillBrief(); setTimeout(() => window.print(), 0); }
  addEventListener('beforeprint', fillBrief);
  $('#brief-print').addEventListener('click', printBrief);

  // "Reset all" also resets the map measure and the what-if
  const resetFilters = PRESETS.reset;
  PRESETS.reset = () => {
    resetFilters();
    if (state.metric !== 'share') setMetric('share', false);
    if (state.gap) { state.gap = 0; drawGap(); }
    updateChips();
  };

  // ---------- first render (charts draw when the ResizeObserver reports their width) ----------

  // =====================================================================
  // Motion: sliding indicators, dialogs that open and close smoothly and
  // follow a drag, a zoomable lightbox, swipeable dashboard pages, edge
  // fades on horizontal scrollers, slider fills and a one-time card reveal.
  // Nothing here runs when the reader asks for reduced motion.
  // =====================================================================
  const EXIT_EASE = 'cubic-bezier(0.32, 0, 0.67, 0)';
  const canBackdropAnim = (() => { try { return 'pseudoElement' in KeyframeEffect.prototype; } catch (e) { return false; } })();
  const sheetQ = matchMedia('(max-width: 560px)');
  const rubber = (v, min, max) => (v > max ? max + (v - max) ** 0.72 : v < min ? min - (min - v) ** 0.72 : v);
  const velocity = hist => { // px per ms over the last ~100 ms of [time, position] samples
    const last = hist[hist.length - 1];
    const first = hist.find(h => last[0] - h[0] <= 100) || hist[0];
    return (last[1] - first[1]) / Math.max(1, last[0] - first[0]);
  };

  // ---------- sliding indicator behind the active item ----------
  function slideThumb(box, activeSel) {
    if (!box) return;
    const th = document.createElement('span');
    th.className = 'thumb snap';
    th.setAttribute('aria-hidden', 'true');
    box.prepend(th);
    box.classList.add('has-thumb');
    let shown = false;
    const place = () => {
      const a = box.querySelector(activeSel);
      if (!a || !a.offsetWidth || !box.offsetWidth) { th.style.opacity = '0'; shown = false; return; }
      const snap = !shown || RMQ.matches;
      if (snap) th.classList.add('snap');
      th.style.width = `${a.offsetWidth}px`;
      th.style.height = `${a.offsetHeight}px`;
      th.style.transform = `translate3d(${a.offsetLeft}px, ${a.offsetTop}px, 0)`;
      th.style.opacity = '1';
      if (snap) { void th.offsetWidth; th.classList.remove('snap'); }
      shown = true;
    };
    new ResizeObserver(place).observe(box);
    new MutationObserver(place).observe(box, { subtree: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-selected', 'aria-current', 'hidden'] });
    addEventListener('resize', place, { passive: true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
    place();
  }
  slideThumb($('#metric-seg'), 'button[aria-pressed="true"]');
  slideThumb($('#unit-seg'), 'button[aria-pressed="true"]');
  slideThumb($('.tabs'), '[aria-selected="true"]');
  slideThumb($('#site-nav'), 'a[aria-current="true"]');
  slideThumb($('#story ol'), '[aria-current="step"]');

  // ---------- dialogs: open and close with motion ----------
  function offscreen(d) {
    if (d.classList.contains('drawer')) return sheetQ.matches ? 'translate3d(0, 100%, 0)' : 'translate3d(100%, 0, 0)';
    if (d.classList.contains('cmdk')) return 'translate3d(0, -12px, 0) scale(0.97)';
    return 'translate3d(0, 18px, 0) scale(0.96)';
  }
  function backdropTo(d, from, to, dur, easing) {
    if (canBackdropAnim) d.animate([{ opacity: from }, { opacity: to }], { duration: dur, easing, pseudoElement: '::backdrop', fill: 'forwards' });
  }
  function openDialog(d) {
    if (!d.open) d.showModal();
    if (RMQ.matches) return;
    const drawer = d.classList.contains('drawer');
    d.animate([{ transform: offscreen(d), opacity: drawer ? 1 : 0 }, { transform: 'none', opacity: 1 }], { duration: drawer ? 480 : 340, easing: SPRING_EASE });
    if (canBackdropAnim) d.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: 'ease-out', pseudoElement: '::backdrop' });
  }
  function closeDialog(d, o = {}) {
    if (!d || !d.open || d.dataset.closing) return;
    if (RMQ.matches) { d.close(); return; }
    d.dataset.closing = '1';
    const cs = getComputedStyle(d), dur = o.dur || 230;
    const fade = o.fade || !d.classList.contains('drawer');
    const a = d.animate([{ transform: cs.transform === 'none' ? 'none' : cs.transform, opacity: cs.opacity }, { transform: o.to || offscreen(d), opacity: fade ? 0 : 1 }],
      { duration: dur, easing: o.easing || EXIT_EASE, fill: 'forwards' });
    backdropTo(d, Number(d.style.getPropertyValue('--bd') || 1), 0, dur, 'linear');
    a.onfinish = () => d.close();
    a.oncancel = () => { if (d.dataset.closing) d.close(); };
  }
  function springBack(d) {
    const from = d.style.transform, bd = Number(d.style.getPropertyValue('--bd') || 1);
    d.style.transform = '';
    d.style.removeProperty('--bd');
    if (from) d.animate([{ transform: from }, { transform: 'none' }], { duration: 460, easing: SPRING_EASE });
    backdropTo(d, bd, 1, 260, 'ease-out');
  }
  [sqlx, cmdk, dlg].forEach(d => {
    d.addEventListener('cancel', e => { if (e.cancelable) { e.preventDefault(); closeDialog(d); } });
    d.addEventListener('close', () => {
      delete d.dataset.closing;
      d.getAnimations({ subtree: true }).forEach(x => { if (x.effect && x.effect.target === d) x.cancel(); });
      d.getAnimations().forEach(x => x.cancel());
      d.style.transform = '';
      d.style.removeProperty('--bd');
    });
  });
  dlg.querySelector('form').addEventListener('submit', e => { e.preventDefault(); closeDialog(dlg); });

  // drag a dialog by a handle: 1:1 with the finger, rubber band the wrong way, flick or pass 30% to close
  function dragToClose(d, handle, axis, skip) {
    let s = null;
    handle.addEventListener('pointerdown', e => {
      if (e.button !== 0 || RMQ.matches || d.dataset.closing || (skip && skip(e))) return;
      s = { id: e.pointerId, x0: e.clientX, y0: e.clientY, ax: axis(), locked: false, d: 0, hist: [[e.timeStamp, 0]] };
    });
    handle.addEventListener('pointermove', e => {
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
      const main = s.ax === 'x' ? dx : dy, cross = s.ax === 'x' ? dy : dx;
      if (!s.locked) {
        if (Math.abs(main) > 10 && Math.abs(main) > Math.abs(cross) * 1.4) {
          s.locked = true;
          try { handle.setPointerCapture(e.pointerId); } catch (err) { /* pointer already gone */ }
          d.getAnimations().forEach(x => x.cancel());
        } else { if (Math.abs(cross) > 10) s = null; return; }
      }
      e.preventDefault();
      s.d = main >= 0 ? main : -((-main) ** 0.72);
      s.hist.push([e.timeStamp, main]);
      if (s.hist.length > 12) s.hist.shift();
      d.style.transform = s.ax === 'x' ? `translate3d(${s.d}px, 0, 0)` : `translate3d(0, ${s.d}px, 0)`;
      const size = s.ax === 'x' ? d.offsetWidth : d.offsetHeight;
      d.style.setProperty('--bd', String(Math.max(0, Math.min(1, 1 - Math.max(0, s.d) / size))));
    });
    const end = e => {
      if (!s || e.pointerId !== s.id) return;
      const g = s; s = null;
      if (!g.locked) return;
      const v = velocity(g.hist), size = g.ax === 'x' ? d.offsetWidth : d.offsetHeight;
      if (g.d > size * 0.3 || v > 0.5) {
        const dur = Math.max(140, Math.min(320, (size - g.d) / Math.max(v, 1.3)));
        closeDialog(d, { dur, easing: 'cubic-bezier(0.25, 0.8, 0.4, 1)' });
      } else springBack(d);
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }
  (() => {
    const head = sqlx.querySelector('.drawer-head');
    const grab = document.createElement('span');
    grab.className = 'drawer-grab';
    grab.setAttribute('aria-hidden', 'true');
    head.prepend(grab);
    head.classList.add('draggable');
    dragToClose(sqlx, head, () => (sheetQ.matches ? 'y' : 'x'), e => !!e.target.closest('.drawer-close'));
  })();

  // ---------- lightbox: double-click or double-tap to zoom, drag to pan with inertia, swipe down to close ----------
  const zimg = dlg.querySelector('img');
  const Z = { s: 1, x: 0, y: 0, raf: 0 };
  const zTransform = () => `translate3d(${Z.x}px, ${Z.y}px, 0) scale(${Z.s})`;
  const zLimits = () => { const w = zimg.offsetWidth, h = zimg.offsetHeight; return { minX: w - w * Z.s, minY: h - h * Z.s }; };
  function zPaint(anim) {
    const to = zTransform(), from = zimg.style.transform || 'none';
    zimg.style.transform = to;
    dlg.classList.toggle('zoomed', Z.s > 1);
    if (anim && !RMQ.matches) zimg.animate([{ transform: from }, { transform: to }], { duration: 420, easing: SPRING_EASE });
  }
  function zClamp() { const L = zLimits(); Z.x = Math.min(0, Math.max(L.minX, Z.x)); Z.y = Math.min(0, Math.max(L.minY, Z.y)); }
  function zReset() { cancelAnimationFrame(Z.raf); Z.s = 1; Z.x = 0; Z.y = 0; zimg.style.transform = ''; dlg.classList.remove('zoomed'); }
  function zToggle(cx, cy) {
    cancelAnimationFrame(Z.raf);
    if (Z.s > 1) { Z.s = 1; Z.x = 0; Z.y = 0; }
    else {
      const r = zimg.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
      Z.s = 2.2; Z.x = px - px * Z.s; Z.y = py - py * Z.s; zClamp();
    }
    zPaint(true);
  }
  dlg.addEventListener('close', zReset);
  zimg.addEventListener('dblclick', e => { e.preventDefault(); zToggle(e.clientX, e.clientY); });
  let zp = null, lastTap = null;
  zimg.addEventListener('pointerdown', e => {
    if (e.button !== 0 || dlg.dataset.closing) return;
    e.preventDefault();
    cancelAnimationFrame(Z.raf);
    zimg.getAnimations().forEach(a => a.cancel());
    try { zimg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    zp = { id: e.pointerId, x0: e.clientX, y0: e.clientY, sx: Z.x, sy: Z.y, pan: Z.s > 1, moved: false, d: 0, hx: [[e.timeStamp, e.clientX]], hy: [[e.timeStamp, e.clientY]] };
  });
  zimg.addEventListener('pointermove', e => {
    if (!zp || e.pointerId !== zp.id) return;
    const dx = e.clientX - zp.x0, dy = e.clientY - zp.y0;
    if (!zp.moved && Math.hypot(dx, dy) < 6) return;
    zp.moved = true;
    zp.hx.push([e.timeStamp, e.clientX]); zp.hy.push([e.timeStamp, e.clientY]);
    if (zp.hx.length > 12) { zp.hx.shift(); zp.hy.shift(); }
    if (zp.pan) {
      const L = zLimits();
      Z.x = rubber(zp.sx + dx, L.minX, 0); Z.y = rubber(zp.sy + dy, L.minY, 0);
      zimg.style.transform = zTransform();
    } else if (!RMQ.matches) {
      zp.d = dy >= 0 ? dy : -((-dy) ** 0.72);
      dlg.style.transform = `translate3d(0, ${zp.d}px, 0)`;
      dlg.style.setProperty('--bd', String(Math.max(0, 1 - Math.max(0, zp.d) / (innerHeight * 0.6))));
    }
  });
  const zEnd = e => {
    if (!zp || e.pointerId !== zp.id) return;
    const g = zp; zp = null;
    if (!g.moved) {
      if (e.type === 'pointerup' && e.pointerType !== 'mouse') {
        if (lastTap && e.timeStamp - lastTap.t < 320 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) { lastTap = null; zToggle(e.clientX, e.clientY); }
        else lastTap = { t: e.timeStamp, x: e.clientX, y: e.clientY };
      }
      return;
    }
    if (g.pan) {
      let vx = velocity(g.hx), vy = velocity(g.hy), last = performance.now();
      if (RMQ.matches) { zClamp(); zPaint(false); return; }
      const glide = t => {
        const dt = Math.min(40, t - last); last = t;
        const L = zLimits(), out = Z.x > 0 || Z.x < L.minX || Z.y > 0 || Z.y < L.minY;
        const decay = (out ? 0.8 : 0.95) ** (dt / 16.7);
        vx *= decay; vy *= decay;
        Z.x += vx * dt; Z.y += vy * dt;
        zimg.style.transform = zTransform();
        if (Math.abs(vx) + Math.abs(vy) > 0.02) Z.raf = requestAnimationFrame(glide);
        else { const bx = Z.x, by = Z.y; zClamp(); if (bx !== Z.x || by !== Z.y) { zimg.style.transform = `translate3d(${bx}px, ${by}px, 0) scale(${Z.s})`; zPaint(true); } }
      };
      Z.raf = requestAnimationFrame(glide);
      return;
    }
    if (RMQ.matches) return;
    const v = velocity(g.hy);
    if (g.d > dlg.offsetHeight * 0.3 || v > 0.5) closeDialog(dlg, { to: `translate3d(0, ${Math.round(innerHeight * 0.7)}px, 0)`, fade: true, dur: 260, easing: 'cubic-bezier(0.25, 0.8, 0.4, 1)' });
    else springBack(dlg);
  };
  zimg.addEventListener('pointerup', zEnd);
  zimg.addEventListener('pointercancel', zEnd);

  // ---------- dashboard pages: slide in from the side you moved toward; swipe on touch screens ----------
  const dashPanel = $('#dash-panel');
  let paging = false;
  function slidePage(p, fromX = 0) {
    if (p === page || paging) return;
    const dir = p > page ? 1 : -1;
    if (RMQ.matches) { dashPanel.style.transform = ''; dashPanel.style.opacity = ''; showPage(p); return; }
    paging = true;
    // the tab indicator starts moving at once; the content follows
    tabs.forEach(t => t.setAttribute('aria-selected', String(Number(t.dataset.page) === p)));
    const w = dashPanel.offsetWidth || 600, shift = Math.round(Math.min(120, w * 0.3));
    const out = dashPanel.animate([{ transform: `translate3d(${fromX}px, 0, 0)`, opacity: dashPanel.style.opacity || 1 }, { transform: `translate3d(${-dir * shift}px, 0, 0)`, opacity: 0 }],
      { duration: fromX ? 120 : 110, easing: EXIT_EASE, fill: 'forwards' });
    out.onfinish = () => {
      dashPanel.style.transform = ''; dashPanel.style.opacity = '';
      showPage(p);
      out.cancel();
      dashPanel.animate([{ transform: `translate3d(${dir * shift}px, 0, 0)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: SPRING_EASE });
      paging = false;
    };
  }
  (() => {
    let s = null;
    dashPanel.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse' || RMQ.matches || paging) return;
      s = { id: e.pointerId, x0: e.clientX, y0: e.clientY, locked: false, dx: 0, hist: [[e.timeStamp, 0]] };
    });
    dashPanel.addEventListener('pointermove', e => {
      if (!s || e.pointerId !== s.id) return;
      const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
      if (!s.locked) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.4) { s.locked = true; try { dashPanel.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } }
        else { if (Math.abs(dy) > 10) s = null; return; }
      }
      const target = page + (dx < 0 ? 1 : -1);
      s.dx = DASH[target] ? dx : (dx < 0 ? -1 : 1) * Math.abs(dx) ** 0.72;
      s.hist.push([e.timeStamp, dx]);
      if (s.hist.length > 12) s.hist.shift();
      dashPanel.style.transform = `translate3d(${s.dx}px, 0, 0)`;
      dashPanel.style.opacity = String(1 - Math.min(0.5, Math.abs(s.dx) / (dashPanel.offsetWidth * 1.6)));
    });
    const end = e => {
      if (!s || e.pointerId !== s.id) return;
      const g = s; s = null;
      if (!g.locked) return;
      const v = velocity(g.hist), target = page + (g.dx < 0 ? 1 : -1);
      if (DASH[target] && (Math.abs(g.dx) > dashPanel.offsetWidth * 0.22 || Math.abs(v) > 0.5) && Math.sign(v || g.dx) === Math.sign(g.dx)) slidePage(target, g.dx);
      else {
        const from = dashPanel.style.transform, op = dashPanel.style.opacity;
        dashPanel.style.transform = ''; dashPanel.style.opacity = '';
        dashPanel.animate([{ transform: from, opacity: op || 1 }, { transform: 'none', opacity: 1 }], { duration: 460, easing: SPRING_EASE });
      }
    };
    dashPanel.addEventListener('pointerup', end);
    dashPanel.addEventListener('pointercancel', end);
  })();

  // ---------- horizontal scrollers: fade the edge that hides more ----------
  function edgeFade(el) {
    el.classList.add('edge-fade');
    const upd = () => {
      const max = el.scrollWidth - el.clientWidth;
      el.classList.toggle('fade-l', max > 2 && el.scrollLeft > 2);
      el.classList.toggle('fade-r', max > 2 && el.scrollLeft < max - 2);
    };
    el.addEventListener('scroll', upd, { passive: true });
    new ResizeObserver(upd).observe(el);
    new MutationObserver(upd).observe(el, { childList: true, subtree: true });
    upd();
  }
  document.querySelectorAll('.dock-inner, .chips, main .scroll').forEach(edgeFade);

  // ---------- range sliders: filled track ----------
  document.querySelectorAll('.slider input[type="range"]').forEach(el => { el.addEventListener('input', () => rangeFill(el)); rangeFill(el); });

  // ---------- cards and answers rise in once ----------
  // Everything at or above the bottom of the screen (plus 140px) is shown at once, so jumping to an
  // anchor or scrolling fast never lands on a blank card.
  (() => {
    if (RMQ.matches || !('IntersectionObserver' in window)) return;
    const pending = new Set();
    let ticking = false;
    const show = el => {
      if (!pending.delete(el)) return;
      io.unobserve(el);
      el.classList.add('in');
      const done = () => el.classList.remove('rv', 'in');
      el.addEventListener('transitionend', done, { once: true });
      setTimeout(done, 900);
    };
    const sweep = () => {
      pending.forEach(el => { if (el.getBoundingClientRect().top < innerHeight + 140) show(el); });
      if (!pending.size) { removeEventListener('scroll', onScroll); removeEventListener('hashchange', sweep); }
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; sweep(); }); } };
    const io = new IntersectionObserver(es => { if (es.some(en => en.isIntersecting)) sweep(); }, { rootMargin: '140px 0px' });
    document.querySelectorAll('main .card, main .answer').forEach(el => {
      if (el.getBoundingClientRect().top < innerHeight + 140) return;
      el.classList.add('rv');
      pending.add(el);
      io.observe(el);
    });
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('hashchange', sweep);
  })();

  const startPage = readURL();
  urlReady = true;
  drawV2(); drawV3(); drawMonthTable(); drawInspect(); drawAreaTable(); drawDemandTables(); drawPlan(); drawGap(); showPage(startPage); updateChips();
})();
