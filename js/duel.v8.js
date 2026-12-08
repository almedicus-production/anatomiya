// Anatomiya Yordamchi — live duel
//
// Two students press "Raqib qidirish" at about the same time; the bot pairs them and both get
// the same 20 questions at the same moment. Everything that matters (pairing, the questions,
// how long each answer took, who won) is decided by the bot (POST /api/duel); this file only
// shows it. It polls about once a second and never trusts its own clock for scoring.
//
// Winner: more correct answers; with the same number correct, the one who used less time.
// Every win gives the winner 5 points; the "Reyting" tab (#viewRating) shows today's, this
// week's and the all-time rating, one board for everybody.
//
// PRO players get questions from all 50 tickets and meet only PRO players; free players get
// tickets 1-7 and meet only free players (the bot decides; it says which one in "pro").
// Only free players see the "tickets 1-7" note in the lobby.
//
// While the MiniApp is open (any tab) it says "presence" to the bot every 20 s (every 5 s on the
// Duel lobby). Every reply carries "live": how many have the app open, how many wait for an
// opponent of this player's tier, how many are playing. The lobby shows these numbers, and the
// Duel disc in the tab bar gets a badge while someone is waiting, so others join sooner.
(function () {
  'use strict';

  var API = 'https://anatomiya-bot.onrender.com/api/duel';
  // A local bot can be used while developing: ?api=http://localhost:8080 (only on localhost).
  (function () {
    var m = /[?&]api=([^&#]+)/.exec(location.search);
    if (m && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) API = decodeURIComponent(m[1]) + '/api/duel';
  })();

  var PRESENCE_LOBBY = 5000;   // on the Duel lobby the numbers should feel live
  var PRESENCE_OTHER = 20000;  // elsewhere: just enough to count as online (the bot forgets after 60 s)
  var POLL_WAIT = 1500;
  var POLL_PLAY = 1000;
  var RESULT_PAUSE = 1300;   // let the last answer's colours be seen before the result
  var FETCH_TIMEOUT = 8000;  // a request that hangs must not stop the polling

  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var initData = (tg && tg.initData) || '';
  var tgUser = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user) || {};
  var myName = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || L('Siz', 'Вы');
  var myPhoto = tgUser.photo_url || '';

  var root = null;
  var ratingRoot = null;
  var isPro = null;         // null until the bot says; then true or false
  var live = null;          // {online, waiting, waiting_all, playing} from the bot
  var presenceTimer = 0;
  var freeTickets = 7;
  var stage = '';           // lobby | searching | versus | playing | done | result | notice
  var visible = false;
  var pollTimer = 0;
  var tickTimer = 0;
  var showTimer = 0;
  var pendingIndex = -1;    // the question scheduled to appear
  var shown = -1;           // the question on screen
  var locked = false;       // an answer was sent (or time ran out) for the question on screen
  var deadline = 0;         // performance.now() when the question on screen runs out
  var countdownAt = 0;      // performance.now() when the first question appears
  var feedbackAt = 0;       // when the last answer's colours were painted
  var reqSeq = 0;
  var appliedSeq = 0;
  var inflight = false;
  var offline = false;
  var leaveArmed = 0;
  var last = null;          // the last view from the bot
  var rating = null;        // {day, week, win_points} from the bot
  var ratingTab = 'day';
  var ratingPicked = false;  // the player chose a tab himself: keep it
  var ratingAt = 0;

  var LETTERS = ['A', 'B', 'C', 'D'];

  // What the bot said last time is kept on the phone: the lobby numbers and the rating are
  // on screen from the first frame and the bot's answer only refreshes them.
  var LIVE_KEY = 'anatomy_duel_live_v1';
  var LIVE_KEEP = 60000;                  // the bot itself forgets a silent app after 60 s
  var RATING_KEY = 'anatomy_rating_v1:' + (tgUser.id || 0);
  var RATING_KEEP = 6 * 60 * 60 * 1000;

  function readStored(key, keep) {
    try {
      var c = JSON.parse(localStorage.getItem(key));
      if (c && c.v && Date.now() - c.ts < keep) return c.v;
    } catch (e) {}
    return null;
  }

  function store(key, v) {
    try { localStorage.setItem(key, JSON.stringify({ v: v, ts: Date.now() })); } catch (e) {}
  }

  (function () {
    var l = readStored(LIVE_KEY, LIVE_KEEP);
    // who is waiting changes by the second: never invite to a duel from a stored number
    if (l && typeof l.online === 'number') live = { online: l.online, waiting: 0, waiting_all: 0, playing: l.playing || 0 };
    var r = initData ? readStored(RATING_KEY, RATING_KEEP) : null;
    if (r && r.day) rating = r;
  })();

  // profile photos of the rating are fetched ahead, so the rows do not fill in one by one
  var warmed = {};
  function warmPhotos(v) {
    if (!v) return;
    ['day', 'week', 'all'].forEach(function (k) {
      ((v[k] && v[k].top) || []).forEach(function (r) {
        if (!/^https:\/\//.test(r.photo || '') || warmed[r.photo]) return;
        warmed[r.photo] = 1;
        var im = new Image();
        im.referrerPolicy = 'no-referrer';
        im.src = r.photo;
      });
    });
  }

  // ------------------------------------------------------------ helpers

  // the MiniApp language (app.js keeps it in localStorage "anatomy_lang"); questions come from the bot in it
  function lang() { try { return localStorage.getItem('anatomy_lang') === 'ru' ? 'ru' : 'uz'; } catch (e) { return 'uz'; } }
  function L(uz, ru) { return lang() === 'ru' ? ru : uz; }
  var drawnLang = '';          // the language the lobby / rating page were drawn in

  function esc(text) {
    return String(text == null ? '' : text)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  // a line icon from the sprite in index.html
  function ic(name, cls) {
    return '<svg class="ic' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><use href="#' + name + '"/></svg>';
  }

  function initial(name) { return esc(String(name || '?').trim().charAt(0).toUpperCase() || '?'); }

  // round avatar: the Telegram profile photo, or the first letter when there is none (or it fails)
  function ava(name, photo, cls) {
    var img = /^https:\/\//.test(photo || '')
      ? '<img class="ava-img" src="' + esc(photo) + '" alt="" decoding="async" referrerpolicy="no-referrer">' : '';
    return '<span class="' + (cls || 'duel-ava') + '">' + initial(name) + img + '</span>';
  }

  // a broken photo simply disappears and the letter under it shows
  document.addEventListener('error', function (e) {
    var t = e.target;
    if (t && t.classList && t.classList.contains('ava-img')) t.remove();
  }, true);

  function secs(ms) {
    var s = Math.round(ms / 100) / 10;
    return String(s).replace('.', ',') + L(' s', ' с');
  }

  function clock(ms) {
    var s = Math.floor(ms / 1000);
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function tgCall(fn) { try { if (tg) fn(tg); } catch (e) {} }

  function buzz(kind) {
    tgCall(function (t) {
      if (!t.HapticFeedback) return;
      if (kind === 'ok' || kind === 'bad') t.HapticFeedback.notificationOccurred(kind === 'ok' ? 'success' : 'error');
      else if (kind === 'match') t.HapticFeedback.impactOccurred('heavy');
      else t.HapticFeedback.selectionChanged();
    });
  }

  function guard(on) {
    tgCall(function (t) {
      if (on && t.enableClosingConfirmation) t.enableClosingConfirmation();
      if (!on && t.disableClosingConfirmation) t.disableClosingConfirmation();
    });
  }

  function q(sel) { return root.querySelector(sel); }

  function set(html, name) {
    stage = name;
    root.innerHTML = html;
    root.setAttribute('data-stage', name);
  }

  function goTab(name) { if (window.AnatomyApp) window.AnatomyApp.switchTab(name); }

  // ------------------------------------------------------------ talking to the bot

  function call(action, extra) {
    var body = { init_data: initData, action: action, lang: lang() };
    if (extra) Object.keys(extra).forEach(function (k) { body[k] = extra[k]; });
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, FETCH_TIMEOUT) : 0;
    return fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctl ? ctl.signal : undefined
    })
      .then(function (r) {
        clearTimeout(timer);
        return r.json().catch(function () { return {}; }).then(function (v) {
          if (r.status === 401) v.status = 'unauthorized';
          return v;
        });
      }, function (e) { clearTimeout(timer); throw e; });
  }

  function post(action, extra) {
    var seq = ++reqSeq;
    return call(action, extra)
      .then(function (v) {
        setOffline(false);
        if (seq < appliedSeq) return;          // an older reply that arrived late
        appliedSeq = seq;
        v._at = performance.now();
        apply(v);
      }, function () {
        setOffline(true);
      });
  }

  function poll() {
    clearTimeout(pollTimer);
    if (inflight) { pollTimer = setTimeout(poll, 300); return; }
    inflight = true;
    post('state').then(function () {
      inflight = false;
      schedulePoll();
    });
  }

  function schedulePoll() {
    clearTimeout(pollTimer);
    if (stage === 'searching') pollTimer = setTimeout(poll, POLL_WAIT);
    else if (stage === 'versus' || stage === 'playing' || stage === 'done') pollTimer = setTimeout(poll, POLL_PLAY);
    else if (offline && stage !== 'lobby' && stage !== 'result' && stage !== 'notice') pollTimer = setTimeout(poll, 2500);
  }

  function setOffline(on) {
    offline = on;
    var bar = root && q('.duel-net');
    if (bar) bar.hidden = !on;
  }

  // ------------------------------------------------------------ what the bot says

  // what every reply carries besides the game: PRO or not, and the live counts
  function meta(v) {
    if (!v) return;
    if (typeof v.pro === 'boolean') {
      isPro = v.pro;
      if (v.free_tickets) freeTickets = v.free_tickets;
      drawTier();
    }
    if (v.live) {
      live = v.live;
      store(LIVE_KEY, live);
      drawLive();
    }
  }

  function apply(v) {
    last = v;
    meta(v);
    switch (v.status) {
      case 'unauthorized':
        return notice(L('Duel Telegram ichida ishlaydi', 'Дуэль работает внутри Telegram'),
          L('Ilovani botdagi «Biletlarni ochish» tugmasi orqali oching: raqibingiz sizni shunda ko‘radi.',
            'Откройте приложение кнопкой «Открыть билеты» в боте: тогда соперник вас увидит.'));
      case 'banned':
        return notice(L('Duel vaqtincha yopiq', 'Дуэль временно закрыта'),
          L('Boshqa o‘yinchining shikoyati bo‘yicha siz ' + untilText(v.until) + ' gacha duel o‘ynay olmaysiz. ' +
            'Biletlar va qidiruv odatdagidek ishlaydi.',
            'По жалобе другого игрока вы не можете играть в дуэль до ' + untilText(v.until) + '. ' +
            'Билеты и поиск работают как обычно.'));
      case 'report':
        return reportDone(v.report);
      case 'unavailable':
        return notice(L('Duel hozircha yopiq', 'Дуэль пока закрыта'),
          L('Savollar bazasi yuklanmadi. Birozdan keyin qayta urinib ko‘ring.', 'База вопросов не загрузилась. Попробуйте чуть позже.'));
      case 'idle':
        if (stage === 'searching') { post('join'); return; }       // dropped from the queue: rejoin
        if (stage !== 'lobby' && stage !== 'result') lobby();
        return;
      case 'waiting':
        if (stage !== 'searching') backToSearch();   // back from "versus": one of the two declined
        if (v.declined) searchNote(L('Raqib bu duelni rad etdi. Yangi raqib qidirilmoqda.', 'Соперник отказался от дуэли. Ищем нового соперника.'));
        var t = q('[data-waited]');
        if (t) t.textContent = clock(v.waited_ms || 0);
        return;
      case 'countdown':
        if (stage !== 'versus') versus(v);
        countdownAt = v._at + (v.start_in_ms || 0);
        schedule(v);
        return;
      case 'playing':
        if (stage !== 'playing') board(v);
        updateBoard(v);
        feedback(v);
        schedule(v);
        return;
      case 'done':
        feedback(v);
        later(function () { if (stage !== 'done') doneScreen(v); else updateDone(v); });
        return;
      case 'finished':
        guard(false);
        clearTimeout(pollTimer);
        feedback(v);
        later(function () { if (stage !== 'result') result(v); });
        return;
    }
  }

  // run fn once the last answer's colours have been on screen long enough
  function later(fn) {
    var wait = stage === 'playing' ? Math.max(0, RESULT_PAUSE - (performance.now() - feedbackAt)) : 0;
    clearTimeout(showTimer);
    if (!wait) { fn(); return; }
    stopTick();
    showTimer = setTimeout(fn, wait);
  }

  // the next question appears exactly when the bot starts its clock
  function schedule(v) {
    if (!v.q || v.q.index <= shown || v.q.index === pendingIndex) return;
    pendingIndex = v.q.index;
    clearTimeout(showTimer);
    var at = v._at;
    showTimer = setTimeout(function () { showQuestion(v, at); }, v.q.starts_in_ms || 0);
  }

  // ------------------------------------------------------------ screens

  function lobby() {
    guard(false);
    shown = pendingIndex = -1;
    drawnLang = lang();
    set(
      '<p class="duel-eyebrow">' + L('Jonli bellashuv', 'Живое состязание') + '</p>' +
      '<h1 class="page-title">' + L('Duel', 'Дуэль') + '</h1>' +
      '<p class="duel-tier" data-tier hidden></p>' +
      '<p class="lead">' + L('Siz bilan bir vaqtda «Raqib qidirish»ni bosgan talaba raqibingiz bo‘ladi: ikkalangizga bir xil savollar.',
        'Соперником станет студент, нажавший «Найти соперника» одновременно с вами: вопросы у вас одинаковые.') + '</p>' +
      '<ol class="duel-rules">' +
        '<li>' + ic('i-list') + '<b>20</b><strong>' + L('savol', 'вопросов') + '</strong><span data-tier-src>' + L('biletlardan', 'из билетов') + '</span></li>' +
        '<li>' + ic('i-timer') + '<b>20</b><strong>' + L('soniya', 'секунд') + '</strong><span>' + L('har biriga', 'на каждый') + '</span></li>' +
        '<li>' + ic('i-trophy') + '<b>1</b><strong>' + L('g‘olib', 'победитель') + '</strong><span>' + L('ko‘p to‘g‘ri javob', 'больше верных ответов') + '</span></li>' +
      '</ol>' +
      // shown at once ("–" until the first numbers arrive), so nothing below it jumps
      '<div class="duel-live" data-live>' +
        '<div class="dl-cell" data-live-on><i class="dl-top">' + ic('i-users', 'dl-ic') + '<b data-live-n="online">–</b></i><span>' + L('onlayn', 'онлайн') + '</span></div>' +
        '<div class="dl-cell dl-wait" data-live-wait><i class="dl-top">' + ic('i-hourglass', 'dl-ic') + '<b data-live-n="waiting">–</b></i><span>' + L('raqib kutmoqda', 'ждут соперника') + '</span></div>' +
        '<div class="dl-cell"><i class="dl-top">' + ic('i-swords', 'dl-ic') + '<b data-live-n="playing">–</b></i><span>' + L('duelda', 'в дуэли') + '</span></div>' +
      '</div>' +
      '<p class="duel-live-call" data-live-call>&nbsp;</p>' +
      '<button class="btn btn-duel duel-go" type="button" data-duel="join">' + ic('i-swords') + L('Raqib qidirish', 'Найти соперника') + '</button>' +
      '<p class="duel-foot">' + L('To‘g‘ri javoblar teng bo‘lsa, tezroq yechgan yutadi. Har bir g‘alaba <b>+5 ball</b> («Reyting» bo‘limi). Do‘stingiz bilan o‘ynash uchun ikkalangiz bir paytda bosing.',
        'При равном числе верных ответов побеждает тот, кто ответил быстрее. Каждая победа — <b>+5 баллов</b> (раздел «Рейтинг»). Чтобы сыграть с другом, нажмите кнопку одновременно.') + '</p>',
      'lobby');
    drawTier();
    drawLive();
  }

  // the numbers above "Raqib qidirish", the line on the search screen and the badge on the Duel disc
  function drawLive() {
    drawBadge();
    if (!live || !root) return;
    if (stage === 'lobby') {
      var box = q('[data-live]');
      ['online', 'waiting', 'playing'].forEach(function (k) {
        var n = q('[data-live-n="' + k + '"]');
        if (n && n.textContent !== String(live[k])) {
          n.textContent = live[k];
          n.classList.remove('is-bump'); void n.offsetWidth; n.classList.add('is-bump');
        }
      });
      box.hidden = false;
      q('[data-live-wait]').classList.toggle('is-hot', live.waiting > 0);
      q('[data-live-on]').classList.toggle('is-live', live.online > 1);   // somebody else is here
      var call = q('[data-live-call]');
      if (live.waiting > 0) {
        call.textContent = live.waiting === 1
          ? L('Hozir 1 kishi raqib kutyapti: bosing, duel darhol boshlanadi.', 'Сейчас 1 человек ждёт соперника: нажмите, и дуэль сразу начнётся.')
          : L('Hozir ' + live.waiting + ' kishi raqib kutyapti: bosing, duel darhol boshlanadi.',
              'Сейчас соперника ждут: ' + live.waiting + '. Нажмите, и дуэль сразу начнётся.');
        call.hidden = false;
      } else {
        // an empty line keeps its height: the button under it stays where it is
        call.textContent = live.online > 1 ? '\u00a0' : L('Hozircha boshqa hech kim onlayn emas.', 'Пока больше никого нет онлайн.');   // one line: nothing below moves
        call.hidden = false;
      }
    } else if (stage === 'searching') {
      var line = q('[data-live-line]');
      if (line) line.textContent = L('Hozir onlayn: ', 'Сейчас онлайн: ') + live.online + L(' · duelda: ', ' · в дуэли: ') + live.playing;
    }
  }

  function drawBadge() {
    var tab = document.querySelector('.tab-duel');
    if (!tab) return;
    var badge = tab.querySelector('.tab-duel-badge');
    if (!badge) {
      badge = document.createElement('span');
      badge.className = 'tab-duel-badge';
      badge.setAttribute('aria-hidden', 'true');
      (tab.querySelector('.tab-duel-disc') || tab).appendChild(badge);
    }
    var n = live && stage !== 'searching' ? live.waiting : 0;
    badge.textContent = n > 9 ? '9+' : String(n);
    badge.hidden = !n;
    tab.setAttribute('aria-label', n ? L('Duel: ' + n + ' kishi raqib kutmoqda', 'Дуэль: соперника ждут ' + n) : L('Duel', 'Дуэль'));
  }

  // ------------------------------------------------------------ presence: counted as online

  function presence() {
    clearTimeout(presenceTimer);
    var busy = stage === 'searching' || stage === 'versus' || stage === 'playing' || stage === 'done';
    if (initData && !document.hidden && !busy) {   // while a game runs, the polls already count
      call('presence').then(meta, function () {});
    }
    presenceTimer = setTimeout(presence, visible && stage === 'lobby' ? PRESENCE_LOBBY : PRESENCE_OTHER);
  }

  // free players: questions only from tickets 1-7, and the opponent is a free player too.
  // PRO players see no note at all.
  function drawTier() {
    if (stage !== 'lobby' || !root) return;
    var note = q('[data-tier]');
    var src = q('[data-tier-src]');
    if (isPro === false) {
      note.innerHTML = L('<b>Bepul obuna:</b> savollar faqat 1–' + freeTickets + '-biletlar ichidan chiqadi. ' +
        'Raqibingiz ham bepul obunachi bo‘ladi.',
        '<b>Бесплатная подписка:</b> вопросы только из билетов 1–' + freeTickets + '. ' +
        'Соперник тоже будет с бесплатной подпиской.');
      note.hidden = false;
      src.textContent = L('1–' + freeTickets + '-biletlardan', 'из билетов 1–' + freeTickets);
    } else {
      note.hidden = true;
      src.textContent = isPro ? L('50 biletdan', 'из 50 билетов') : L('biletlardan', 'из билетов');
    }
  }

  // ------------------------------------------------------------ rating (its own tab)

  function rq(sel) { return ratingRoot.querySelector(sel); }

  function ratingPage() {
    drawnLang = lang();
    ratingRoot.setAttribute('data-lang', drawnLang);
    ratingRoot.innerHTML =
      '<p class="duel-eyebrow">' + L('Duel natijalari', 'Результаты дуэлей') + '</p>' +
      '<div class="rt-head"><h1 class="page-title">' + L('Reyting', 'Рейтинг') + '</h1>' +
        '<div class="rt-tabs" role="tablist">' +
          '<button type="button" role="tab" data-rt="day">' + L('Bugun', 'Сегодня') + '</button>' +
          '<button type="button" role="tab" data-rt="week">' + L('Shu hafta', 'Эта неделя') + '</button>' +
          '<button type="button" role="tab" data-rt="all">' + L('Umumiy', 'Общий') + '</button>' +
        '</div></div>' +
      '<ol class="rt-list" data-rt-list><li class="rt-empty">' + L('Yuklanmoqda…', 'Загрузка…') + '</li></ol>' +
      '<p class="rt-me" data-rt-me hidden></p>' +
      '<p class="duel-foot">' + L('Har bir g‘alaba uchun <b>+5 ball</b>. Kunlik reyting har kuni 00:00 da, haftalik reyting dushanba kuni yangidan boshlanadi (Toshkent vaqti). Umumiy reytingda barcha ballar saqlanadi.',
        'За каждую победу <b>+5 баллов</b>. Дневной рейтинг обнуляется каждый день в 00:00, недельный — в понедельник (время Ташкента). В общем рейтинге сохраняются все баллы.') + '</p>' +
      '<button class="btn btn-ink rt-go" type="button" data-rt-go>' + ic('i-swords') + L('Duelga', 'К дуэли') + '</button>';
  }

  function loadRating(force) {
    if (!initData) { drawRating(); return; }
    if (!force && rating && performance.now() - ratingAt < 15000) return;
    call('rating').then(function (v) {
      meta(v);
      if (!v || !v.day) return;
      rating = v;
      ratingAt = performance.now();
      store(RATING_KEY, { day: v.day, week: v.week, all: v.all, win_points: v.win_points });
      warmPhotos(v);
      if (!ratingPicked) ratingTab = firstFilled();
      drawRating();
    }, function () {
      if (!rating && ratingRoot) {
        var list = rq('[data-rt-list]');
        if (list) list.innerHTML = '<li class="rt-empty">' + L('Reytingni yuklab bo‘lmadi. Internetni tekshiring.', 'Не удалось загрузить рейтинг. Проверьте интернет.') + '</li>';
      }
    });
  }

  function periodText(k) {
    return L({ day: 'Bugun', week: 'Bu hafta', all: 'Hozircha' }[k], { day: 'Сегодня', week: 'На этой неделе', all: 'Пока' }[k]);
  }

  // today's board is empty (early morning, a new week): open the first board that has players
  function firstFilled() {
    var order = ['day', 'week', 'all'];
    for (var i = 0; i < order.length; i++) {
      var b = rating[order[i]];
      if (b && b.top && b.top.length) return order[i];
    }
    return 'day';
  }

  function drawRating() {
    if (!ratingRoot) return;
    var tabs = ratingRoot.querySelectorAll('[data-rt]');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].getAttribute('data-rt') === ratingTab;
      tabs[i].classList.toggle('is-on', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
    var list = rq('[data-rt-list]');
    var meEl = rq('[data-rt-me]');
    if (!initData) { list.innerHTML = '<li class="rt-empty">' + L('Reyting Telegram ichida ko‘rinadi.', 'Рейтинг виден внутри Telegram.') + '</li>'; return; }
    if (!rating) return;
    var b = rating[ratingTab] || { top: [], me: null };
    if (!b.top.length) {
      list.innerHTML = '<li class="rt-empty">' + periodText(ratingTab) +
        L(' hali hech kim yutmadi. Birinchi bo‘ling!', ' ещё никто не побеждал. Будьте первым!') + '</li>';
    } else {
      list.innerHTML = b.top.map(function (r) {
        return '<li class="rt-row' + (r.me ? ' is-me' : '') + (r.rank <= 3 ? ' is-top is-top-' + r.rank : '') + '">' +
          '<span class="rt-rank">' + r.rank + '</span>' + ava(r.name, r.photo, 'rt-ava') +
          '<span class="rt-name"><span class="rt-n">' + esc(r.name) + (r.me ? L(' (siz)', ' (вы)') : '') + '</span>' +
            '<small class="rt-wins">' + r.wins + L(' ta g‘alaba', ' побед') + '</small></span>' +
          '<span class="rt-pts"><b>' + r.points + '</b>' + L(' ball', ' балл.') + '</span></li>';
      }).join('');
    }
    if (b.me && !b.top.some(function (r) { return r.me; })) {
      meEl.textContent = L('Siz: ' + b.me.rank + '-o‘rin · ' + b.me.points + ' ball', 'Вы: ' + b.me.rank + '-е место · ' + b.me.points + ' балл.');
      meEl.hidden = false;
    } else if (!b.me) {
      meEl.textContent = periodText(ratingTab) + L(' siz hali yutmadingiz.', ' вы ещё не побеждали.');
      meEl.hidden = false;
    } else {
      meEl.hidden = true;
    }
  }

  function searching() {
    set(
      '<div class="duel-center">' +
        '<div class="duel-radar" aria-hidden="true">' +
          '<span class="duel-ring"></span><span class="duel-ring duel-ring-2"></span>' +
          ava(myName, myPhoto) +
        '</div>' +
        '<h2 class="duel-h">' + L('Raqib qidirilmoqda', 'Ищем соперника') + '</h2>' +
        '<p class="duel-sub" aria-live="polite"><span data-waited>0:00</span></p>' +
        '<p class="duel-search-note" data-search-note role="status" hidden></p>' +
        '<p class="duel-hint" data-live-line></p>' +
        '<p class="duel-hint">' + L('Kimdir «Raqib qidirish»ni bosishi bilan duel boshlanadi.', 'Дуэль начнётся, как только кто-то нажмёт «Найти соперника».') + '</p>' +
        '<p class="duel-hint">' + L('Do‘stingizga yozish uchun chatga o‘tsangiz ham, 2 daqiqa navbatda qolasiz: qaytib kirganingizda raqib topiladi.',
          'Даже если вы перейдёте в чат написать другу, вы останетесь в очереди 2 минуты: соперник найдётся, когда вернётесь.') + '</p>' +
        '<button class="btn btn-line" type="button" data-duel="cancel">' + L('Bekor qilish', 'Отмена') + '</button>' +
      '</div>' + netBar(),
      'searching');
    drawLive();
    schedulePoll();
  }

  // the countdown was called off: forget the first question that was about to appear
  function backToSearch() {
    clearTimeout(showTimer);
    stopTick();
    guard(false);
    shown = pendingIndex = -1;
    searching();
  }

  function searchNote(text) {
    var n = q('[data-search-note]');
    if (!n) return;
    n.textContent = text;
    n.hidden = false;
  }

  function versus(v) {
    buzz('match');
    guard(true);
    set(
      '<div class="duel-center">' +
        '<p class="duel-eyebrow">' + L('Raqib topildi', 'Соперник найден') + '</p>' +
        '<div class="duel-vs">' +
          side(v.me, 'me') +
          '<b class="duel-count" data-count>5</b>' +
          side(v.opp, 'opp') +
        '</div>' +
        '<p class="duel-hint">' + L(v.total + ' ta savol · har biriga 20 soniya', v.total + ' вопросов · 20 секунд на каждый') + '</p>' +
        '<button class="duel-leave duel-decline" type="button" data-duel="decline">' + L('Bu ishtirokchi bilan o‘ynamayman', 'Не хочу играть с этим участником') + '</button>' +
      '</div>' + netBar(),
      'versus');
    startTick();
    schedulePoll();
  }

  function side(p, who) {
    return '<div class="duel-side duel-side-' + who + '">' + ava(p.name, p.photo) +
      '<span class="duel-name">' + esc(p.name) + '</span></div>';
  }

  function pips(marks, total, who) {
    var out = '';
    for (var i = 0; i < total; i++) {
      var m = marks && i < marks.length ? (marks[i] ? ' is-ok' : ' is-bad') : '';
      out += '<i class="pip' + m + '"></i>';
    }
    return '<span class="pips" data-pips="' + who + '">' + out + '</span>';
  }

  function board(v) {
    set(
      '<div class="duel-board">' +
        '<div class="duel-player"><span class="duel-who">' + ava(v.me.name, v.me.photo, 'duel-mini') + '<span class="duel-name">' + esc(v.me.name) + '</span></span>' + pips(v.me.marks, v.total, 'me') + '</div>' +
        '<div class="duel-score"><b data-score="me">' + v.me.correct + '</b><span>:</span><b data-score="opp">' + v.opp.correct + '</b></div>' +
        '<div class="duel-player duel-player-opp"><span class="duel-who"><span class="duel-name">' + esc(v.opp.name) + '</span>' + ava(v.opp.name, v.opp.photo, 'duel-mini') + '</span>' + pips(v.opp.marks, v.total, 'opp') + '</div>' +
      '</div>' +
      '<div class="duel-meta"><span data-qnum></span><span class="duel-secs" data-secs></span></div>' +
      '<div class="duel-timer" aria-hidden="true"><i data-bar></i></div>' +
      '<div class="duel-card" data-card></div>' +
      '<button class="duel-leave" type="button" data-duel="leave">' + L('Duelni tark etish', 'Покинуть дуэль') + '</button>' +
      netBar(),
      'playing');
  }

  function updateBoard(v) {
    if (stage !== 'playing') return;
    ['me', 'opp'].forEach(function (who) {
      var p = v[who];
      var s = q('[data-score="' + who + '"]');
      if (s && s.textContent !== String(p.correct)) {
        s.textContent = p.correct;
        s.classList.remove('is-bump'); void s.offsetWidth; s.classList.add('is-bump');
      }
      var row = q('[data-pips="' + who + '"]');
      if (!row) return;
      var dots = row.children;
      for (var i = 0; i < dots.length; i++) {
        var cls = 'pip' + (i < p.marks.length ? (p.marks[i] ? ' is-ok' : ' is-bad') : '');
        if (dots[i].className !== cls) dots[i].className = cls;
      }
    });
  }

  function showQuestion(v, receivedAt) {
    if (stage !== 'playing') board(v);
    var item = v.q;
    shown = item.index;
    locked = false;
    deadline = receivedAt + item.remaining_ms;
    var opts = '';
    for (var i = 0; i < item.options.length; i++) {
      opts += '<button class="duel-opt" type="button" data-opt="' + i + '">' +
        '<span class="duel-letter">' + LETTERS[i] + '</span><span class="duel-opt-text">' + esc(item.options[i]) + '</span></button>';
    }
    q('[data-qnum]').textContent = L('Savol ', 'Вопрос ') + (item.index + 1) + ' / ' + v.total;
    var card = q('[data-card]');
    card.innerHTML =
      '<p class="duel-q">' + esc(item.text) + '</p>' +
      '<div class="duel-opts">' + opts + '</div>' +
      '<p class="duel-expl" data-expl hidden></p>';
    card.classList.remove('is-in'); void card.offsetWidth; card.classList.add('is-in');
    // the bar empties in one smooth CSS transition; the seconds are updated by the tick
    var bar = q('[data-bar]');
    var left = Math.max(0, deadline - performance.now());
    bar.style.transition = 'none';
    bar.style.transform = 'scaleX(' + Math.min(1, left / item.limit_ms) + ')';
    void bar.offsetWidth;
    bar.style.transition = 'transform ' + left + 'ms linear';
    bar.style.transform = 'scaleX(0)';
    q('.duel-timer').classList.remove('is-low');
    startTick();
  }

  // colours for the answer just given (or the time that ran out)
  function feedback(v) {
    var a = v.last;
    if (!a || a.index !== shown || stage !== 'playing') return;
    var card = q('[data-card]');
    if (!card || card.getAttribute('data-done') === String(a.index)) return;
    card.setAttribute('data-done', String(a.index));
    locked = true;
    feedbackAt = performance.now();
    stopTick();
    var bar = q('[data-bar]');
    if (bar) {
      var cur = getComputedStyle(bar).transform;
      bar.style.transition = 'none';
      bar.style.transform = cur === 'none' ? 'scaleX(0)' : cur;
    }
    var btns = root.querySelectorAll('.duel-opt');
    for (var i = 0; i < btns.length; i++) {
      btns[i].disabled = true;
      if (i === a.correct) btns[i].classList.add('is-right');
      else if (i === a.chosen) btns[i].classList.add('is-wrong');
    }
    var secsEl = q('[data-secs]');
    if (secsEl) secsEl.textContent = a.chosen == null ? L('Vaqt tugadi', 'Время вышло') : secs(a.ms);
    var expl = q('[data-expl]');
    if (expl && a.explanation) { expl.textContent = a.explanation; expl.hidden = false; }
    buzz(a.ok ? 'ok' : 'bad');
  }

  function doneScreen(v) {
    stopTick();
    set(
      '<div class="duel-center">' +
        '<p class="duel-eyebrow">' + L('Siz tugatdingiz', 'Вы закончили') + '</p>' +
        '<p class="duel-big"><b>' + v.me.correct + '</b><span>/' + v.total + '</span></p>' +
        '<p class="duel-sub">' + L(secs(v.me.ms) + ' sarfladingiz', 'Затрачено: ' + secs(v.me.ms)) + '</p>' +
        '<div class="duel-wait">' +
          '<span class="duel-name">' + esc(v.opp.name) + '</span>' + pips(v.opp.marks, v.total, 'opp') +
          '<span class="duel-hint" data-opp-left></span>' +
        '</div>' +
        '<p class="duel-hint">' + L('Raqib hali yechmoqda. Natija u tugatishi bilan chiqadi.', 'Соперник ещё отвечает. Результат появится, как только он закончит.') + '</p>' +
      '</div>' + netBar(),
      'done');
    updateDone(v);
    schedulePoll();
  }

  function updateDone(v) {
    var row = q('[data-pips="opp"]');
    if (row) {
      for (var i = 0; i < row.children.length; i++) {
        row.children[i].className = 'pip' + (i < v.opp.marks.length ? (v.opp.marks[i] ? ' is-ok' : ' is-bad') : '');
      }
    }
    var left = q('[data-opp-left]');
    if (left) left.textContent = L((v.total - v.opp.answered) + ' ta savol qoldi', 'Осталось вопросов: ' + (v.total - v.opp.answered));
  }

  function reasonText(v) {
    var r = v.result, me = v.me, opp = v.opp;
    if (r.reason === 'left') return r.outcome === 'win' ? L('Raqib duelni tark etdi.', 'Соперник покинул дуэль.') : L('Siz duelni tark etdingiz.', 'Вы покинули дуэль.');
    if (r.reason === 'afk') {
      return r.outcome === 'win'
        ? L('Raqib 30 soniyadan ortiq javob bermadi (AFK), shuning uchun duel tugadi va g‘alaba sizga berildi.',
            'Соперник не отвечал больше 30 секунд (AFK), поэтому дуэль завершена и победа присуждена вам.')
        : L('Siz 30 soniyadan ortiq javob bermadingiz (ilova yopilgan yoki internet uzilgan), shuning uchun duel tugadi.',
            'Вы не отвечали больше 30 секунд (приложение закрыто или пропал интернет), поэтому дуэль завершена.');
    }
    if (r.reason === 'correct') {
      return r.outcome === 'win'
        ? L('Siz ' + me.correct + ' ta, raqib ' + opp.correct + ' ta to‘g‘ri javob berdi.',
            'Верных ответов: у вас ' + me.correct + ', у соперника ' + opp.correct + '.')
        : L('Raqib ' + opp.correct + ' ta, siz ' + me.correct + ' ta to‘g‘ri javob berdingiz.',
            'Верных ответов: у соперника ' + opp.correct + ', у вас ' + me.correct + '.');
    }
    if (r.reason === 'time') {
      var gap = secs(Math.abs(me.ms - opp.ms));
      return L('To‘g‘ri javoblar teng (' + me.correct + ' ta). ', 'Верных ответов поровну (' + me.correct + '). ') +
        (r.outcome === 'win' ? L('Siz ' + gap + ' tezroq yechdingiz.', 'Вы ответили быстрее на ' + gap + '.')
                             : L('Raqib ' + gap + ' tezroq yechdi.', 'Соперник ответил быстрее на ' + gap + '.'));
    }
    return L('To‘g‘ri javoblar ham, sarflangan vaqt ham teng.', 'Равны и верные ответы, и затраченное время.');
  }

  function result(v) {
    stopTick();
    var title = L({ win: 'G‘alaba', lose: 'Mag‘lubiyat', draw: 'Durang' }[v.result.outcome],
                  { win: 'Победа', lose: 'Поражение', draw: 'Ничья' }[v.result.outcome]);
    buzz(v.result.outcome === 'win' ? 'ok' : v.result.outcome === 'lose' ? 'bad' : '');
    var rows = (v.review || []).map(function (r, i) {
      function mark(ok) { return ok == null ? '<i class="mk">–</i>' : ok ? '<i class="mk is-ok">✓</i>' : '<i class="mk is-bad">✕</i>'; }
      return '<li><span class="rv-n">' + (i + 1) + '</span>' +
        '<span class="rv-t"><span class="rv-q">' + esc(r.text) + '</span><span class="rv-a">' + esc(r.correct) + '</span></span>' +
        mark(r.me) + mark(r.opp) + '</li>';
    }).join('');
    set(
      '<div class="duel-result is-' + v.result.outcome + '">' +
        '<p class="duel-eyebrow">' + L('Duel tugadi', 'Дуэль окончена') + '</p>' +
        '<h1 class="duel-title">' + title + '</h1>' +
        '<p class="duel-reason">' + esc(reasonText(v)) + '</p>' +
        slowNote(v) +
        (v.result.outcome === 'win' ? '<p class="duel-points">' + L('+5 ball reytingga qo‘shildi', '+5 баллов добавлено в рейтинг') + '</p>' : '') +
        '<table class="duel-table">' +
          '<thead><tr><th></th><th>' + L('To‘g‘ri', 'Верно') + '</th><th>' + L('Vaqt', 'Время') + '</th></tr></thead>' +
          '<tbody>' +
            '<tr' + (v.result.outcome === 'win' ? ' class="is-top"' : '') + '><th>' + esc(v.me.name) + ' <small>' + L('(siz)', '(вы)') + '</small></th><td>' + v.me.correct + '/' + v.total + '</td><td>' + secs(v.me.ms) + '</td></tr>' +
            '<tr' + (v.result.outcome === 'lose' ? ' class="is-top"' : '') + '><th>' + esc(v.opp.name) + (v.opp.gone === 'afk' ? ' <small>(AFK)</small>' : v.opp.left ? ' <small>' + L('(chiqib ketdi)', '(вышел)') + '</small>' : '') + '</th><td>' + v.opp.correct + '/' + v.total + '</td><td>' + secs(v.opp.ms) + '</td></tr>' +
          '</tbody>' +
        '</table>' +
      '</div>' +
      '<button class="btn btn-ink" type="button" data-duel="join">' + L('Yana duel', 'Ещё дуэль') + '</button>' +
      '<button class="btn btn-line" type="button" data-duel="rating">' + L('Reytingni ko‘rish', 'Смотреть рейтинг') + '</button>' +
      (rows ? '<details class="fold duel-review"><summary>' + L('Savollar va to‘g‘ri javoblar', 'Вопросы и верные ответы') + '</summary>' +
        '<div class="rv-head"><span>' + L('Siz', 'Вы') + '</span><span>' + L('Raqib', 'Соперник') + '</span></div><ol class="rv">' + rows + '</ol></details>' : '') +
      reportBlock(v),
      'result');
  }

  // what else the result screen should explain: unanswered questions that dragged the game out
  function slowNote(v) {
    var notes = [];
    if (v.opp.timeouts >= 3 && v.result.reason !== 'afk') {
      notes.push(L('Raqib ' + v.opp.timeouts + ' ta savolga vaqt tugaguncha javob bermadi: har biri xato hisoblandi.',
        'Соперник не успел ответить на ' + v.opp.timeouts + ' вопр.: каждый засчитан как ошибка.'));
    }
    if (v.me.timeouts >= 3 && !(v.result.reason === 'afk' && v.result.outcome === 'lose')) {
      notes.push(L('Siz ' + v.me.timeouts + ' ta savolga vaqt tugaguncha javob bermadingiz.', 'Вы не успели ответить на ' + v.me.timeouts + ' вопр.'));
    }
    return notes.length ? '<p class="duel-why">' + esc(notes.join(' ')) + '</p>' : '';
  }

  var REPORT_REASONS = [
    ['afk', 'O‘yin paytida javob bermay qoldi (AFK)', 'Перестал отвечать во время игры (AFK)'],
    ['slow', 'Ataylab vaqtni cho‘zdi', 'Нарочно тянул время'],
    ['name', 'Haqoratli ism yoki rasm', 'Оскорбительное имя или фото'],
    ['cheat', 'Nohalol o‘ynadi', 'Играл нечестно'],
    ['other', 'Boshqa sabab', 'Другая причина']
  ];

  function reportBlock(v) {
    if (v.reported) return '<p class="duel-report-done">' + L('Shikoyatingiz adminga yuborilgan.', 'Ваша жалоба отправлена администратору.') + '</p>';
    var opts = REPORT_REASONS.map(function (r, i) {
      return '<label class="rp-opt"><input type="radio" name="rp" value="' + r[0] + '"' + (i === 0 ? ' checked' : '') + '><span>' + L(r[1], r[2]) + '</span></label>';
    }).join('');
    return '<details class="fold duel-report" data-report>' +
      '<summary>' + L('Raqib ustidan shikoyat qilish', 'Пожаловаться на соперника') + '</summary>' +
      '<div class="rp-body">' +
        '<p class="rp-hint">' + L('Shikoyat adminga boradi. Admin duel natijasini ko‘rib, kerak bo‘lsa o‘yinchini dueldan vaqtincha chetlatadi.',
          'Жалоба уйдёт администратору. Он посмотрит результат и при необходимости временно отстранит игрока от дуэлей.') + '</p>' +
        '<div class="rp-opts">' + opts + '</div>' +
        '<textarea class="rp-text" data-report-text maxlength="300" rows="2" placeholder="' + L('Izoh (ixtiyoriy)', 'Комментарий (необязательно)') + '"></textarea>' +
        '<button class="btn btn-line" type="button" data-duel="report">' + L('Shikoyatni yuborish', 'Отправить жалобу') + '</button>' +
        '<p class="rp-status" data-report-status role="status" hidden></p>' +
      '</div>' +
    '</details>';
  }

  function reportDone(answer) {
    var box = q('[data-report]');
    var status = q('[data-report-status]');
    if (!box || !status) return;
    var btn = box.querySelector('[data-duel="report"]');
    if (answer === 'ok' || answer === 'already') {
      box.outerHTML = '<p class="duel-report-done">' + L('Rahmat, shikoyatingiz adminga yuborildi.', 'Спасибо, жалоба отправлена администратору.') + '</p>';
      return;
    }
    status.textContent = answer === 'no_match'
      ? L('Bu duel natijasi endi saqlanmagan, shikoyat yuborib bo‘lmadi.', 'Результат этой дуэли уже не хранится, жалобу отправить нельзя.')
      : L('Yuborib bo‘lmadi, qayta urinib ko‘ring.', 'Не удалось отправить, попробуйте ещё раз.');
    status.hidden = false;
    if (btn) btn.disabled = false;
  }

  function untilText(ts) {
    if (!ts) return L('bir muddat', 'некоторого времени');
    var d = new Date(ts * 1000);
    function two(n) { return (n < 10 ? '0' : '') + n; }
    return two(d.getDate()) + '.' + two(d.getMonth() + 1) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes());
  }

  function notice(title, text) {
    clearTimeout(pollTimer);
    stopTick();
    set('<h1 class="page-title">' + L('Duel', 'Дуэль') + '</h1><div class="duel-notice"><h2 class="duel-h">' + esc(title) + '</h2>' +
      '<p class="lead">' + esc(text) + '</p></div>' +
      '<button class="btn btn-line" type="button" data-duel="home">' + L('Biletlarga qaytish', 'Вернуться к билетам') + '</button>', 'notice');
  }

  function netBar() {
    return '<p class="duel-net" role="status"' + (offline ? '' : ' hidden') + '>' + L('Aloqa uzildi, qayta ulanmoqda…', 'Связь потеряна, переподключаемся…') + '</p>';
  }

  // ------------------------------------------------------------ the 4 Hz tick: countdown and seconds

  function startTick() {
    stopTick();
    tick();
    tickTimer = setInterval(tick, 250);
  }

  function stopTick() { clearInterval(tickTimer); tickTimer = 0; }

  function tick() {
    var now = performance.now();
    if (stage === 'versus') {
      var c = q('[data-count]');
      var n = Math.max(1, Math.ceil((countdownAt - now) / 1000));
      if (c && c.textContent !== String(n)) {
        c.textContent = n;
        c.classList.remove('is-pop'); void c.offsetWidth; c.classList.add('is-pop');
        buzz('tick');
      }
      return;
    }
    if (stage !== 'playing' || locked || shown < 0) return;
    var left = deadline - now;
    var s = q('[data-secs]');
    if (s) s.textContent = Math.max(0, Math.ceil(left / 1000));
    if (left < 5000) { var t = q('.duel-timer'); if (t) t.classList.add('is-low'); }
    if (left <= 0) {
      locked = true;               // the bot counts it as a timeout; ask it for the right answer
      var btns = root.querySelectorAll('.duel-opt');
      for (var i = 0; i < btns.length; i++) btns[i].disabled = true;
      setTimeout(poll, 150);
    }
  }

  // ------------------------------------------------------------ taps

  function onClick(e) {
    var opt = e.target.closest('[data-opt]');
    if (opt) {
      if (locked || opt.disabled) return;
      locked = true;
      opt.classList.add('is-picked');
      buzz('tick');
      post('answer', { index: shown, option: parseInt(opt.getAttribute('data-opt'), 10) });
      return;
    }
    var btn = e.target.closest('[data-duel]');
    if (!btn) return;
    var what = btn.getAttribute('data-duel');
    if (what === 'rating') {
      lobby();
      goTab('rating');
    } else if (what === 'join') {
      shown = pendingIndex = -1;
      searching();
      post('join');
    } else if (what === 'decline') {
      if (stage !== 'versus') return;
      backToSearch();
      searchNote(L('Boshqa raqib qidirilmoqda. Bu safar u bilan juftlanmaysiz.', 'Ищем другого соперника. С этим игроком вас больше не сведут.'));
      post('decline');
    } else if (what === 'report') {
      var picked = root.querySelector('input[name="rp"]:checked');
      var text = q('[data-report-text]');
      btn.disabled = true;
      post('report', { reason: picked ? picked.value : 'other', text: text ? text.value : '' })
        .then(function () { if (offline) reportDone('error'); });
    } else if (what === 'cancel') {
      post('leave');
      lobby();
    } else if (what === 'home') {
      goTab('home');
    } else if (what === 'leave') {
      if (!leaveArmed) {                 // ask twice instead of a blocking dialog
        btn.textContent = L('Rostdan chiqasizmi? Yana bir bor bosing', 'Точно выйти? Нажмите ещё раз');
        btn.classList.add('is-armed');
        leaveArmed = setTimeout(function () {
          leaveArmed = 0;
          btn.textContent = L('Duelni tark etish', 'Покинуть дуэль');
          btn.classList.remove('is-armed');
        }, 3000);
        return;
      }
      clearTimeout(leaveArmed);
      leaveArmed = 0;
      clearTimeout(showTimer);
      stopTick();
      guard(false);
      post('leave').then(lobby);
    }
  }

  function onRatingClick(e) {
    var tab = e.target.closest('[data-rt]');
    if (tab) {
      ratingTab = tab.getAttribute('data-rt');
      ratingPicked = true;
      drawRating();
      return;
    }
    if (e.target.closest('[data-rt-go]')) goTab('duel');
  }

  // ------------------------------------------------------------ called by app.v7.js

  function enterRating() {
    if (!ratingRoot) {
      ratingRoot = document.getElementById('ratingRoot');
      ratingRoot.addEventListener('click', onRatingClick);
      ratingPage();
      if (rating && !ratingPicked) ratingTab = firstFilled();   // the stored rating, shown at once
    } else if (ratingRoot.getAttribute('data-lang') !== lang()) {
      ratingPage();                      // the language was switched in Settings
    }
    drawRating();
    loadRating(true);
  }

  function enter() {
    visible = true;
    if (!root) {
      root = document.getElementById('duelRoot');
      root.addEventListener('click', onClick);
    }
    if (!stage || (stage === 'lobby' && drawnLang !== lang())) lobby();
    presence();                          // fresh numbers at once, then every 5 s on the lobby
    // a game may already be running (the app was reopened): ask the bot where we are;
    // the reply also says whether this player is PRO (for the "tickets 1-7" note)
    if (initData) poll();
  }

  function leave() {
    visible = false;
    if (stage === 'searching') {        // nobody would see the match being found
      clearTimeout(pollTimer);
      post('leave');
      lobby();
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && visible && stage && stage !== 'lobby' && stage !== 'result') poll();
    if (!document.hidden) presence();   // back from the chat: online again at once
  });

  // counted as online from the moment the app opens, whichever tab is shown
  presence();
  // the rating and its photos are fetched once in the background: the Reyting tab opens ready
  if (initData) setTimeout(function () { warmPhotos(rating); loadRating(false); }, 1500);

  // Settings (app.v12.js): the name and photo this player chose to show. The bot applies them to
  // every game and to the rating; here they are only used for the player's own avatar.
  function setProfile(name, photo, changed) {
    myName = name || myName;
    myPhoto = photo || '';
    if (changed && initData) loadRating(true);   // the rating shows the new name at once
  }

  window.AnatomyDuel = { enter: enter, leave: leave, enterRating: enterRating, setProfile: setProfile };
})();
