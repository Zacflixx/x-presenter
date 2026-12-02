/** The phone remote: one self-contained page, served by the local server. No external files. */
export const REMOTE_PAGE = `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>X-Presenter remote</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; background: #000; color: #fff; font-family: system-ui, "Segoe UI", sans-serif; font-size: 18px; }
  main { max-width: 640px; margin: 0 auto; padding: 12px; display: flex; flex-direction: column; gap: 12px; min-height: 100vh; }
  #status { font-size: 14px; color: #bbb; display: flex; justify-content: space-between; }
  #status.bad { color: #ff8a80; }
  .card { border: 2px solid #777; border-radius: 12px; padding: 12px; }
  .card h2 { margin: 0 0 6px; font-size: 14px; color: #ffd600; font-weight: 600; }
  #now { font-size: 22px; font-weight: 700; line-height: 1.3; white-space: pre-line; min-height: 5em; }
  #next { font-size: 16px; color: #ddd; white-space: pre-line; }
  .controls { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .controls.three { grid-template-columns: 1fr 1fr 1fr; }
  button { font: inherit; color: #fff; background: #1d1d1d; border: 2px solid #fff; border-radius: 12px; padding: 14px 10px; min-height: 56px; }
  button:active { background: #444; }
  button:focus-visible { outline: 3px solid #ffd600; outline-offset: 2px; }
  button.big { min-height: 96px; font-size: 26px; font-weight: 700; }
  button.primary { background: #ffd600; color: #000; border-color: #ffd600; }
  button.on { background: #b71c1c; border-color: #ff8a80; }
  .song { margin: 10px 0 4px; font-weight: 700; }
  .song.active { color: #ffd600; }
  .sections { display: flex; flex-wrap: wrap; gap: 8px; }
  .sections button { min-height: 44px; padding: 8px 12px; font-size: 16px; }
  .sections button.active { background: #ffd600; color: #000; border-color: #ffd600; }
</style>
</head>
<body>
<main>
  <div id="status"><span id="conn">Connecting...</span><span id="pos"></span></div>
  <div class="card" aria-live="polite"><h2 id="label">Now showing</h2><div id="now"></div></div>
  <div class="controls">
    <button class="big" id="prev">Previous</button>
    <button class="big primary" id="nextBtn">Next</button>
  </div>
  <div class="controls three">
    <button id="blank">Blank</button>
    <button id="logo">Logo</button>
    <button id="clear">Clear</button>
  </div>
  <div class="card"><h2>Next</h2><div id="next"></div></div>
  <div class="card"><h2>Setlist (tap a section to jump)</h2><div id="outline"></div></div>
</main>
<script>
(function () {
  var key = new URLSearchParams(location.search).get('k') || '';
  var q = '?k=' + encodeURIComponent(key);
  var $ = function (id) { return document.getElementById(id); };

  function send(cmd) {
    fetch('/api/command' + q, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (v) { if (v) render(v); })
      .catch(function () { setConn(false); });
  }
  function setConn(ok) {
    $('conn').textContent = ok ? 'Connected' : 'Reconnecting...';
    $('status').className = ok ? '' : 'bad';
  }
  function text(lyrics) {
    return lyrics ? lyrics.sectionLabel + ' - ' + lyrics.songTitle + '\\n\\n' + lyrics.lines.join('\\n') : '';
  }
  function render(v) {
    var shown = v.mode === 'blank' ? '[Screen is blank]' : v.mode === 'logo' ? '[Showing logo]' : v.mode === 'clear' ? '[Text cleared]' : '';
    $('now').textContent = (shown ? shown + '\\n\\n' : '') + text(v.current);
    $('next').textContent = v.next ? text(v.next) : '(end of service)';
    $('pos').textContent = v.current ? 'Slide ' + v.current.slideNumber + ' of ' + v.current.slideCount : '';
    $('blank').className = v.mode === 'blank' ? 'on' : '';
    $('logo').className = v.mode === 'logo' ? 'on' : '';
    $('clear').className = v.mode === 'clear' ? 'on' : '';
    var out = $('outline');
    out.textContent = '';
    v.outline.forEach(function (item) {
      var h = document.createElement('div');
      h.className = 'song' + (item.active ? ' active' : '');
      h.textContent = item.title;
      out.appendChild(h);
      var row = document.createElement('div');
      row.className = 'sections';
      item.sections.forEach(function (s) {
        var b = document.createElement('button');
        b.textContent = s.label;
        if (s.active) b.className = 'active';
        b.onclick = function () { send({ type: 'jump', itemIndex: item.itemIndex, sectionIndex: s.index }); };
        row.appendChild(b);
      });
      out.appendChild(row);
    });
  }

  $('prev').onclick = function () { send({ type: 'prev' }); };
  $('nextBtn').onclick = function () { send({ type: 'next' }); };
  $('blank').onclick = function () { send({ type: 'blank' }); };
  $('logo').onclick = function () { send({ type: 'logo' }); };
  $('clear').onclick = function () { send({ type: 'clear' }); };

  var es = new EventSource('/api/events' + q);
  es.onopen = function () { setConn(true); };
  es.onerror = function () { setConn(false); };
  es.onmessage = function (e) { setConn(true); render(JSON.parse(e.data)); };
})();
</script>
</body>
</html>
`;
