// The OBS dock's page (see obs-dock.ts): its HTML, stylesheet and script,
// served as they are to OBS Studio's own browser. Plain script, no build
// step. Its words come from M3 with everything else it shows.

export const DOCK_HTML = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Scenes - M³</title>
<link rel="stylesheet" href="dock.css">
</head>
<body>
<div id="status" class="status" hidden>
  <div class="chip chip--live"><small id="liveTitle"></small><b id="live"></b></div>
  <div id="nextChip" class="chip" hidden><small id="nextTitle"></small><b id="next"></b></div>
</div>
<nav id="tabs" class="tabs" hidden></nav>
<main id="main">
  <div id="notice" class="notice"><b id="noticeTitle">M³</b><p id="noticeText"></p><div id="noticeActions" class="actions"></div></div>
  <div id="palette" class="palette" hidden><div id="grid" class="grid"></div></div>
  <div id="plan" class="plan" hidden></div>
</main>
<footer id="footer" hidden>
  <button id="next-shot" type="button"></button>
  <button id="edit" type="button"></button>
</footer>
<div id="tools" class="tools" hidden>
  <button id="recording" type="button"></button>
  <button id="streaming" type="button"></button>
  <div id="meter" class="meter"><small id="volume"></small><div class="track" id="track" role="meter" aria-valuemin="-60" aria-valuemax="0"><i id="cover"></i></div></div>
</div>
<button id="list" type="button" hidden></button>
<div id="modal" class="modal" hidden>
  <div class="box" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <div class="head"><b id="modalTitle"></b><button id="modalClose" type="button">×</button></div>
    <div id="choices" class="grid"></div>
  </div>
