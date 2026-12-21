/* ==========================================================================
   САМПОРАБ — логика сайта
   - рисует карточки номинаций из js/data.js
   - открывает окно голосования, видео и аудио
   - отправляет голоса в общий счётчик Abacus (add / rem)
   - хранит выбор пользователя в localStorage
   ========================================================================== */
(function () {
  'use strict';

  var data = window.SLAY_DATA || {};
  var storageKey = data.storageKey || 'slay-svoya-votes-v2';
  var links = data.links || {};
  var voting = data.voting || {};
  var VOTING_BASE = String(voting.baseUrl || 'https://abacus.jasoncameron.dev').replace(/\/+$/, '');
  var VOTING_NAMESPACE = String(voting.namespace || 'slay-svoya');

  /* ------------------------------ Утилиты ------------------------------ */
  var ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return ESCAPE_MAP[ch];
    });
  }

  function $(selector, root) {
    return (root || document).querySelector(selector);
  }

  function $$(selector, root) {
    return Array.prototype.slice.call((root || document).querySelectorAll(selector));
  }

  function prefersReducedMotion() {
    return window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function sleep(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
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

  function slugify(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-+|-+$/g, '');
  }

  /* Часть ключа счётчика Abacus: только латиница, цифры, _ . - */
  function counterSlug(value) {
    return (
      String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9_.-]+/g, '-')
        .replace(/^-+|-+$/g, '') || 'x'
    );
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

          function normalizeMedia(source) {
            if (!source || typeof source !== 'object' || !source.src) return null;
            return {
              type: source.type === 'audio' ? 'audio' : 'video',
              src: String(source.src),
              poster: source.poster ? String(source.poster) : '',
              title: source.title ? String(source.title) : String(candidate.name).trim(),
              duration: source.duration ? String(source.duration) : ''
            };
          }

          var media = normalizeMedia(candidate.media);
          var clip = normalizeMedia(candidate.clip);

          return {
            id: id,
            name: String(candidate.name).trim(),
            tag: candidate.tag ? String(candidate.tag).trim() : 'Участник премии',
            photo: candidate.photo ? String(candidate.photo).trim() : '',
            fit: candidate.fit === 'cover' || candidate.fit === 'contain' ? candidate.fit : '',
            media: media,
            clip: clip,
            rawId: String(candidate.id || id)
          };
        });

      return {
        id: String(nom.id),
        title: String(nom.title),
        description: nom.description ? String(nom.description) : '',
        icon: nom.icon ? String(nom.icon) : '',
        featured: Boolean(nom.featured),
        candidates: candidates
      };
    });

  var nominationsById = {};
  nominations.forEach(function (nom) {
    nominationsById[nom.id] = nom;
  });

  /* ------------------------------ Голоса ------------------------------- */
  function loadVotes() {
    try {
      var raw = window.localStorage.getItem(storageKey);
      if (!raw) return {};
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};

      var clean = {};
      nominations.forEach(function (nom) {
        var candidateId = parsed[nom.id];
        if (typeof candidateId !== 'string') return;
        var matches = nom.candidates.filter(function (candidate) {
          return candidate.id === candidateId || candidate.rawId === candidateId;
        });
        if (matches.length) clean[nom.id] = matches[0].id;
      });
      return clean;
    } catch (error) {
      return {};
    }
  }

  function saveVotes() {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(votes));
    } catch (error) {
      /* Приватный режим или запрет хранилища — голосуем до перезагрузки. */
    }
  }

  function getSelected(nom) {
    if (!nom || !votes[nom.id]) return null;
    return (
      nom.candidates.filter(function (candidate) {
        return candidate.id === votes[nom.id];
      })[0] || null
    );
  }

  function findCandidate(nom, candidateId) {
    if (!nom) return null;
    return (
      nom.candidates.filter(function (candidate) {
        return candidate.id === candidateId;
      })[0] || null
    );
  }

  var votes = loadVotes();

  /* ------------------------------ DOM ---------------------------------- */
  var featuredGrid = $('#featuredGrid');
  var primaryGrid = $('#primaryGrid');
  var moreGrid = $('#moreGrid');

  var header = $('[data-header]');
  var burger = $('[data-burger]');
  var mobileMenu = $('[data-mobile-menu]');

  var voteModal = $('[data-vote-modal]');
  var voteDialog = $('[data-vote-dialog]');
  var voteTitleName = $('[data-vote-title]');
  var voteLead = $('[data-vote-lead]');
  var voteIcon = $('[data-vote-icon]');
  var voteClearBtn = $('[data-vote-clear]');
  var voteGrid = $('[data-vote-grid]');
  var voteStatus = $('[data-vote-status]');
  var voteHome = $('[data-vote-home]');

  var mediaModal = $('[data-media-modal]');
  var mediaDialog = $('[data-media-dialog]');
  var mediaKicker = $('[data-media-kicker]');
  var mediaTitle = $('[data-media-title]');
  var mediaStage = $('[data-media-stage]');

  var ticketModal = $('[data-ticket-modal]');
  var ticketDialog = $('[data-ticket-dialog]');

  var toastEl = $('[data-toast]');

  var activeNominationId = null;
  var activeMediaKey = null;
  var lastFocused = null;
  var lastMediaFocus = null;
  var lastTicketFocus = null;
  var toastTimer = null;
  var menuOpen = false;
  var votePending = false;

  /* --------------------------- Ссылки и год ---------------------------- */
  function applyLinks() {
    $$('[data-link]').forEach(function (el) {
      var key = el.getAttribute('data-link');
      if (!key) return;
      if (links[key]) {
        el.setAttribute('href', links[key]);
      }
      if (key === 'support' || key === 'telegram' || key === 'vk') {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    });

    $$('[data-year]').forEach(function (el) {
      el.textContent = String(data.year || new Date().getFullYear());
    });
  }

  /* ------------------------ Карточки номинаций ------------------------- */
  function artMarkup(nom, selected) {
    var usePhoto = Boolean(nom.featured && selected && selected.photo);
    var src = usePhoto ? selected.photo : nom.icon;
    var className = 'nom-card__art' + (usePhoto ? ' nom-card__art--photo' : '');
    var fallback = usePhoto ? ' data-fallback="' + escapeHtml(nom.icon) + '"' : '';
    return (
      '<img class="' +
      className +
      '" src="' +
      escapeHtml(src) +
      '" alt="" loading="lazy" decoding="async" draggable="false" data-art' +
      fallback +
      '>'
    );
  }

  function cardMarkup(nom) {
    var selected = getSelected(nom);
    var hasChoice = Boolean(selected);
    var label = hasChoice ? 'Изменить выбор' : 'Выбрать';
    var choiceText = hasChoice ? selected.name : 'выбор не сделан';

    return (
      '<article class="nom-card' +
      (nom.featured ? ' nom-card--featured' : '') +
      (hasChoice ? ' is-chosen' : '') +
      '" data-nomination="' +
      escapeHtml(nom.id) +
      '">' +
      '<div class="nom-card__visual">' +
      artMarkup(nom, selected) +
      '</div>' +
      '<h3 class="nom-card__title text-gradient">' +
      escapeHtml(nom.title) +
      '</h3>' +
      '<p class="nom-card__choice" data-choice>' +
      escapeHtml(choiceText) +
      '</p>' +
      '<button class="gem-button" type="button" data-open-vote="' +
      escapeHtml(nom.id) +
      '" aria-label="' +
      escapeHtml(label + ' в номинации ' + nom.title) +
      '">' +
      '<span class="gem-button__text">' +
      escapeHtml(label) +
      '</span>' +
      '</button>' +
      '</article>'
    );
  }

  function renderCards() {
    var featured = nominations
      .filter(function (nom) {
        return nom.featured;
      })
      .slice(0, 2);

    var rest = nominations.filter(function (nom) {
      return featured.indexOf(nom) === -1;
    });

    if (featuredGrid) featuredGrid.innerHTML = featured.map(cardMarkup).join('');
    if (primaryGrid) primaryGrid.innerHTML = rest.slice(0, 3).map(cardMarkup).join('');
    if (moreGrid) moreGrid.innerHTML = rest.slice(3).map(cardMarkup).join('');
  }

  function findCard(nomId) {
    return (
      $$('.nom-card').filter(function (card) {
        return card.getAttribute('data-nomination') === nomId;
      })[0] || null
    );
  }

  function updateCard(nomId) {
    var nom = nominationsById[nomId];
    var card = findCard(nomId);
    if (!nom || !card) return;

    var selected = getSelected(nom);
    var hasChoice = Boolean(selected);
    var label = hasChoice ? 'Изменить выбор' : 'Выбрать';

    card.classList.toggle('is-chosen', hasChoice);

    var choiceEl = $('[data-choice]', card);
    if (choiceEl) choiceEl.textContent = hasChoice ? selected.name : 'выбор не сделан';

    var button = $('[data-open-vote]', card);
    if (button) {
      var buttonText = $('.gem-button__text', button);
      if (buttonText) buttonText.textContent = label;
      button.setAttribute('aria-label', label + ' в номинации ' + nom.title);
    }

    if (nom.featured) {
      var art = $('[data-art]', card);
      if (art) {
        var usePhoto = Boolean(selected && selected.photo);
        var src = usePhoto ? selected.photo : nom.icon;
        if (art.getAttribute('src') !== src || art.classList.contains('nom-card__art--photo') !== usePhoto) {
          art.classList.toggle('nom-card__art--photo', usePhoto);
          if (usePhoto) {
            art.setAttribute('data-fallback', nom.icon);
          } else {
            art.removeAttribute('data-fallback');
          }
          art.setAttribute('src', src);
        }
      }
    }
  }

  /* --------------------- Ошибка загрузки картинок ---------------------- */
  function makeMonogram(name) {
    var monogram = document.createElement('span');
    monogram.className = 'candidate__monogram';
    monogram.setAttribute('aria-hidden', 'true');
    monogram.textContent = getInitials(name);
    return monogram;
  }

  function handleImageError(event) {
    var img = event.target;
    if (!(img instanceof HTMLImageElement)) return;

    if (img.classList.contains('nom-card__art')) {
      var fallback = img.getAttribute('data-fallback');
      if (!fallback) return;
      img.removeAttribute('data-fallback');
      img.classList.remove('nom-card__art--photo');
      img.setAttribute('src', fallback);
      return;
    }

    if (img.classList.contains('candidate__media-poster')) {
      img.style.display = 'none';
      return;
    }

    if (img.classList.contains('candidate__photo') || img.classList.contains('candidate__cover')) {
      var candidateCard = img.closest('.candidate');
      var name = candidateCard ? candidateCard.getAttribute('data-name') || '' : '';
      img.replaceWith(makeMonogram(name));
    }
  }

  /* ---------------------- Появление при скролле ------------------------ */
  function initReveal() {
    var revealItems = $$('[data-reveal]');
    var cards = $$('.nom-card');
    var all = revealItems.concat(cards);
    if (!all.length) return;

    if (!('IntersectionObserver' in window) || prefersReducedMotion()) {
      all.forEach(function (el) {
        el.classList.add(el.classList.contains('nom-card') ? 'is-visible' : 'is-revealed');
      });
      return;
    }

    cards.forEach(function (card) {
      var siblings = card.parentElement ? Array.prototype.slice.call(card.parentElement.children) : [card];
      var index = Math.max(0, siblings.indexOf(card)) % 4;
      card.style.setProperty('--card-delay', (index * 0.07).toFixed(2) + 's');
    });

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var el = entry.target;
          el.classList.add(el.classList.contains('nom-card') ? 'is-visible' : 'is-revealed');
          observer.unobserve(el);
        });
      },
      { rootMargin: '0px 0px -6% 0px', threshold: 0.06 }
    );

    all.forEach(function (el) {
      observer.observe(el);
    });
  }

  /* --------------------------- Мобильное меню -------------------------- */
  function syncBodyLock() {
    var locked =
      menuOpen ||
      (voteModal && voteModal.classList.contains('is-open')) ||
      (mediaModal && mediaModal.classList.contains('is-open')) ||
      (ticketModal && ticketModal.classList.contains('is-open'));
    document.body.classList.toggle('is-locked', Boolean(locked));
  }

  function setMenu(open) {
    if (!burger || !mobileMenu) return;
    menuOpen = Boolean(open);
    burger.setAttribute('aria-expanded', String(menuOpen));
    burger.setAttribute('aria-label', menuOpen ? 'Закрыть меню' : 'Открыть меню');
    mobileMenu.hidden = !menuOpen;
    syncBodyLock();
  }

  function initMobileMenu() {
    if (!burger || !mobileMenu) return;

    burger.addEventListener('click', function () {
      setMenu(!menuOpen);
    });

    $$('[data-mobile-link]', mobileMenu).forEach(function (link) {
      link.addEventListener('click', function () {
        setMenu(false);
      });
    });

    window.addEventListener('resize', function () {
      if (window.innerWidth > 980 && menuOpen) setMenu(false);
    });
  }

  /* ------------------------------ FAQ ---------------------------------- */
  function initFaq() {
    var items = $$('.faq__item');
    if (!items.length) return;

    items.forEach(function (item) {
      var button = $('.faq__question', item);
      var panel = $('.faq__panel', item);
      if (!button || !panel) return;

      panel.addEventListener('transitionend', function (event) {
        if (event.propertyName !== 'height' || !item.classList.contains('is-open')) return;
        panel.style.height = 'auto';
      });

      button.addEventListener('click', function () {
        var isOpen = item.classList.contains('is-open');

        items.forEach(function (other) {
          if (other === item) return;
          var otherPanel = $('.faq__panel', other);
          if (!other.classList.contains('is-open') || !otherPanel) return;
          other.classList.remove('is-open');
          $('.faq__question', other).setAttribute('aria-expanded', 'false');
          otherPanel.style.height = otherPanel.scrollHeight + 'px';
          window.requestAnimationFrame(function () {
            otherPanel.style.height = '0px';
          });
        });

        if (isOpen) {
          item.classList.remove('is-open');
          button.setAttribute('aria-expanded', 'false');
          panel.style.height = panel.scrollHeight + 'px';
          window.requestAnimationFrame(function () {
            panel.style.height = '0px';
          });
        } else {
          item.classList.add('is-open');
          button.setAttribute('aria-expanded', 'true');
          panel.style.height = panel.scrollHeight + 'px';
        }
      });
    });
  }

  /* ---------------------- Подсчёт голосов (Abacus) --------------------- */
  function counterUrl(kind, nomId, candidateId) {
    var key = kind + '--' + counterSlug(nomId) + '--' + counterSlug(candidateId);
    return VOTING_BASE + '/hit/' + encodeURIComponent(VOTING_NAMESPACE) + '/' + encodeURIComponent(key);
  }

  async function hitCounter(kind, nomId, candidateId) {
    var url = counterUrl(kind, nomId, candidateId);
    var lastError = null;
    var maxAttempts = 4;

    for (var attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (attempt > 0) await sleep(400 * attempt);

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

        if (response.ok) return true;

        if (response.status === 429) {
          var retryAfter = Number(response.headers.get('Retry-After'));
          var waitMs = !isNaN(retryAfter) && retryAfter > 0 ? retryAfter : 1100 + attempt * 500;
          await sleep(Math.min(waitMs, 4500));
          continue;
        }

        if (response.status >= 500) {
          lastError = new Error('Vote counter is temporarily unavailable');
          continue;
        }

        lastError = new Error('Vote counter rejected the request: ' + response.status);
        lastError.nonRetryable = true;
        throw lastError;
      } catch (error) {
        window.clearTimeout(timer);
        if (error && error.nonRetryable) throw error;
        lastError = error;
      }
    }

    throw lastError || new Error('Vote counter is unavailable');
  }

  function setVotePending(pending) {
    votePending = Boolean(pending);

    if (voteGrid) {
      voteGrid.classList.toggle('is-busy', votePending);
      voteGrid.setAttribute('aria-busy', String(votePending));
      $$('[data-vote-candidate]', voteGrid).forEach(function (button) {
        button.disabled = votePending;
      });
    }

    if (voteModal) voteModal.classList.toggle('is-voting', votePending);

    if (voteClearBtn) {
      if (votePending) {
        voteClearBtn.disabled = true;
      } else if (activeNominationId) {
        voteClearBtn.disabled = !votes[activeNominationId];
      }
    }

    if (!votePending && activeNominationId && voteModal && voteModal.classList.contains('is-open')) {
      updateModalSelection(activeNominationId);
    }
  }

  function focusElement(el) {
    if (!el) return;
    try {
      el.focus({ preventScroll: true });
    } catch (error) {
      el.focus();
    }
  }

  async function changeVote(nomId, targetCandidateId) {
    if (votePending) return;

    var nom = nominationsById[nomId];
    if (!nom) return;

    var oldId = votes[nomId] || null;
    var newId = targetCandidateId || null;

    if (oldId === newId) return;
    if (newId && !findCandidate(nom, newId)) return;

    var wasClearButton = document.activeElement === voteClearBtn;
    setVotePending(true);

    try {
      if (oldId && newId) {
        /* Меняем выбор: сначала снимаем старый голос, потом добавляем новый. */
        await hitCounter('rem', nomId, oldId);
        try {
          await hitCounter('add', nomId, newId);
        } catch (addError) {
          delete votes[nomId];
          saveVotes();
          syncNomination(nomId);
          announce('Голос за прежнего участника снят, а новый не сохранился. Попробуй выбрать ещё раз.', true);
          return;
        }
        votes[nomId] = newId;
        saveVotes();
        syncNomination(nomId);
        announce('Выбор изменён');
      } else if (newId) {
        await hitCounter('add', nomId, newId);
        votes[nomId] = newId;
        saveVotes();
        syncNomination(nomId);
        announce('Голос засчитан');
      } else if (oldId) {
        await hitCounter('rem', nomId, oldId);
        delete votes[nomId];
        saveVotes();
        syncNomination(nomId);
        announce('Выбор отменён');
      }
    } catch (error) {
      announce('Не удалось сохранить голос. Проверь соединение с интернетом и попробуй ещё раз.', true);
    } finally {
      setVotePending(false);

      if (wasClearButton && activeNominationId === nomId && voteClearBtn && voteClearBtn.disabled) {
        var firstButton = voteGrid ? $('[data-vote-candidate]', voteGrid) : null;
        focusElement(firstButton || voteDialog || voteModal);
      }
    }
  }

  function toggleVote(nomId, candidateId) {
    if (votePending) return;
    var current = votes[nomId] || null;
    changeVote(nomId, current === candidateId ? null : candidateId);
  }

  /* ------------------------- Окно голосования -------------------------- */
  function candidateVisualMarkup(candidate) {
    var name = escapeHtml(candidate.name);
    var fallbackName = ' data-fallback-name="' + name + '"';

    if (candidate.clip) {
      var clip = candidate.clip;
      var clipPoster = clip.poster
        ? '<img class="candidate__media-poster" src="' +
          escapeHtml(clip.poster) +
          '" alt="" loading="lazy" decoding="async" draggable="false" data-fallback-name="' +
          name +
          '">'
        : '';
      var clipDuration = clip.duration
        ? '<span class="candidate__duration">' + escapeHtml(clip.duration) + '</span>'
        : '';
      var listenButton = candidate.media
        ? '<button class="candidate__listen" type="button" data-open-media="' +
          escapeHtml(candidate.id) +
          '" data-media-kind="audio" aria-label="' +
          escapeHtml('Слушать трек: ' + candidate.name) +
          '"><span class="candidate__listen-icon" aria-hidden="true"></span><span>Слушать трек</span></button>'
        : '';

      return (
        '<div class="candidate__visual candidate__visual--media">' +
        '<div class="candidate__media-stack">' +
        '<button class="candidate__media candidate__media--video candidate__media--clip" type="button" data-open-media="' +
        escapeHtml(candidate.id) +
        '" data-media-kind="clip" aria-label="' +
        escapeHtml('Смотреть клип: ' + candidate.name) +
        '">' +
        clipPoster +
        '<span class="candidate__media-badge">Клип</span>' +
        '<span class="candidate__media-shade" aria-hidden="true"></span>' +
        '<span class="candidate__play" aria-hidden="true"><span class="candidate__play-icon"></span></span>' +
        clipDuration +
        '</button>' +
        listenButton +
        '</div>' +
        '</div>'
      );
    }

    if (candidate.media) {
      var isAudio = candidate.media.type === 'audio';
      var poster = candidate.media.poster
        ? '<img class="candidate__media-poster" src="' +
          escapeHtml(candidate.media.poster) +
          '" alt="" loading="lazy" decoding="async" draggable="false" data-fallback-name="' +
          name +
          '">'
        : '';
      var duration = candidate.media.duration
        ? '<span class="candidate__duration">' + escapeHtml(candidate.media.duration) + '</span>'
        : '';
      return (
        '<div class="candidate__visual candidate__visual--media">' +
        '<button class="candidate__media candidate__media--' +
        (isAudio ? 'audio' : 'video') +
        '" type="button" data-open-media="' +
        escapeHtml(candidate.id) +
        '" aria-label="' +
        escapeHtml((isAudio ? 'Включить трек: ' : 'Смотреть видео: ') + candidate.name) +
        '">' +
        poster +
        '<span class="candidate__media-shade" aria-hidden="true"></span>' +
        '<span class="candidate__play" aria-hidden="true"><span class="candidate__play-icon"></span></span>' +
        duration +
        '</button>' +
        '</div>'
      );
    }

    if (candidate.photo) {
      if (candidate.fit) {
        return (
          '<div class="candidate__visual candidate__visual--cover">' +
          '<span class="candidate__cover-frame">' +
          '<img class="candidate__cover candidate__cover--' +
          candidate.fit +
          '" src="' +
          escapeHtml(candidate.photo) +
          '" alt="" loading="lazy" decoding="async" draggable="false"' +
          fallbackName +
          '>' +
          '</span>' +
          '</div>'
        );
      }

      return (
        '<div class="candidate__visual">' +
        '<img class="candidate__photo" src="' +
        escapeHtml(candidate.photo) +
        '" alt="" loading="lazy" decoding="async" draggable="false"' +
        fallbackName +
        '>' +
        '</div>'
      );
    }

    return (
      '<div class="candidate__visual">' +
      '<span class="candidate__monogram" aria-hidden="true">' +
      escapeHtml(getInitials(candidate.name)) +
      '</span>' +
      '</div>'
    );
  }

  function candidateMarkup(candidate, selected) {
    var label = selected ? 'Отменить выбор' : 'Выбрать';
    var ariaLabel = (selected ? 'Отменить выбор: ' : 'Выбрать участника: ') + candidate.name;

    return (
      '<article class="candidate' +
      (selected ? ' is-selected' : '') +
      '" data-candidate="' +
      escapeHtml(candidate.id) +
      '" data-name="' +
      escapeHtml(candidate.name) +
      '">' +
      candidateVisualMarkup(candidate) +
      '<h3 class="candidate__name">' +
      escapeHtml(candidate.name) +
      '</h3>' +
      '<p class="candidate__tag">' +
      escapeHtml(candidate.tag) +
      '</p>' +
      '<span class="candidate__divider" aria-hidden="true"></span>' +
      '<button class="gem-button" type="button" data-vote-candidate="' +
      escapeHtml(candidate.id) +
      '" aria-pressed="' +
      (selected ? 'true' : 'false') +
      '" aria-label="' +
      escapeHtml(ariaLabel) +
      '">' +
      '<span class="gem-button__text">' +
      escapeHtml(label) +
      '</span>' +
      '</button>' +
      '</article>'
    );
  }

  function renderModalCandidates(nom) {
    if (!voteGrid) return;

    if (!nom.candidates.length) {
      if (voteStatus) {
        voteStatus.hidden = false;
        voteStatus.textContent = 'В этой номинации пока нет участников.';
      }
      voteGrid.innerHTML = '';
      if (voteClearBtn) voteClearBtn.disabled = true;
      return;
    }

    if (voteStatus) {
      voteStatus.hidden = true;
      voteStatus.textContent = '';
    }

    voteGrid.innerHTML = nom.candidates
      .map(function (candidate) {
        return candidateMarkup(candidate, candidate.id === votes[nom.id]);
      })
      .join('');

    updateModalSelection(nom.id);
  }

  function updateModalSelection(nomId) {
    if (!voteGrid) return;
    var selectedId = votes[nomId] || null;

    $$('.candidate[data-candidate]', voteGrid).forEach(function (card) {
      var candidateId = card.getAttribute('data-candidate');
      var selected = candidateId === selectedId;
      var name = card.getAttribute('data-name') || '';

      card.classList.toggle('is-selected', selected);

      var button = $('[data-vote-candidate]', card);
      if (!button) return;

      button.setAttribute('aria-pressed', String(selected));
      button.setAttribute('aria-label', (selected ? 'Отменить выбор: ' : 'Выбрать участника: ') + name);

      var text = $('.gem-button__text', button);
      if (text) text.textContent = selected ? 'Отменить выбор' : 'Выбрать';
    });

    if (voteClearBtn) voteClearBtn.disabled = !selectedId || votePending;
  }

  function syncNomination(nomId) {
    updateCard(nomId);
    if (activeNominationId === nomId && voteModal && voteModal.classList.contains('is-open') && !votePending) {
      updateModalSelection(nomId);
    }
  }

  function openVoteModal(nomId, trigger) {
    var nom = nominationsById[nomId];
    if (!nom || !voteModal) return;

    if (menuOpen) setMenu(false);

    activeNominationId = nomId;
    lastFocused = trigger || findCardTrigger(nomId) || document.activeElement;

    if (voteTitleName) voteTitleName.textContent = '«' + nom.title + '»';
    if (voteLead) {
      voteLead.textContent =
        nom.description || 'Выбери участника, которого хочешь поддержать. Голос можно изменить в любой момент.';
    }
    if (voteIcon) {
      voteIcon.setAttribute('src', nom.icon);
      voteIcon.setAttribute('alt', '');
    }

    votePending = false;
    renderModalCandidates(nom);

    voteModal.classList.add('is-open');
    voteModal.setAttribute('aria-hidden', 'false');
    voteModal.scrollTop = 0;
    syncBodyLock();

    window.setTimeout(function () {
      if (!voteModal.classList.contains('is-open')) return;
      var closeButton = $('[data-vote-close]', voteModal);
      if (closeButton) focusElement(closeButton);
    }, 30);
  }

  function findCardTrigger(nomId) {
    var card = findCard(nomId);
    return card ? $('[data-open-vote]', card) : null;
  }

  function closeVoteModal() {
    if (!voteModal || !voteModal.classList.contains('is-open')) return;

    if (mediaModal && mediaModal.classList.contains('is-open')) closeMediaModal();

    voteModal.classList.remove('is-open');
    voteModal.setAttribute('aria-hidden', 'true');
    activeNominationId = null;
    syncBodyLock();

    var target = lastFocused;
    lastFocused = null;
    if (target && document.contains(target)) focusElement(target);
  }

  /* ------------------------------ Тост --------------------------------- */
  function announce(message, isError) {
    if (!toastEl) return;
    window.clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.toggle('is-error', Boolean(isError));
    toastEl.classList.add('is-visible');
    toastTimer = window.setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, isError ? 3600 : 2200);
  }

  /* ------------------------- Плеер видео и аудио ----------------------- */
  function openMediaModal(nomId, candidateId, mediaKind) {
    var nom = nominationsById[nomId];
    var candidate = findCandidate(nom, candidateId);
    var useClip = mediaKind === 'clip' && candidate && candidate.clip;
    var media = useClip ? candidate.clip : candidate ? candidate.media : null;
    if (!nom || !candidate || !media || !mediaModal || !mediaStage) return;

    activeMediaKey = nomId + '::' + candidateId + '::' + (useClip ? 'clip' : 'media');
    lastMediaFocus = activeMediaKey && document.activeElement ? document.activeElement : null;

    if (mediaKicker) {
      var mediaLabel = media.type === 'audio' ? 'трек' : useClip ? 'клип' : 'видео';
      mediaKicker.textContent =
        nom.title + ' · ' + mediaLabel + (media.duration ? ' · ' + media.duration : '');
    }
    if (mediaTitle) mediaTitle.textContent = media.title || candidate.name;

    if (media.type === 'video') {
      mediaStage.className = 'media-modal__stage media-modal__stage--video';
      mediaStage.innerHTML =
        '<video class="media-modal__video" controls autoplay playsinline preload="metadata"' +
        (media.poster ? ' poster="' + escapeHtml(media.poster) + '"' : '') +
        ' src="' +
        escapeHtml(media.src) +
        '"></video>';
    } else {
      mediaStage.className = 'media-modal__stage media-modal__stage--audio';
      mediaStage.innerHTML =
        '<div class="media-modal__audio">' +
        (media.poster
          ? '<img class="media-modal__cover" src="' + escapeHtml(media.poster) + '" alt="" draggable="false">'
          : '') +
        '<audio class="media-modal__player" controls autoplay playsinline preload="metadata" src="' +
        escapeHtml(media.src) +
        '"></audio>' +
        '</div>';
    }

    var player = $('video, audio', mediaStage);
    if (player) {
      player.addEventListener('error', function () {
        if (!mediaStage) return;
        mediaStage.innerHTML =
          '<p class="media-modal__error">Не удалось загрузить файл. Проверь соединение и попробуй открыть ещё раз.</p>';
      });
      var playPromise = player.play();
      if (playPromise && typeof playPromise.catch === 'function') playPromise.catch(function () {});
    }

    mediaModal.classList.add('is-open');
    mediaModal.setAttribute('aria-hidden', 'false');
    if (voteModal && voteModal.classList.contains('is-open')) voteModal.setAttribute('aria-hidden', 'true');
    syncBodyLock();

    window.setTimeout(function () {
      if (!mediaModal.classList.contains('is-open')) return;
      var closeButton = $('[data-media-close].media-modal__close', mediaModal);
      if (closeButton) focusElement(closeButton);
    }, 30);
  }

  function closeMediaModal() {
    if (!mediaModal || !mediaModal.classList.contains('is-open')) return;

    if (mediaStage) {
      $$('video, audio', mediaStage).forEach(function (player) {
        try {
          player.pause();
          player.removeAttribute('src');
          player.load();
        } catch (error) {
          /* ignore */
        }
      });
      mediaStage.innerHTML = '';
    }

    mediaModal.classList.remove('is-open');
    mediaModal.setAttribute('aria-hidden', 'true');
    activeMediaKey = null;

    if (voteModal && voteModal.classList.contains('is-open')) {
      voteModal.setAttribute('aria-hidden', 'false');
    }
    syncBodyLock();

    var target = lastMediaFocus;
    lastMediaFocus = null;
    if (target && document.contains(target)) focusElement(target);
  }

  function initMediaModal() {
    if (!mediaModal) return;
    mediaModal.addEventListener('click', function (event) {
      if (event.target.closest('[data-media-close]')) closeMediaModal();
    });
  }

  /* ------------------------- Окно голосования: события ---------------- */
  function initVoteModal() {
    if (!voteModal) return;

    voteModal.addEventListener('click', function (event) {
      if (event.target.closest('[data-vote-close]')) {
        closeVoteModal();
        return;
      }

      if (event.target.closest('[data-vote-clear]')) {
        if (activeNominationId && !votePending) changeVote(activeNominationId, null);
        return;
      }

      var mediaBtn = event.target.closest('[data-open-media]');
      if (mediaBtn) {
        if (activeNominationId) {
          openMediaModal(
            activeNominationId,
            mediaBtn.getAttribute('data-open-media'),
            mediaBtn.getAttribute('data-media-kind') || 'media'
          );
        }
        return;
      }

      var candidateBtn = event.target.closest('[data-vote-candidate]');
      if (candidateBtn && activeNominationId) {
        toggleVote(activeNominationId, candidateBtn.getAttribute('data-vote-candidate'));
      }
    });

    if (voteHome) {
      voteHome.addEventListener('click', function (event) {
        event.preventDefault();
        closeVoteModal();
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      });
    }
  }

  /* -------------------------- Окно «Билеты» ---------------------------- */
  function initTicketModal() {
    if (!ticketModal) return;

    ticketModal.addEventListener('click', function (event) {
      if (event.target.closest('[data-ticket-close]')) closeTicketModal();
    });
  }

  function openTicketModal() {
    if (links.ticketUrl) {
      window.open(links.ticketUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (!ticketModal) return;

    if (menuOpen) setMenu(false);
    lastTicketFocus = document.activeElement;

    ticketModal.classList.add('is-open');
    ticketModal.setAttribute('aria-hidden', 'false');
    syncBodyLock();

    window.setTimeout(function () {
      if (!ticketModal.classList.contains('is-open') || !ticketDialog) return;
      focusElement(ticketDialog);
    }, 30);
  }

  function closeTicketModal() {
    if (!ticketModal || !ticketModal.classList.contains('is-open')) return;

    ticketModal.classList.remove('is-open');
    ticketModal.setAttribute('aria-hidden', 'true');
    syncBodyLock();

    var target = lastTicketFocus;
    lastTicketFocus = null;
    if (target && document.contains(target)) focusElement(target);
  }

  /* --------------------------- Глобальные события ---------------------- */
  function initGlobalEvents() {
    document.addEventListener('click', function (event) {
      var openBtn = event.target.closest('[data-open-vote]');
      if (openBtn) {
        openVoteModal(openBtn.getAttribute('data-open-vote'), openBtn);
        return;
      }

      var ticketBtn = event.target.closest('[data-ticket]');
      if (ticketBtn) openTicketModal();
    });

    document.addEventListener('error', handleImageError, true);

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' || event.key === 'Esc') {
        if (mediaModal && mediaModal.classList.contains('is-open')) {
          event.preventDefault();
          closeMediaModal();
          return;
        }
        if (ticketModal && ticketModal.classList.contains('is-open')) {
          event.preventDefault();
          closeTicketModal();
          return;
        }
        if (voteModal && voteModal.classList.contains('is-open')) {
          event.preventDefault();
          closeVoteModal();
          return;
        }
        if (menuOpen) {
          event.preventDefault();
          setMenu(false);
          burger.focus();
        }
        return;
      }

      if (event.key === 'Tab') {
        if (mediaModal && mediaModal.classList.contains('is-open')) {
          trapFocus(mediaModal, event);
        } else if (ticketModal && ticketModal.classList.contains('is-open')) {
          trapFocus(ticketModal, event);
        } else if (voteModal && voteModal.classList.contains('is-open')) {
          trapFocus(voteModal, event);
        }
      }
    });

    window.addEventListener('storage', function (event) {
      if (event.key !== storageKey) return;
      votes = loadVotes();
      nominations.forEach(function (nom) {
        updateCard(nom.id);
      });
      if (activeNominationId && voteModal && voteModal.classList.contains('is-open') && !votePending) {
        updateModalSelection(activeNominationId);
      }
    });
  }

  /* ------------------------ Активный пункт меню ------------------------ */
  function initNavHighlight() {
    var navLinks = $$('[data-nav-link]');
    if (!navLinks.length) return;

    var sections = ['nominations', 'about', 'faq']
      .map(function (id) {
        return document.getElementById(id);
      })
      .filter(Boolean);

    var ticking = false;

    function update() {
      ticking = false;
      var headerHeight = header ? header.offsetHeight : 86;
      var probe = window.scrollY + headerHeight + 140;
      var current = sections[0];

      sections.forEach(function (section) {
        if (section.offsetTop <= probe) current = section;
      });

      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 6) {
        current = sections[sections.length - 1];
      }

      navLinks.forEach(function (link) {
        var isActive = current && link.getAttribute('href') === '#' + current.id;
        link.classList.toggle('is-active', Boolean(isActive));
        if (isActive) {
          link.setAttribute('aria-current', 'true');
        } else {
          link.removeAttribute('aria-current');
        }
      });
    }

    function onScroll() {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    update();
  }

  /* ------------------------ Открытие по #vote-id ----------------------- */
  function openFromHash() {
    var match = /^#vote-([a-z0-9а-яё_-]+)$/i.exec(window.location.hash || '');
    if (!match) return;
    var nomId = decodeURIComponent(match[1]);
    if (nominationsById[nomId]) {
      window.setTimeout(function () {
        openVoteModal(nomId, null);
      }, 80);
    }
  }

  /* ------------------------------ Старт -------------------------------- */
  try {
    applyLinks();
    renderCards();
    initReveal();
    initMobileMenu();
    initFaq();
    initVoteModal();
    initMediaModal();
    initTicketModal();
    initGlobalEvents();
    initNavHighlight();
    openFromHash();
  } catch (error) {
    $$('[data-reveal], .nom-card').forEach(function (el) {
      el.classList.add(el.classList.contains('nom-card') ? 'is-visible' : 'is-revealed');
    });
    if (window.console && console.error) console.error(error);
  }
})();
