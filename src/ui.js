// Fertility Transition data app - UI: branded shell, timeline (play / scrub), guided story, KPI tiles,
// linked charts, country spotlight and the viz-in-tooltip. DOM APIs only (no innerHTML with live data).
(function () {
  'use strict';

  var FT = window.FT;
  var S = { year: null, playing: false, timer: null, speed: 1, metric: 'u5', mapMetric: 'tfr', sel: [], spot: null, focus: null, chapter: null };
  var V = {};  // charts + DOM handles
  var root = document.getElementById('app');

  function h(tag, cls, text, parent) {
    var n = document.createElement(tag);
    if (cls) { n.className = cls; }
    if (text != null) { n.textContent = text; }
    if (parent) { parent.appendChild(n); }
    return n;
  }
  function clear(n) { while (n.firstChild) { n.removeChild(n.firstChild); } }
  function swatch(color, parent, cls) { var i = h('i', cls || 'sw-dot', null, parent); i.style.background = color; return i; }

  // ---------------------------------------------------------------- tooltip (viz in tooltip)
  var tip = h('div', 'vtip', null, document.body);
  tip.setAttribute('role', 'tooltip');
  function placeTip(e) {
    if (!e) { return; }
    var pad = 16, w = tip.offsetWidth, ht = tip.offsetHeight;
    var x = e.clientX + pad, y = e.clientY + pad;
    if (x + w > window.innerWidth - 8) { x = e.clientX - w - pad; }
    if (y + ht > window.innerHeight - 8) { y = Math.max(8, window.innerHeight - ht - 8); }
    tip.style.left = Math.max(8, x) + 'px';
    tip.style.top = y + 'px';
  }
  function hideTip() { tip.classList.remove('on'); }
  function countryTip(code, e) {
    var c = FT.countries[code], r = FT.at(code, S.year) || {};
    clear(tip);
    var head = h('div', 'vt-head', null, tip);
    swatch(FT.regionColor(c.region), head);
    h('div', 'vt-name', c.name, head);
    h('div', 'vt-sub', c.region + ' · ' + c.income, tip);
    var stats = h('div', 'vt-stats', null, tip);
    [['Births per woman', FT.fmtTfr(r.tfr)], ['Child deaths / 1,000', FT.fmtRate(r.u5)], ['Population', FT.fmtPop(r.pop)]].forEach(function (p) {
      var cell = h('div', 'vt-stat', null, stats);
      h('b', null, p[1], cell);
      h('span', null, p[0] + ' · ' + S.year, cell);
    });
    h('div', 'vt-chart-title', 'Fertility, births per woman', tip);
    FT.mini(tip, { series: FT.series(code, 'tfr'), ref: FT.REPLACEMENT, refLabel: '2.1', year: S.year, color: FT.regionColor(c.region), min: 0 });
    h('div', 'vt-chart-title', 'Child mortality, under-5 deaths per 1,000 births (log)', tip);
    FT.mini(tip, { series: FT.series(code, 'u5'), ref: FT.SDG_U5, refLabel: 'SDG', year: S.year, color: FT.dark() ? '#e9edf3' : '#334155', log: true });
    var foot = h('div', 'vt-foot', null, tip);
    h('span', null, crossingText(c), foot);
    h('em', null, S.sel.indexOf(code) >= 0 ? 'Click to unpin' : 'Click to pin and spotlight', foot);
    tip.classList.add('on');
    placeTip(e);
  }
  function tableTip(title, rows, e, note) {
    clear(tip);
    h('div', 'vt-name', title, h('div', 'vt-head', null, tip));
    var t = h('div', 'vt-table', null, tip);
    rows.forEach(function (r) {
      var row = h('div', 'vt-row' + (r.strong ? ' strong' : ''), null, t);
      swatch(r.color, row);
      h('span', null, r.label, row);
      h('b', null, r.value, row);
    });
    if (note) { h('div', 'vt-note', note, tip); }
    tip.classList.add('on');
    placeTip(e);
  }
  function crossingText(c) {
    if (c.crossedBefore) { return 'Already below replacement in ' + FT.first; }
    if (c.crossed != null) { return 'Fell below replacement in ' + c.crossed; }
    return 'Still above replacement in ' + FT.last;
  }
  function hookCountry(chart) {
    chart.onHover = countryTip;
    chart.onMove = placeTip;
    chart.onLeave = hideTip;
    chart.onClick = function (code) { toggleSelect(code); countryTip(code, null); };
  }

  // ---------------------------------------------------------------- shell
  function buildShell() {
    clear(root);
    root.className = 'ft-root';
    var brand = h('header', 'brand', null, root);
    var bl = h('div', 'brand-left', null, brand);
    var mark = FT.svgEl('svg', { width: 44, height: 44, viewBox: '0 0 44 44', 'class': 'logo' }, bl);
    FT.svgEl('rect', { x: 0, y: 0, width: 44, height: 44, rx: 12, 'class': 'logo-bg' }, mark);
    [[12, 30, 7, '#ff8a3d'], [22, 21, 5, '#ffd23f'], [31, 14, 3.4, '#3ddc97']].forEach(function (b) {
      FT.svgEl('circle', { cx: b[0], cy: b[1], r: b[2], fill: b[3] }, mark);
    });
    FT.svgEl('path', { d: 'M8 36 C 16 30, 24 20, 37 9', 'class': 'logo-line' }, mark);
    var tt = h('div', 'brand-titles', null, bl);
    var eb = h('div', 'eyebrow', null, tt);
    h('span', 'badge', 'DATA APP', eb);
    h('span', 'eyebrow-text', 'World Bank · World Development Indicators', eb);
    h('h1', null, 'The Fertility Transition', tt);
    h('p', 'tagline', 'How falling child mortality reshaped family size around the world', tt);
    var br = h('div', 'brand-right', null, brand);
    V.live = h('div', 'live-pill', null, br);
    h('i', 'live-dot', null, V.live);
    V.liveText = h('span', null, 'Connecting…', V.live);
    var theme = h('button', 'icon-btn', FT.dark() ? '☀︎' : '☾', br);
    theme.title = 'Switch light / dark';
    theme.addEventListener('click', function () {
      document.documentElement.setAttribute('data-theme', FT.dark() ? 'light' : 'dark');
      theme.textContent = FT.dark() ? '☀︎' : '☾';
      renderCharts();
    });
    V.body = h('div', 'ft-body', null, root);
    h('div', 'loading', 'Querying the World Fertility and Population datasource…', V.body);
  }

  function buildBody() {
    var body = V.body;
    clear(body);

    // timeline / controls (sticky)
    var bar = h('div', 'timeline', null, body);
    V.play = h('button', 'play', null, bar);
    V.play.setAttribute('aria-label', 'Play');
    V.play.addEventListener('click', function () { if (S.playing) { stop(); } else { play(); } });
    V.yearBig = h('div', 'year-big', '', bar);
    var track = h('div', 'track', null, bar);
    V.slider = h('input', 'slider', null, track);
    V.slider.type = 'range';
    V.slider.min = FT.first; V.slider.max = FT.last; V.slider.step = 1;
    V.slider.addEventListener('input', function () { stop(); setYear(+V.slider.value); });
    var ticks = h('div', 'track-ticks', null, track);
    for (var y = 1960; y <= FT.last; y += 10) {
      var tk = h('button', 'tk', String(y), ticks);
      tk.style.left = ((y - FT.first) / (FT.last - FT.first) * 100) + '%';
      (function (yy) { tk.addEventListener('click', function () { stop(); setYear(yy); }); })(y);
    }
    V.speed = h('button', 'chip speed', '1×', bar);
    V.speed.title = 'Playback speed';
    V.speed.addEventListener('click', function () { S.speed = S.speed === 1 ? 2 : S.speed === 2 ? 0.5 : 1; V.speed.textContent = (S.speed === 0.5 ? '½' : S.speed) + '×'; if (S.playing) { stop(); play(); } });
    var find = h('div', 'find', null, bar);
    V.search = h('input', 'search', null, find);
    V.search.placeholder = 'Find a country…';
    V.search.setAttribute('list', 'ft-countries');
    var dl = h('datalist', null, null, find);
    dl.id = 'ft-countries';
    FT.codes.forEach(function (code) { var o = h('option', null, null, dl); o.value = FT.countries[code].name; });
    V.search.addEventListener('change', function () {
      var v = V.search.value.trim().toLowerCase();
      if (!v) { return; }
      var code = FT.codes.filter(function (k) { return FT.countries[k].name.toLowerCase() === v; })[0] ||
        FT.codes.filter(function (k) { return FT.countries[k].name.toLowerCase().indexOf(v) === 0; })[0];
      if (code) { select(code); }
      V.search.value = '';
    });

    var chips = h('div', 'regions', null, body);
    h('span', 'regions-label', 'Regions', chips);
    V.chips = {};
    FT.REGIONS.forEach(function (g) {
      var c = h('button', 'rchip', null, chips);
      swatch(FT.regionColor(g.name), c);
      h('span', null, g.short, c);
      c.addEventListener('click', function () { setFocus(S.focus === g.name ? null : g.name); });
      V.chips[g.name] = c;
    });
    V.clearSel = h('button', 'link', 'Clear pinned countries', chips);
    V.clearSel.addEventListener('click', function () { S.sel = []; S.spot = null; syncSelection(); });

    // hero line + KPIs
    V.hero = h('p', 'hero', '', body);
    V.kpis = h('div', 'kpis', null, body);

    // guided story
    var story = h('div', 'story', null, body);
    var sh = h('div', 'story-head', null, story);
    h('span', 'story-kicker', 'Guided story', sh);
    V.chapters = h('div', 'chapters', null, sh);
    V.caption = h('div', 'caption', null, story);
    buildChapters();

    // A. bubble + insights
    var a = h('div', 'row r-a', null, body);
    var cb = card(a, 'Fewer child deaths, fewer births', 'Each bubble is a country, sized by population. Press play to watch 1960 to ' + FT.last + '. Hover a bubble to see its history; click to pin its trail.');
    var seg = h('div', 'seg', null, cb.tools);
    V.metricBtns = {};
    Object.keys(FT.MORTALITY).forEach(function (k) {
      var b = h('button', null, FT.MORTALITY[k].label, seg);
      b.addEventListener('click', function () { S.metric = k; V.bubble.setMetric(k); syncSeg(); });
      V.metricBtns[k] = b;
    });
    V.bubbleNode = h('div', 'chart', null, cb.body);
    var ci = card(a, 'What the data says', '');
    V.insightSub = ci.sub;
    V.insights = h('div', 'insights', null, ci.body);
    V.quadBars = h('div', 'quadbars', null, ci.body);

    // B. map + spotlight
    var b2 = h('div', 'row r-b', null, body);
    var cm = card(b2, 'Where the world stands', '');
    V.mapSub = cm.sub;
    var mseg = h('div', 'seg', null, cm.tools);
    V.mapBtns = {};
    [['tfr', 'Fertility'], ['u5', 'Child mortality']].forEach(function (p) {
      var bt = h('button', null, p[1], mseg);
      bt.addEventListener('click', function () { S.mapMetric = p[0]; V.map.setMetric(p[0]); FT.mapLegend(V.legend, p[0]); syncSeg(); });
      V.mapBtns[p[0]] = bt;
    });
    V.mapNode = h('div', 'chart map-wrap', null, cm.body);
    V.legend = h('div', 'legend', null, cm.body);
    var cs = card(b2, 'Country spotlight', 'Click any country in any chart to pin it here.');
    V.spot = h('div', 'spot', null, cs.body);

    // C. regions + quadrants
    var c3 = h('div', 'row r-c', null, body);
    var cr = card(c3, 'Every region is converging toward replacement', 'Population-weighted fertility, births per woman. Click the chart to jump to a year.');
    V.linesNode = h('div', 'chart', null, cr.body);
    var cq = card(c3, 'Where humanity lives on the mortality–fertility map', 'Share of world population by quadrant, using the SDG child-mortality target (25 per 1,000) and replacement fertility (2.1).');
    V.quadNode = h('div', 'chart', null, cq.body);
    var ql = h('div', 'qlegend', null, cq.body);
    FT.QUADRANTS.forEach(function (qd) { var it = h('span', null, null, ql); swatch(FT.QUAD_COLORS[qd.key], it); it.appendChild(document.createTextNode(qd.short)); });

    // D. crossing swarm
    var d4 = h('div', 'row r-d', null, body);
    var cx = card(d4, 'When each country fell below replacement', 'Each circle is a country, placed at the first year its fertility dropped under 2.1 and sized by population. Countries still above replacement sit on the right, ordered by fertility. Hollow circles had not yet crossed in the selected year.');
    V.swarmNode = h('div', 'chart', null, cx.body);

    var foot = h('footer', 'gov', null, body);
    h('span', null, window.FT_STANDALONE ? 'Standalone web copy of the Tableau Data App, running on a snapshot of the “' + FT.DATASOURCE + '” data.'
      : 'Live from the published datasource “' + FT.DATASOURCE + '” through the Tableau Extensions API (VizQL Data Service). Viewer permissions apply.', foot);
    h('span', null, 'Source: World Bank World Development Indicators (UN World Population Prospects estimates), ' + FT.first + '–' + FT.last + '. World and regional figures are population-weighted in the app. Boundaries: Natural Earth.', foot);

    V.bubble = new FT.Bubble(V.bubbleNode, 500);
    V.map = new FT.WorldMap(V.mapNode);
    V.lines = new FT.RegionLines(V.linesNode, 300);
    V.quad = new FT.QuadArea(V.quadNode, 300);
    V.swarm = new FT.Crossing(V.swarmNode, 330);
    hookCountry(V.bubble);
    hookCountry(V.map);
    hookCountry(V.swarm);
    V.lines.onTip = function (yr, e) {
      var rows = FT.REGIONS.map(function (g) { return { color: FT.regionColor(g.name), label: g.short, value: FT.fmtTfr(FT.region[g.name][yr].tfr), v: FT.region[g.name][yr].tfr }; })
        .sort(function (x, y) { return (y.v || 0) - (x.v || 0); });
      rows.unshift({ color: FT.dark() ? '#ffffff' : '#0f172a', label: 'World', value: FT.fmtTfr(FT.world[yr].tfr), strong: true });
      tableTip('Births per woman, ' + yr, rows, e, 'Click to move the whole app to ' + yr);
    };
    V.lines.onLeave = hideTip;
    V.lines.onPickYear = function (yr) { stop(); setYear(yr); };
    V.quad.onTip = function (yr, e) {
      var w = FT.world[yr], tot = FT.QORDER.reduce(function (s, k) { return s + w.quad[k].pop; }, 0);
      tableTip('World population, ' + yr, FT.QORDER.slice().reverse().map(function (k) {
        var qd = FT.QUADRANTS.filter(function (x) { return x.key === k; })[0];
        return { color: FT.QUAD_COLORS[k], label: qd.short + ' (' + w.quad[k].n + ')', value: FT.fmtPct(tot ? w.quad[k].pop / tot : 0) };
      }), e, 'Number of countries in brackets');
    };
    V.quad.onLeave = hideTip;
    syncSeg();
    FT.mapLegend(V.legend, S.mapMetric);
  }

  function card(parent, title, sub) {
    var c = h('section', 'card', null, parent);
    var hd = h('div', 'card-head', null, c);
    var t = h('div', 'card-titles', null, hd);
    h('h2', null, title, t);
    var s = h('p', 'card-sub', sub, t);
    var tools = h('div', 'card-tools', null, hd);
    var b = h('div', 'card-body', null, c);
    return { el: c, sub: s, tools: tools, body: b };
  }
  function syncSeg() {
    Object.keys(V.metricBtns).forEach(function (k) { V.metricBtns[k].classList.toggle('on', S.metric === k); });
    Object.keys(V.mapBtns).forEach(function (k) { V.mapBtns[k].classList.toggle('on', S.mapMetric === k); });
  }

  // ---------------------------------------------------------------- KPI tiles
  var KPIS = [
    { label: 'World fertility', unit: 'births per woman', v: function (y) { return FT.world[y].tfr; }, f: FT.fmtTfr, better: null },
    { label: 'Child mortality', unit: 'under-5 deaths per 1,000 births', v: function (y) { return FT.world[y].u5; }, f: FT.fmtRate, better: 'down' },
    { label: 'Countries below replacement', unit: '', v: function (y) { return FT.world[y].below; }, f: function (v) { return String(v); }, better: null, abs: true,
      unitFn: function (y) { return 'of ' + FT.world[y].n + ' with fertility under 2.1'; } },
    { label: 'People in those countries', unit: 'share of world population', v: function (y) { return FT.world[y].belowShare; }, f: function (v) { return FT.fmtPct(v); }, better: null, pts: true },
    { label: 'Births this year', unit: '', v: function (y) { return FT.world[y].births; }, f: FT.fmtPop, better: null,
      unitFn: function () { return FT.birthsPeak ? 'peak ' + FT.fmtPop(FT.birthsPeak.v) + ' in ' + FT.birthsPeak.y : ''; } },
    { label: 'Mortality–fertility link', unit: '', v: function (y) { var f = FT.world[y].fits.u5; return f ? Math.abs(f.r) : null; }, f: function (v) { return 'r = ' + v.toFixed(2); }, better: null, abs: true,
      unitFn: function (y) { var f = FT.world[y].fits.u5; return f ? 'correlation across ' + f.n + ' countries' : ''; } }
  ];
  function renderKpis() {
    clear(V.kpis);
    V.kpiTiles = KPIS.map(function (k) {
      var t = h('div', 'kpi', null, V.kpis);
      h('div', 'kpi-label', k.label, t);
      var v = h('div', 'kpi-value', '', t);
      var u = h('div', 'kpi-unit', '', t);
      var d = h('div', 'kpi-delta', '', t);
      var sp = h('div', 'kpi-spark', null, t);
      return { k: k, v: v, u: u, d: d, sp: sp };
    });
  }
  function updateKpis() {
    var y = S.year, y0 = FT.first;
    V.kpiTiles.forEach(function (t) {
      var k = t.k, cur = k.v(y), base = k.v(y0);
      t.v.textContent = cur == null ? '-' : k.f(cur);
      t.u.textContent = k.unitFn ? k.unitFn(y) : k.unit;
      t.d.className = 'kpi-delta';
      if (y === y0 || cur == null || base == null) { t.d.textContent = y === y0 ? 'Starting point' : ''; }
      else {
        var diff = cur - base, up = diff > 0;
        var s = k.abs ? (up ? '+' : '−') + (k.f === FT.fmtTfr ? Math.abs(diff).toFixed(2) : Math.abs(diff) < 1 ? Math.abs(diff).toFixed(2) : Math.round(Math.abs(diff)))
          : k.pts ? (up ? '+' : '−') + Math.round(Math.abs(diff) * 100) + ' pts' : (up ? '+' : '−') + Math.round(Math.abs(diff / base) * 100) + '%';
        t.d.textContent = (up ? '▲ ' : '▼ ') + s + ' since ' + y0;
        if (k.better) { t.d.classList.add((k.better === 'down') !== up ? 'good' : 'bad'); }
      }
      clear(t.sp);
      FT.mini(t.sp, { series: FT.years.map(function (yy) { return { year: yy, v: k.v(yy) }; }), year: y, w: 170, h: 34, bare: true,
        color: FT.dark() ? '#8cc0ff' : '#2a6fd6' });
    });
    var w0 = FT.world[FT.first], w = FT.world[y];
    V.hero.textContent = y === FT.first
      ? 'In ' + FT.first + ', the average woman had ' + FT.fmtTfr(w0.tfr) + ' children, and ' + FT.fmtRate(w0.u5) + ' of every 1,000 children died before age five.'
      : 'In ' + FT.first + ', the average woman had ' + FT.fmtTfr(w0.tfr) + ' children. By ' + y + ' it was ' + FT.fmtTfr(w.tfr) +
        ', as child deaths fell from ' + FT.fmtRate(w0.u5) + ' to ' + FT.fmtRate(w.u5) + ' per 1,000, and ' + FT.fmtPct(w.belowShare) +
        ' of humanity lived in a country below replacement.';
  }

  // ---------------------------------------------------------------- insights rail
  function updateInsights() {
    var y = S.year;
    V.insightSub.textContent = 'Generated from the ' + (window.FT_STANDALONE ? '' : 'live ') + 'data for ' + y + '. Click one to spotlight it.';
    clear(V.insights);
    FT.insights(y).forEach(function (it) {
      var c = FT.countries[it.code];
      var b = h('button', 'ins ins-' + it.tone, null, V.insights);
      var top = h('div', 'ins-top', null, b);
      swatch(FT.regionColor(c.region), top);
      h('span', 'ins-title', it.title, top);
      h('b', 'ins-value', it.value, top);
      h('p', null, it.text, b);
      b.addEventListener('click', function () { select(it.code); });
      b.addEventListener('mouseenter', function (e) { countryTip(it.code, e); });
      b.addEventListener('mousemove', placeTip);
      b.addEventListener('mouseleave', hideTip);
    });
    clear(V.quadBars);
    var w = FT.world[y], tot = FT.QORDER.reduce(function (s, k) { return s + w.quad[k].pop; }, 0);
    h('div', 'qb-title', 'World population by quadrant, ' + y, V.quadBars);
    var bar = h('div', 'qb-bar', null, V.quadBars);
    FT.QORDER.forEach(function (k) {
      var share = tot ? w.quad[k].pop / tot : 0;
      if (share <= 0) { return; }
      var seg = h('span', null, share > 0.08 ? FT.fmtPct(share) : '', bar);
      seg.style.width = (share * 100) + '%';
      seg.style.background = FT.QUAD_COLORS[k];
      seg.title = FT.QUADRANTS.filter(function (q) { return q.key === k; })[0].label + ': ' + FT.fmtPct(share);
    });
  }

  // ---------------------------------------------------------------- spotlight
  function updateSpot() {
    clear(V.spot);
    var code = S.spot;
    if (!code) {
      var e = h('div', 'spot-empty', null, V.spot);
      h('b', null, 'No country pinned', e);
      h('p', null, 'Click a bubble, a country on the map, a circle in the timeline or one of the insights.', e);
      return;
    }
    var c = FT.countries[code], r = FT.at(code, S.year) || {}, r0 = FT.at(code, FT.first) || {};
    var head = h('div', 'spot-head', null, V.spot);
    swatch(FT.regionColor(c.region), head, 'sw-dot big');
    var nm = h('div', null, null, head);
    h('div', 'spot-name', c.name, nm);
    h('div', 'spot-sub', c.region + ' · ' + c.income, nm);
    var x = h('button', 'icon-btn small', '×', head);
    x.title = 'Unpin';
    x.addEventListener('click', function () { toggleSelect(code); });
    var stats = h('div', 'spot-stats', null, V.spot);
    function stat(label, val, was) {
      var s = h('div', 'spot-stat', null, stats);
      h('b', null, val, s);
      h('span', null, label, s);
      if (was) { h('em', null, was, s); }
    }
    stat('births per woman', FT.fmtTfr(r.tfr), r0.tfr != null && S.year !== FT.first ? FT.fmtTfr(r0.tfr) + ' in ' + FT.first : null);
    stat('child deaths / 1,000', FT.fmtRate(r.u5), r.u5 ? '1 in ' + FT.oneIn(r.u5) + ' children' : null);
    stat('population', FT.fmtPop(r.pop), r0.pop && S.year !== FT.first ? FT.fmtPop(r0.pop) + ' in ' + FT.first : null);
    var w = Math.max(220, V.spot.clientWidth - 4);
    h('div', 'vt-chart-title', 'Fertility, births per woman', V.spot);
    FT.mini(V.spot, { series: FT.series(code, 'tfr'), ref: FT.REPLACEMENT, refLabel: '2.1', year: S.year, color: FT.regionColor(c.region), w: w, h: 80, min: 0 });
    h('div', 'vt-chart-title', 'Child mortality, under-5 deaths per 1,000 (log)', V.spot);
    FT.mini(V.spot, { series: FT.series(code, 'u5'), ref: FT.SDG_U5, refLabel: 'SDG', year: S.year, color: FT.dark() ? '#e9edf3' : '#334155', w: w, h: 80, log: true });
    var facts = h('ul', 'facts', null, V.spot);
    h('li', null, crossingText(c), facts);
    var rk = FT.rankTfr(code, S.year);
    if (rk) { h('li', null, 'Ranks #' + rk.rank + ' lowest fertility of ' + rk.of + ' in ' + S.year, facts); }
    var f = FT.world[S.year].fits.u5;
    if (f && r.u5 != null && r.tfr != null) {
      var e2 = r.tfr - f.predict(r.u5);
      h('li', null, Math.abs(e2) < 0.3 ? 'Fertility is about what its child mortality predicts'
        : 'Fertility is ' + Math.abs(e2).toFixed(1) + (e2 > 0 ? ' above' : ' below') + ' what its child mortality predicts', facts);
    }
    var ctx = h('div', 'ctx', null, V.spot);
    h('div', 'ctx-title', 'Context in ' + S.year, ctx);
    var grid = h('div', 'ctx-grid', null, ctx);
    [['Girls in secondary school', r.edu != null ? Math.round(r.edu) + '%' : '-'], ['Living in cities', r.urban != null ? Math.round(r.urban) + '%' : '-'],
      ['GDP per person', FT.fmtMoney(r.gdp)], ['Teen births / 1,000', FT.fmtRate(r.teen)]].forEach(function (p) {
      var cell = h('div', null, null, grid);
      h('b', null, p[1], cell);
      h('span', null, p[0], cell);
    });
  }

  // ---------------------------------------------------------------- guided story (captions computed from the data)
  function chapterDefs() {
    var w0 = FT.world[FT.first], wl = FT.world[FT.last];
    var rs = FT.years.map(function (y) { var f = FT.world[y].fits.u5; return f ? Math.abs(f.r) : null; }).filter(function (v) { return v != null; });
    var rmin = Math.min.apply(null, rs), rmax = Math.max.apply(null, rs);
    function cross(code) {
      var c = FT.countries[code];
      if (!c || c.crossed == null || c.crossedBefore) { return null; }
      var y0 = FT.years.filter(function (y) { var r = c.s[y]; return r && r.u5 != null && r.tfr != null; })[0];
      var b = FT.at(code, c.crossed) || {}, a = FT.at(code, y0 != null && y0 < c.crossed ? y0 : FT.first) || {};
      var nm = FT.shortName(c.name);
      return { year: c.crossed, sel: [code], focus: null, text: nm + ' fell below replacement in ' + c.crossed + '. ' +
        (a.u5 != null && b.u5 != null
          ? 'Between ' + a.year + ' and ' + c.crossed + ', child deaths dropped from ' + FT.fmtRate(a.u5) + ' to ' + FT.fmtRate(b.u5) +
            ' per 1,000 births, and births per woman fell from ' + FT.fmtTfr(a.tfr) + ' to ' + FT.fmtTfr(b.tfr) + '.'
          : 'Births per woman fell from ' + FT.fmtTfr(a.tfr) + ' in ' + a.year + ' to ' + FT.fmtTfr(b.tfr) + '.') };
    }
    var ins = FT.insights(FT.last), hi = ins.filter(function (i) { return i.tone === 'high'; })[0], exc = ins.filter(function (i) { return i.tone === 'exception'; });
    var hiR = hi ? FT.at(hi.code, FT.last) : null;
    var list = [
      { label: FT.first + ': the starting point', year: FT.first, sel: [], focus: null,
        text: 'In ' + FT.first + ' almost every country sits in the top right: high child mortality and high fertility. Only ' + w0.below +
          ' countries were below replacement, home to ' + FT.fmtPct(w0.belowShare) + ' of the world’s people.' },
      cross('KOR') && Object.assign({ label: 'South Korea crosses' }, cross('KOR')),
      cross('CHN') && Object.assign({ label: 'China crosses' }, cross('CHN')),
      { label: 'The link holds', year: 2000, sel: [], focus: null,
        text: 'In every year since ' + FT.first + ', countries with lower child mortality have lower fertility. The correlation has stayed between ' +
          rmin.toFixed(2) + ' and ' + rmax.toFixed(2) + '. Parents have fewer children once they expect them to survive.' },
      cross('IND') && Object.assign({ label: 'India crosses' }, cross('IND')),
      hi && hiR && { label: 'Where fertility is still high', year: FT.last, sel: [hi.code], focus: FT.countries[hi.code].region,
        text: 'The remaining high-fertility countries are mostly in ' + FT.countries[hi.code].region + ', where child mortality is also highest. ' +
          FT.shortName(FT.countries[hi.code].name) + ' averages ' + FT.fmtTfr(hiR.tfr) + ' births per woman, and 1 in ' + FT.oneIn(hiR.u5) + ' children dies before age five.' },
      exc.length && { label: 'The exceptions', year: FT.last, sel: exc.map(function (e) { return e.code; }), focus: null,
        text: 'A few countries break the pattern. ' + exc.map(function (e) { return e.text; }).join(' ') },
      { label: FT.last + ': a new world', year: FT.last, sel: [], focus: null,
        text: wl.below + ' countries, home to ' + FT.fmtPct(wl.belowShare) + ' of humanity, are now below replacement. World fertility is ' +
          FT.fmtTfr(wl.tfr) + (FT.birthsPeak ? ', and births have fallen from a peak of ' + FT.fmtPop(FT.birthsPeak.v) + ' in ' + FT.birthsPeak.y + ' to ' + FT.fmtPop(wl.births) + '.' : '.') }
    ];
    return list.filter(Boolean);
  }
  function buildChapters() {
    V.chapterDefs = chapterDefs();
    V.chapterBtns = V.chapterDefs.map(function (ch, i) {
      var b = h('button', 'chapter', null, V.chapters);
      h('i', null, String(i + 1), b);
      h('span', null, ch.label, b);
      b.addEventListener('click', function () { goChapter(i); });
      return b;
    });
    var nxt = h('button', 'chapter next', 'Next ›', V.chapters);
    nxt.addEventListener('click', function () { goChapter(S.chapter == null ? 0 : (S.chapter + 1) % V.chapterDefs.length); });
    showCaption();
  }
  function showCaption() {
    clear(V.caption);
    V.chapterBtns.forEach(function (b, i) { b.classList.toggle('on', S.chapter === i); });
    if (S.chapter == null) {
      h('span', 'cap-hint', 'Pick a chapter to walk through 65 years of the fertility transition, or press play and explore on your own.', V.caption);
      return;
    }
    var ch = V.chapterDefs[S.chapter];
    h('b', null, ch.label, V.caption);
    h('span', null, ch.text, V.caption);
  }
  function goChapter(i) {
    var ch = V.chapterDefs[i];
    S.chapter = i;
    S.sel = ch.sel.slice();
    S.spot = ch.sel[0] || S.spot;
    setFocus(ch.focus, true);
    syncSelection();
    showCaption();
    animateTo(ch.year);
  }

  // ---------------------------------------------------------------- state changes
  function setYear(y, playing) {
    S.year = y;
    V.slider.value = y;
    V.yearBig.textContent = y;
    V.mapSub.textContent = (S.mapMetric === 'tfr' ? 'Births per woman' : 'Child mortality') + ' in ' + y + '. Hover a country for its history.';
    updateKpis();
    V.bubble.setYear(y, playing);
    V.map.setYear(y);
    V.lines.setYear(y);
    V.quad.setYear(y);
    V.swarm.setYear(y);
    updateInsights();
    updateSpot();
  }
  function play() {
    if (S.year >= FT.last) { setYear(FT.first); }
    S.playing = true;
    V.play.classList.add('on');
    FT.playMs = Math.round(560 / S.speed);
    S.timer = setInterval(function () {
      if (S.year >= FT.last) { stop(); return; }
      setYear(S.year + 1, true);
    }, FT.playMs);
  }
  function stop() {
    if (S.timer) { clearInterval(S.timer); }
    S.timer = null;
    S.playing = false;
    if (V.play) { V.play.classList.remove('on'); }
    if (V.bubble && V.bubble.svg) { V.bubble.svg.classList.remove('playing'); }
  }
  function animateTo(target) {
    stop();
    if (target === S.year) { setYear(target); return; }
    var dir = target > S.year ? 1 : -1, stepYears = Math.max(1, Math.round(Math.abs(target - S.year) / 22));
    FT.playMs = 110;
    S.playing = true;
    V.play.classList.add('on');
    S.timer = setInterval(function () {
      var next = S.year + dir * stepYears;
      if ((dir > 0 && next >= target) || (dir < 0 && next <= target)) { stop(); setYear(target); return; }
      setYear(next, true);
    }, FT.playMs);
  }
  function select(code) {
    if (S.sel.indexOf(code) < 0) { S.sel.push(code); if (S.sel.length > 6) { S.sel.shift(); } }
    S.spot = code;
    syncSelection();
  }
  function toggleSelect(code) {
    var i = S.sel.indexOf(code);
    if (i >= 0) { S.sel.splice(i, 1); if (S.spot === code) { S.spot = S.sel[S.sel.length - 1] || null; } }
    else { S.sel.push(code); if (S.sel.length > 6) { S.sel.shift(); } S.spot = code; }
    syncSelection();
  }
  function syncSelection() {
    V.bubble.setSelection(S.sel);
    V.map.setSelection(S.sel);
    V.swarm.setSelection(S.sel);
    V.clearSel.style.visibility = S.sel.length ? 'visible' : 'hidden';
    updateSpot();
  }
  function setFocus(region, quiet) {
    S.focus = region;
    Object.keys(V.chips).forEach(function (n) { V.chips[n].classList.toggle('on', n === region); V.chips[n].classList.toggle('off', !!region && n !== region); });
    V.bubble.setFocus(region);
    V.map.setFocus(region);
    V.lines.setFocus(region);
    V.swarm.setFocus(region);
    if (!quiet) { S.chapter = null; showCaption(); }
  }

  function renderCharts() {
    if (!V.bubble) { return; }
    Object.keys(V.chips).forEach(function (n) { V.chips[n].querySelector('i').style.background = FT.regionColor(n); });
    V.bubble.render();
    V.bubble.setMetric(S.metric);
    V.map.render();
    V.lines.render();
    V.quad.render();
    V.swarm.render();
    FT.mapLegend(V.legend, S.mapMetric);
    V.bubble.setFocus(S.focus); V.map.setFocus(S.focus); V.lines.setFocus(S.focus); V.swarm.setFocus(S.focus);
    syncSelection();
    setYear(S.year);
  }

  function updateLive() {
    clear(V.liveText);
    V.liveText.textContent = (window.FT_STANDALONE ? 'Snapshot' : 'Live') + ' · ' + FT.stats.queries + ' queries · ' + FT.stats.rows.toLocaleString() + ' rows · ' + Math.round(FT.stats.ms) + ' ms';
  }

  function fatal(msg) {
    clear(V.body || root);
    h('div', 'fatal', msg, V.body || root);
  }
  function getDataSources() {
    var wb = tableau.extensions.workbook;
    if (wb && typeof wb.getAllDataSourcesAsync === 'function') { return wb.getAllDataSourcesAsync(); }
    var wc = tableau.extensions.worksheetContent;
    if (wc && wc.worksheet && typeof wc.worksheet.getDataSourcesAsync === 'function') { return wc.worksheet.getDataSourcesAsync(); }
    return Promise.resolve([]);
  }

  function boot() {
    if (!document.documentElement.getAttribute('data-theme')) { document.documentElement.setAttribute('data-theme', 'dark'); }
    buildShell();
    if (!window.tableau || !tableau.extensions) { fatal('Extensions API not loaded.'); return; }
    tableau.extensions.initializeAsync().then(getDataSources).then(function (list) {
      var ds = (list || []).filter(function (d) { return d.name === FT.DATASOURCE; })[0] || (list || [])[0];
      if (!ds) { fatal('The ' + FT.DATASOURCE + ' data source is not connected to this workbook.'); return; }
      if (typeof ds.queryAsync !== 'function') { fatal('This Tableau site does not support data app queries (datasource.queryAsync).'); return; }
      return FT.load(ds).then(function () {
        if (!FT.years || !FT.years.length) { fatal('The datasource returned no rows.'); return; }
        updateLive();
        S.year = FT.last;
        S.sel = ['KOR', 'IND', 'NGA'].filter(function (c) { return FT.countries[c]; });
        S.spot = S.sel[0] || null;
        buildBody();
        renderKpis();
        renderCharts();
        var t;
        window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(renderCharts, 180); });
      });
    }).catch(function (err) {
      fatal('Could not load data: ' + (err && err.message ? err.message : String(err)));
    });
  }
  FT._state = S;
  FT._goChapter = function (i) { goChapter(i); };
  FT._setYear = function (y) { setYear(y); };
  boot();
})();
