// Anatomiya Yordamchi — MiniApp
//
// Kept deliberately light so it stays smooth on slow phones:
//   * only what is on screen is rendered (answers and textbook pages are built when opened);
//   * the 50-ticket grid is built once and then only updated;
//   * search runs over a prepared index, waits for a pause in typing, and shows results in pages.
(function () {
  'use strict';

  var API_BASE = 'https://anatomiya-bot.onrender.com';
  var BOT_PRO_LINK = 'https://t.me/Anatomyaexam_bot?start=pro';
  var CONTACT_LINK = 'https://t.me/Almedicus';
  var CARD_NUMBER = '9860080128483288';
  var FREE_TICKETS = 7;

  var ACCESS_CACHE_KEY = 'anatomy_access_v2';
  var ACCESS_CACHE_MAX_AGE = 3 * 24 * 60 * 60 * 1000;
  var LEARNED_KEY = 'anatomy_learned_v1';
  var LAST_TICKET_KEY = 'anatomy_last_ticket';

  var RESULTS_PAGE = 30;
  var SEARCH_DELAY = 160;
  var MAX_ZOOM = 5;

  var SYSTEMS = {
    Osteologiya: 'bone',
    Miologiya: 'muscle',
    Splanxnologiya: 'viscera',
    Angiologiya: 'vessel',
    Nevrologiya: 'nerve'
  };

  var BODY_MARK = "📖 <strong>Darslik bo'yicha to'liq ma'lumot:</strong>";
  var PLAN_MARK = "💡 <strong>Og'zaki imtihon uchun muhim rejasi:</strong>";
  var LEGEND_MARK = '<div class="figure-legend-card"';

  var ICON_CHEV = '<svg class="i-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>';
  var ICON_CHECK = '<svg class="i-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="5 12.5 10 17.5 19 7"/></svg>';
  var ICON_LOCK = '<svg class="lock" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';

  // ---------------------------------------------------------------- environment

  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var tgInitData = (tg && tg.initData) || '';
  var tgUserId = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id) || 0;
  var inTelegram = !!tgInitData;

  var tickets = (window.ANATOMY_DATA && window.ANATOMY_DATA.tickets) || [];
  var ticketByNum = {};
  var questionById = {};
  tickets.forEach(function (t) {
    ticketByNum[t.ticket] = t;
    t.questions.forEach(function (q) { questionById[q.id] = q; });
  });

  function $(id) { return document.getElementById(id); }

  function readJSON(key, fallback) {
    try {
      var value = JSON.parse(localStorage.getItem(key) || 'null');
      return value === null ? fallback : value;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }

  function tgCall(fn) {
    try { if (tg) fn(tg); } catch (e) {}
  }

  function esc(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------------------------------------------------------------- access (PRO / free mode)
  // The bot backend decides who is PRO: it verifies Telegram's signature on initData,
  // so nothing typed into the address bar (?pro=1, ?free=1) can unlock paid tickets.
  // The last answer is cached only so the app opens without a "locked" flash.

  function readAccessCache() {
    try { localStorage.removeItem('anatomy_pro_unlocked'); } catch (e) {} // flag from old builds; not trusted
    var cached = readJSON(ACCESS_CACHE_KEY, null);
    if (cached && cached.uid === tgUserId && Date.now() - cached.ts < ACCESS_CACHE_MAX_AGE) {
      return cached;
    }
    return null;
  }

  var cachedAccess = readAccessCache();
  var serverFreeMode = !!(cachedAccess && cachedAccess.free_mode);
  var serverPro = !!(cachedAccess && cachedAccess.is_pro);

  function isUnlocked() { return serverFreeMode || serverPro; }
  function isLocked(ticketNum) { return ticketNum > FREE_TICKETS && !isUnlocked(); }

  function syncAccess() {
    fetch(API_BASE + '/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ init_data: tgInitData })
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || typeof cfg.free_mode !== 'boolean') return;
        var freeMode = cfg.free_mode;
        var pro = cfg.is_pro === true;
        writeJSON(ACCESS_CACHE_KEY, { uid: tgUserId, is_pro: pro, free_mode: freeMode, ts: Date.now() });
        if (freeMode === serverFreeMode && pro === serverPro) return;
        serverFreeMode = freeMode;
        serverPro = pro;
        refreshAccessUI();
      })
      .catch(function () {});
  }

  // ---------------------------------------------------------------- progress (kept on this device)

  var learned = readJSON(LEARNED_KEY, {});
  if (!learned || typeof learned !== 'object') learned = {};
  var lastTicket = parseInt(readJSON(LAST_TICKET_KEY, 0), 10) || 0;
  if (!ticketByNum[lastTicket]) lastTicket = 0;

  function learnedCount(ticket) {
    var n = 0;
    for (var i = 0; i < ticket.questions.length; i++) {
      if (learned[ticket.questions[i].id]) n++;
    }
    return n;
  }

  // ---------------------------------------------------------------- elements

  var el = {
    views: { home: $('viewHome'), ticket: $('viewTicket'), search: $('viewSearch'), help: $('viewHelp') },
    tabs: document.querySelectorAll('.tab'),
    accessNote: $('accessNote'),
    randomBtn: $('randomBtn'),
    resumeBtn: $('resumeBtn'),
    grid: $('ticketGrid'),
    gridKey: $('gridKey'),
    backBtn: $('backBtn'),
    prevBtn: $('prevBtn'),
    nextBtn: $('nextBtn'),
    ticketNum: $('ticketNum'),
    ticketMeta: $('ticketMeta'),
    questionList: $('questionList'),
    paywall: $('paywall'),
    oralPlan: $('oralPlan'),
    randomBtn2: $('randomBtn2'),
    searchInput: $('searchInput'),
    searchClear: $('searchClear'),
    sysChips: $('sysChips'),
    searchResults: $('searchResults'),
    planNote: $('planNote'),
    planBuy: $('planBuy'),
    viewer: $('viewer'),
    viewerTitle: $('viewerTitle'),
    viewerImg: $('viewerImg'),
    viewerClose: $('viewerClose'),
    stage: $('stage'),
    legendBtn: $('legendBtn'),
    legendSheet: $('legendSheet'),
    legendSheetList: $('legendSheetList'),
    zoomInBtn: $('zoomInBtn'),
    zoomOutBtn: $('zoomOutBtn'),
    toast: $('toast')
  };

  var view = 'home';
  var currentTicket = 0;
  var homeScroll = 0;

  // ---------------------------------------------------------------- small helpers

  var toastTimer = 0;
  function toast(message) {
    clearTimeout(toastTimer);
    el.toast.textContent = message;
    el.toast.classList.remove('is-hiding');
    el.toast.hidden = false;
    toastTimer = setTimeout(function () {
      el.toast.classList.add('is-hiding');
      toastTimer = setTimeout(function () { el.toast.hidden = true; }, 180);
    }, 1800);
  }

  function haptic() {
    tgCall(function (t) { if (t.HapticFeedback) t.HapticFeedback.selectionChanged(); });
  }

  function openLink(url) {
    if (inTelegram && tg.openTelegramLink) {
      try { tg.openTelegramLink(url); return; } catch (e) {}
    }
    window.open(url, '_blank', 'noopener');
  }

  function copyCard() {
    function done() { toast('Karta raqami nusxalandi'); haptic(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = CARD_NUMBER;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      if (ok) done(); else toast('Nusxalab bo‘lmadi. Raqamni bosib turib belgilang.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(CARD_NUMBER).then(done, fallback);
    } else {
      fallback();
    }
  }

  function applyTheme() {
    var dark = tg && inTelegram
      ? tg.colorScheme === 'dark'
      : !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  }

  // ---------------------------------------------------------------- navigation

  function show(next) {
    view = next;
    Object.keys(el.views).forEach(function (name) { el.views[name].hidden = name !== next; });
    var activeTab = next === 'ticket' ? 'home' : next;
    for (var i = 0; i < el.tabs.length; i++) {
      if (el.tabs[i].getAttribute('data-tab') === activeTab) el.tabs[i].setAttribute('aria-current', 'page');
      else el.tabs[i].removeAttribute('aria-current');
    }
    syncBackButton();
  }

  function syncBackButton() {
    tgCall(function (t) {
      if (!t.BackButton) return;
      if (view === 'ticket' || !el.viewer.hidden) t.BackButton.show(); else t.BackButton.hide();
    });
  }

  function goHome() {
    show('home');
    refreshHome();
    window.scrollTo(0, homeScroll);
  }

  function handleBack() {
    if (!el.viewer.hidden) closeViewer();
    else if (view === 'ticket') goHome();
  }

  // ---------------------------------------------------------------- home

  function buildGrid() {
    var html = '';
    for (var i = 0; i < tickets.length; i++) {
      html += '<button class="cell" type="button" data-ticket="' + tickets[i].ticket + '"></button>';
    }
    el.grid.innerHTML = html;
  }

  function refreshHome() {
    var cells = el.grid.children;
    var anyProgress = false;
    for (var i = 0; i < cells.length; i++) {
      var ticket = tickets[i];
      var locked = isLocked(ticket.ticket);
      var done = learnedCount(ticket);
      if (done) anyProgress = true;
      var cls = 'cell';
      if (done === ticket.questions.length) cls += ' is-done';
      if (ticket.ticket === lastTicket) cls += ' is-last';
      if (locked) cls += ' is-locked';
      cells[i].className = cls;
      cells[i].style.setProperty('--done', String(done));
      cells[i].innerHTML = ticket.ticket + (locked ? ICON_LOCK : '');
      cells[i].setAttribute('aria-label',
        ticket.ticket + '-bilet' + (locked ? ', PRO obunada' : '') + (done ? ', ' + done + ' ta savol o‘rganilgan' : ''));
    }
    el.gridKey.hidden = !anyProgress;

    if (lastTicket) {
      el.resumeBtn.textContent = lastTicket + '-biletni davom ettirish';
      el.resumeBtn.hidden = false;
    } else {
      el.resumeBtn.hidden = true;
    }

    if (serverFreeMode) {
      el.accessNote.textContent = 'Hozir barcha 50 bilet bepul ochiq.';
    } else if (serverPro) {
      el.accessNote.textContent = 'PRO faol: barcha 50 bilet ochiq.';
    } else {
      el.accessNote.innerHTML = '1–7-biletlar bepul, qolganlari PRO obunada. ' +
        '<button class="text-btn" type="button" data-tab-link="help">PRO olish</button>';
    }
  }

  function refreshHelp() {
    if (serverFreeMode) {
      el.planNote.textContent = 'Hozir barcha 50 bilet hamma uchun bepul ochiq.';
      el.planBuy.hidden = true;
    } else if (serverPro) {
      el.planNote.textContent = 'Sizda PRO faol. Barcha 50 bilet, javoblar va darslik sahifalari ochiq.';
      el.planBuy.hidden = true;
    } else {
      el.planNote.textContent = '1–7-biletlar bepul. PRO qolgan 43 biletni ochadi: 19 990 so‘m, bir marta to‘lanadi. ' +
        'Kartaga o‘tkazib, chekni botga yuboring.';
      el.planBuy.hidden = false;
    }
  }

  function pickRandom() {
    var pool = tickets.filter(function (t) { return !isLocked(t.ticket) && t.ticket !== currentTicket; });
    if (!pool.length) pool = tickets;
    haptic();
    openTicket(pool[Math.floor(Math.random() * pool.length)].ticket);
  }

  // ---------------------------------------------------------------- ticket

  function rowHTML(q, extra) {
    var sys = SYSTEMS[q.category] || 'bone';
    var locked = isLocked(q.ticket);
    var cls = 'q' + (learned[q.id] ? ' is-learned' : '');
    var mark = locked ? ICON_LOCK : ICON_CHEV + ICON_CHECK;
    return '<article class="' + cls + '" data-sys="' + sys + '" data-qid="' + esc(q.id) + '">' +
      '<button class="q-head" type="button"' + (extra ? '' : ' aria-expanded="false"') + '>' +
        '<span class="q-sys">' + (extra ? '' : q.q_num + '. ') + esc(q.category) +
          (extra ? '<span class="q-ref">' + q.ticket + '-bilet, ' + q.q_num + '-savol</span>' : '') + '</span>' +
        '<span class="q-text">' + (extra && extra.title ? extra.title : esc(q.question)) + '</span>' +
        (extra && extra.snippet ? '<span class="q-snippet">' + extra.snippet + '</span>' : '') +
        '<span class="q-mark" aria-hidden="true">' + (extra ? (locked ? ICON_LOCK : '') : mark) + '</span>' +
      '</button>' +
      (extra ? '' : '<div class="q-body" hidden></div>') +
    '</article>';
  }

  function openTicket(num, focusQid) {
    var ticket = ticketByNum[num];
    if (!ticket) return;
    if (view === 'home') homeScroll = window.scrollY || 0;
    currentTicket = num;
    lastTicket = num;
    writeJSON(LAST_TICKET_KEY, num);
    renderTicket(focusQid);
    show('ticket');
    if (!focusQid || isLocked(num)) window.scrollTo(0, 0);
  }

  function renderTicket(focusQid) {
    var ticket = ticketByNum[currentTicket];
    var locked = isLocked(currentTicket);
    el.ticketNum.textContent = currentTicket;

    var html = '';
    for (var i = 0; i < ticket.questions.length; i++) html += rowHTML(ticket.questions[i]);
    el.questionList.innerHTML = html;

    el.paywall.hidden = !locked;
    el.oralPlan.hidden = locked;
    el.oralPlan.open = false;
    el.prevBtn.disabled = !ticketByNum[currentTicket - 1];
    el.nextBtn.disabled = !ticketByNum[currentTicket + 1];
    updateTicketMeta();

    if (focusQid && !locked) {
      var row = el.questionList.querySelector('[data-qid="' + focusQid + '"]');
      if (row) {
        setOpen(row, true);
        // wait for layout, then bring the question under the sticky bar
        requestAnimationFrame(function () {
          window.scrollTo(0, Math.max(0, row.getBoundingClientRect().top + window.scrollY - 64));
        });
      }
    }
  }

  function updateTicketMeta() {
    var ticket = ticketByNum[currentTicket];
    var total = ticket.questions.length;
    var done = learnedCount(ticket);
    if (isLocked(currentTicket)) {
      el.ticketMeta.textContent = total + ' ta savol. Javoblar PRO obunada.';
    } else if (done === 0) {
      el.ticketMeta.textContent = total + ' ta savol. Javobni ko‘rish uchun savolni bosing.';
    } else if (done === total) {
      el.ticketMeta.textContent = total + ' ta savolning hammasi o‘rganilgan.';
    } else {
      el.ticketMeta.textContent = total + ' ta savoldan ' + done + ' tasi o‘rganilgan.';
    }
  }

  function setOpen(row, open) {
    var head = row.querySelector('.q-head');
    var body = row.querySelector('.q-body');
    if (!body) return;
    if (open && !body.firstChild) body.innerHTML = bodyHTML(questionById[row.getAttribute('data-qid')]);
    body.hidden = !open;
    row.classList.toggle('is-open', open);
    head.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  function learnButtonHTML(isLearned) {
    return '<button class="btn btn-line learn-btn" type="button" aria-pressed="' + (isLearned ? 'true' : 'false') + '">' +
      (isLearned ? 'O‘rganilgan' : 'O‘rgandim deb belgilash') + '</button>';
  }

  function legendItems(q) {
    return (q.legend_items || []).filter(function (item) {
      return item && item.label && item.label !== 'rasm';
    });
  }

  function legendListHTML(items) {
    var html = '';
    for (var i = 0; i < items.length; i++) {
      html += '<li><b>' + esc(items[i].num) + '</b><span class="latin">' + esc(items[i].label) + '</span></li>';
    }
    return html;
  }

  function bodyHTML(q) {
    var html = '';
    if (q.figure) {
      html += '<button class="plate" type="button" data-zoom aria-label="Darslik sahifasini kattalashtirish">' +
        '<img src="' + esc(q.figure) + '" alt="" loading="lazy" decoding="async">' +
        '<span class="plate-label">Darslik sahifasini ochish</span></button>';
    }
    html += '<div class="answer">' + answerHTML(q) + '</div>';
    var items = legendItems(q);
    if (items.length) {
      html += '<details class="fold"><summary>Rasmdagi belgilar: ' + items.length + ' ta</summary>' +
        '<ol class="legend-list">' + legendListHTML(items) + '</ol></details>';
    }
    var source = answerSource(q);
    if (source) html += '<p class="source">Manba: ' + esc(source) + '</p>';
    return html + learnButtonHTML(!!learned[q.id]);
  }

  function toggleLearned(row) {
    var qid = row.getAttribute('data-qid');
    var now = !learned[qid];
    if (now) learned[qid] = 1; else delete learned[qid];
    writeJSON(LEARNED_KEY, learned);
    row.classList.toggle('is-learned', now);
    var btn = row.querySelector('.learn-btn');
    if (btn) {
      btn.setAttribute('aria-pressed', now ? 'true' : 'false');
      btn.textContent = now ? 'O‘rganilgan' : 'O‘rgandim deb belgilash';
    }
    updateTicketMeta();
    haptic();
    toast(now ? 'O‘rganilgan deb belgilandi' : 'Belgi olib tashlandi');
  }

  // ---------------------------------------------------------------- answer text
  // Answers are textbook pages recognised from scans: hard line breaks every ~60 characters,
  // soft-hyphen marks and occasional stray "<". They are re-flowed into paragraphs and every
  // tag except the two the data really uses is shown as plain text.

  function answerRaw(q) {
    var raw = q.answer || '';
    var start = raw.indexOf(BODY_MARK);
    start = start === -1 ? 0 : start + BODY_MARK.length;
    var end = raw.length;
    var legendAt = raw.indexOf(LEGEND_MARK, start);
    if (legendAt !== -1) end = Math.min(end, legendAt);
    var planAt = raw.indexOf(PLAN_MARK, start);
    if (planAt !== -1) end = Math.min(end, planAt);
    return raw.slice(start, end).replace(/[￾­]\n/g, '').replace(/[￾­]/g, '');
  }

  function answerSource(q) {
    var m = /Rasmiy manba:<\/strong>\s*([^\n]+)/.exec(q.answer || '');
    return m ? m[1].trim().replace(/\.$/, '') : '';
  }

  function visibleText(html) {
    return html.replace(/<\/?(?:strong|span)[^>]*>/g, '');
  }

  function balance(html, open, close) {
    var opens = html.split(open).length - 1;
    var closes = html.split(close).length - 1;
    while (closes > opens) { html = html.replace(close, ''); closes--; }
    while (opens > closes) { html += close; closes++; }
    return html;
  }

  function safeInline(text) {
    var html = esc(text)
      .replace(/&lt;strong&gt;/g, '<strong>')
      .replace(/&lt;\/strong&gt;/g, '</strong>')
      .replace(/&lt;span class=&quot;latin-term&quot;&gt;/g, '<i class="latin">')
      .replace(/&lt;\/span&gt;/g, '</i>');
    return balance(balance(html, '<strong>', '</strong>'), '<i class="latin">', '</i>');
  }

  function answerHTML(q) {
    var lines = answerRaw(q).split('\n');
    var paragraphs = [];
    var current = '';
    var seenText = false;

    function flush(heading) {
      if (current) paragraphs.push({ text: current, heading: !!heading });
      current = '';
    }

    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line) { flush(); continue; }
      var visible = visibleText(line);
      current = current ? current + ' ' + line : line;

      if (!seenText) {
        seenText = true;
        // a short first line without closing punctuation is the section title
        if (visible.length <= 45 && !/[.!?:;,]$/.test(visible) && i + 1 < lines.length) { flush(true); continue; }
      }
      // a sentence that ends well before the usual line width closes a paragraph
      if (visible.length < 50 && /[.!?]$/.test(visible)) flush();
    }
    flush();

    var html = '';
    for (var p = 0; p < paragraphs.length; p++) {
      html += '<p' + (paragraphs[p].heading ? ' class="is-heading"' : '') + '>' + safeInline(paragraphs[p].text) + '</p>';
    }
    return html;
  }

  // ---------------------------------------------------------------- search

  var searchIndex = null;
  var searchTimer = 0;
  var activeSys = 'all';
  var shownResults = RESULTS_PAGE;
  var lastMatches = [];
  var lastNeedle = '';

  // lower-case and treat every kind of apostrophe the same (o', o‘, oʻ ...); keeps string length
  function norm(text) {
    return text.toLowerCase().replace(/[‘’ʻʼ`´]/g, "'");
  }

  function buildIndex() {
    if (searchIndex) return;
    searchIndex = [];
    for (var t = 0; t < tickets.length; t++) {
      var qs = tickets[t].questions;
      for (var i = 0; i < qs.length; i++) {
        var plain = visibleText(answerRaw(qs[i])).replace(/\s+/g, ' ').trim();
        searchIndex.push({ q: qs[i], sys: SYSTEMS[qs[i].category] || 'bone', title: norm(qs[i].question), plain: plain, hay: norm(plain) });
      }
    }
  }

  function markAt(text, at, length) {
    return esc(text.slice(0, at)) + '<mark>' + esc(text.slice(at, at + length)) + '</mark>' + esc(text.slice(at + length));
  }

  function snippetAt(plain, at, length) {
    var from = Math.max(0, at - 44);
    var to = Math.min(plain.length, at + length + 90);
    if (from > 0) { var space = plain.indexOf(' ', from); if (space !== -1 && space < at) from = space + 1; }
    return (from > 0 ? '…' : '') + markAt(plain.slice(from, to), at - from, length) + (to < plain.length ? '…' : '');
  }

  function runSearch() {
    var query = el.searchInput.value.trim();
    el.searchClear.hidden = !el.searchInput.value;
    var needle = norm(query);

    if (needle.length < 2) {
      lastMatches = [];
      lastNeedle = '';
      var examples = ['aorta', 'vagus', 'jigar', 'diafragma', 'peshona'];
      var chips = '';
      for (var e = 0; e < examples.length; e++) {
        chips += '<button class="chip" type="button" data-example="' + examples[e] + '">' + examples[e] + '</button>';
      }
      el.searchResults.innerHTML = '<div class="empty"><strong>Nimani qidiramiz?</strong>' +
        'Barcha 250 savol va ularning javoblari ichidan qidiradi. Kamida 2 ta harf yozing.' +
        '<div class="examples">' + chips + '</div></div>';
      return;
    }

    buildIndex();
    var inTitle = [];
    var inAnswer = [];
    for (var i = 0; i < searchIndex.length; i++) {
      var entry = searchIndex[i];
      if (activeSys !== 'all' && entry.sys !== activeSys) continue;
      var titleAt = entry.title.indexOf(needle);
      var answerAt = entry.hay.indexOf(needle);
      if (titleAt !== -1) inTitle.push({ entry: entry, titleAt: titleAt, answerAt: answerAt });
      else if (answerAt !== -1) inAnswer.push({ entry: entry, titleAt: -1, answerAt: answerAt });
    }
    lastMatches = inTitle.concat(inAnswer);
    lastNeedle = needle;
    shownResults = RESULTS_PAGE;
    renderResults();
  }

  function renderResults() {
    if (!lastMatches.length) {
      el.searchResults.innerHTML = '<div class="empty"><strong>«' + esc(el.searchInput.value.trim()) + '» topilmadi</strong>' +
        'Boshqa so‘z yoki lotincha nomini yozib ko‘ring' + (activeSys !== 'all' ? ', yoki «Hammasi» bo‘limini tanlang.' : '.') + '</div>';
      return;
    }
    var count = Math.min(shownResults, lastMatches.length);
    var html = '<p class="result-count">' + lastMatches.length + ' ta savol topildi</p>';
    for (var i = 0; i < count; i++) {
      var m = lastMatches[i];
      html += rowHTML(m.entry.q, {
        title: m.titleAt !== -1 ? markAt(m.entry.q.question, m.titleAt, lastNeedle.length) : '',
        // answers of locked tickets are paid content: show where the match is, not the text
        snippet: m.answerAt !== -1 && !isLocked(m.entry.q.ticket) ? snippetAt(m.entry.plain, m.answerAt, lastNeedle.length) : ''
      });
    }
    if (count < lastMatches.length) {
      html += '<button class="btn btn-line" type="button" data-more style="margin-top:14px">Yana ' +
        Math.min(RESULTS_PAGE, lastMatches.length - count) + ' tasini ko‘rsatish</button>';
    }
    el.searchResults.innerHTML = html;
  }

  // ---------------------------------------------------------------- textbook page viewer

  var zoom = { s: 1, x: 0, y: 0 };
  var pointers = {};
  var gesture = null;
  var lastTapAt = 0;
  var frame = 0;

  function paintZoom() {
    if (frame) return;
    frame = requestAnimationFrame(function () {
      frame = 0;
      el.viewerImg.style.transform = 'translate3d(' + zoom.x + 'px,' + zoom.y + 'px,0) scale(' + zoom.s + ')';
    });
  }

  function clampZoom() {
    zoom.s = Math.min(MAX_ZOOM, Math.max(1, zoom.s));
    var maxX = Math.max(0, (el.viewerImg.offsetWidth * zoom.s - el.stage.clientWidth) / 2);
    var maxY = Math.max(0, (el.viewerImg.offsetHeight * zoom.s - el.stage.clientHeight) / 2);
    zoom.x = Math.min(maxX, Math.max(-maxX, zoom.x));
    zoom.y = Math.min(maxY, Math.max(-maxY, zoom.y));
  }

  // zoom so that the point (px, py), measured from the centre of the stage, stays under the finger
  function zoomTo(scale, px, py) {
    var next = Math.min(MAX_ZOOM, Math.max(1, scale));
    var ratio = next / zoom.s;
    zoom.x = px - (px - zoom.x) * ratio;
    zoom.y = py - (py - zoom.y) * ratio;
    zoom.s = next;
    clampZoom();
    paintZoom();
  }

  function stagePoint(e) {
    var rect = el.stage.getBoundingClientRect();
    return { x: e.clientX - rect.left - rect.width / 2, y: e.clientY - rect.top - rect.height / 2 };
  }

  function pointerList() {
    return Object.keys(pointers).map(function (id) { return pointers[id]; });
  }

  function startGesture() {
    var pts = pointerList();
    if (pts.length === 1) {
      gesture = { type: 'pan', x: pts[0].x, y: pts[0].y, zx: zoom.x, zy: zoom.y, moved: 0, at: Date.now() };
    } else if (pts.length >= 2) {
      var dx = pts[0].x - pts[1].x, dy = pts[0].y - pts[1].y;
      gesture = {
        type: 'pinch', dist: Math.sqrt(dx * dx + dy * dy) || 1, s: zoom.s,
        mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2, zx: zoom.x, zy: zoom.y
      };
    } else {
      gesture = null;
    }
  }

  function onPointerDown(e) {
    try { el.stage.setPointerCapture(e.pointerId); } catch (err) {}
    pointers[e.pointerId] = stagePoint(e);
    startGesture();
  }

  function onPointerMove(e) {
    if (!pointers[e.pointerId] || !gesture) return;
    pointers[e.pointerId] = stagePoint(e);
    var pts = pointerList();
    if (gesture.type === 'pan' && pts.length === 1) {
      var mx = pts[0].x - gesture.x, my = pts[0].y - gesture.y;
      gesture.moved = Math.max(gesture.moved, Math.abs(mx) + Math.abs(my));
      if (zoom.s > 1) {
        zoom.x = gesture.zx + mx;
        zoom.y = gesture.zy + my;
        clampZoom();
        paintZoom();
      }
    } else if (gesture.type === 'pinch' && pts.length >= 2) {
      var dx = pts[0].x - pts[1].x, dy = pts[0].y - pts[1].y;
      var dist = Math.sqrt(dx * dx + dy * dy) || 1;
      var cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
      var next = Math.min(MAX_ZOOM, Math.max(1, gesture.s * dist / gesture.dist));
      var ratio = next / gesture.s;
      zoom.s = next;
      zoom.x = cx - (gesture.mx - gesture.zx) * ratio;
      zoom.y = cy - (gesture.my - gesture.zy) * ratio;
      clampZoom();
      paintZoom();
    }
  }

  function onPointerUp(e) {
    var point = pointers[e.pointerId];
    if (!point) return;
    var wasTap = gesture && gesture.type === 'pan' && gesture.moved < 10 && Date.now() - gesture.at < 280;
    delete pointers[e.pointerId];
    startGesture();
    if (!wasTap || e.type === 'pointercancel') return;
    var now = Date.now();
    if (now - lastTapAt < 320) {
      lastTapAt = 0;
      if (zoom.s > 1.05) { zoom.s = 1; zoom.x = 0; zoom.y = 0; paintZoom(); }
      else zoomTo(2.6, point.x, point.y);
    } else {
      lastTapAt = now;
    }
  }

  function setLegendOpen(open) {
    el.legendSheet.hidden = !open;
    el.legendBtn.setAttribute('aria-pressed', open ? 'true' : 'false');
  }

  function openViewer(qid) {
    var q = questionById[qid];
    if (!q || !q.figure) return;
    zoom.s = 1; zoom.x = 0; zoom.y = 0;
    el.viewerImg.style.transform = '';
    el.viewerImg.src = q.figure;
    el.viewerImg.alt = 'Darslik sahifasi: ' + q.question;
    el.viewerTitle.textContent = q.question;
    var items = legendItems(q);
    el.legendBtn.hidden = !items.length;
    el.legendSheetList.innerHTML = legendListHTML(items);
    setLegendOpen(false);
    el.viewer.hidden = false;
    document.documentElement.classList.add('is-locked');
    tgCall(function (t) { if (t.disableVerticalSwipes) t.disableVerticalSwipes(); });
    syncBackButton();
    el.viewerClose.focus();
  }

  function closeViewer() {
    el.viewer.hidden = true;
    pointers = {};
    gesture = null;
    document.documentElement.classList.remove('is-locked');
    tgCall(function (t) { if (t.enableVerticalSwipes) t.enableVerticalSwipes(); });
    syncBackButton();
  }

  // ---------------------------------------------------------------- refresh after the server answers

  function refreshAccessUI() {
    refreshHome();
    refreshHelp();
    if (view === 'ticket') renderTicket();
    if (view === 'search' && lastNeedle) renderResults();
  }

  // ---------------------------------------------------------------- events

  function bindEvents() {
    for (var i = 0; i < el.tabs.length; i++) {
      el.tabs[i].addEventListener('click', function () { switchTab(this.getAttribute('data-tab')); });
    }

    el.grid.addEventListener('click', function (e) {
      var cell = e.target.closest('.cell');
      if (cell) openTicket(parseInt(cell.getAttribute('data-ticket'), 10));
    });
    el.randomBtn.addEventListener('click', pickRandom);
    el.randomBtn2.addEventListener('click', pickRandom);
    el.resumeBtn.addEventListener('click', function () { openTicket(lastTicket); });
    el.backBtn.addEventListener('click', goHome);
    el.prevBtn.addEventListener('click', function () { openTicket(currentTicket - 1); });
    el.nextBtn.addEventListener('click', function () { openTicket(currentTicket + 1); });

    el.questionList.addEventListener('click', function (e) {
      var row = e.target.closest('.q');
      if (!row) return;
      if (e.target.closest('[data-zoom]')) { openViewer(row.getAttribute('data-qid')); return; }
      if (e.target.closest('.learn-btn')) { toggleLearned(row); return; }
      if (!e.target.closest('.q-head')) return;
      if (isLocked(currentTicket)) {
        el.paywall.scrollIntoView({ block: 'start' });
        return;
      }
      setOpen(row, !row.classList.contains('is-open'));
    });

    el.searchInput.addEventListener('input', function () {
      el.searchClear.hidden = !el.searchInput.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(runSearch, SEARCH_DELAY);
    });
    el.searchInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { clearTimeout(searchTimer); runSearch(); el.searchInput.blur(); }
    });
    el.searchClear.addEventListener('click', function () {
      el.searchInput.value = '';
      runSearch();
      el.searchInput.focus();
    });
    el.sysChips.addEventListener('click', function (e) {
      var chip = e.target.closest('.chip');
      if (!chip) return;
      activeSys = chip.getAttribute('data-sys');
      var chips = el.sysChips.children;
      for (var c = 0; c < chips.length; c++) chips[c].setAttribute('aria-pressed', chips[c] === chip ? 'true' : 'false');
      if (chip.scrollIntoView) chip.scrollIntoView({ block: 'nearest', inline: 'center' });
      runSearch();
    });
    el.searchResults.addEventListener('click', function (e) {
      var example = e.target.closest('[data-example]');
      if (example) { el.searchInput.value = example.getAttribute('data-example'); runSearch(); return; }
      if (e.target.closest('[data-more]')) { shownResults += RESULTS_PAGE; renderResults(); return; }
      var row = e.target.closest('.q');
      if (row) {
        var q = questionById[row.getAttribute('data-qid')];
        openTicket(q.ticket, q.id);
      }
    });

    document.addEventListener('click', function (e) {
      if (e.target.closest('[data-copy-card]')) copyCard();
      else if (e.target.closest('[data-open-bot]')) openLink(BOT_PRO_LINK);
      else if (e.target.closest('[data-open-contact]')) openLink(CONTACT_LINK);
      else {
        var link = e.target.closest('[data-tab-link]');
        if (link) switchTab(link.getAttribute('data-tab-link'));
      }
    });

    el.viewerClose.addEventListener('click', closeViewer);
    el.legendBtn.addEventListener('click', function () { setLegendOpen(el.legendSheet.hidden); });
    el.zoomInBtn.addEventListener('click', function () { zoomTo(zoom.s + 0.7, 0, 0); });
    el.zoomOutBtn.addEventListener('click', function () { zoomTo(zoom.s - 0.7, 0, 0); });
    el.stage.addEventListener('pointerdown', onPointerDown);
    el.stage.addEventListener('pointermove', onPointerMove);
    el.stage.addEventListener('pointerup', onPointerUp);
    el.stage.addEventListener('pointercancel', onPointerUp);
    el.stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      var p = stagePoint(e);
      zoomTo(zoom.s * (e.deltaY < 0 ? 1.18 : 1 / 1.18), p.x, p.y);
    }, { passive: false });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') handleBack();
    });

    tgCall(function (t) {
      if (t.BackButton) t.BackButton.onClick(handleBack);
      if (t.onEvent) t.onEvent('themeChanged', applyTheme);
    });
  }

  function switchTab(name) {
    if (name === 'home') { if (view !== 'home') goHome(); return; }
    if (view === 'home') homeScroll = window.scrollY || 0;
    show(name);
    window.scrollTo(0, 0);
    if (name === 'search') {
      if (!el.searchResults.firstChild) runSearch();
      setTimeout(buildIndex, 60); // prepare the index while the user is still reaching for the keyboard
    }
    if (name === 'help') refreshHelp();
  }

  // ---------------------------------------------------------------- start

  applyTheme();
  tgCall(function (t) {
    t.ready();
    t.expand();
    if (t.setHeaderColor) t.setHeaderColor('bg_color');
    if (t.setBackgroundColor) t.setBackgroundColor('bg_color');
  });

  if (!tickets.length) {
    el.accessNote.innerHTML = 'Biletlar yuklanmadi. Internetni tekshirib, qayta urinib ko‘ring. ' +
      '<button class="text-btn" type="button" onclick="location.reload()">Qayta yuklash</button>';
    el.randomBtn.hidden = true;
    return;
  }

  buildGrid();
  refreshHome();
  refreshHelp();
  bindEvents();
  syncAccess();
})();
