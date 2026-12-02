/* 选曲台：按年份 / 专辑试听，每年挑 10 首并标记预览切入点 */
(function () {
  'use strict';

  var YEARS = ['2019', '2020', '2021', '2022', '2023', '2024', '2025', '2026'];
  var PER_YEAR = 10;
  var LS_KEY = 'siren-pick-v1';

  var $ = function (s) { return document.querySelector(s); };
  var el = function (t, c, h) { var n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var fmt = function (t) {
    t = Math.max(0, Math.floor(t || 0));
    return Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  };

  var CAT = null;
  var byCid = {};       // albumCid -> album
  var songById = {};    // songCid -> {song, album}

  var S = {
    year: '2019',
    picks: {},          // songCid -> { start }
    playing: null,      // songCid
    srcCache: {},
    audio: new Audio(),
    hideInst: true      // 默认隐藏 instrumental / 伴奏版
  };
  S.audio.preload = 'auto';

  var isInst = function (name) { return /instrumental|伴奏/i.test(name || ''); };

  /* ---------- 存取 ---------- */
  function load() {
    try { S.picks = JSON.parse(localStorage.getItem(LS_KEY) || '{}') || {}; } catch (e) { S.picks = {}; }
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(S.picks)); } catch (e) {}
  }

  /* ---------- 音频 ---------- */
  function resolveSrc(songCid) {
    if (S.srcCache[songCid]) return Promise.resolve(S.srcCache[songCid]);
    var base = ((window.PICKER_CONFIG || {}).mediaApi || '').replace(/\/+$/, '');
    return fetch(base + '/src?cid=' + encodeURIComponent(songCid), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        var u = d && d.url;
        if (u) S.srcCache[songCid] = u;
        return u || '';
      })
      .catch(function () { return ''; });
  }

  function play(songCid) {
    if (S.playing === songCid) { togglePause(); return; }
    S.playing = songCid;
    renderPlaying();

    $('#seek').disabled = true;
    $('#seek').value = 0;
    $('#tCur').textContent = '0:00';
    $('#tDur').textContent = '0:00';
    $('#btnPlay').disabled = true;

    resolveSrc(songCid).then(function (url) {
      if (!url) { setNow('取不到音频地址（本地服务是否在跑？）'); return; }
      if (S.playing !== songCid) return;
      S.audio.src = url;
      S.audio.currentTime = 0;
      S.audio.play().catch(function () {});
      setNow(nowText(songCid));
    });
  }

  function nowText(cid) {
    var x = songById[cid];
    if (!x) return '未在播放';
    var ar = (x.song.artists || []).join(' / ');
    return x.song.name + (ar ? ' — ' + ar : '');
  }

  function togglePause() {
    if (!S.playing) return;
    if (S.audio.paused) S.audio.play().catch(function () {});
    else S.audio.pause();
    renderPlaying();
  }

  /* 进度条 */
  var dragging = false;
  S.audio.addEventListener('loadedmetadata', function () {
    $('#tDur').textContent = fmt(S.audio.duration);
    $('#seek').disabled = false;
    $('#btnPlay').disabled = false;
  });
  S.audio.addEventListener('timeupdate', function () {
    $('#tCur').textContent = fmt(S.audio.currentTime);
    var d = S.audio.duration || 0;
    if (!dragging && d) $('#seek').value = Math.round((S.audio.currentTime / d) * 1000);
    if (S.playing) $('#btnCap').disabled = !S.picks[S.playing];
  });
  S.audio.addEventListener('play', function () { $('#btnPlay').textContent = '❚❚'; renderPlaying(); });
  S.audio.addEventListener('pause', function () { $('#btnPlay').textContent = '▶'; renderPlaying(); });
  S.audio.addEventListener('ended', function () { $('#btnPlay').textContent = '▶'; });
  S.audio.addEventListener('error', function () { setNow('音频加载失败，可能地址过期，刷新页面重取'); });

  function bindSeek() {
    var s = $('#seek');
    s.addEventListener('pointerdown', function () { dragging = true; });
    s.addEventListener('pointerup', function () { dragging = false; });
    s.addEventListener('pointercancel', function () { dragging = false; });
    s.addEventListener('change', function () { dragging = false; });
    s.addEventListener('input', function () {
      var d = S.audio.duration || 0;
      if (!d) return;
      S.audio.currentTime = (this.value / 1000) * d;
      $('#tCur').textContent = fmt(S.audio.currentTime);
    });
  }

  function nameOf(songCid) { var x = songById[songCid]; return x ? x.song.name : ''; }
  function setNow(t) { $('#now').textContent = t; }

  /* ---------- 统计 ---------- */
  function countYear(y) {
    var n = 0;
    Object.keys(S.picks).forEach(function (cid) {
      var x = songById[cid];
      if (x && x.album.year === y) n++;
    });
    return n;
  }

  /* ---------- 渲染 ---------- */
  function renderYears() {
    var nav = $('#years');
    nav.innerHTML = '';
    YEARS.forEach(function (y) {
      var n = countYear(y);
      var b = el('button', 'ybtn' + (S.year === y ? ' on' : '') + (n === PER_YEAR ? ' done' : ''));
      b.innerHTML = esc(y) + '<i>' + n + '/' + PER_YEAR + '</i>';
      b.onclick = function () { S.year = y; renderYears(); renderList(); };
      nav.appendChild(b);
    });
    updateTotal();
  }

  function updateTotal() {
    var n = Object.keys(S.picks).length;
    $('#total').textContent = n + ' / 80';
    $('#btnExport').disabled = n === 0;
    var missing = YEARS.filter(function (y) { return countYear(y) !== PER_YEAR; });
    if (n === 80) $('#hint').textContent = '';
    else if (n === 0) $('#hint').textContent = '';
    else $('#hint').textContent = '未选满 ' + missing.length + ' 年';
  }

  function renderList() {
    var list = $('#list');
    list.innerHTML = '';
    var albums = CAT.albums
      .filter(function (a) { return a.year === S.year; })
      .sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });

    var shown = 0;
    albums.forEach(function (a) {
      var songs = a.songs.filter(function (s) { return !S.hideInst || !isInst(s.name); });
      if (!songs.length) return;
      shown++;
      list.appendChild(albumNode(a, songs));
    });

    if (!shown) list.appendChild(el('p', '', '这一年没有可显示的曲目'));
  }

  function albumNode(a, songs) {
    var box = el('section', 'album');

    var head = el('div', 'ahead');
    var img = el('img');
    img.src = a.cover; img.loading = 'lazy'; img.alt = '';
    img.referrerPolicy = 'no-referrer';
    var am = el('div', 'am');
    var when = a.guess ? '年份推定' : (a.date || '');
    var h2 = el('h2', '', esc(a.name) + ' <em>' + esc(when) + (a.guess ? ' ≈' : '') + '</em>');
    var meta = el('div', 'meta');
    meta.innerHTML = (a.neId ? '<span class="tag ne">网易云 ' + a.neId + '</span>' : '') +
      '<span class="tag">' + songs.length + ' 首</span>';
    am.appendChild(h2); am.appendChild(meta);

    var ib = el('button', 'introBtn', a.intro ? '简介' : '无简介');
    ib.disabled = !a.intro;
    var intro = el('p', 'intro', esc(a.intro || ''));
    ib.onclick = function () { intro.classList.toggle('open'); };

    head.appendChild(img); head.appendChild(am); head.appendChild(ib);
    box.appendChild(head);
    box.appendChild(intro);

    var ul = el('ul', 'songs');
    songs.forEach(function (s) { ul.appendChild(songNode(s, a)); });
    box.appendChild(ul);
    return box;
  }

  function songNode(s, a) {
    var picked = !!S.picks[s.cid];
    var li = el('li', 'song' + (picked ? ' picked' : '') + (S.playing === s.cid ? ' on' : ''));
    li.dataset.cid = s.cid;

    var btnPlay = el('button', 'play', '▶');
    btnPlay.title = '试听';
    btnPlay.onclick = function () { play(s.cid); };
    li.appendChild(btnPlay);

    var nm = el('div', 'sname', esc(s.name) + (s.artists && s.artists.length ? '<small>' + esc(s.artists.join(' / ')) + '</small>' : ''));
    li.appendChild(nm);

    // 切入点
    var cap = el('div', 'cap');
    var input = el('input');
    input.type = 'number';
    input.min = '0';
    input.step = '1';
    input.value = picked ? S.picks[s.cid].start : '';
    input.placeholder = '秒';
    input.title = '预览从这个秒数开始';
    input.onchange = function () {
      if (!S.picks[s.cid]) return;
      S.picks[s.cid].start = Math.max(0, Math.round(+input.value || 0));
      save();
    };
    var use = el('button', '', '取');
    use.title = '用当前播放位置作为切入点';
    use.onclick = function () {
      if (S.playing !== s.cid) return;
      var t = Math.round(S.audio.currentTime || 0);
      if (!S.picks[s.cid]) return;
      S.picks[s.cid].start = t;
      input.value = t;
      save();
    };
    cap.appendChild(input); cap.appendChild(use);
    li.appendChild(cap);

    var lab = el('label', 'pickbox');
    var cb = el('input');
    cb.type = 'checkbox';
    cb.checked = picked;
    cb.onchange = function () { toggle(s.cid, cb.checked); };
    lab.appendChild(cb);
    li.appendChild(lab);

    li.addEventListener('dblclick', function () { play(s.cid); });
    return li;
  }

  function toggle(cid, on) {
    if (on) {
      if (countYear(S.year) >= PER_YEAR) {
        alert('这一年已经选满 10 首了，先取消一首');
        renderList();
        return;
      }
      S.picks[cid] = { start: 0 };
    } else {
      delete S.picks[cid];
    }
    save();
    renderYears();
    renderList();
  }

  function renderPlaying() {
    document.querySelectorAll('.song').forEach(function (li) {
      var on = li.dataset.cid === S.playing;
      li.classList.toggle('on', on);
      var b = li.querySelector('.play');
      if (b) b.textContent = on && !S.audio.paused ? '❚❚' : '▶';
    });
    var cap = $('#btnCap');
    if (cap) cap.disabled = !(S.playing && S.picks[S.playing]);
  }

  /* ---------- 导出 ---------- */
  function buildRows() {
    var rows = [];
    YEARS.forEach(function (y) {
      Object.keys(S.picks).forEach(function (cid) {
        var x = songById[cid];
        if (!x || x.album.year !== y) return;
        rows.push({
          year: y,
          id: y + '-' + String(rows.filter(function (r) { return r.year === y; }).length + 1).padStart(2, '0'),
          songCid: cid,
          en: x.song.name,
          artists: x.song.artists || [],
          album: x.album.name,
          albumCid: x.album.cid,
          date: x.album.guess ? '' : (x.album.date || ''),
          yearGuess: !!x.album.guess,
          cover: x.album.cover,
          start: (S.picks[cid].start | 0)
        });
      });
    });
    return rows;
  }

  function openExport() {
    var rows = buildRows();
    var total = rows.length;
    if (!total) { alert('还没有选任何曲目'); return; }

    var noStart = rows.filter(function (r) { return !r.start; }).length;
    var nameOnly = false;

    // 切入点没标（或没标全）→ 先问要不要只导出纯名单
    if (noStart > 0) {
      nameOnly = confirm(
        '有 ' + noStart + ' 首没有标记切入点（共 ' + total + ' 首）。\n\n' +
        '「确定」= 只导出纯名单（不含切入点）\n' +
        '「取消」= 仍然导出，切入点按 0 计'
      );
    }

    if (total !== 80) {
      var go = confirm('当前只有 ' + total + ' / 80 首，还有年份没选满。\n\n仍然导出这份不完整名单吗？');
      if (!go) return;
    }

    var out = rows.map(function (r) {
      if (!nameOnly) return r;
      var c = {};
      Object.keys(r).forEach(function (k) { if (k !== 'start') c[k] = r[k]; });
      return c;
    });

    $('#exportInfo').textContent =
      out.length + ' 首 · ' + (nameOnly ? '纯名单（无切入点）' : '含切入点') +
      ' · ' + (out.length === 80 ? '完整' : '不完整') +
      ' · ' + new Date().toLocaleString();

    window.__rows = out;
    window.__nameOnly = nameOnly;
    $('#exportText').textContent = JSON.stringify(out, null, 2);
    $('#modal').hidden = false;
  }

  function toDataJs(rows) {
    var out = ['/* 由选曲台导出 · ' + new Date().toISOString().slice(0, 10) + ' */',
      'window.SIREN_PICKS = ['];
    rows.forEach(function (r) {
      var hasStart = typeof r.start === 'number';
      out.push('  { year: "' + r.year + '", id: "' + r.id + '"' +
        (hasStart ? ', start: ' + r.start : '') +
        ', en: ' + JSON.stringify(r.en) +
        ', artists: ' + JSON.stringify(r.artists) +
        ', album: ' + JSON.stringify(r.album) +
        ', albumCid: "' + r.albumCid + '"' +
        (r.date ? ', date: "' + r.date + '"' : '') +
        ', cover: "' + r.cover + '" },');
    });
    out.push('];');
    return out.join('\n');
  }

  function copy(text, label) {
    navigator.clipboard.writeText(text).then(function () { alert(label + ' 已复制'); })
      .catch(function () { alert('复制失败，手动选一下吧'); });
  }

  /* ---------- 启动 ---------- */
  function boot() {
    load();

    // 线上没配代理时，音频一定取不到，先把话说清楚
    var cfg = window.PICKER_CONFIG || {};
    var local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
    if (!cfg.mediaApi && !local) $('#noProxy').hidden = false;

    fetch('catalog.json').then(function (r) { return r.json(); }).then(function (data) {
      CAT = data;
      CAT.albums.forEach(function (a) {
        byCid[a.cid] = a;
        a.songs.forEach(function (s) { songById[s.cid] = { song: s, album: a }; });
      });
      renderYears();
      renderList();
    }).catch(function () {
      $('#list').innerHTML = '<p style="color:#e88">catalog.json 读取失败，确认本地服务在跑。</p>';
    });

    $('#btnExport').onclick = openExport;
    bindSeek();
    $('#btnPlay').onclick = togglePause;
    $('#btnCap').onclick = function () {
      if (!S.playing || !S.picks[S.playing]) return;
      var t = Math.round(S.audio.currentTime || 0);
      S.picks[S.playing].start = t;
      save();
      var inp = document.querySelector('.song[data-cid="' + S.playing + '"] .cap input');
      if (inp) inp.value = t;
      setNow(nowText(S.playing) + '　·　切入点 ' + fmt(t));
    };
    $('#chkInst').checked = S.hideInst;
    $('#chkInst').onchange = function () { S.hideInst = this.checked; renderList(); };
    $('#btnReset').onclick = function () {
      if (!confirm('清空所有选择？')) return;
      S.picks = {}; save(); renderYears(); renderList();
    };
    $('#btnClose').onclick = function () { $('#modal').hidden = true; };
    $('#btnCopy').onclick = function () { copy(JSON.stringify(window.__rows, null, 2), 'JSON'); };
    $('#btnCopyJs').onclick = function () { copy(toDataJs(window.__rows), 'data.js 片段'); };
    $('#btnDownload').onclick = function () {
      var blob = new Blob([JSON.stringify(window.__rows, null, 2)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = window.__nameOnly ? 'selection-names.json' : 'selection.json';
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    };

    document.addEventListener('keydown', function (e) {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space' && S.playing) { e.preventDefault(); togglePause(); }
      if (e.code === 'ArrowRight' && S.playing) { e.preventDefault(); S.audio.currentTime = Math.min(S.audio.currentTime + 5, S.audio.duration || 0); }
      if (e.code === 'ArrowLeft' && S.playing) { e.preventDefault(); S.audio.currentTime = Math.max(S.audio.currentTime - 5, 0); }
    });
  }

  boot();
})();
