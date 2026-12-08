// Anatomiya Yordamchi — Sozlamalar page (the earlier white design, app.v15.js "settings").
//
// Language: the same switch as before (app.js keeps the choice in localStorage "anatomy_lang").
// Profile: the name and photo other players see in the duel and the rating. The bot keeps them:
// POST /api/config returns "profile", POST /api/profile changes it; both take the signed
// Telegram initData, so only the user themself can change their own profile.
(function () {
  'use strict';

  var API_BASE = 'https://anatomiya-bot.onrender.com';
  var tg = (window.Telegram && window.Telegram.WebApp) || null;
  var initData = (tg && tg.initData) || '';
  var tgUserId = (tg && tg.initDataUnsafe && tg.initDataUnsafe.user && tg.initDataUnsafe.user.id) || 0;
  var inTelegram = !!initData;

  function $(id) { return document.getElementById(id); }
  function lang() { return localStorage.getItem('anatomy_lang') === 'ru' ? 'ru' : 'uz'; }
  function tr(uz, ru) { return lang() === 'ru' ? ru : uz; }
  function esc(t) {
    return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function readJSON(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v === null ? d : v; } catch (e) { return d; } }
  function writeJSON(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function haptic() { try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred('success'); } catch (e) {} }

  // ------------------------------------------------------------------ words

  var TEXT = {
    settings: ['Sozlamalar', 'Настройки'],
    language: ['Til', 'Язык'],
    language_sub: ["Ilova tili va biletlar ro'yxati.", 'Язык приложения и список билетов.'],
    profile: ['Profil', 'Профиль'],
    profile_sub: ["Duel va reytingda boshqalar sizni shunday ko'radi.", 'Так вас видят другие в дуэли и рейтинге.'],
    name: ['Ism', 'Имя'],
    save: ['Saqlash', 'Сохранить'],
    name_reset: ['Telegramdagi ismga qaytarish', 'Вернуть имя из Telegram'],
    hide_photo: ["Profil rasmini ko'rsatmaslik", 'Не показывать фото профиля'],
    hide_photo_sub: ["Rasm o'rnida ismingizning bosh harfi chiqadi.", 'Вместо фото будет первая буква имени.'],
    plan: ['Obuna', 'Подписка'],
    help: ['Yordam', 'Помощь'],
    write: ['Telegramda yozish', 'Написать в Telegram'],
    write_sub: ['Savol, taklif yoki javobdagi xato:', 'Вопрос, предложение или ошибка в ответе:'],
    support: ["Loyihani qo'llab-quvvatlash", 'Поддержать проект'],
    support_sub: ["Istalgan summani shu kartaga o'tkazishingiz mumkin.", 'Можно перевести любую сумму на эту карту.'],
    copy: ['Nusxalash', 'Копировать']
  };

  function paintWords() {
    var i = lang() === 'ru' ? 1 : 0;
    document.querySelectorAll('#viewSettings [data-s]').forEach(function (el) {
      var t = TEXT[el.getAttribute('data-s')];
      if (t) el.textContent = t[i];
    });
    $('profName').placeholder = tr('Ismingiz', 'Ваше имя');
    document.querySelectorAll('#setLangChips .chip').forEach(function (c) {
      c.setAttribute('aria-pressed', c.getAttribute('data-lang') === lang() ? 'true' : 'false');
    });
    renderPlan();
    renderProfile();
  }

  // ------------------------------------------------------------------ toast

  var toastEl = null, toastTimer = 0;
  function toast(text) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = text;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('is-on'); }, 2200);
  }

  // ------------------------------------------------------------------ language

  $('setLangChips').addEventListener('click', function (e) {
    var chip = e.target.closest('[data-lang]');
    if (!chip || chip.getAttribute('data-lang') === lang()) return;
    var sw = $('langSwitchBtn');            // app.js switches the language and redraws the tickets
    if (sw) sw.click();
    paintWords();
    haptic();
  });

  // ------------------------------------------------------------------ plan and help (from /api/config)

  var plan = { known: false, pro: false, free: false, price: null };

  function renderPlan() {
    var name = $('planName'), note = $('planNote'), buy = $('planBuy'), icon = $('planIcon');
    var price = plan.price ? String(plan.price).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : '';
    if (!plan.known) {
      name.textContent = tr('Bepul', 'Бесплатно');
      note.textContent = inTelegram ? tr('Tekshirilmoqda…', 'Проверяем…') : tr('1–7-biletlar ochiq.', 'Открыты билеты 1–7.');
      buy.hidden = true;
    } else if (plan.pro || plan.free) {
      name.textContent = plan.pro ? 'PRO' : tr('Hammasi ochiq', 'Всё открыто');
      note.textContent = tr('50 biletning hammasi ochiq.', 'Открыты все 50 билетов.');
      buy.hidden = true;
    } else {
      name.textContent = tr('Bepul', 'Бесплатно');
      note.textContent = tr('1–7-biletlar ochiq. 8–50-biletlar PRO bilan.', 'Открыты билеты 1–7. Билеты 8–50 — с PRO.');
      buy.hidden = false;
    }
    icon.classList.toggle('is-on', plan.known && (plan.pro || plan.free));
    buy.textContent = price ? tr('PRO olish: ' + price + " so'm", 'Получить PRO: ' + price + ' сум') : tr('PRO olish', 'Получить PRO');
  }

  function applySite(cfg) {
    if (cfg.card_number) $('setCardNum').textContent = String(cfg.card_number);
    if (cfg.contact_username) {
      var u = String(cfg.contact_username).replace(/^@/, '');
      if (/^[A-Za-z0-9_]{4,32}$/.test(u)) {
        $('setContactName').textContent = '@' + u;
        $('setContact').href = 'https://t.me/' + u;
      }
    }
  }

  $('setCopy').addEventListener('click', function () {
    var btn = this, num = $('setCardNum').textContent.replace(/\s+/g, '');
    var done = function () {
      btn.classList.add('is-done');
      btn.innerHTML = '<span>' + tr('Nusxalandi', 'Скопировано') + '</span>';
      haptic();
      setTimeout(function () {
        btn.classList.remove('is-done');
        btn.innerHTML = '<span data-s="copy">' + tr('Nusxalash', 'Копировать') + '</span>';
      }, 1800);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(num).then(done, done);
    else done();
  });

  // ------------------------------------------------------------------ profile

  var PROFILE_KEY = 'anatomy_profile_v1:';
  var profile = tgUserId ? readJSON(PROFILE_KEY + tgUserId, null) : null;
  if (profile && typeof profile.tg_name !== 'string') profile = null;
  var profileSupported = null;
  var busy = false;

  function shown() {
    return { name: profile.name || profile.tg_name || tr('Talaba', 'Студент'), photo: profile.hide_photo ? '' : (profile.photo || '') };
  }

  function pushToDuel(changed) {
    if (!profile || !window.AnatomyDuel || !window.AnatomyDuel.setProfile) return;
    var s = shown();
    window.AnatomyDuel.setProfile(s.name, s.photo, changed);
  }

  function setProfile(p, changed) {
    if (!p || typeof p.tg_name !== 'string') return;
    profile = {
      name: typeof p.name === 'string' ? p.name : '',
      tg_name: p.tg_name,
      hide_photo: p.hide_photo === true,
      photo: typeof p.photo === 'string' ? p.photo : '',
      name_min: p.name_min > 0 ? p.name_min : 2,
      name_max: p.name_max > 0 ? p.name_max : 24
    };
    if (tgUserId) writeJSON(PROFILE_KEY + tgUserId, profile);
    renderProfile();
    pushToDuel(changed);
  }

  function hint(text) { $('profHint').textContent = text || ''; $('profHint').hidden = !text; }
  function typed() { return $('profName').value.replace(/\s+/g, ' ').trim(); }

  function dirty() {
    var cur = profile ? (profile.name || profile.tg_name) : '';
    $('profSave').hidden = !profile || busy || typed() === cur;
    $('profReset').hidden = !profile || busy || !profile.name;
  }

  function renderProfile() {
    var nameEl = $('profName'), hide = $('profHide'), prev = $('profPreview'), note = $('profNote');
    var off = function (text) {
      nameEl.disabled = hide.disabled = true;
      prev.hidden = true;
      note.textContent = text;
      note.hidden = false;
      dirty();
    };
    $('profileGroup').hidden = false;
    if (!inTelegram) return off(tr('Profil sozlamalari ilova Telegram ichida ochilganda ishlaydi.', 'Настройки профиля работают, когда приложение открыто в Telegram.'));
    if (!profile) {
      if (profileSupported === false) { $('profileGroup').hidden = true; return; }
      return off(tr('Profil yuklanmoqda…', 'Профиль загружается…'));
    }
    note.hidden = true;
    nameEl.disabled = hide.disabled = busy;
    nameEl.maxLength = profile.name_max;
    if (document.activeElement !== nameEl) nameEl.value = profile.name || profile.tg_name;
    hide.checked = profile.hide_photo;
    var s = shown();
    var img = /^https:\/\//.test(s.photo) ? '<img class="ava-img" src="' + esc(s.photo) + '" alt="" referrerpolicy="no-referrer">' : '';
    prev.innerHTML =
      '<span class="rt-ava">' + esc(s.name.trim().charAt(0).toUpperCase() || '?') + img + '</span>' +
      '<span class="set-prev-name"><b>' + esc(s.name) + '</b><small>' + tr('Hozir shunday ko‘rinasiz', 'Так вас видят сейчас') + '</small></span>';
    prev.hidden = false;
    dirty();
  }

  function saveName() {
    if (!profile || busy) return;
    var name = typed();
    if (name === (profile.name || profile.tg_name)) { $('profName').blur(); return; }
    saveProfile({ name: name === profile.tg_name ? '' : name }, tr('Ism saqlandi', 'Имя сохранено'));
  }

  function saveProfile(change, doneText) {
    if (!profile || busy) return;
    busy = true;
    hint('');
    $('profName').disabled = $('profHide').disabled = true;
    dirty();
    var body = { init_data: initData };
    Object.keys(change).forEach(function (k) { body[k] = change[k]; });
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var killer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    var failed = '';
    fetch(API_BASE + '/api/profile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) { return r.json().catch(function () { return null; }); })
      .then(function (v) {
        if (v && v.ok && v.profile) {
          busy = false;
          $('profName').blur();
          setProfile(v.profile, true);
          toast(doneText);
          haptic();
        } else if (v && v.error === 'name') {
          failed = tr('Ism ' + profile.name_min + '–' + profile.name_max + ' ta belgidan iborat bo‘lsin. Havola va @ belgisi yozilmaydi.',
                      'Имя: от ' + profile.name_min + ' до ' + profile.name_max + ' символов, без ссылок и знака @.');
        } else if (v && v.error === 'unauthorized') {
          failed = tr('Saqlanmadi. Ilovani yopib, botdan qayta oching.', 'Не сохранилось. Закройте приложение и откройте снова из бота.');
        } else {
          failed = tr('Saqlanmadi. Birozdan so‘ng qayta urinib ko‘ring.', 'Не сохранилось. Попробуйте чуть позже.');
        }
      })
      .catch(function () { failed = tr('Saqlanmadi. Internetni tekshirib, qayta urinib ko‘ring.', 'Не сохранилось. Проверьте интернет и попробуйте снова.'); })
      .then(function () {
        clearTimeout(killer);
        if (!failed) return;
        busy = false;
        var t = $('profName').value;
        renderProfile();
        if ('name' in change) $('profName').value = t;
        dirty();
        hint(failed);
      });
  }

  $('profName').addEventListener('input', function () { hint(''); dirty(); });
  $('profName').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); saveName(); } });
  $('profSave').addEventListener('click', saveName);
  $('profReset').addEventListener('click', function () { saveProfile({ name: '' }, tr('Telegramdagi ism qaytarildi', 'Имя из Telegram возвращено')); });
  $('profHide').addEventListener('change', function () {
    var hide = this.checked;
    saveProfile({ hide_photo: hide }, hide ? tr('Profil rasmi yashirildi', 'Фото профиля скрыто') : tr('Profil rasmi ko‘rsatiladi', 'Фото профиля показывается'));
  });

  // ------------------------------------------------------------------ ask the bot once (and again when the page is opened)

  var loading = false, lastLoad = 0;
  function load() {
    if (loading || !inTelegram || Date.now() - lastLoad < 30000) return;
    loading = true;
    var ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    var killer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 10000);
    fetch(API_BASE + '/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ init_data: initData }),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || typeof cfg.free_mode !== 'boolean') return;
        lastLoad = Date.now();
        applySite(cfg);
        if (cfg.verified !== false) {
          plan = { known: true, pro: cfg.is_pro === true, free: cfg.free_mode, price: cfg.pro_price || null };
        }
        profileSupported = !!cfg.profile;
        if (cfg.profile) setProfile(cfg.profile, false);
        renderPlan();
        renderProfile();
      })
      .catch(function () {})
      .then(function () { clearTimeout(killer); loading = false; });
  }

  paintWords();
  if (profile) pushToDuel(false);
  load();

  window.AnatomySettings = { enter: function () { paintWords(); load(); } };
})();
