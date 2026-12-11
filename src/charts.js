// Fertility Transition data app - plain-SVG charts (no libraries): animated bubble chart, world map,
// regional trend lines, population-share area, replacement-crossing beeswarm and the tooltip mini charts.
(function () {
  'use strict';

  var FT = window.FT = window.FT || {};
  var NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    if (attrs) { Object.keys(attrs).forEach(function (k) { if (attrs[k] != null) { n.setAttribute(k, attrs[k]); } }); }
    if (parent) { parent.appendChild(n); }
    return n;
  }
  function txt(parent, x, y, s, cls, attrs) {
    var t = el('text', Object.assign({ x: x, y: y, 'class': cls || '' }, attrs || {}), parent);
    t.textContent = s;
    return t;
  }
  FT.svgEl = el;
  FT.svgText = txt;
  function clear(n) { while (n.firstChild) { n.removeChild(n.firstChild); } }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function uid(p) { FT._uid = (FT._uid || 0) + 1; return p + FT._uid; }

  // ---- color scales ----
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) {
    var x = hex(a), y = hex(b);
    return 'rgb(' + [0, 1, 2].map(function (i) { return Math.round(x[i] + (y[i] - x[i]) * t); }).join(',') + ')';
  }
  function ramp(stops, v) {
    if (v <= stops[0][0]) { return stops[0][1]; }
    for (var i = 1; i < stops.length; i++) {
      if (v <= stops[i][0]) { return mix(stops[i - 1][1], stops[i][1], (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])); }
    }
    return stops[stops.length - 1][1];
  }
  FT.TFR_STOPS = function () {
    return [[0.8, '#1e40af'], [1.4, '#3b82f6'], [2.1, FT.dark() ? '#d6dce5' : '#eef1f5'], [3, '#fdba74'], [4.5, '#f97316'], [6.5, '#be123c']];
  };
  FT.U5_STOPS = function () {  // log10 positions
    return [[Math.log10(2), '#0f766e'], [Math.log10(8), '#2dd4bf'], [Math.log10(25), FT.dark() ? '#fde68a' : '#facc15'],
      [Math.log10(60), '#f97316'], [Math.log10(150), '#b91c1c'], [Math.log10(320), '#5b0b16']];
  };
  FT.tfrColor = function (v) { return v == null ? null : ramp(FT.TFR_STOPS(), v); };
  FT.u5Color = function (v) { return v == null || v <= 0 ? null : ramp(FT.U5_STOPS(), Math.log10(v)); };
  FT.QUAD_COLORS = { hh: '#ff6b5e', lh: '#ffb347', hl: '#a78bfa', ll: '#2ec4b6', na: '#6b7483' };

  // ---- tooltip / spotlight mini chart: one series, reference line, current-year marker ----
  FT.mini = function (parent, o) {
    var w = o.w || 270, h = o.h || 64, l = 4, r = o.bare ? 6 : 30, t = 8, b = o.bare ? 4 : 14;
    var s = el('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h, 'class': 'mini' }, parent);
    var pts = o.series.filter(function (p) { return p.v != null; });
    if (!pts.length) { txt(s, w / 2, h / 2, 'Not reported', 'mini-empty', { 'text-anchor': 'middle' }); return s; }
    var vals = pts.map(function (p) { return p.v; }).concat(o.ref != null ? [o.ref] : []);
    var lo = o.min != null ? o.min : Math.min.apply(null, vals), hi = Math.max.apply(null, vals);
    if (o.log) { lo = Math.log(Math.max(lo, 0.5)); hi = Math.log(hi); }
    if (hi - lo < 1e-6) { hi = lo + 1; }
    var x0 = FT.first, x1 = FT.last;
    var X = function (y) { return l + (y - x0) / (x1 - x0) * (w - l - r); };
    var Y = function (v) { var u = o.log ? Math.log(Math.max(v, 0.5)) : v; return t + (1 - (u - lo) / (hi - lo)) * (h - t - b); };
    var id = uid('mg');
    var g = el('linearGradient', { id: id, x1: 0, y1: 0, x2: 0, y2: 1 }, el('defs', null, s));
    el('stop', { offset: '0%', 'stop-color': o.color, 'stop-opacity': 0.35 }, g);
    el('stop', { offset: '100%', 'stop-color': o.color, 'stop-opacity': 0 }, g);
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.year).toFixed(1) + ',' + Y(p.v).toFixed(1); }).join('');
    el('path', { d: d + 'L' + X(pts[pts.length - 1].year).toFixed(1) + ',' + (h - b) + 'L' + X(pts[0].year).toFixed(1) + ',' + (h - b) + 'Z',
      fill: 'url(#' + id + ')' }, s);
    if (o.ref != null) {
      el('line', { x1: l, x2: w - r, y1: Y(o.ref), y2: Y(o.ref), 'class': 'mini-ref' }, s);
      if (!o.bare) { txt(s, w - r + 3, Y(o.ref) + 3, o.refLabel || String(o.ref), 'mini-ref-label'); }
    }
    el('path', { d: d, fill: 'none', stroke: o.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
    if (!o.bare) {
      txt(s, l, h - 2, String(pts[0].year), 'mini-axis');
      txt(s, w - r, h - 2, String(pts[pts.length - 1].year), 'mini-axis', { 'text-anchor': 'end' });
    }
    var cur = o.series.filter(function (p) { return p.year === o.year && p.v != null; })[0];
    if (cur) {
      el('line', { x1: X(cur.year), x2: X(cur.year), y1: t - 4, y2: h - b, 'class': 'mini-cursor' }, s);
      el('circle', { cx: X(cur.year), cy: Y(cur.v), r: 3.6, fill: o.color, 'class': 'mini-dot' }, s);
    }
    return s;
  };

  // ---- generic width-aware chart base ----
  function width(node, fallback) { return Math.max(280, node.clientWidth || fallback || 800); }

  // =========================================================================================
  // Bubble chart: mortality (x) vs fertility (y), bubble = population, color = region
  // =========================================================================================
  function Bubble(node, h) { this.node = node; this.h = h; this.metric = FT.MORTALITY.u5; this.year = FT.last; this.sel = []; this.focus = null; this.hover = null; }
  Bubble.prototype.render = function () {
    var self = this, W = width(this.node, 900), H = this.h, m = { l: 46, r: 16, t: 14, b: 42 };
    this.W = W; this.m = m;
    clear(this.node);
    var s = this.svg = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'class': 'bubble' }, this.node);
    this.scales();
    this.layers = {};
    ['quad', 'grid', 'water', 'fit', 'trails', 'bubbles', 'hover', 'labels'].forEach(function (k) { self.layers[k] = el('g', { 'class': 'l-' + k }, s); });
    this.ring = el('circle', { 'class': 'b-ring', r: 0 }, this.layers.hover);
    this.drawFrame();
    var order = FT.codes.slice().sort(function (a, b) {
      var pa = (FT.lastWith(FT.countries[a], 'pop') || {}).pop || 0, pb = (FT.lastWith(FT.countries[b], 'pop') || {}).pop || 0;
      return pb - pa;
    });
    this.dots = {};
    order.forEach(function (code) {
      var c = el('circle', { 'class': 'b', r: 0, 'data-code': code }, self.layers.bubbles);
      c.style.fill = FT.regionColor(FT.countries[code].region);
      c.addEventListener('mouseenter', function (e) { self.hover = code; self.paintState(); if (self.onHover) { self.onHover(code, e); } });
      c.addEventListener('mousemove', function (e) { if (self.onMove) { self.onMove(e); } });
      c.addEventListener('mouseleave', function () { self.hover = null; self.paintState(); if (self.onLeave) { self.onLeave(); } });
      c.addEventListener('click', function () { if (self.onClick) { self.onClick(code); } });
      self.dots[code] = c;
    });
    this.big = order.slice(0, 6);
    this.update(false);
  };
  Bubble.prototype.scales = function () {
    var m = this.m, W = this.W, H = this.h, mt = this.metric, d0 = mt.domain[0], d1 = mt.domain[1];
    var f = mt.log ? Math.log : function (v) { return v; };
    this.x = function (v) {
      var u = (f(clamp(v, d0, d1)) - f(d0)) / (f(d1) - f(d0));
      if (mt.reverse) { u = 1 - u; }
      return m.l + u * (W - m.l - m.r);
    };
    this.y = function (v) { return m.t + (1 - clamp(v, 0, 8.6) / 8.6) * (H - m.t - m.b); };
    var R = Math.min(48, W / 20);
    this.rad = function (p) { return p ? Math.max(2.6, Math.sqrt(p / 1.45e9) * R) : 0; };
  };
  Bubble.prototype.drawFrame = function () {
    var L = this.layers, m = this.m, W = this.W, H = this.h, mt = this.metric, x = this.x, y = this.y;
    clear(L.quad); clear(L.grid); clear(L.water);
    var tx = x(mt.threshold), ty = y(FT.REPLACEMENT);
    var lowLeft = mt.reverse ? [m.l, tx] : [m.l, tx];
    el('rect', { x: lowLeft[0], y: ty, width: lowLeft[1] - lowLeft[0], height: H - m.b - ty, 'class': 'q-good' }, L.quad);
    el('rect', { x: tx, y: m.t, width: W - m.r - tx, height: ty - m.t, 'class': 'q-warm' }, L.quad);
    txt(L.quad, m.l + 8, H - m.b - 10, 'Low mortality · below replacement', 'q-label');
    txt(L.quad, W - m.r - 8, m.t + 16, 'High mortality · high fertility', 'q-label', { 'text-anchor': 'end' });
    [0, 1, 2, 3, 4, 5, 6, 7, 8].forEach(function (v) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), 'class': 'grid' }, L.grid);
      txt(L.grid, m.l - 8, y(v) + 4, String(v), 'tick', { 'text-anchor': 'end' });
    });
    mt.ticks.forEach(function (v) {
      el('line', { x1: x(v), x2: x(v), y1: m.t, y2: H - m.b, 'class': 'grid' }, L.grid);
      txt(L.grid, x(v), H - m.b + 16, String(v), 'tick', { 'text-anchor': 'middle' });
    });
    txt(L.grid, (m.l + W - m.r) / 2, H - 6, mt.axis, 'axis-title', { 'text-anchor': 'middle' });
    txt(L.grid, 14, (m.t + H - m.b) / 2, 'Births per woman', 'axis-title', { transform: 'rotate(-90 14 ' + ((m.t + H - m.b) / 2) + ')', 'text-anchor': 'middle' });
    el('line', { x1: m.l, x2: W - m.r, y1: ty, y2: ty, 'class': 'ref-line' }, L.grid);
    txt(L.grid, W - m.r - 6, ty - 6, 'Replacement level 2.1', 'ref-label', { 'text-anchor': 'end' });
    el('line', { x1: tx, x2: tx, y1: m.t, y2: H - m.b, 'class': 'ref-line v' }, L.grid);
    txt(L.grid, tx + 6, H - m.b - 8, mt.thresholdLabel, 'ref-label');
    this.water = txt(L.water, (m.l + W - m.r) / 2, (m.t + H - m.b) / 2 + H * 0.13, String(this.year), 'watermark',
      { 'text-anchor': 'middle', 'font-size': Math.round(H * 0.36) });
  };
  Bubble.prototype.setMetric = function (key) {
    this.metric = FT.MORTALITY[key];
    this.scales();
    this.drawFrame();
    this.update(false);
  };
  Bubble.prototype.setYear = function (y, playing) { this.year = y; this.update(playing); };
  Bubble.prototype.setSelection = function (codes) { this.sel = codes.slice(); this.update(false); };
  Bubble.prototype.setFocus = function (region) { this.focus = region; this.paintState(); };
  Bubble.prototype.paintState = function () {
    var self = this;
    Object.keys(this.dots).forEach(function (code) {
      var c = self.dots[code], reg = FT.countries[code].region;
      c.classList.toggle('dim', !!self.focus && reg !== self.focus);
      c.classList.toggle('sel', self.sel.indexOf(code) >= 0);
      c.classList.toggle('hov', self.hover === code);
    });
    // hover ring in a non-interactive layer above the bubbles (re-ordering bubbles would eat the click)
    var hc = this.hover && this.dots[this.hover];
    this.ring.style.display = hc && !hc.classList.contains('gone') ? '' : 'none';
    if (hc) { this.ring.style.transform = hc.style.transform; this.ring.style.r = hc.style.r; }
  };
  Bubble.prototype.update = function (playing) {
    var self = this, k = this.metric.key, y = this.year;
    this.svg.style.setProperty('--t', playing ? (FT.playMs || 600) / 1000 + 's' : '0.75s');
    this.svg.classList.toggle('playing', !!playing);
    if (this.water) { this.water.textContent = String(y); }
    Object.keys(this.dots).forEach(function (code) {
      var r = FT.at(code, y), c = self.dots[code];
      if (r && r[k] != null && r.tfr != null) {
        c.style.transform = 'translate(' + self.x(r[k]).toFixed(1) + 'px,' + self.y(r.tfr).toFixed(1) + 'px)';
        c.style.r = self.rad(r.pop) + 'px';
        c.style.opacity = '';
        c.classList.remove('gone');
      } else {
        c.classList.add('gone');
      }
    });
    this.paintState();
    this.drawFit();
    this.drawTrails();
    this.drawLabels();
  };
  Bubble.prototype.drawFit = function () {
    var L = this.layers.fit, f = FT.world[this.year].fits[this.metric.key], mt = this.metric, self = this;
    clear(L);
    if (!f) { return; }
    var pts = [], n = 40;
    for (var i = 0; i <= n; i++) {
      var v = mt.log ? Math.exp(Math.log(mt.domain[0]) + (Math.log(mt.domain[1]) - Math.log(mt.domain[0])) * i / n)
        : mt.domain[0] + (mt.domain[1] - mt.domain[0]) * i / n;
      var p = f.predict(v);
      if (p >= 0.3 && p <= 8.4) { pts.push([self.x(v), self.y(p)]); }
    }
    if (pts.length < 2) { return; }
    el('path', { d: 'M' + pts.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join('L'), 'class': 'fit' }, L);
    el('line', { x1: this.m.l + 10, x2: this.m.l + 34, y1: this.m.t + 12, y2: this.m.t + 12, 'class': 'fit' }, L);
    txt(L, this.m.l + 40, this.m.t + 16, 'Trend line · correlation r = ' + Math.abs(f.r).toFixed(2) + ' across ' + f.n + ' countries', 'fit-label');
  };
  Bubble.prototype.drawTrails = function () {
    var L = this.layers.trails, self = this, k = this.metric.key;
    clear(L);
    this.sel.forEach(function (code) {
      var c = FT.countries[code];
      if (!c) { return; }
      var pts = FT.years.filter(function (yy) { return yy <= self.year; }).map(function (yy) {
        var r = c.s[yy];
        return r && r[k] != null && r.tfr != null ? { y: yy, x: self.x(r[k]), yy: self.y(r.tfr) } : null;
      }).filter(Boolean);
      if (pts.length < 2) { return; }
      var col = FT.regionColor(c.region);
      el('path', { d: 'M' + pts.map(function (p) { return p.x.toFixed(1) + ',' + p.yy.toFixed(1); }).join('L'), 'class': 'trail', stroke: col }, L);
      pts.forEach(function (p) { if (p.y % 10 === 0) { el('circle', { cx: p.x, cy: p.yy, r: 2.6, 'class': 'trail-dot', fill: col }, L); } });
      txt(L, pts[0].x + 5, pts[0].yy - 5, String(pts[0].y), 'trail-year');
    });
  };
  Bubble.prototype.drawLabels = function () {
    var L = this.layers.labels, self = this, k = this.metric.key, seen = {};
    clear(L);
    var codes = this.sel.concat(this.big).filter(function (c) { if (seen[c]) { return false; } seen[c] = 1; return true; });
    codes.forEach(function (code) {
      var r = FT.at(code, self.year);
      if (!r || r[k] == null || r.tfr == null) { return; }
      var rad = self.rad(r.pop), x = self.x(r[k]), y = self.y(r.tfr);
      var t = txt(L, 0, 0, shortName(FT.countries[code].name), 'b-label' + (self.sel.indexOf(code) >= 0 ? ' sel' : ''));
      t.style.transform = 'translate(' + (x + rad + 4).toFixed(1) + 'px,' + (y + 4).toFixed(1) + 'px)';
    });
  };
  function shortName(n) {
    return n.replace(', Rep.', '').replace(', Islamic Rep.', '').replace(', Arab Rep.', '').replace('Russian Federation', 'Russia')
      .replace(', Dem. Rep.', ' (DRC)').replace(', Fed. Rep.', '').replace(' SAR, China', '').replace('United States', 'USA');
  }
  FT.shortName = shortName;
  FT.Bubble = Bubble;

  // =========================================================================================
  // World map: choropleth of fertility or child mortality for the selected year
  // =========================================================================================
  function WorldMap(node) { this.node = node; this.metric = 'tfr'; this.year = FT.last; this.sel = []; this.focus = null; }
  WorldMap.prototype.render = function () {
    var self = this, G = window.FT_WORLD;
    clear(this.node);
    var s = this.svg = el('svg', { viewBox: '0 0 ' + G.w + ' ' + G.h, 'class': 'map', preserveAspectRatio: 'xMidYMid meet' }, this.node);
    el('path', { d: G.outline, 'class': 'sphere' }, s);
    el('path', { d: G.graticule, 'class': 'graticule' }, s);
    var land = this.land = el('g', null, s), dotsG = el('g', null, s);
    this.selG = el('g', { 'class': 'map-sel' }, s);
    this.hovG = el('g', { 'class': 'map-hov' }, s);
    this.shapes = {};
    Object.keys(G.shapes).forEach(function (code) {
      if (!FT.countries[code]) { return; }
      var p = el('path', { d: G.shapes[code], 'class': 'cty', 'data-code': code }, land);
      self.bind(p, code);
      self.shapes[code] = [p];
    });
    Object.keys(G.dots).forEach(function (code) {
      if (!FT.countries[code]) { return; }
      var c = el('circle', { cx: G.dots[code][0], cy: G.dots[code][1], r: 2.6, 'class': 'cty dot', 'data-code': code }, dotsG);
      self.bind(c, code);
      (self.shapes[code] = self.shapes[code] || []).push(c);
    });
    this.update();
  };
  WorldMap.prototype.bind = function (n, code) {
    var self = this;
    n.addEventListener('mouseenter', function (e) { self.outline(self.hovG, [code]); if (self.onHover) { self.onHover(code, e); } });
    n.addEventListener('mousemove', function (e) { if (self.onMove) { self.onMove(e); } });
    n.addEventListener('mouseleave', function () { clear(self.hovG); if (self.onLeave) { self.onLeave(); } });
    n.addEventListener('click', function () { if (self.onClick) { self.onClick(code); } });
  };
  // outlines live in their own non-interactive layers so the country paths never move (moving them eats clicks)
  WorldMap.prototype.outline = function (g, codes) {
    var self = this;
    clear(g);
    codes.forEach(function (code) {
      (self.shapes[code] || []).forEach(function (n) {
        var c = n.cloneNode(false);
        c.removeAttribute('class');
        c.removeAttribute('style');
        g.appendChild(c);
      });
    });
  };
  WorldMap.prototype.raiseSelected = function () { this.outline(this.selG, this.sel); };
  WorldMap.prototype.setYear = function (y) { this.year = y; this.update(); };
  WorldMap.prototype.setMetric = function (m) { this.metric = m; this.update(); };
  WorldMap.prototype.setSelection = function (codes) { this.sel = codes.slice(); this.update(); };
  WorldMap.prototype.setFocus = function (region) { this.focus = region; this.update(); };
  WorldMap.prototype.update = function () {
    var self = this, color = this.metric === 'tfr' ? FT.tfrColor : FT.u5Color;
    Object.keys(this.shapes).forEach(function (code) {
      var r = FT.at(code, self.year), v = r ? r[self.metric] : null, col = color(v);
      self.shapes[code].forEach(function (n) {
        n.style.fill = col || '';
        n.classList.toggle('nodata', !col);
        n.classList.toggle('dim', !!self.focus && FT.countries[code].region !== self.focus);
        n.classList.toggle('sel', self.sel.indexOf(code) >= 0);
      });
    });
    this.raiseSelected();
  };
  FT.WorldMap = WorldMap;

  // map legend (HTML gradient bar + tick labels)
  FT.mapLegend = function (node, metric) {
    clear(node);
    var stops = metric === 'tfr' ? FT.TFR_STOPS() : FT.U5_STOPS();
    var lo = stops[0][0], hi = stops[stops.length - 1][0];
    var pos = function (v) { return ((v - lo) / (hi - lo) * 100).toFixed(1) + '%'; };
    var title = document.createElement('div');
    title.className = 'legend-title';
    title.textContent = metric === 'tfr' ? 'Births per woman' : 'Under-5 deaths per 1,000 births (log)';
    node.appendChild(title);
    var bar = document.createElement('div');
    bar.className = 'legend-bar';
    bar.style.background = 'linear-gradient(90deg,' + stops.map(function (s) { return s[1] + ' ' + pos(s[0]); }).join(',') + ')';
    node.appendChild(bar);
    var ticks = document.createElement('div');
    ticks.className = 'legend-ticks';
    var marks = metric === 'tfr' ? [[1, '1'], [2.1, '2.1 replacement'], [3, '3'], [4.5, '4.5'], [6.5, '6.5+']]
      : [[2, '2'], [8, '8'], [25, '25 SDG target'], [60, '60'], [150, '150'], [320, '320']];
    marks.forEach(function (mk) {
      var s = document.createElement('span');
      s.style.left = pos(metric === 'tfr' ? mk[0] : Math.log10(mk[0]));
      s.textContent = mk[1];
      if (/replacement|SDG/.test(mk[1])) { s.className = 'key'; }
      ticks.appendChild(s);
    });
    node.appendChild(ticks);
    var nd = document.createElement('div');
    nd.className = 'legend-nd';
    var sw = document.createElement('i');
    nd.appendChild(sw);
    nd.appendChild(document.createTextNode('Not reported'));
    node.appendChild(nd);
  };

  // =========================================================================================
  // Region lines: population-weighted fertility by region, with the world line on top
  // =========================================================================================
  function RegionLines(node, h) { this.node = node; this.h = h; this.year = FT.last; this.focus = null; }
  RegionLines.prototype.render = function () {
    var self = this, W = width(this.node, 700), H = this.h, m = { l: 34, r: 196, t: 12, b: 26 };
    clear(this.node);
    var s = this.svg = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'class': 'lines' }, this.node);
    var X = this.X = function (y) { return m.l + (y - FT.first) / (FT.last - FT.first) * (W - m.l - m.r); };
    var Y = function (v) { return m.t + (1 - v / 7.4) * (H - m.t - m.b); };
    [0, 1, 2, 3, 4, 5, 6, 7].forEach(function (v) {
      el('line', { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), 'class': 'grid' }, s);
      txt(s, m.l - 8, Y(v) + 4, String(v), 'tick', { 'text-anchor': 'end' });
    });
    for (var yy = 1960; yy <= FT.last; yy += 10) { txt(s, X(yy), H - 8, String(yy), 'tick', { 'text-anchor': 'middle' }); }
    el('line', { x1: m.l, x2: W - m.r, y1: Y(FT.REPLACEMENT), y2: Y(FT.REPLACEMENT), 'class': 'ref-line' }, s);
    txt(s, m.l + 6, Y(FT.REPLACEMENT) + 14, 'Replacement 2.1', 'ref-label');
    this.paths = {};
    var ends = [];
    FT.REGIONS.forEach(function (g) {
      var pts = FT.years.map(function (y) { var v = FT.region[g.name][y].tfr; return v == null ? null : [X(y), Y(v)]; }).filter(Boolean);
      var p = el('path', { d: 'M' + pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join('L'), 'class': 'rline' }, s);
      p.style.stroke = FT.regionColor(g.name);
      self.paths[g.name] = p;
      ends.push({ name: g.name, label: g.short, y: pts[pts.length - 1][1], v: FT.region[g.name][FT.last].tfr, color: FT.regionColor(g.name) });
    });
    var wpts = FT.years.map(function (y) { return [X(y), Y(FT.world[y].tfr)]; });
    el('path', { d: 'M' + wpts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join('L'), 'class': 'wline' }, s);
    ends.push({ name: 'World', label: 'World', y: wpts[wpts.length - 1][1], v: FT.world[FT.last].tfr, world: true });
    ends.sort(function (a, b) { return a.y - b.y; });
    for (var i = 1; i < ends.length; i++) { if (ends[i].y - ends[i - 1].y < 13) { ends[i].y = ends[i - 1].y + 13; } }
    this.endLabels = {};
    ends.forEach(function (e) {
      var t = txt(s, W - m.r + 8, e.y + 4, e.label + ' ' + FT.fmtTfr(e.v), 'end-label' + (e.world ? ' world' : ''));
      if (!e.world) { t.style.fill = e.color; }
      self.endLabels[e.name] = t;
    });
    this.cursor = el('line', { y1: m.t, y2: H - m.b, 'class': 'cursor' }, s);
    this.cursorDots = el('g', null, s);
    this.Y = Y;
    var hover = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, 'class': 'hit' }, s);
    hover.addEventListener('mousemove', function (e) {
      var bx = s.getBoundingClientRect(), yr = Math.round(FT.first + (e.clientX - bx.left - m.l) / (W - m.l - m.r) * (FT.last - FT.first));
      yr = clamp(yr, FT.first, FT.last);
      self.showCursor(yr);
      if (self.onTip) { self.onTip(yr, e); }
    });
    hover.addEventListener('mouseleave', function () { self.showCursor(self.year); if (self.onLeave) { self.onLeave(); } });
    hover.addEventListener('click', function (e) {
      var bx = s.getBoundingClientRect(), yr = Math.round(FT.first + (e.clientX - bx.left - m.l) / (W - m.l - m.r) * (FT.last - FT.first));
      if (self.onPickYear) { self.onPickYear(clamp(yr, FT.first, FT.last)); }
    });
    this.setFocus(this.focus);
    this.showCursor(this.year);
  };
  RegionLines.prototype.showCursor = function (y) {
    var self = this, x = this.X(y);
    this.cursor.setAttribute('x1', x); this.cursor.setAttribute('x2', x);
    clear(this.cursorDots);
    FT.REGIONS.forEach(function (g) {
      var v = FT.region[g.name][y].tfr;
      if (v != null && (!self.focus || self.focus === g.name)) { el('circle', { cx: x, cy: self.Y(v), r: 3.5, fill: FT.regionColor(g.name), 'class': 'cdot' }, self.cursorDots); }
    });
    el('circle', { cx: x, cy: this.Y(FT.world[y].tfr), r: 4.5, 'class': 'cdot world' }, this.cursorDots);
  };
  RegionLines.prototype.setYear = function (y) { this.year = y; if (this.cursor) { this.showCursor(y); } };
  RegionLines.prototype.setFocus = function (region) {
    var self = this;
    this.focus = region;
    if (!this.paths) { return; }
    Object.keys(this.paths).forEach(function (n) {
      self.paths[n].classList.toggle('dim', !!region && n !== region);
      self.endLabels[n].classList.toggle('dim', !!region && n !== region);
    });
    this.showCursor(this.year);
  };
  FT.RegionLines = RegionLines;

  // =========================================================================================
  // Quadrant area: share of world population in each mortality x fertility quadrant
  // =========================================================================================
  var QORDER = ['ll', 'hl', 'lh', 'hh', 'na'];
  function QuadArea(node, h) { this.node = node; this.h = h; this.year = FT.last; }
  QuadArea.prototype.render = function () {
    var self = this, W = width(this.node, 500), H = this.h, m = { l: 36, r: 12, t: 12, b: 26 };
    clear(this.node);
    var s = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'class': 'area' }, this.node);
    var X = this.X = function (y) { return m.l + (y - FT.first) / (FT.last - FT.first) * (W - m.l - m.r); };
    var Y = function (v) { return m.t + (1 - v) * (H - m.t - m.b); };
    var base = FT.years.map(function () { return 0; });
    var share = function (y, k) { var w = FT.world[y]; var tot = QORDER.reduce(function (a, q) { return a + w.quad[q].pop; }, 0); return tot ? w.quad[k].pop / tot : 0; };
    QORDER.forEach(function (k) {
      var top = FT.years.map(function (y, i) { return base[i] + share(y, k); });
      var d = 'M' + FT.years.map(function (y, i) { return X(y).toFixed(1) + ',' + Y(top[i]).toFixed(1); }).join('L') +
        'L' + FT.years.slice().reverse().map(function (y, j) { var i = FT.years.length - 1 - j; return X(y).toFixed(1) + ',' + Y(base[i]).toFixed(1); }).join('L') + 'Z';
      var p = el('path', { d: d, 'class': 'band' + (k === 'na' ? ' na' : '') }, s);
      p.style.fill = FT.QUAD_COLORS[k];
      var li = FT.years.length - 1, mid = (base[li] + top[li]) / 2;
      if (top[li] - base[li] > 0.06) {
        txt(s, X(FT.last) - 6, Y(mid) + 4, FT.fmtPct(top[li] - base[li]), 'band-label', { 'text-anchor': 'end' });
      }
      base = top;
    });
    [0, 0.25, 0.5, 0.75, 1].forEach(function (v) { txt(s, m.l - 6, Y(v) + 4, (v * 100) + '%', 'tick', { 'text-anchor': 'end' }); });
    for (var yy = 1960; yy <= FT.last; yy += 20) { txt(s, X(yy), H - 8, String(yy), 'tick', { 'text-anchor': 'middle' }); }
    this.cursor = el('line', { y1: m.t, y2: H - m.b, 'class': 'cursor' }, s);
    var hit = el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, 'class': 'hit' }, s);
    hit.addEventListener('mousemove', function (e) {
      var bx = s.getBoundingClientRect(), yr = clamp(Math.round(FT.first + (e.clientX - bx.left - m.l) / (W - m.l - m.r) * (FT.last - FT.first)), FT.first, FT.last);
      self.move(yr);
      if (self.onTip) { self.onTip(yr, e); }
    });
    hit.addEventListener('mouseleave', function () { self.move(self.year); if (self.onLeave) { self.onLeave(); } });
    this.move(this.year);
  };
  QuadArea.prototype.move = function (y) { var x = this.X(y); this.cursor.setAttribute('x1', x); this.cursor.setAttribute('x2', x); };
  QuadArea.prototype.setYear = function (y) { this.year = y; if (this.cursor) { this.move(y); } };
  FT.QORDER = QORDER;
  FT.QuadArea = QuadArea;

  // =========================================================================================
  // Crossing beeswarm: the year each country first fell below replacement
  // =========================================================================================
  function Crossing(node, h) { this.node = node; this.h = h; this.year = FT.last; this.sel = []; this.focus = null; }
  Crossing.prototype.render = function () {
    var self = this, W = width(this.node, 1200), H = this.h, m = { l: 24, r: 20, t: 26, b: 30 };
    clear(this.node);
    var s = this.svg = el('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, 'class': 'swarm' }, this.node);
    var split = W * 0.74, zone2 = split + 40, cy = (m.t + H - m.b) / 2;
    var X = this.X = function (y) { return m.l + 64 + (y - FT.first) / (FT.last - FT.first) * (split - m.l - 64); };
    var X2 = function (t) { return zone2 + (clamp(t, 2.1, 6.4) - 2.1) / (6.4 - 2.1) * (W - m.r - zone2 - 10) + 5; };
    el('rect', { x: split + 16, y: m.t - 18, width: W - m.r - split - 16, height: H - m.t - m.b + 30, rx: 10, 'class': 'zone2' }, s);
    txt(s, split + 30, m.t - 2, 'Still above replacement in ' + FT.last, 'zone-title');
    txt(s, zone2 + 5, H - 8, '2.1', 'tick', { 'text-anchor': 'middle' });
    txt(s, (zone2 + W - m.r) / 2, H - 8, 'births per woman →', 'tick', { 'text-anchor': 'middle' });
    txt(s, W - m.r - 8, H - 8, '6+', 'tick', { 'text-anchor': 'end' });
    for (var yy = 1960; yy <= FT.last; yy += 10) {
      el('line', { x1: X(yy), x2: X(yy), y1: m.t, y2: H - m.b, 'class': 'grid' }, s);
      txt(s, X(yy), H - 8, String(yy), 'tick', { 'text-anchor': 'middle' });
    }
    txt(s, m.l + 14, H - 8, 'by ' + FT.first, 'tick', { 'text-anchor': 'middle' });
    this.shade = el('rect', { y: m.t - 4, height: H - m.t - m.b + 8, 'class': 'future' }, s);
    this.cursor = el('line', { y1: m.t - 8, y2: H - m.b + 4, 'class': 'cursor strong' }, s);
    this.cursorLabel = txt(s, 0, m.t - 10, '', 'cursor-label', { 'text-anchor': 'end' });
    var R = Math.min(44, W / 30);
    var items = FT.codes.map(function (code) {
      var c = FT.countries[code], last = FT.lastWith(c, 'pop'), tl = c.tfrTo;
      if (!last || !tl) { return null; }
      var x = c.crossed != null ? (c.crossedBefore ? m.l + 14 : X(c.crossed)) : X2(tl.tfr);
      return { code: code, x0: x, r: Math.max(2.4, Math.sqrt(last.pop / 1.45e9) * R), pop: last.pop };
    }).filter(Boolean).sort(function (a, b) { return b.r - a.r; });
    var placed = [];
    items.forEach(function (it) {
      var best = null;
      for (var off = 0; off < H; off += 1) {
        for (var sgn = -1; sgn <= 1; sgn += 2) {
          var yv = cy + sgn * off, ok = true;
          for (var j = 0; j < placed.length; j++) {
            var p = placed[j], dx = p.x0 - it.x0, dy = p.y - yv, rr = p.r + it.r + 0.8;
            if (dx * dx + dy * dy < rr * rr) { ok = false; break; }
          }
          if (ok) { best = yv; break; }
        }
        if (best != null) { break; }
      }
      it.y = best == null ? cy : best;
      placed.push(it);
    });
    this.items = items;
    this.dots = {};
    var g = el('g', null, s), lg = this.labelG = el('g', null, s);
    items.forEach(function (it) {
      var c = el('circle', { cx: it.x0.toFixed(1), cy: it.y.toFixed(1), r: it.r.toFixed(1), 'class': 'sw' }, g);
      var col = FT.regionColor(FT.countries[it.code].region);
      c.style.fill = col;
      c.style.stroke = col;
      c.addEventListener('mouseenter', function (e) { c.classList.add('hov'); if (self.onHover) { self.onHover(it.code, e); } });
      c.addEventListener('mousemove', function (e) { if (self.onMove) { self.onMove(e); } });
      c.addEventListener('mouseleave', function () { c.classList.remove('hov'); if (self.onLeave) { self.onLeave(); } });
      c.addEventListener('click', function () { if (self.onClick) { self.onClick(it.code); } });
      self.dots[it.code] = c;
    });
    this.m = m; this.W = W; this.split = split;
    this.labels();
    this.update();
  };
  Crossing.prototype.labels = function () {
    var self = this, lg = this.labelG, seen = {};
    clear(lg);
    var big = this.items.slice(0, 14).map(function (i) { return i.code; });
    var boxes = [], H = this.h, m = this.m;
    function free(x0, x1, y0, y1) {
      if (y0 < m.t - 6 || y1 > H - m.b + 2) { return false; }
      return boxes.every(function (b) { return x1 < b[0] || x0 > b[1] || y1 < b[2] || y0 > b[3]; });
    }
    this.items.forEach(function (it) { boxes.push([it.x0 - it.r, it.x0 + it.r, it.y - it.r, it.y + it.r]); });
    this.sel.concat(big).forEach(function (code) {
      if (seen[code]) { return; }
      seen[code] = 1;
      var it = self.items.filter(function (i) { return i.code === code; })[0];
      if (!it) { return; }
      var c = FT.countries[code], isSel = self.sel.indexOf(code) >= 0;
      var lab = FT.shortName(c.name) + (c.crossed != null ? (c.crossedBefore ? '' : ' ' + c.crossed) : ' ' + FT.fmtTfr(c.tfrTo.tfr));
      var w = lab.length * 6.1 + 4, x0 = it.x0 - w / 2, x1 = it.x0 + w / 2;
      var cands = [it.y - it.r - 4, it.y + it.r + 13, it.y - it.r - 18, it.y + it.r + 27];
      var ty = null;
      for (var i = 0; i < cands.length; i++) { if (free(x0, x1, cands[i] - 10, cands[i] + 2)) { ty = cands[i]; break; } }
      if (ty == null) { if (!isSel) { return; } ty = cands[0]; }
      boxes.push([x0, x1, ty - 10, ty + 2]);
      txt(lg, it.x0, ty, lab, 'sw-label' + (isSel ? ' sel' : ''), { 'text-anchor': 'middle' });
    });
  };
  Crossing.prototype.setYear = function (y) { this.year = y; this.update(); };
  Crossing.prototype.setSelection = function (codes) { this.sel = codes.slice(); if (this.items) { this.labels(); this.update(); } };
  Crossing.prototype.setFocus = function (region) { this.focus = region; this.update(); };
  Crossing.prototype.update = function () {
    var self = this, y = this.year, x = this.X(y), n = 0;
    if (!this.dots) { return; }
    this.shade.setAttribute('x', x);
    this.shade.setAttribute('width', Math.max(0, this.split - x + 6));
    this.cursor.setAttribute('x1', x); this.cursor.setAttribute('x2', x);
    Object.keys(this.dots).forEach(function (code) {
      var c = FT.countries[code], dot = self.dots[code];
      var done = c.crossed != null && c.crossed <= y;
      if (done) { n += 1; }
      dot.classList.toggle('pending', c.crossed != null && !done);
      dot.classList.toggle('dim', !!self.focus && c.region !== self.focus);
      dot.classList.toggle('sel', self.sel.indexOf(code) >= 0);
    });
    var left = x - 8 > 330;
    this.cursorLabel.setAttribute('x', left ? x - 8 : x + 8);
    this.cursorLabel.setAttribute('text-anchor', left ? 'end' : 'start');
    var msg = n + ' countries had dipped below replacement by ' + y;
    this.cursorLabel.textContent = left ? msg + ' →' : '← ' + msg;
  };
  FT.Crossing = Crossing;
})();
