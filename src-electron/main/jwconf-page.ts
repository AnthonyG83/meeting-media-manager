// The JWConf dock's page: who's connected to the meeting through JWConf, for
// OBS Studio's Custom Browser Docks. Served next to the scene dock (see
// obs-dock.ts), which it takes its looks from.

export const JWCONF_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>JWConf - M³</title>
<link rel="stylesheet" href="jwconf.css">
</head>
<body>
<div id="sum" class="sum" hidden><b id="count"></b><span id="attending"></span><span id="callers"></span></div>
<p id="message" class="message" role="status"></p>
<div id="list" class="list" hidden>
  <table>
    <thead><tr><th id="nameTitle"></th><th id="deviceTitle"></th><th id="startTitle"></th><th id="countTitle"></th></tr></thead>
    <tbody id="rows"></tbody>
  </table>
</div>
<script src="jwconf.js"></script>
</body>
</html>`;

export const JWCONF_CSS = `
:root{color-scheme:dark;--bg:#1d1f26;--line:#4a4f60;--ink:#f2f4fa;--soft:#b4bace}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%}
body{margin:0;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font:13px/1.3 "Segoe UI",system-ui,-apple-system,sans-serif}
.sum{flex:none;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 5px;padding:5px 8px;border-bottom:1px solid var(--line);color:var(--soft)}
.sum b{font-size:22px;line-height:1.1;color:var(--ink);font-variant-numeric:tabular-nums}
#callers{margin-inline-start:auto}
.message{margin:0;padding:12px 8px;color:var(--soft)}
.message:empty{display:none}
.list{flex:1;min-height:0;overflow-y:auto;scrollbar-width:thin;scrollbar-color:#5b6178 transparent}
table,tbody{display:block}
thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
tbody tr{display:grid;grid-template:"name count" auto "device start" auto/minmax(0,1fr) auto;gap:0 8px;padding:5px 8px;border-bottom:1px solid #2f3340}
td{padding:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--soft)}
td.name{grid-area:name;font-weight:600;color:var(--ink)}
td.device{grid-area:device}
td.start{grid-area:start;text-align:end;font-variant-numeric:tabular-nums}
td.count{grid-area:count;text-align:end;font-weight:600;color:var(--ink);font-variant-numeric:tabular-nums}
@media(min-width:400px){
thead{position:sticky;top:0;width:auto;height:auto;clip-path:none;display:block;background:var(--bg)}
thead tr,tbody tr{display:grid;grid-template:"name device start count" auto/minmax(0,1.2fr) minmax(0,1fr) 88px 74px;gap:0 10px;padding:5px 8px}
th{padding:0;text-align:start;font-weight:400;color:var(--soft);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
th:nth-child(n+3){text-align:end}
}
`;

export const JWCONF_JS = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var COLUMNS = ['name', 'device', 'start', 'count'];
  var texts = {};

  function message(text) {
    if ($('message').textContent !== text) $('message').textContent = text || '';
  }

  function row(viewer) {
    var tr = document.createElement('tr');
    COLUMNS.forEach(function (column) {
      var cell = tr.insertCell();
      cell.className = column;
      cell.textContent = viewer[column];
      cell.title = texts[column] + ': ' + viewer[column];
    });
    return tr;
  }

  function show(state) {
    texts = state.texts;
    var ready = state.status === 'connected';
    $('sum').hidden = !ready;
    $('list').hidden = !ready;
    message(ready ? (state.viewers.length ? '' : texts.empty) : texts[state.status]);
    if (!ready) return;
    $('count').textContent = state.count;
    $('attending').textContent = texts.attending;
    $('callers').textContent = texts.callers + ': ' + state.viewers.length;
    COLUMNS.forEach(function (column) {
      $(column + 'Title').textContent = texts[column];
    });
    var top = $('list').scrollTop;
    $('rows').replaceChildren.apply($('rows'), state.viewers.map(row));
    $('list').scrollTop = top;
  }

  var source = new EventSource('jwconf-events');
  source.onmessage = function (event) { show(JSON.parse(event.data)); };
  source.onerror = function () {
    // It connects again by itself once M³ is back. The list may be old by then.
    $('sum').hidden = true;
    $('list').hidden = true;
    message(texts.waiting || 'M³…');
  };
})();
`;