</div>
<script src="dock.js"></script>
</body>
</html>`;

export const DOCK_CSS = `
:root{color-scheme:dark;--bg:#1d1f26;--panel:#2b2e38;--line:#4a4f60;--ink:#f2f4fa;--soft:#b4bace;--blue:#4c8dff;--red:#e5484d;--amber:#e8a33d}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%}
body{margin:0;position:relative;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font:13px/1.35 "Segoe UI",system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none}
button{font:inherit;color:inherit;cursor:pointer}
button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.status{display:flex;gap:6px;padding:6px 6px 0;flex:none}
.chip{flex:1;min-width:0;background:var(--panel);border-radius:6px;padding:4px 8px}
.chip small{display:block;color:var(--soft);font-size:11px}
.chip b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip--live small{color:#ff8f92}
.tools{display:flex;gap:6px;padding:0 6px 6px;flex:none}
footer[hidden]+.tools{padding-top:6px;border-top:1px solid var(--line)}
.tools button{border:1px solid var(--line);background:var(--panel);border-radius:6px;padding:4px 8px;min-width:62px;min-height:34px;font-variant-numeric:tabular-nums;white-space:nowrap}
.tools button.on{background:var(--red);border-color:var(--red);color:#fff;font-weight:600}
.tools button small{display:block;font-size:11px;font-weight:400;line-height:1.2}
.tools button:disabled{opacity:.6;cursor:default}
.meter{flex:1;min-width:70px;background:var(--panel);border-radius:6px;padding:4px 8px;display:flex;flex-direction:column;justify-content:center;gap:4px}
.meter small{color:var(--soft);font-size:11px;line-height:1.2}
.track{position:relative;height:8px;border-radius:2px;overflow:hidden;background:linear-gradient(90deg,#3fae5a 0 66.7%,#e8c13d 66.7% 85%,#e5484d 85%)}
.track i{position:absolute;inset:0 0 0 auto;width:100%;background:#14161c;transition:width .12s linear}
.tabs{display:flex;flex-wrap:wrap;gap:4px;padding:6px 6px 0;flex:none}
.tabs button{border:1px solid var(--line);background:none;border-radius:6px;padding:4px 8px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tabs button[aria-pressed=true]{background:var(--ink);color:#14161c;border-color:var(--ink);font-weight:600}
.tabs button.over{background:var(--amber);color:#14161c}
main{flex:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.palette{flex:1;min-height:0;min-width:0;overflow-y:auto;padding:6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:5px}
.scene{border:1px solid var(--line);background:var(--panel);border-radius:6px;min-height:34px;padding:4px 7px;text-align:start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600;max-width:100%}
.scene:hover{border-color:var(--blue)}
.scene.live{background:var(--red);border-color:var(--red);color:#fff}
.scene.next{outline:2px dashed var(--amber);outline-offset:-2px}
.scene.missing{color:#ff8f92;border-color:var(--red)}
.scene.held{opacity:.35}
.plan{flex:1;min-height:0;min-width:0;overflow-y:auto;padding:6px}
.wide .rows{columns:270px;column-gap:10px}
.plan h3{margin:8px 0 4px;font-size:12px;font-weight:600;color:var(--soft);display:flex;align-items:center;gap:4px;break-after:avoid}
.plan h3 span{flex:1;min-width:0}
.plan h3 button{border:1px solid var(--line);background:var(--panel);border-radius:5px;width:28px;height:26px;padding:0}
.plan h3 button:disabled{opacity:.4;cursor:default}
.part{background:#252832;border-radius:6px;padding:5px 7px 6px;break-inside:avoid;border:1px solid transparent}
.part.here{border-color:var(--ink)}
.part{display:flex;flex-wrap:wrap;align-items:center;gap:4px 8px}
.part>b{flex:1 1 110px;min-width:0;font-weight:600}
.shots{display:flex;flex-wrap:wrap;gap:5px;justify-content:flex-end;margin-left:auto;min-width:0;max-width:100%}
.shot{display:flex;max-width:100%;min-width:0}
.shot .scene.here{outline:2px solid var(--ink);outline-offset:-2px}
.arranging .shot .scene{border-radius:6px 0 0 6px;cursor:grab}
.shot .x{border:1px solid var(--line);border-left:0;background:var(--panel);border-radius:0 6px 6px 0;width:26px;padding:0;color:var(--soft)}
.shot.before{box-shadow:-4px 0 0 var(--amber)}
.add{border:1px dashed var(--soft);background:none;border-radius:6px;width:34px;min-height:34px;padding:0;color:var(--ink);font-size:18px;line-height:1}
.add:hover{border-color:var(--blue);background:var(--panel)}
.how{margin:0 0 6px;color:var(--soft)}
.over{border-color:var(--amber)!important;background:#4a3a1c!important}
.trans{display:flex;align-items:center;gap:6px;padding:3px 7px;color:var(--soft);font-size:12px;break-inside:avoid;border:1px solid transparent;border-radius:6px;min-height:10px}
.trans .scene{min-height:26px;font-size:12px;font-weight:500;padding:2px 7px}
.trans>span:first-child{margin-right:auto}
.trans .add{width:26px;min-height:26px;font-size:15px}
.between{border:1px solid var(--line);margin-bottom:4px;font-size:13px}
.modal{position:absolute;inset:0;z-index:8;background:#000a;display:flex;align-items:center;justify-content:center;padding:10px}
.box{background:var(--bg);border:1px solid var(--line);border-radius:8px;width:100%;max-width:520px;max-height:100%;display:flex;flex-direction:column}
.head{display:flex;align-items:center;gap:8px;padding:8px 8px 8px 10px}
.head b{flex:1;min-width:0}
.head button{border:1px solid var(--line);background:var(--panel);border-radius:6px;width:32px;height:32px;padding:0;font-size:16px}
.box .grid{overflow-y:auto;padding:2px 10px 10px}
.auto .scene{border-style:dashed}
.ghost{position:fixed;z-index:9;pointer-events:none;background:var(--blue);color:#fff;border-radius:6px;padding:6px 10px;font-weight:600;box-shadow:0 4px 14px #0009}
.notice{text-align:center;padding:12px 6px}
.notice p{margin:4px 0 10px;color:var(--soft)}
.actions{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.actions button,footer button{border:1px solid var(--line);background:var(--panel);border-radius:6px;padding:7px 10px}
.actions button:first-child{background:var(--blue);border-color:var(--blue);color:#08132b;font-weight:600}
.actions button.stop:first-child{background:var(--red);border-color:var(--red);color:#fff}
footer{flex:none;display:flex;gap:6px;padding:6px;border-top:1px solid var(--line)}
footer button{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#next-shot{flex:3;background:var(--blue);border-color:var(--blue);color:#08132b;font-weight:600;text-align:start;min-height:40px;padding:3px 10px}
#next-shot small{display:block;font-weight:400;overflow:hidden;text-overflow:ellipsis}
#list{border:1px solid var(--line);background:var(--panel);border-radius:6px;width:40px;padding:0;font-size:18px}
.snug{display:grid;grid-template:"status" auto "tabs" auto "main" minmax(0,1fr) "footer" auto "tools" auto/minmax(0,1fr);padding:4px 4px 0}
.snug .status{grid-area:status;padding:0;gap:4px}
.snug .chip{padding:2px 7px;display:flex;align-items:baseline;gap:6px}
.snug .chip small{flex:none}
.snug .chip b{min-width:0}
.snug .tools{grid-area:tools;padding:0 0 4px;gap:4px}
.snug footer[hidden]+.tools{padding-top:4px}
.snug .tools button{min-width:52px;padding:2px 6px}
.snug .meter{padding:3px 7px}
.snug .tabs{grid-area:tabs;padding:4px 0 0}
.snug .tabs button{flex:1;padding:2px 8px}
.snug main{grid-area:main}
.snug .plan,.snug .palette{padding:4px 0}
.snug footer{grid-area:footer;padding:4px 0}
.snug footer button{padding:2px 9px}
.snug #next-shot{min-height:38px;line-height:1.25}
.snug .part{padding:3px 6px}
.snug .scene{min-height:28px;padding:2px 6px}
.snug .add{width:28px;min-height:28px}
.compact{display:grid;grid-template:"status footer tools tabs" auto "main main main main" minmax(0,1fr)/minmax(0,auto) minmax(0,1fr) auto auto;column-gap:5px;padding:4px}
.compact .status{grid-area:status;padding:0;max-width:300px}
.compact .chip{padding:2px 8px;min-width:80px}
.compact .tools,.compact footer[hidden]+.tools{grid-area:tools;padding:0;gap:4px;border:0}
.compact .tools button{min-width:54px;padding:2px 7px}
.compact .meter{flex:0 0 76px;min-width:0;padding:2px 8px}
.compact .tabs{grid-area:tabs;padding:0;align-items:center;flex-wrap:nowrap}
.compact .tabs button{padding:3px 8px}
.compact main{grid-area:main}
.compact .plan,.compact .palette{padding:4px 0 0}
.compact footer{grid-area:footer;padding:0;border:0}
.compact footer button{padding:1px 10px}
.compact #next-shot{min-height:38px;line-height:1.25}
.compact #edit{flex:0 1 auto}
.compact .notice{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 10px;padding:4px;overflow-y:auto;text-align:start}
.compact .notice p{margin:0;flex:0 1 auto}
.compact .actions button{padding:4px 10px}
.compact .modal{padding:4px}
.row .notice{flex-wrap:nowrap;height:100%;padding:0 4px}
.row .notice b{line-height:1.2}
.row .notice p{min-width:0;max-height:2.5em;overflow:hidden;font-size:12px;line-height:1.25}
.row .actions{flex:none;flex-wrap:nowrap}
.row.slim .notice p{display:none}
.mini #list{grid-area:list}
.mini #edit{display:none}
.mini.bar{grid-template:"status footer tools list" minmax(0,1fr)/minmax(0,auto) minmax(0,1fr) auto auto}
.mini.bar .status,.mini.bar footer{align-items:stretch}
.mini.bar .chip{display:flex;flex-direction:column;justify-content:center}
.mini.bar main,.mini.bar .tabs{display:none}
.mini.open{grid-template:"tabs main list" minmax(0,1fr)/auto minmax(0,1fr) auto}
.mini.open .status,.mini.open .tools,.mini.open footer{display:none}
.mini.open .tabs{flex-direction:column;align-items:stretch;justify-content:center}
.mini.open .plan,.mini.open .palette{padding:0}
.mini .modal{padding:0}
.mini .box{max-width:none;height:100%;flex-direction:row-reverse}
.mini .head{padding:4px;align-items:stretch}
.mini .head b{display:none}
.mini .head button{height:auto;width:40px}
.mini .box .grid{flex:1;padding:4px;align-content:start}
.slim.compact .meter,.slim.mini.bar .chip--live{display:none}
.narrow.compact .tools button{min-width:0;padding:2px 5px}
`;

export const DOCK_JS = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var DRAG_PX = 6;
  var EDGE_PX = 36;
  var EDGE_WAIT_MS = 350;
  var WIDE_PX = 560;
  // Shorter than this, what's live, the next shot and the tabs share one row.
  var COMPACT_PX = 260;
  // Shorter than this, everything is closer together.
  var SNUG_PX = 500;
  // Shorter still, or without the width for that: only the row, and a button
  // that opens the list in its place.
  var MINI_PX = 130;
  var COMPACT_WIDTH_PX = 520;
  var SLIM_PX = 440;
  var NARROW_PX = 300;
  // A question about the recording or the stream left alone goes away.
  var CONFIRM_MS = 10000;
  var root = $('main').parentElement;
  var state = null;
  var online = false;
  var song = null;
  var tab = 'meeting';
  var arranging = false;
  var compact = false;
  var mini = false;
  var listOpen = false;
  // Where the meeting is in the plan: the key of the shot last picked in it.
  var here = '';
  var hereBefore = '';
  // What the scene picked in the modal is for, while it's open.
  var adding = null;
  var opener = '';
  // The output to start or stop, once confirmed.
  var confirming = null;
  var confirmTimer = 0;
  var drag = null;
  var justDragged = false;

  function send(command) {
    fetch('command', {
      body: JSON.stringify(command),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST'
    }).catch(function () {});
  }

  function make(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
  }

  function button(label, onClick, className) {
    var el = make('button', className, label);
    el.type = 'button';
    el.addEventListener('click', function () { if (!justDragged) onClick(); });
    return el;
  }

  function fill(el, children) {
    el.replaceChildren.apply(el, children);
  }

  function sceneOf(id) {
    return state.scenes.filter(function (s) { return s.id === id; })[0];
  }

  function partOf(id) {
    return state.parts.filter(function (p) { return p.id === id; })[0];
  }

  // Changes show at once; M3 sends them back too.
  function setPart(id, shots) {
    partOf(id).shots = shots;
    send({ part: id, scenes: shots, type: 'set-part' });
    render();
  }

  function setTransition(id, scene) {
    if (id) {
      var usual = scene === state.transition;
      partOf(id).transition = scene;
      send({ part: id, scene: usual ? null : scene, type: 'set-part-transition' });
    } else {
      state.parts.forEach(function (part) {
        if (part.transition !== null && part.transition === state.transition) part.transition = scene;
      });
      state.transition = scene;
      send({ scene: scene, type: 'set-transition' });
    }
    render();
  }

  function put(target, scene, from) {
    if (target.chairman) {
      // Where it goes is up to M3.
      send({ scene: scene, type: 'set-chairman' });
      return;
    }
    if (target.transition !== undefined) {
      setTransition(target.transition, scene);
      return;
    }
    var shots = partOf(target.part).shots.slice();
    var index = target.index === undefined ? shots.length : target.index;
    if (from && from.part === target.part) {
      shots.splice(from.index, 1);
      if (from.index < index) index--;
    } else if (from) {
      var others = partOf(from.part).shots.slice();
      others.splice(from.index, 1);
      setPart(from.part, others);
    }
    shots.splice(index, 0, scene);
    setPart(target.part, shots);
  }

  // The plan as one list, for the next button: each part's shots, the
  // transition and the chairman, but not the same scene twice in a row.
  function steps() {
    var list = [];
    function add(part, key, label, scene, always) {
      if (!scene || !sceneOf(scene)) return;
      var before = list[list.length - 1];
      if (!always && before && before.scene === scene) return;
      list.push({ key: part.id + key, label: label, scene: scene });
    }
    state.parts.forEach(function (part) {
      add(part, '#lead', part.label, part.lead);
      part.shots.forEach(function (scene, index) {
        add(part, '#' + index, part.label, scene);
      });
      // The song comes before this one.
      add(part, '#after', part.label, part.after, true);
      add(part, '>', state.text.transition, part.transition);
      add(part, '>chairman', state.text.chairman, part.chairman);
    });
    return list;
  }

  // The place in the plan can be a scene left out above (clicked by hand).
  function nextStep() {
    var list = steps();
    var keys = list.map(function (step) { return step.key; });
    // While a song plays, the scene after it is next.
    var after = keys.indexOf(here.replace(/#song$/, '#after'));
    if (after >= 0 && keys[after] !== here) return list[after];
    var index = keys.indexOf(here);
    if (index >= 0 || !here) return list[index + 1];
    var order = state.parts.map(function (part) { return part.id; });
    var at = order.indexOf(here.split(/[#>]/)[0]);
    return list.filter(function (step) {
      return order.indexOf(step.key.split(/[#>]/)[0]) > at;
    })[0];
  }

  function go(key, scene) {
    hereBefore = here;
    here = key;
    listOpen = false;
    send({ scene: scene, type: 'pick' });
    render();
    var el = document.querySelector('.scene.here');
    if (el) el.closest('.part,.trans').scrollIntoView({ block: 'nearest' });
  }

  // M3 shows the scene after a song by itself: the plan goes along, unless
  // something else in it was picked meanwhile.
  function followSong() {
    if (state.song === song) return;
    if (song && here === song + '#song') here = song + '#after';
    if (state.song) here = state.song + '#song';
    song = state.song;
  }

  function notice(title, text, actions) {
    $('notice').hidden = false;
    $('noticeTitle').textContent = title;
    $('noticeText').textContent = text;
    $('notice').title = text;
    fill($('noticeActions'), actions || []);
  }

  // In the plan (with a key), only the shot the meeting is at shows as live:
  // the same scene can be in many parts.
  function sceneButton(id, onClick, key) {
    var item = sceneOf(id);
    var el = button(item.label, onClick, 'scene');
    el.title = item.label;
    el.dataset.scene = id;
    if (!arranging && (key === undefined || key === here)) {
      el.classList.toggle('live', item.label === state.live);
      el.classList.toggle('next', !!state.next && state.next.sceneId === id);
    }
    el.classList.toggle('missing', item.missing);
    return el;
  }

  function removeButton(label, onClick) {
    var el = button('×', onClick, 'x');
    el.title = state.text.remove;
    el.setAttribute('aria-label', state.text.remove + ': ' + label);
    return el;
  }

  function openModal(target, title) {
    adding = target;
    opener = JSON.stringify(target);
    $('modalTitle').textContent = title;
    render();
    var first = $('choices').firstElementChild;
    if (first) first.focus();
  }

  function closeModal() {
    if (!adding) return;
    adding = null;
    render();
    var el = document.querySelector('.add[data-target=' + JSON.stringify(opener) + ']');
    if (el) el.focus({ preventScroll: true });
  }

  function shot(id, key, onRemove) {
    var wrap = make('div', 'shot');
    var el = sceneButton(id, function () { if (!arranging) go(key, id); }, key);
    el.classList.toggle('here', !arranging && key === here);
    wrap.append(el);
    if (arranging && onRemove) wrap.append(removeButton(sceneOf(id).label, onRemove));
    return wrap;
  }

  // The chairman's scene, or the stage after a song: M3's own, so it can't be
  // moved or removed.
  function autoShot(part, key, scene) {
    if (!scene || !sceneOf(scene)) return [];
    var wrap = shot(scene, part.id + key);
    wrap.classList.add('auto');
    wrap.firstElementChild.title = sceneOf(scene).label + ' (' + state.text.automatic + ')';
    return [wrap];
  }

  // Opens the modal with every scene, to add one here.
  function addButton(target, label) {
    var title = state.text.addShot + ': ' + label;
    var el = button('+', function () { openModal(target, title); }, 'add');
    el.title = state.text.addShot;
    el.setAttribute('aria-label', title);
    el.dataset.target = JSON.stringify(target);
    return el;
  }

  // The scene for every change of parts, or the chairman's.
  function usualRow(kind) {
    var target = kind === 'chairman' ? { chairman: true } : { transition: '' };
    var scene = state[kind];
    var row = make('div', 'trans between');
    if (kind === 'chairman') row.dataset.chairman = '';
    else row.dataset.transition = '';
    row.append(make('span', '', state.text[kind]));
    if (scene && sceneOf(scene)) {
      row.append(shot(scene, kind, function () { put(target, ''); }));
    } else {
      row.append(make('span', 'none', state.text.noTransition));
    }
    row.append(addButton(target, state.text[kind]));
    return row;
  }

  // The change to the next part: the transition, then the chairman.
  function transitionRow(part) {
    var open = arranging && part.transition !== null;
    var has = part.transition && sceneOf(part.transition);
    var chairman = autoShot(part, '>chairman', part.chairman);
    if (!has && !chairman.length && !open) return [];
    var row = make('div', 'trans');
    if (part.transition !== null) row.dataset.transition = part.id;
    row.append(make('span', '', '↓ ' + (has || open ? state.text.transition : state.text.chairman)));
    if (has) {
      row.append(shot(part.transition, part.id + '>', function () { setTransition(part.id, ''); }));
    } else if (open) {
      row.append(make('span', 'none', state.text.noTransition));
    }
    row.append.apply(row, chairman);
    if (open) row.append(addButton({ transition: part.id }, state.text.transition));
    return [row];
  }

  function countButton(id, by, label, sign) {
    var info = state.sections[id];
    var el = button(sign, function () {
      send({ count: info.count + by, section: id, type: 'set-part-count' });
    });
    el.title = label;
    el.setAttribute('aria-label', label + ': ' + info.label);
    el.disabled = info.count + by < 1 || info.count + by > info.max;
    return el;
  }

  function renderPlan() {
    var rows = [];
    var current = null;
    if (arranging) rows.push(make('p', 'how', state.text.howTo));
    if (arranging) rows.push(usualRow('transition'));
    if (arranging || !state.chairman) rows.push(usualRow('chairman'));
    state.parts.forEach(function (part) {
      if (part.section && part.section !== current) {
        var info = state.sections[part.section];
        var heading = make('h3');
        heading.append(make('span', '', info.label));
        if (arranging && info.count) {
          heading.append(
            countButton(part.section, -1, state.text.removePart, '−'),
            countButton(part.section, 1, state.text.addPart, '+')
          );
        }
        rows.push(heading);
      }
      current = part.section || current;
      var row = make('section', 'part');
      row.dataset.part = part.id;
      row.classList.toggle('here', !arranging && here.indexOf(part.id + '#') === 0);
      row.append(make('b', '', part.label));
      var shots = make('div', 'shots');
      shots.append.apply(shots, autoShot(part, '#lead', part.lead));
      part.shots.forEach(function (scene, index) {
        // Not in OBS now (another scene collection): kept, not shown.
        if (!sceneOf(scene)) return;
        var el = shot(scene, part.id + '#' + index, function () {
          setPart(part.id, part.shots.filter(function (_, i) { return i !== index; }));
        });
        el.dataset.index = index;
        shots.append(el);
      });
      shots.append.apply(shots, autoShot(part, '#after', part.after));
      shots.append(addButton({ part: part.id }, part.label));
      row.append(shots);
      rows.push(row);
      rows.push.apply(rows, transitionRow(part));
    });
    var list = make('div', 'rows');
    fill(list, rows);
    fill($('plan'), [list]);
  }

  function ask(output) {
    clearTimeout(confirmTimer);
    confirming = output && { active: state.outputs[output].startedAt === null, output: output };
    if (output) confirmTimer = setTimeout(function () { ask(null); }, CONFIRM_MS);
    render();
  }

  function clock(startedAt) {
    var seconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    var hours = Math.floor(seconds / 3600);
    return (hours ? hours + ':' : '') + pad(Math.floor(seconds / 60) % 60) + ':' + pad(seconds % 60);
  }

  function renderTools() {
    if (!state || $('tools').hidden) return;
    ['recording', 'streaming'].forEach(function (output) {
      var info = state.outputs[output];
      var el = $(output);
      var on = info.startedAt !== null;
      var label = state.text[output + (on ? 'Stop' : 'Start')];
      el.disabled = info.busy;
      el.classList.toggle('on', on);
      el.title = label;
      el.setAttribute('aria-label', label);
      fill(el, [
        make('small', '', state.text[output]),
        document.createTextNode(info.busy ? '…' : on ? clock(info.startedAt) : '●')
      ]);
    });
    $('volume').textContent = state.text.volume;
    $('track').setAttribute('aria-label', state.text.volume);
  }

  function showLevel(level) {
    var db = level ? level.db : -60;
    $('cover').style.width = -db / 0.6 + '%';
    $('track').setAttribute('aria-valuenow', db);
    $('meter').title = level ? level.name + ': ' + db + ' dB' : '';
  }

  function renderTabs() {
    var tabs = [['meeting', state.text.meeting], ['all', state.text.all]];
    fill($('tabs'), tabs.map(function (item) {
      var el = button(item[1], function () { tab = item[0]; render(); });
      el.setAttribute('aria-pressed', String(tab === item[0]));
      return el;
    }));
  }

  function render() {
    if (drag && drag.ghost) return;
    var text = state ? state.text : null;
    var ready = online && !!state && state.connection === 'connected';
    // It changed meanwhile, in OBS or by itself.
    if (!ready || (confirming && (state.outputs[confirming.output].startedAt === null) !== confirming.active)) confirming = null;
    var asking = ready && (!!state.question || !!confirming);
    var planned = ready && state.parts.length > 0;
    if (!planned) arranging = false;
    if (!planned || asking || (adding && adding.part && !partOf(adding.part))) adding = null;
    $('modal').hidden = !adding;
    var meeting = tab === 'meeting' || arranging;
    root.classList.toggle('arranging', arranging);
    $('status').hidden = !ready;
    $('tools').hidden = !ready || (mini && asking);
    $('tabs').hidden = !ready || asking || arranging;
    $('palette').hidden = !ready || asking || meeting;
    $('plan').hidden = !planned || asking || !meeting;
    $('notice').hidden = true;
    // In the smallest size: the row, or the list (or a question) in its place.
    var bar = mini && planned && !asking && !listOpen;
    $('footer').hidden = !planned || asking || (!meeting && !compact);
    root.classList.toggle('bar', bar);
    root.classList.toggle('open', mini && !bar);
    $('list').hidden = !mini || !planned || asking;
    if (planned) {
      $('list').textContent = bar ? '☰' : '×';
      $('list').title = bar ? text.meeting : text.close;
      $('list').setAttribute('aria-label', $('list').title);
    }
    if (!online || !state) {
      notice('M³', text ? text.offline : '…');
      return;
    }
    document.documentElement.lang = state.locale;
    if (!ready) {
      notice(text.notConnected, text.notConnectedExplain, [
        button(text.reconnect, function () { send({ type: 'reconnect' }); })
      ]);
      return;
    }
    $('liveTitle').textContent = '● ' + text.live;
    $('live').textContent = state.live || '—';
    $('nextChip').hidden = !state.next;
    root.classList.toggle('media', !!state.next);
    $('nextTitle').textContent = text.next;
    $('next').textContent = state.next ? state.next.label : '';
    renderTools();
    if (confirming) {
      var label = text[confirming.output + (confirming.active ? 'Start' : 'Stop')];
      notice(label, text.confirm, [
        button(label, function () {
          send({ active: confirming.active, output: confirming.output, type: 'set-output' });
          ask(null);
        }, confirming.active ? '' : 'stop'),
        button(text.cancel, function () { ask(null); })
      ]);
      return;
    }
    if (asking) {
      notice(text.questionTitle, state.question.text, [
        button(text.keepStage, function () {
          here = hereBefore;
          send({ type: 'keep-stage' });
        }),
        button(state.question.use, function () { send({ type: 'skip-stage' }); })
      ]);
      return;
    }
    renderTabs();
    fill($('grid'), state.scenes.map(function (item) {
      return sceneButton(item.id, function () {
        send({ scene: item.id, type: 'pick' });
        listOpen = false;
        render();
      });
    }));
    $('modalClose').title = text.close;
    $('modalClose').setAttribute('aria-label', text.close);
    var focused = document.activeElement && document.activeElement.dataset.choice;
    fill($('choices'), !adding ? [] : state.scenes.map(function (item) {
      var el = button(item.label, function () {
        var target = adding;
        put(target, item.id);
        closeModal();
      }, 'scene');
      el.title = item.label;
      el.dataset.choice = item.id;
      return el;
    }));
    if (adding && focused) {
      Array.from($('choices').children).forEach(function (el) {
        if (el.dataset.choice === focused) el.focus();
      });
    }
    if (!planned) {
      if (meeting) notice(text.meeting, text.noMeeting);
      return;
    }
    renderPlan();
    $('edit').textContent = arranging ? text.done : text.arrange;
    var step = arranging ? null : nextStep();
    $('next-shot').hidden = !step;
    if (step) fill($('next-shot'), [
      make('small', '', text.nextShot + ' · ' + step.label),
      document.createTextNode(sceneOf(step.scene).label)
    ]);
  }

  // Dragging, only while arranging: a shot in the plan, onto a part, a shot (to go before it) or a transition. Pointer events
  // rather than HTML drag and drop, which OBS's browser may not pass on to a
  // dock.
  function clearMarks() {
    document.querySelectorAll('.over,.before').forEach(function (el) {
      el.classList.remove('over', 'before');
    });
  }

  // Between two rows, or on a heading: the closest one.
  function nearestRow() {
    var best = null;
    var bestDistance = Infinity;
    document.querySelectorAll('#plan [data-part],#plan [data-transition],#plan [data-chairman]').forEach(function (el) {
      var box = el.getBoundingClientRect();
      var distance = Math.hypot(
        Math.max(box.left - drag.x, 0, drag.x - box.right),
        Math.max(box.top - drag.y, 0, drag.y - box.bottom)
      );
      if (distance < bestDistance) { best = el; bestDistance = distance; }
    });
    return best;
  }

  function findTarget() {
    var el = document.elementFromPoint(drag.x, drag.y);
    if (!el || !el.closest('#plan')) return null;
    if (!el.closest('[data-transition],[data-part],[data-chairman]')) el = nearestRow();
    var usual = el.closest('[data-chairman]');
    if (usual) return { el: usual, mark: 'over', to: { chairman: true } };
    var row = el.closest('[data-transition]');
    if (row) return { el: row, mark: 'over', to: { transition: row.dataset.transition } };
    var part = el.closest('[data-part]');
    var before = el.closest('[data-index]');
    if (before) {
      return { el: before, mark: 'before', to: { index: Number(before.dataset.index), part: part.dataset.part } };
    }
    return { el: part, mark: 'over', to: { part: part.dataset.part } };
  }

  function markTarget() {
    clearMarks();
    var target = findTarget();
    if (target) target.el.classList.add(target.mark);
  }

  // The list scrolls while something is held near its top or bottom.
  function scrollPlan() {
    var plan = $('plan');
    var box = plan.getBoundingClientRect();
    if (drag.x < box.left || drag.x > box.right) return;
    var by = 0;
    if (drag.y > box.bottom - EDGE_PX) by = 9;
    else if (drag.y > box.top && drag.y < box.top + EDGE_PX) by = -9;
    // Not at once: a shot near the edge can be meant for the row there.
    if (!by) drag.edgeSince = 0;
    else if (!drag.edgeSince) drag.edgeSince = Date.now();
    if (!by || Date.now() - drag.edgeSince < EDGE_WAIT_MS) return;
    plan.scrollTop += by;
    markTarget();
  }

  function endDrag() {
    if (!drag) return;
    if (drag.ghost) {
      drag.ghost.remove();
      clearInterval(drag.timer);
      justDragged = true;
      setTimeout(function () { justDragged = false; }, 0);
    }
    drag = null;
    clearMarks();
    render();
  }

  $('main').addEventListener('pointerdown', function (event) {
    var el = event.target.closest('[data-scene]');
    if (!arranging || !el || el.closest('.auto') || event.button !== 0 || event.pointerType === 'touch') return;
    var index = el.closest('[data-index]');
    var part = el.closest('[data-part]');
    drag = {
      el: el,
      from: index && part ? { index: Number(index.dataset.index), part: part.dataset.part } : null,
      scene: el.dataset.scene,
      startX: event.clientX,
      startY: event.clientY
    };
  });
  window.addEventListener('pointermove', function (event) {
    if (!drag) return;
    drag.x = event.clientX;
    drag.y = event.clientY;
    if (!drag.ghost) {
      if (Math.hypot(drag.x - drag.startX, drag.y - drag.startY) < DRAG_PX) return;
      drag.ghost = make('div', 'ghost', drag.el.textContent);
      drag.el.classList.add('held');
      drag.timer = setInterval(scrollPlan, 30);
      root.append(drag.ghost);
    }
    drag.ghost.style.left = drag.x + 10 + 'px';
    drag.ghost.style.top = drag.y + 10 + 'px';
    markTarget();
  });
  window.addEventListener('pointerup', function () {
    if (!drag) return;
    if (!drag.ghost) { drag = null; return; }
    var target = findTarget();
    var scene = drag.scene;
    var from = drag.from;
    endDrag();
    if (target) put(target.to, scene, target.to.part ? from : null);
  });
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('blur', endDrag);
  window.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    if (drag) endDrag();
    else closeModal();
  });

  $('modalClose').addEventListener('click', closeModal);
  $('modal').addEventListener('click', function (event) {
    if (event.target === $('modal')) closeModal();
  });
  $('recording').addEventListener('click', function () { ask('recording'); });
  $('streaming').addEventListener('click', function () { ask('streaming'); });
  setInterval(renderTools, 1000);
  $('edit').addEventListener('click', function () { arranging = !arranging; render(); });
  $('next-shot').addEventListener('click', function () {
    var step = nextStep();
    if (step) go(step.key, step.scene);
  });

  $('list').addEventListener('click', function () {
    listOpen = !listOpen;
    render();
    var el = listOpen && document.querySelector('#plan .scene.here');
    if (el) el.closest('.part,.trans').scrollIntoView({ block: 'nearest' });
  });

  new ResizeObserver(function () {
    var width = root.clientWidth;
    var height = root.clientHeight;
    var was = [compact, mini].join();
    var wasMini = mini;
    compact = height < COMPACT_PX;
    mini = compact && (height < MINI_PX || width < COMPACT_WIDTH_PX);
    $('main').classList.toggle('wide', width >= WIDE_PX);
    root.classList.toggle('compact', compact);
    root.classList.toggle('snug', !compact && height < SNUG_PX);
    root.classList.toggle('mini', mini);
    root.classList.toggle('row', height < MINI_PX);
    root.classList.toggle('slim', width < SLIM_PX);
    root.classList.toggle('narrow', width < NARROW_PX);
    if (was === [compact, mini].join()) return;
    // No room to arrange anything there.
    if (mini) arranging = false;
    if (mini !== wasMini) listOpen = false;
    render();
  }).observe(root);

  function connect() {
    var source = new EventSource('events');
    source.onmessage = function (event) {
      online = true;
      state = JSON.parse(event.data);
      followSong();
      render();
    };
    source.addEventListener('level', function (event) { showLevel(JSON.parse(event.data)); });
    source.onerror = function () {
      online = false;
      showLevel(null);
      render();
      // A stream refused outright isn't tried again by the browser itself.
      source.close();
      setTimeout(connect, 2000);
    };
  }
  render();
  connect();
})();
`;
