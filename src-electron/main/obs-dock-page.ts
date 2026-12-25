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
  <div id="grid" class="grid" hidden></div>
</main>
<div id="remove" class="remove" hidden></div>
<footer id="footer" hidden>
  <button id="edit" type="button"></button>
  <button id="record" type="button"></button>
</footer>
<script src="dock.js"></script>
</body>
</html>`;

export const DOCK_CSS = `
:root{color-scheme:dark;--bg:#1d1f26;--panel:#2b2e38;--line:#4a4f60;--ink:#f2f4fa;--soft:#b4bace;--blue:#4c8dff;--red:#e5484d;--amber:#e8a33d}
*{box-sizing:border-box}
[hidden]{display:none!important}
html,body{height:100%}
body{margin:0;display:flex;flex-direction:column;background:var(--bg);color:var(--ink);font:13px/1.35 "Segoe UI",system-ui,-apple-system,sans-serif;user-select:none;-webkit-user-select:none}
button{font:inherit;color:inherit;cursor:pointer}
button:focus-visible{outline:2px solid #fff;outline-offset:1px}
.status{display:flex;gap:6px;padding:6px 6px 0;flex:none}
.chip{flex:1;min-width:0;background:var(--panel);border-radius:6px;padding:4px 8px}
.chip small{display:block;color:var(--soft);font-size:11px}
.chip b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chip--live small{color:#ff8f92}
.tabs{display:flex;flex-wrap:wrap;gap:4px;padding:6px 6px 0;flex:none}
.tabs button{border:1px solid var(--line);background:none;border-radius:6px;padding:4px 8px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.tabs button[aria-pressed=true]{background:var(--ink);color:#14161c;border-color:var(--ink);font-weight:600}
.dragging .tabs button[data-section]{border-style:dashed;border-color:var(--amber)}
.tabs button.over{background:var(--amber);color:#14161c}
main{flex:1;min-height:0;overflow-y:auto;padding:6px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:5px}
.scene{border:1px solid var(--line);background:var(--panel);border-radius:6px;min-height:34px;padding:4px 7px;text-align:start;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.scene:hover{border-color:var(--blue)}
.scene.live{background:var(--red);border-color:var(--red);color:#fff}
.scene.next{outline:2px dashed var(--amber);outline-offset:-2px}
.scene.missing{color:#ff8f92;border-color:var(--red)}
.scene.before{box-shadow:-4px 0 0 var(--amber)}
.scene.held{opacity:.35}
.scene.chosen{border-color:var(--blue);background:#234a8c}
.ghost{position:fixed;z-index:9;pointer-events:none;background:var(--blue);color:#fff;border-radius:6px;padding:6px 10px;font-weight:600;box-shadow:0 4px 14px #0009}
.notice{text-align:center;padding:12px 6px}
.notice p{margin:4px 0 10px;color:var(--soft)}
.actions{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}
.actions button,footer button{border:1px solid var(--line);background:var(--panel);border-radius:6px;padding:7px 10px}
.actions button:first-child{background:var(--blue);border-color:var(--blue);color:#08132b;font-weight:600}
.remove{flex:none;margin:0 6px 6px;border:1px dashed var(--red);border-radius:6px;padding:9px;text-align:center;color:#ff8f92}
.remove.over{background:var(--red);color:#fff}
footer{flex:none;display:flex;gap:6px;padding:6px;border-top:1px solid var(--line)}
footer button{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#record.on{background:var(--red);border-color:var(--red);color:#fff}
`;

export const DOCK_JS = `
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var ALL = 'all';
  var DRAG_PX = 6;
  var state = null;
  var online = false;
  var tab = ALL;
  var editing = false;
  var drag = null;
  var justDragged = false;

  function send(command) {
    fetch('command', {
      body: JSON.stringify(command),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST'
    }).catch(function () {});
  }

  function button(label, onClick) {
    var el = document.createElement('button');
    el.type = 'button';
    el.textContent = label;
    if (onClick) el.addEventListener('click', onClick);
    return el;
  }

  function section(id) {
    return (state.sections || []).filter(function (s) { return s.id === id; })[0];
  }

  function scene(id) {
    return state.scenes.filter(function (s) { return s.id === id; })[0];
  }

  function setScenes(sectionId, scenes) {
    // Shown at once; M3 sends it back too.
    var target = section(sectionId);
    if (target) target.scenes = scenes;
    send({ scenes: scenes, section: sectionId, type: 'set-section' });
    render();
  }

  function addTo(sectionId, sceneId, before) {
    var target = section(sectionId);
    if (!target || sceneId === before) return;
    var scenes = target.scenes.filter(function (id) { return id !== sceneId; });
    var index = before ? scenes.indexOf(before) : -1;
    if (index < 0) scenes.push(sceneId);
    else scenes.splice(index, 0, sceneId);
    setScenes(sectionId, scenes);
  }

  function removeFrom(sectionId, sceneId) {
    var target = section(sectionId);
    if (!target) return;
    setScenes(sectionId, target.scenes.filter(function (id) { return id !== sceneId; }));
  }

  function notice(title, text, actions) {
    $('notice').hidden = false;
    $('noticeTitle').textContent = title;
    $('noticeText').textContent = text;
    $('noticeActions').replaceChildren.apply($('noticeActions'), actions || []);
  }

  function renderTabs(text) {
    var tabs = [{ id: ALL, label: text.all }].concat(state.sections);
    $('tabs').replaceChildren.apply($('tabs'), tabs.map(function (item) {
      var el = button(item.label, function () {
        tab = item.id;
        editing = false;
        render();
      });
      el.title = item.label;
      el.setAttribute('aria-pressed', String(tab === item.id));
      if (item.id !== ALL) el.dataset.section = item.id;
      return el;
    }));
  }

  function sceneButton(item, chosen) {
    var el = button(item.label, function () {
      if (justDragged) return;
      if (!editing) send({ scene: item.id, type: 'pick' });
      else if (chosen) removeFrom(tab, item.id);
      else addTo(tab, item.id);
    });
    el.className = 'scene';
    el.title = item.label;
    el.dataset.scene = item.id;
    if (editing) {
      el.setAttribute('aria-pressed', String(chosen));
      el.classList.toggle('chosen', chosen);
      if (chosen) el.textContent = '✓ ' + item.label;
      return el;
    }
    el.classList.toggle('live', item.label === state.live);
    el.classList.toggle('next', !!state.next && state.next.sceneId === item.id);
    el.classList.toggle('missing', item.missing);
    return el;
  }

  function render() {
    if (drag && drag.ghost) return;
    var text = state ? state.text : null;
    var ready = online && !!state && state.connection === 'connected';
    $('status').hidden = !ready;
    $('tabs').hidden = !ready || !!state.question;
    $('grid').hidden = !ready || !!state.question;
    $('footer').hidden = !ready || !!state.question;
    $('notice').hidden = true;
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
    $('nextTitle').textContent = text.next;
    $('next').textContent = state.next ? state.next.label : '';
    if (state.question) {
      notice(text.questionTitle, state.question.text, [
        button(text.keepStage, function () { send({ type: 'keep-stage' }); }),
        button(state.question.use, function () { send({ type: 'skip-stage' }); })
      ]);
      return;
    }
    if (tab !== ALL && !section(tab)) { tab = ALL; editing = false; }
    renderTabs(text);
    var inSection = tab === ALL ? null : section(tab).scenes;
    var shown = inSection && !editing ? inSection.map(scene).filter(Boolean) : state.scenes;
    $('grid').replaceChildren.apply($('grid'), shown.map(function (item) {
      return sceneButton(item, !!inSection && inSection.indexOf(item.id) >= 0);
    }));
    if (inSection && !shown.length) notice(section(tab).label, text.empty);
    $('edit').hidden = !inSection;
    $('edit').textContent = editing ? text.done : text.choose;
    $('record').hidden = !state.recording;
    if (state.recording) {
      $('record').textContent = state.recording.active ? text.stopRecording : text.startRecording;
      $('record').classList.toggle('on', state.recording.active);
      $('record').disabled = state.recording.pending;
    }
    $('footer').hidden = $('edit').hidden && $('record').hidden;
  }

  // Dragging a scene: onto a section's tab to add it there, onto another
  // scene of a section to move it, onto the bar below to take it out.
  // Pointer events rather than HTML drag and drop, which OBS's browser may
  // not pass on to a dock.
  function clearMarks() {
    document.querySelectorAll('.over,.before').forEach(function (el) {
      el.classList.remove('over', 'before');
    });
  }

  function findTarget(event) {
    var el = document.elementFromPoint(event.clientX, event.clientY);
    if (!el) return null;
    var tabEl = el.closest('[data-section]');
    if (tabEl) return { el: tabEl, mark: 'over', section: tabEl.dataset.section };
    if (tab === ALL) return null;
    if (el.closest('#remove')) return { el: $('remove'), mark: 'over', remove: true };
    var sceneEl = el.closest('[data-scene]');
    if (sceneEl && sceneEl.dataset.scene !== drag.scene) {
      return { before: sceneEl.dataset.scene, el: sceneEl, mark: 'before', section: tab };
    }
    return null;
  }

  function endDrag() {
    if (!drag) return;
    if (drag.ghost) {
      drag.ghost.remove();
      justDragged = true;
      setTimeout(function () { justDragged = false; }, 0);
    }
    drag = null;
    clearMarks();
    document.body.classList.remove('dragging');
    $('remove').hidden = true;
    render();
  }

  $('grid').addEventListener('pointerdown', function (event) {
    var el = event.target.closest('[data-scene]');
    if (!el || editing || event.button !== 0 || event.pointerType === 'touch') return;
    drag = { el: el, scene: el.dataset.scene, x: event.clientX, y: event.clientY };
  });
  window.addEventListener('pointermove', function (event) {
    if (!drag) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < DRAG_PX) return;
      drag.ghost = document.createElement('div');
      drag.ghost.className = 'ghost';
      drag.ghost.textContent = drag.el.textContent;
      document.body.append(drag.ghost);
      document.body.classList.add('dragging');
      drag.el.classList.add('held');
      $('remove').hidden = tab === ALL;
    }
    drag.ghost.style.left = event.clientX + 10 + 'px';
    drag.ghost.style.top = event.clientY + 10 + 'px';
    clearMarks();
    var target = findTarget(event);
    if (target) target.el.classList.add(target.mark);
  });
  window.addEventListener('pointerup', function (event) {
    if (!drag) return;
    var target = drag.ghost ? findTarget(event) : null;
    var moved = drag.scene;
    if (!drag.ghost) { drag = null; return; }
    endDrag();
    if (!target) return;
    if (target.remove) removeFrom(tab, moved);
    else addTo(target.section, moved, target.before);
  });
  window.addEventListener('pointercancel', endDrag);
  window.addEventListener('blur', endDrag);
  window.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') endDrag();
  });

  $('edit').addEventListener('click', function () { editing = !editing; render(); });
  $('record').addEventListener('click', function () { send({ type: 'toggle-recording' }); });

  function connect() {
    var source = new EventSource('events');
    source.onmessage = function (event) {
      online = true;
      state = JSON.parse(event.data);
      render();
    };
    source.onerror = function () {
      online = false;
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
