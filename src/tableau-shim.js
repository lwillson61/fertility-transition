// Standalone web copy only: stands in for the Tableau Extensions API and answers the app's two queries from
// snapshot.js. Groups by fields without a function and aggregates the rest, like VizQL Data Service.
(function () {
  'use strict';

  window.FT_STANDALONE = true;
  var F = window.FT_SNAPSHOT, idx = {};
  F.cols.forEach(function (c, i) { idx[c] = i; });
  function value(row, f) {
    var v = row[idx[f.fieldCaption]];
    if (f.function === 'YEAR') { return parseInt(String(v).slice(0, 4), 10); }
    return v;
  }
  function query(q) {
    var dims = q.fields.filter(function (f) { return !f.function || f.function === 'YEAR'; });
    var meas = q.fields.filter(function (f) { return f.function && f.function !== 'YEAR'; });
    var groups = {}, order = [];
    F.rows.forEach(function (row) {
      var key = dims.map(function (f) { return value(row, f); }).join('|');
      var g = groups[key];
      if (!g) {
        g = groups[key] = { row: row, acc: meas.map(function () { return { s: 0, n: 0 }; }) };
        order.push(key);
      }
      meas.forEach(function (f, i) { var v = row[idx[f.fieldCaption]]; if (v != null) { g.acc[i].s += v; g.acc[i].n += 1; } });
    });
    return order.map(function (k) {
      var g = groups[k], out = {};
      dims.forEach(function (f) { out[f.fieldAlias || f.fieldCaption] = value(g.row, f); });
      meas.forEach(function (f, i) {
        var a = g.acc[i];
        out[f.fieldAlias || f.fieldCaption] = !a.n ? null : f.function === 'AVG' ? a.s / a.n : f.function === 'COUNT' ? a.n : a.s;
      });
      return out;
    });
  }
  var ds = {
    name: 'World Fertility and Population',
    queryAsync: function (q) { return Promise.resolve({ data: query(q) }); }
  };
  window.tableau = {
    extensions: {
      initializeAsync: function () { return Promise.resolve(); },
      workbook: { getAllDataSourcesAsync: function () { return Promise.resolve([ds]); } }
    }
  };
})();
