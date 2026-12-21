/* ==========================================================================
   САМПОРАБ — админ-панель: вход по коду и подсчёт голосов из Abacus
   ========================================================================== */
(function () {
  'use strict';

  var data = window.SLAY_DATA || {};
  var voting = data.voting || {};
  var admin = data.admin || {};
  var BASE = String(voting.baseUrl || 'https://abacus.jasoncameron.dev').replace(/\/+$/, '');
  var NAMESPACE = String(voting.namespace || 'slay-svoya');
  var PASS_HASH = String(admin.passHash || '').toLowerCase();
  var AUTO_REFRESH_MS = Number(admin.autoRefreshMs) > 0 ? Number(admin.autoRefreshMs) : 60000;
  var SESSION_KEY = 'slay-svoya-admin-ok';
  var CACHE_KEY = 'slay-svoya-admin-cache-v1:' + NAMESPACE;
  var CANDIDATE_CONCURRENCY = 6;
  var REQUEST_ATTEMPTS = 7;
  var RATE_LIMIT = 26;
  var RATE_WINDOW_MS = 10400;
  var rateTail = Promise.resolve();
  var rateWindowStart = 0;
  var rateWindowUsed = 0;

  /* ------------------------------ DOM ---------------------------------- */
  var gate = document.getElementById('adminGate');
  var dashboard = document.getElementById('adminDashboard');
  var loginForm = document.getElementById('adminLoginForm');
  var codeInput = document.getElementById('adminCode');
  var loginError = document.getElementById('adminLoginError');
  var refreshBtn = document.getElementById('adminRefreshBtn');
  var csvBtn = document.getElementById('adminCsvBtn');
  var logoutBtn = document.getElementById('adminLogoutBtn');
  var statTotalVotes = document.getElementById('statTotalVotes');
  var statNominations = document.getElementById('statNominations');
  var statCandidates = document.getElementById('statCandidates');
  var statUpdated = document.getElementById('statUpdated');
  var progressEl = document.getElementById('adminProgress');
  var progressText = document.getElementById('adminProgressText');
  var progressCount = document.getElementById('adminProgressCount');
  var progressBar = document.getElementById('adminProgressBar');
  var noticeEl = document.getElementById('adminNotice');
  var resultsEl = document.getElementById('adminResults');

  /* ------------------------------ Утилиты ------------------------------ */
  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-+|-+$/g, '');
  }

  function counterSlug(value) {
    return (
      String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9_.-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'x'
    );
  }

  function getInitials(name) {
    var parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return '?';
    var take = parts.length > 1 ? parts.slice(0, 2) : parts.slice(0, 1);
    return take
      .map(function (part) {
        return Array.from(part)[0] || '';
      })
      .join('')
      .toLocaleUpperCase('ru-RU');
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString('ru-RU');
  }

  function formatTime(timestamp) {
    if (!timestamp) return '—';
    try {
      return new Date(timestamp).toLocaleString('ru-RU', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (error) {
      return '—';
    }
  }

  /* ------------------------------ SHA-256 ------------------------------- */
  function sha256Hex(input) {
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    var bytes = new TextEncoder().encode(String(input));
    var length = bytes.length;
    var total = (((length + 1 + 8 + 63) >> 6) << 6);
    var msg = new Uint8Array(total);
    msg.set(bytes);
    msg[length] = 0x80;

    var bitLen = length * 8;
    msg[total - 4] = (bitLen >>> 24) & 0xff;
    msg[total - 3] = (bitLen >>> 16) & 0xff;
    msg[total - 2] = (bitLen >>> 8) & 0xff;
    msg[total - 1] = bitLen & 0xff;

    function rotr(value, shift) {
      return (value >>> shift) | (value << (32 - shift));
    }

    var w = new Uint32Array(64);
    for (var offset = 0; offset < total; offset += 64) {
      var i;
      for (i = 0; i < 16; i += 1) {
        w[i] =
          ((msg[offset + i * 4] << 24) |
            (msg[offset + i * 4 + 1] << 16) |
            (msg[offset + i * 4 + 2] << 8) |
            msg[offset + i * 4 + 3]) >>>
          0;
      }
      for (i = 16; i < 64; i += 1) {
        var s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }

      var a = H[0];
      var b = H[1];
      var c = H[2];
      var d = H[3];
      var e = H[4];
      var f = H[5];
      var g = H[6];
      var h = H[7];

      for (i = 0; i < 64; i += 1) {
        var S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
        var S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var temp2 = (S0 + maj) >>> 0;

        h = g;
        g = f;
        f = e;
        e = (d + temp1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (temp1 + temp2) >>> 0;
      }

      H[0] = (H[0] + a) >>> 0;
      H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0;
      H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0;
      H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0;
      H[7] = (H[7] + h) >>> 0;
    }

    return H.map(function (value) {
      return ('00000000' + value.toString(16)).slice(-8);
    }).join('');
  }

  /* --------------------- Нормализация данных премии --------------------- */
  var nominations = (Array.isArray(data.nominations) ? data.nominations : [])
    .filter(function (nom) {
      return nom && nom.id && nom.title;
    })
    .map(function (nom) {
      var seenIds = {};
      var candidates = (Array.isArray(nom.candidates) ? nom.candidates : [])
        .filter(function (candidate) {
          return candidate && String(candidate.name || '').trim();
        })
        .map(function (candidate, index) {
          var baseId = String(candidate.id || slugify(candidate.name) || 'uchastnik-' + (index + 1)).trim();
          var id = baseId;
          var suffix = 2;
          while (seenIds[id]) {
            id = baseId + '-' + suffix;
            suffix += 1;
          }
          seenIds[id] = true;

          var poster = candidate.media && candidate.media.poster ? String(candidate.media.poster) : '';
          var photo = candidate.photo ? String(candidate.photo) : '';
          var thumb = poster || photo;

          return {
            id: id,
            name: String(candidate.name).trim(),
            tag: candidate.tag ? String(candidate.tag).trim() : 'Участник премии',
            thumb: thumb,
            thumbCover: Boolean(poster) || candidate.fit === 'cover'
          };
        });

      return {
        id: String(nom.id),
        title: String(nom.title),
        candidates: candidates
      };
    });

  var totalCandidates = nominations.reduce(function (sum, nom) {
    return sum + nom.candidates.length;
  }, 0);

  /* ------------------------------ Состояние ----------------------------- */
  var counts = {}; /* "nomId::candId" -> { adds, rems, votes } */
  var cachedCounts = {};
  var lastUpdated = 0;
  var isLoading = false;
  var refreshTimer = null;
  var dashboardStarted = false;

  function countKey(nomId, candidateId) {
    return nomId + '::' + candidateId;
  }

  function getCount(nomId, candidateId) {
    var rec = counts[countKey(nomId, candidateId)];
    if (!rec) return { adds: 0, rems: 0, votes: 0 };
    return rec;
  }

  /* ------------------------------ Кэш ----------------------------------- */
  function loadCache() {
    try {
      var raw = window.localStorage.getItem(CACHE_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || !parsed.data) return;
      cachedCounts = parsed.data;
      lastUpdated = Number(parsed.ts) || 0;
    } catch (error) {
      cachedCounts = {};
    }
  }

  function saveCache() {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: lastUpdated, data: counts }));
    } catch (error) {
      /* ignore */
    }
  }

  /* --------------------------- Abacus: чтение --------------------------- */
  /* Abacus ограничивает ~30 запросов в 10 секунд с одного IP, поэтому
     запросы идут через общую очередь: не больше RATE_LIMIT за окно. */
  function acquireRateSlot() {
    var next = rateTail.then(async function () {
      /* eslint-disable no-constant-condition */
      while (true) {
        var now = Date.now();
        if (!rateWindowStart || now - rateWindowStart >= RATE_WINDOW_MS) {
          rateWindowStart = now;
          rateWindowUsed = 0;
        }
        if (rateWindowUsed < RATE_LIMIT) {
          rateWindowUsed += 1;
          return;
        }
        await sleep(RATE_WINDOW_MS - (now - rateWindowStart) + 40);
      }
    });
    rateTail = next.catch(function () {});
    return next;
  }

  async function fetchCounterOnce(kind, nomId, candidateId) {
    var key = kind + '--' + counterSlug(nomId) + '--' + counterSlug(candidateId);
    var url = BASE + '/get/' + encodeURIComponent(NAMESPACE) + '/' + encodeURIComponent(key);

    var controller = new AbortController();
    var timer = window.setTimeout(function () {
      controller.abort();
    }, 12000);

    try {
      var response = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
        signal: controller.signal
      });
      window.clearTimeout(timer);

      if (response.ok) {
        var body = await response.json();
        var value = Number(body && body.value);
        return isFinite(value) ? value : 0;
      }
      if (response.status === 404) return 0;

      var httpError = new Error('HTTP ' + response.status);
      httpError.status = response.status;
      httpError.retryable = response.status === 429 || response.status >= 500;
      throw httpError;
    } catch (error) {
      window.clearTimeout(timer);
      if (typeof error.status !== 'number') error.retryable = true;
      throw error;
    }
  }

  async function fetchCounter(kind, nomId, candidateId) {
    var lastError = null;

    for (var attempt = 0; attempt < REQUEST_ATTEMPTS; attempt += 1) {
      await acquireRateSlot();
      try {
        return await fetchCounterOnce(kind, nomId, candidateId);
      } catch (error) {
        lastError = error;
        if (!error.retryable) throw error;
        await sleep(250 + attempt * 180);
      }
    }

    throw lastError || new Error('Counter is unavailable');
  }

  async function mapLimit(items, limit, worker) {
    var index = 0;
    var runners = [];
    var count = Math.min(limit, items.length);

    for (var r = 0; r < count; r += 1) {
      runners.push(
        (async function () {
          while (index < items.length) {
            var currentIndex = index;
            index += 1;
            await worker(items[currentIndex], currentIndex);
          }
        })()
      );
    }

    await Promise.all(runners);
  }

  /* ------------------------------ Отрисовка ----------------------------- */
  function setProgress(done, total, text) {
    if (!progressEl) return;
    progressEl.hidden = false;
    if (progressText) progressText.textContent = text || 'Загружаю голоса…';
    if (progressCount) progressCount.textContent = done + ' / ' + total;
    if (progressBar) progressBar.style.width = (total > 0 ? Math.round((done / total) * 100) : 0) + '%';
  }

  function hideProgress() {
    if (progressEl) progressEl.hidden = true;
  }

  function showNotice(text) {
    if (!noticeEl) return;
    noticeEl.textContent = text;
    noticeEl.hidden = false;
  }

  function hideNotice() {
    if (!noticeEl) return;
    noticeEl.hidden = true;
    noticeEl.textContent = '';
  }

  function thumbMarkup(candidate) {
    if (candidate.thumb) {
      return (
        '<span class="admin-thumb' +
        (candidate.thumbCover ? ' admin-thumb--cover' : '') +
        '" data-initials="' +
        escapeHtml(getInitials(candidate.name)) +
        '">' +
        '<img src="' +
        escapeHtml(candidate.thumb) +
        '" alt="" loading="lazy" decoding="async" draggable="false">' +
        '</span>'
      );
    }
    return '<span class="admin-thumb">' + escapeHtml(getInitials(candidate.name)) + '</span>';
  }

  function renderStats() {
    var totalVotes = 0;
    nominations.forEach(function (nom) {
      nom.candidates.forEach(function (candidate) {
        totalVotes += getCount(nom.id, candidate.id).votes;
      });
    });

    if (statTotalVotes) statTotalVotes.textContent = formatNumber(totalVotes);
    if (statNominations) statNominations.textContent = String(nominations.length);
    if (statCandidates) statCandidates.textContent = String(totalCandidates);
    if (statUpdated) statUpdated.textContent = lastUpdated ? formatTime(lastUpdated) : '—';
  }

  function renderResults() {
    if (!resultsEl) return;

    if (!nominations.length) {
      resultsEl.innerHTML = '<p class="admin-notice">В js/data.js нет номинаций.</p>';
      return;
    }

    resultsEl.innerHTML = nominations
      .map(function (nom) {
        var rows = nom.candidates
          .map(function (candidate, index) {
            var rec = getCount(nom.id, candidate.id);
            return {
              candidate: candidate,
              index: index,
              adds: rec.adds,
              rems: rec.rems,
              votes: rec.votes
            };
          })
          .sort(function (a, b) {
            return b.votes - a.votes || a.index - b.index;
          });

        var total = rows.reduce(function (sum, row) {
          return sum + row.votes;
        }, 0);
        var maxVotes = rows.reduce(function (max, row) {
          return Math.max(max, row.votes);
        }, 0);

        var rowsHtml = rows
          .map(function (row, position) {
            var isLeader = row.votes > 0 && row.votes === maxVotes;
            var barWidth = maxVotes > 0 ? Math.round((row.votes / maxVotes) * 100) : 0;
            var candidate = row.candidate;

            return (
              '<div class="admin-row' +
              (isLeader ? ' is-leader' : '') +
              '">' +
              '<span class="admin-row__rank">' +
              (position + 1) +
              '</span>' +
              thumbMarkup(candidate) +
              '<div class="admin-row__info">' +
              '<p class="admin-row__name">' +
              escapeHtml(candidate.name) +
              '</p>' +
              '<p class="admin-row__tag">' +
              escapeHtml(candidate.tag) +
              '</p>' +
              '</div>' +
              '<div class="admin-row__bar-wrap">' +
              '<div class="admin-row__bar" role="presentation"><span style="width:' +
              barWidth +
              '%"></span></div>' +
              '<span class="admin-row__detail">начислено: ' +
              formatNumber(row.adds) +
              ' · снято: ' +
              formatNumber(row.rems) +
              '</span>' +
              '</div>' +
              '<div class="admin-row__votes">' +
              '<span class="admin-row__count">' +
              formatNumber(row.votes) +
              '</span>' +
              '<span class="admin-row__unit">' +
              (row.votes === 1 ? 'голос' : row.votes >= 2 && row.votes <= 4 ? 'голоса' : 'голосов') +
              '</span>' +
              '</div>' +
              '</div>'
            );
          })
          .join('');

        return (
          '<section class="admin-panel" aria-label="' +
          escapeHtml(nom.title) +
          '">' +
          '<div class="admin-panel__head">' +
          '<h2 class="admin-panel__title">' +
          escapeHtml(nom.title) +
          '</h2>' +
          '<span class="admin-panel__sum">голосов в номинации: <strong>' +
          formatNumber(total) +
          '</strong></span>' +
          '</div>' +
          '<div class="admin-rows">' +
          rowsHtml +
          '</div>' +
          '</section>'
        );
      })
      .join('');
  }

  /* ------------------------------ Загрузка ------------------------------ */
  function applyCachedResults() {
    counts = {};
    Object.keys(cachedCounts).forEach(function (key) {
      var rec = cachedCounts[key];
      if (!rec || typeof rec !== 'object') return;
      var adds = Math.max(0, Number(rec.adds) || 0);
      var rems = Math.max(0, Number(rec.rems) || 0);
      counts[key] = { adds: adds, rems: rems, votes: Math.max(0, adds - rems) };
    });
    renderResults();
    renderStats();
  }

  async function fetchAll() {
    if (isLoading) return;
    isLoading = true;

    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.classList.add('is-loading');
    }

    hideNotice();
    var total = totalCandidates;
    var done = 0;
    setProgress(0, total, total ? 'Загружаю голоса…' : 'Нет участников для подсчёта');

    var tasks = [];
    nominations.forEach(function (nom) {
      nom.candidates.forEach(function (candidate) {
        tasks.push({ nom: nom, candidate: candidate });
      });
    });

    var freshCounts = {};
    var failed = 0;

    try {
      await mapLimit(tasks, CANDIDATE_CONCURRENCY, async function (task) {
        var key = countKey(task.nom.id, task.candidate.id);
        try {
          var pair = await Promise.all([
            fetchCounter('add', task.nom.id, task.candidate.id),
            fetchCounter('rem', task.nom.id, task.candidate.id)
          ]);
          var adds = Math.max(0, Number(pair[0]) || 0);
          var rems = Math.max(0, Number(pair[1]) || 0);
          freshCounts[key] = { adds: adds, rems: rems, votes: Math.max(0, adds - rems) };
        } catch (error) {
          failed += 1;
          freshCounts[key] = counts[key] || { adds: 0, rems: 0, votes: 0 };
        }
        done += 1;
        setProgress(done, total, 'Загружаю голоса…');
      });

      counts = freshCounts;
      lastUpdated = Date.now();
      renderResults();
      renderStats();

      if (failed === 0) {
        saveCache();
      } else {
        showNotice(
          'Не удалось загрузить ' +
            failed +
            ' из ' +
            total +
            ' счётчиков. Показаны последние доступные данные — проверь соединение и нажми «Обновить».'
        );
      }
    } catch (error) {
      showNotice('Не удалось загрузить результаты. Проверь соединение с интернетом и нажми «Обновить».');
    } finally {
      isLoading = false;
      hideProgress();
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.classList.remove('is-loading');
      }
    }
  }

  function startDashboard() {
    if (!dashboardStarted) {
      dashboardStarted = true;
      loadCache();

      if (refreshBtn) refreshBtn.addEventListener('click', function () { fetchAll(); });
      if (csvBtn) csvBtn.addEventListener('click', downloadCsv);
      if (logoutBtn) logoutBtn.addEventListener('click', lock);

      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState !== 'visible') return;
        if (!sessionStorage.getItem(SESSION_KEY)) return;
        if (!lastUpdated || Date.now() - lastUpdated > Math.min(AUTO_REFRESH_MS, 30000)) fetchAll();
      });

      document.addEventListener(
        'error',
        function (event) {
          var img = event.target;
          if (!(img instanceof HTMLImageElement) || !img.closest('.admin-thumb')) return;
          var thumb = img.closest('.admin-thumb');
          var wrap = document.createElement('span');
          wrap.className = thumb.className;
          wrap.textContent = thumb.getAttribute('data-initials') || '?';
          thumb.replaceWith(wrap);
        },
        true
      );
    }

    applyCachedResults();

    if (cachedCounts && Object.keys(cachedCounts).length && lastUpdated) {
      setProgress(0, totalCandidates, 'Обновляю данные…');
    }

    fetchAll();
    window.clearInterval(refreshTimer);
    refreshTimer = window.setInterval(function () {
      if (document.visibilityState === 'visible') fetchAll();
    }, AUTO_REFRESH_MS);
  }

  /* ------------------------------ CSV ----------------------------------- */
  function csvCell(value) {
    return '"' + String(value == null ? '' : value).replace(/"/g, '""') + '"';
  }

  function downloadCsv() {
    var rows = [['Номинация', 'Участник', 'Голоса', 'Начислено', 'Снято']];
    nominations.forEach(function (nom) {
      nom.candidates.forEach(function (candidate) {
        var rec = getCount(nom.id, candidate.id);
        rows.push([nom.title, candidate.name, rec.votes, rec.adds, rec.rems]);
      });
    });

    var csv = '\ufeff' + rows.map(function (row) { return row.map(csvCell).join(';'); }).join('\r\n');
    var blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    var stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = 'slay-svoya-itogi-' + stamp + '.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /* ------------------------------ Вход ---------------------------------- */
  function showLoginError(message) {
    if (!loginError) return;
    loginError.textContent = message;
    loginError.hidden = !message;
  }

  function unlock() {
    showLoginError('');
    if (gate) gate.hidden = true;
    if (dashboard) dashboard.hidden = false;
    window.scrollTo(0, 0);
    startDashboard();
  }

  function lock() {
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch (error) {
      /* ignore */
    }
    window.clearInterval(refreshTimer);
    refreshTimer = null;
    if (dashboard) dashboard.hidden = true;
    if (gate) gate.hidden = false;
    if (codeInput) codeInput.value = '';
    showLoginError('');
    window.scrollTo(0, 0);
    if (codeInput) codeInput.focus();
  }

  if (loginForm) {
    loginForm.addEventListener('submit', function (event) {
      event.preventDefault();
      var code = codeInput ? codeInput.value.trim() : '';

      if (!code) {
        showLoginError('Введите код доступа.');
        return;
      }

      var hash = sha256Hex(code);
      if (hash !== PASS_HASH) {
        showLoginError('Неверный код доступа. Попробуй ещё раз.');
        if (codeInput) {
          codeInput.select();
          codeInput.focus();
        }
        return;
      }

      try {
        sessionStorage.setItem(SESSION_KEY, '1');
      } catch (error) {
        /* ignore */
      }
      unlock();
    });
  }

  /* ------------------------------ Старт --------------------------------- */
  var alreadyUnlocked = false;
  try {
    alreadyUnlocked = sessionStorage.getItem(SESSION_KEY) === '1';
  } catch (error) {
    alreadyUnlocked = false;
  }

  if (alreadyUnlocked) {
    unlock();
  } else {
    if (gate) gate.hidden = false;
    if (dashboard) dashboard.hidden = true;
    if (codeInput) {
      window.setTimeout(function () { codeInput.focus(); }, 80);
    }
  }
})();
