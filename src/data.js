// Fertility Transition data app - data layer: two live queries, derived per-country series, population-weighted
// world and regional aggregates, the mortality/fertility fit and the generated insights.
// Every number comes from datasource.queryAsync at view time; only wording and thresholds are static.
(function () {
  'use strict';

  var FT = window.FT = window.FT || {};
  FT.DATASOURCE = 'World Fertility and Population';
  FT.REPLACEMENT = 2.1;
  FT.SDG_U5 = 25;  // SDG 3.2 target: under-5 mortality of 25 per 1,000 live births or less
  FT.stats = { queries: 0, ms: 0, rows: 0 };

  FT.REGIONS = [
    { name: 'Sub-Saharan Africa', short: 'Sub-Saharan Africa', dark: '#ff8a3d', light: '#d9661a' },
    { name: 'South Asia', short: 'South Asia', dark: '#3ddc97', light: '#14935f' },
    { name: 'Middle East & North Africa', short: 'Middle East & N. Africa', dark: '#2ec4d6', light: '#0f8a9a' },
    { name: 'Latin America & Caribbean', short: 'Latin America & Carib.', dark: '#ffd23f', light: '#b08900' },
    { name: 'East Asia & Pacific', short: 'East Asia & Pacific', dark: '#ff5d8f', light: '#d6336c' },
    { name: 'Europe & Central Asia', short: 'Europe & C. Asia', dark: '#6c9bff', light: '#3563d9' },
    { name: 'North America', short: 'North America', dark: '#b794ff', light: '#7c4ddb' }
  ];
  FT.dark = function () { return document.documentElement.getAttribute('data-theme') !== 'light'; };
  FT.regionColor = function (name) {
    var r = FT.REGIONS.filter(function (x) { return x.name === name; })[0];
    return r ? (FT.dark() ? r.dark : r.light) : '#8f97a4';
  };
  FT.regionShort = function (name) {
    var r = FT.REGIONS.filter(function (x) { return x.name === name; })[0];
    return r ? r.short : name;
  };

  // x-axis choices for the bubble chart: all "low mortality on the left"
  FT.MORTALITY = {
    u5: { key: 'u5', label: 'Child mortality', axis: 'Under-5 deaths per 1,000 live births (log scale)', log: true,
      domain: [1.5, 420], ticks: [2, 5, 10, 25, 50, 100, 200, 400], threshold: 25, thresholdLabel: 'SDG target: 25' },
    imr: { key: 'imr', label: 'Infant mortality', axis: 'Infant deaths per 1,000 live births (log scale)', log: true,
      domain: [1, 260], ticks: [1, 2, 5, 10, 20, 50, 100, 200], threshold: 20, thresholdLabel: '20 per 1,000' },
    le: { key: 'le', label: 'Life expectancy', axis: 'Life expectancy at birth, years (reversed: longer lives on the left)',
      log: false, reverse: true, domain: [28, 88], ticks: [30, 40, 50, 60, 70, 80], threshold: 75, thresholdLabel: '75 years' }
  };

  // ---- formatting ----
  FT.fmtPop = function (v) {
    if (v == null || isNaN(v)) { return '-'; }
    if (v >= 1e9) { return (v / 1e9).toFixed(v >= 1e10 ? 1 : 2) + 'B'; }
    if (v >= 1e6) { return (v / 1e6).toFixed(v >= 1e8 ? 0 : 1) + 'M'; }
    if (v >= 1e3) { return Math.round(v / 1e3) + 'K'; }
    return String(Math.round(v));
  };
  FT.fmtTfr = function (v) { return v == null || isNaN(v) ? '-' : v.toFixed(2); };
  FT.fmtRate = function (v) { return v == null || isNaN(v) ? '-' : (v < 10 ? v.toFixed(1) : String(Math.round(v))); };
  FT.fmtPct = function (v, d) { return v == null || isNaN(v) ? '-' : (v * 100).toFixed(d || 0) + '%'; };
  FT.fmtMoney = function (v) {
    if (v == null || isNaN(v)) { return '-'; }
    return '$' + (v >= 1e4 ? Math.round(v / 1e3) + 'K' : v >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : Math.round(v));
  };
  FT.fmtX = function (key, v) { return key === 'le' ? (v == null ? '-' : v.toFixed(1) + ' yrs') : FT.fmtRate(v); };
  FT.oneIn = function (u5) { return u5 > 0 ? Math.max(2, Math.round(1000 / u5)) : null; };

  // ---- live queries ----
  function num(v) { return v == null || v === '' ? null : (typeof v === 'number' ? v : (isNaN(+v) ? null : +v)); }
  function yearOf(v) { var y = parseInt(String(v).slice(0, 4), 10); return isNaN(y) ? null : y; }
  function q(ds, fields) {
    var t0 = (window.performance || Date).now();
    return ds.queryAsync({ fields: fields, filters: [] }).then(function (res) {
      FT.stats.queries += 1;
      FT.stats.ms += (window.performance || Date).now() - t0;
      var rows = (res && (res.data || res.rows)) || res || [];
      FT.stats.rows += rows.length;
      return rows;
    });
  }
  function dim(c, a) { return { fieldCaption: c, fieldAlias: a }; }
  function agg(c, fn, a) { return { fieldCaption: c, function: fn, fieldAlias: a }; }
  var YEAR = { fieldCaption: 'Year Date', function: 'YEAR', fieldAlias: 'year', sortDirection: 'ASC', sortPriority: 1 };

  FT.load = function (ds) {
    return Promise.all([
      // 1) one row per country-year with the indicators
      q(ds, [dim('Country Code', 'code'), dim('Country', 'name'), dim('Region', 'region'), dim('Income Group', 'income'), YEAR,
        agg('Population', 'AVG', 'pop'), agg('Fertility Rate', 'AVG', 'tfr'), agg('Under-5 Mortality Rate', 'AVG', 'u5'),
        agg('Infant Mortality Rate', 'AVG', 'imr'), agg('Life Expectancy', 'AVG', 'le'),
        agg('Female Secondary Enrollment', 'AVG', 'edu'), agg('Urban Population Pct', 'AVG', 'urban'),
        agg('GDP per Capita', 'AVG', 'gdp'), agg('Adolescent Birth Rate', 'AVG', 'teen')]),
      // 2) server-side totals: population and births by region and year
      q(ds, [dim('Region', 'region'), YEAR, agg('Population', 'SUM', 'pop'), agg('Births', 'SUM', 'births')])
    ]).then(function (res) { derive(res[0], res[1]); });
  };

  // ---- derivations ----
  function wavg(rows, key) {
    var s = 0, w = 0;
    rows.forEach(function (r) { if (r[key] != null && r.pop) { s += r[key] * r.pop; w += r.pop; } });
    return w ? s / w : null;
  }
  function fit(rows, key, log) {
    var pts = rows.filter(function (r) { return r[key] != null && r[key] > 0 && r.tfr != null; })
      .map(function (r) { return [log ? Math.log(r[key]) : r[key], r.tfr]; });
    var n = pts.length;
    if (n < 5) { return null; }
    var mx = 0, my = 0;
    pts.forEach(function (p) { mx += p[0]; my += p[1]; });
    mx /= n; my /= n;
    var sxy = 0, sxx = 0, syy = 0;
    pts.forEach(function (p) { sxy += (p[0] - mx) * (p[1] - my); sxx += (p[0] - mx) * (p[0] - mx); syy += (p[1] - my) * (p[1] - my); });
    var b = sxy / sxx;
    return { a: my - b * mx, b: b, r: sxy / Math.sqrt(sxx * syy), n: n, log: log,
      predict: function (x) { return (my - b * mx) + b * (log ? Math.log(x) : x); } };
  }
  FT.fit = fit;

  FT.quadrantOf = function (r) {
    if (r.u5 == null || r.tfr == null) { return 'na'; }
    return (r.u5 <= FT.SDG_U5 ? 'l' : 'h') + (r.tfr < FT.REPLACEMENT ? 'l' : 'h');
  };
  FT.QUADRANTS = [
    { key: 'hh', label: 'High child mortality, above replacement', short: 'High mortality, high fertility' },
    { key: 'lh', label: 'Low child mortality, above replacement', short: 'Low mortality, high fertility' },
    { key: 'hl', label: 'High child mortality, below replacement', short: 'High mortality, low fertility' },
    { key: 'll', label: 'Low child mortality, below replacement', short: 'Low mortality, low fertility' },
    { key: 'na', label: 'Child mortality not reported', short: 'Not reported' }
  ];

  function derive(rows, totals) {
    var C = {}, years = {};
    rows.forEach(function (x) {
      var r = { code: x.code, name: x.name, region: x.region, income: x.income, year: yearOf(x.year),
        pop: num(x.pop), tfr: num(x.tfr), u5: num(x.u5), imr: num(x.imr), le: num(x.le), edu: num(x.edu),
        urban: num(x.urban), gdp: num(x.gdp), teen: num(x.teen) };
      if (!r.code || r.year == null) { return; }
      var c = C[r.code] || (C[r.code] = { code: r.code, name: r.name, region: r.region, income: r.income, s: {} });
      c.s[r.year] = r;
      years[r.year] = true;
    });
    FT.years = Object.keys(years).map(Number).sort(function (a, b) { return a - b; });
    FT.first = FT.years[0];
    FT.last = FT.years[FT.years.length - 1];
    FT.countries = C;
    FT.codes = Object.keys(C).sort(function (a, b) { return C[a].name < C[b].name ? -1 : 1; });

    var tot = {};
    totals.forEach(function (x) {
      var y = yearOf(x.year);
      var t = tot[y] || (tot[y] = { pop: 0, births: 0, region: {} });
      t.pop += num(x.pop) || 0;
      t.births += num(x.births) || 0;
      t.region[x.region] = { pop: num(x.pop), births: num(x.births) };
    });

    FT.byYear = {};
    FT.world = {};
    FT.region = {};
    FT.REGIONS.forEach(function (g) { FT.region[g.name] = {}; });
    FT.years.forEach(function (y) {
      var list = FT.codes.map(function (k) { return C[k].s[y]; }).filter(Boolean);
      FT.byYear[y] = list;
      var withT = list.filter(function (r) { return r.tfr != null; });
      var below = withT.filter(function (r) { return r.tfr < FT.REPLACEMENT; });
      var popT = withT.reduce(function (s, r) { return s + (r.pop || 0); }, 0);
      var popB = below.reduce(function (s, r) { return s + (r.pop || 0); }, 0);
      var quad = {};
      FT.QUADRANTS.forEach(function (qd) { quad[qd.key] = { pop: 0, n: 0 }; });
      list.forEach(function (r) { var k = FT.quadrantOf(r); quad[k].pop += r.pop || 0; quad[k].n += 1; });
      var t = tot[y] || { pop: popT, births: null, region: {} };
      FT.world[y] = {
        tfr: wavg(list, 'tfr'), u5: wavg(list, 'u5'), le: wavg(list, 'le'), pop: t.pop, births: t.births,
        n: withT.length, below: below.length, belowShare: popT ? popB / popT : null, quad: quad,
        fits: { u5: fit(list, 'u5', true), imr: fit(list, 'imr', true), le: fit(list, 'le', false) }
      };
      FT.REGIONS.forEach(function (g) {
        var rr = list.filter(function (r) { return r.region === g.name; });
        FT.region[g.name][y] = { tfr: wavg(rr, 'tfr'), u5: wavg(rr, 'u5'), pop: (t.region[g.name] || {}).pop,
          births: (t.region[g.name] || {}).births, n: rr.length };
      });
    });

    // first year below replacement; "before" = already below in the first year of data
    FT.codes.forEach(function (k) {
      var c = C[k], first = null;
      for (var i = 0; i < FT.years.length; i++) {
        var r = c.s[FT.years[i]];
        if (r && r.tfr != null && r.tfr < FT.REPLACEMENT) { first = FT.years[i]; break; }
      }
      c.crossed = first;
      c.crossedBefore = first === FT.first;
      var a = firstWith(c, 'tfr'), b = lastWith(c, 'tfr');
      c.tfrFrom = a; c.tfrTo = b;
    });

    var births = FT.years.map(function (y) { return { y: y, v: FT.world[y].births }; }).filter(function (p) { return p.v; });
    FT.birthsPeak = births.reduce(function (m, p) { return !m || p.v > m.v ? p : m; }, null);
  }
  function firstWith(c, key) { for (var i = 0; i < FT.years.length; i++) { var r = c.s[FT.years[i]]; if (r && r[key] != null) { return r; } } return null; }
  function lastWith(c, key) { for (var i = FT.years.length - 1; i >= 0; i--) { var r = c.s[FT.years[i]]; if (r && r[key] != null) { return r; } } return null; }
  FT.lastWith = lastWith;

  FT.series = function (code, key) {
    var c = FT.countries[code];
    return FT.years.map(function (y) { var r = c.s[y]; return { year: y, v: r ? r[key] : null }; });
  };
  FT.at = function (code, year) { var c = FT.countries[code]; return c ? c.s[year] || null : null; };
  FT.rankTfr = function (code, year) {
    var list = FT.byYear[year].filter(function (r) { return r.tfr != null; }).sort(function (a, b) { return a.tfr - b.tfr; });
    for (var i = 0; i < list.length; i++) { if (list[i].code === code) { return { rank: i + 1, of: list.length }; } }
    return null;
  };

  // ---- generated insights for a year (each points at a country the user can click) ----
  FT.insights = function (year) {
    var list = FT.byYear[year], w = FT.world[year], f = w.fits.u5, out = [];
    var t = list.filter(function (r) { return r.tfr != null && r.pop > 1e6; }).sort(function (a, b) { return a.tfr - b.tfr; });
    if (t.length) {
      var lo = t[0], hi = t[t.length - 1];
      out.push({ code: lo.code, tone: 'low', title: 'Lowest fertility', value: FT.fmtTfr(lo.tfr),
        text: FT.shortName(lo.name) + ' averages ' + FT.fmtTfr(lo.tfr) + ' births per woman' +
          (lo.tfr < 1.05 ? ', so each generation is about half the size of the last.' : ', far below the 2.1 replacement level.') });
      out.push({ code: hi.code, tone: 'high', title: 'Highest fertility', value: FT.fmtTfr(hi.tfr),
        text: FT.shortName(hi.name) + ' averages ' + FT.fmtTfr(hi.tfr) + ' births per woman' +
          (hi.u5 ? ', and 1 in ' + FT.oneIn(hi.u5) + ' children dies before age five.' : '.') });
    }
    if (f) {
      var resid = list.filter(function (r) { return r.u5 != null && r.tfr != null && r.pop > 1e6; })
        .map(function (r) { return { r: r, e: r.tfr - f.predict(r.u5) }; });
      var lowM = resid.filter(function (x) { return x.r.u5 <= FT.SDG_U5; }).sort(function (a, b) { return b.e - a.e; })[0];
      var hiM = resid.filter(function (x) { return x.r.u5 > FT.SDG_U5 * 1.6; }).sort(function (a, b) { return a.e - b.e; })[0];
      if (lowM && lowM.e > 0.4) {
        out.push({ code: lowM.r.code, tone: 'exception', title: 'Exception: low mortality, high fertility', value: FT.fmtTfr(lowM.r.tfr),
          text: FT.shortName(lowM.r.name) + ' loses only ' + FT.fmtRate(lowM.r.u5) + ' children per 1,000 births, yet has ' + FT.fmtTfr(lowM.r.tfr) +
            ' births per woman, ' + lowM.e.toFixed(1) + ' more than its mortality predicts.' });
      }
      if (hiM && hiM.e < -0.4) {
        out.push({ code: hiM.r.code, tone: 'exception', title: 'Exception: high mortality, low fertility', value: FT.fmtTfr(hiM.r.tfr),
          text: FT.shortName(hiM.r.name) + ' still loses ' + FT.fmtRate(hiM.r.u5) + ' children per 1,000 births, but fertility is already ' +
            FT.fmtTfr(hiM.r.tfr) + ', ' + Math.abs(hiM.e).toFixed(1) + ' below what its mortality predicts.' });
      }
    }
    if (year > FT.first) {
      var drops = list.filter(function (r) { return r.tfr != null && r.pop > 5e6; }).map(function (r) {
        var a = FT.at(r.code, FT.first);
        return a && a.tfr != null ? { r: r, a: a.tfr, d: (r.tfr - a.tfr) / a.tfr } : null;
      }).filter(Boolean).sort(function (a, b) { return a.d - b.d; });
      if (drops.length) {
        var d = drops[0];
        out.push({ code: d.r.code, tone: 'drop', title: 'Steepest fall since ' + FT.first, value: FT.fmtPct(d.d),
          text: FT.shortName(d.r.name) + ' went from ' + FT.fmtTfr(d.a) + ' to ' + FT.fmtTfr(d.r.tfr) + ' births per woman in ' + (year - FT.first) + ' years.' });
      }
    }
    return out;
  };
})();
