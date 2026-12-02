/**
 * Small script served to the web display. It stands in for the Electron preload (window.xp) so the real
 * projector and stage pages can run in an ordinary browser. If the connection drops it goes black and says so,
 * rather than leaving an old slide on a screen nobody is watching.
 */
export const DISPLAY_SHIM = `(function () {
  var k = new URLSearchParams(location.search).get('k') || '';
  var last = { projector: null, stage: null, share: null };
  var lp = [], ls = [], lh = [];
  var note = null;
  function say(text) {
    if (!note) {
      note = document.createElement('div');
      note.style.cssText = 'position:fixed;left:12px;bottom:10px;color:#9a9a9a;font:16px sans-serif;z-index:99999;pointer-events:none';
      document.documentElement.appendChild(note);
    }
    note.textContent = text;
  }
  function each(list, value) {
    for (var i = 0; i < list.length; i++) { try { list[i](value); } catch (e) { /* keep going */ } }
  }
  function sub(list, cb) {
    list.push(cb);
    return function () { var at = list.indexOf(cb); if (at >= 0) list.splice(at, 1); };
  }
  var idle = { share: null, showing: false, outputDevice: null };
  window.xp = {
    getProjectorView: function () { return Promise.resolve(last.projector || { kind: 'blank' }); },
    onProjectorView: function (cb) { return sub(lp, cb); },
    getStageView: function () { return Promise.resolve(last.stage || { clock: { startedAt: null, elapsedMs: 0, plannedMin: 70 }, mode: 'logo', songTitle: null, sectionLabel: null, lines: [], chords: null, nextLabel: null, nextLines: [], nextChords: null }); },
    onStageView: function (cb) { return sub(ls, cb); },
    getShareStatus: function () { return Promise.resolve(last.share || idle); },
    onShareStatus: function (cb) { return sub(lh, cb); }
  };
  var source = null;
  function connect() {
    source = new EventSource('/api/display-events?k=' + encodeURIComponent(k));
    source.onmessage = function (event) {
      var data;
      try { data = JSON.parse(event.data); } catch (e) { return; }
      say('');
      last = data;
      each(lp, data.projector);
      each(ls, data.stage);
      each(lh, data.share || idle);
    };
    source.onerror = function () {
      say('Reconnecting\\u2026');
      each(lp, { kind: 'blank' });
      // EventSource retries by itself. If the browser gave up, start again.
      if (source && source.readyState === 2) { source.close(); setTimeout(connect, 2000); }
    };
  }
  connect();

  // Tap or click once to go full-screen. Keep the screen awake. Hide the pointer when it is still.
  document.addEventListener('click', function () {
    var el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) { el.requestFullscreen().catch(function () {}); }
  });
  var wake = null;
  function keepAwake() {
    if (navigator.wakeLock && document.visibilityState === 'visible') {
      navigator.wakeLock.request('screen').then(function (l) { wake = l; }).catch(function () {});
    }
  }
  document.addEventListener('visibilitychange', keepAwake);
  keepAwake();
  var hide = null;
  function showPointer() {
    document.documentElement.style.cursor = '';
    clearTimeout(hide);
    hide = setTimeout(function () { document.documentElement.style.cursor = 'none'; }, 2500);
  }
  document.addEventListener('mousemove', showPointer);
  showPointer();
})();
`;
