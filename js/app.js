// Anatomiya Yordamchi — Modern Medical App Controller
document.addEventListener('DOMContentLoaded', () => {
  // Telegram WebApp init
  if (window.Telegram && window.Telegram.WebApp) {
    window.Telegram.WebApp.ready();
    window.Telegram.WebApp.expand();

    // Auto-register user with bot backend
    try {
      const tgUser = window.Telegram.WebApp.initDataUnsafe?.user;
      if (tgUser && tgUser.id) {
        fetch('https://anatomiya-bot.onrender.com/api/ping_user', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            id: tgUser.id,
            first_name: tgUser.first_name || '',
            last_name: tgUser.last_name || '',
            username: tgUser.username || ''
          })
        }).catch(() => {});
      }
    } catch (e) {}
  }

  const urlLang = new URLSearchParams(window.location.search).get('lang');
  let currentLang = (urlLang === 'ru' || urlLang === 'uz')
    ? urlLang
    : (localStorage.getItem('anatomy_lang') === 'ru' ? 'ru' : 'uz');
  localStorage.setItem('anatomy_lang', currentLang);

  const tr = (uz, ru) => (currentLang === 'ru' ? ru : uz);
  const getTickets = () => {
    if (currentLang === 'ru' && window.ANATOMY_DATA_RU && Array.isArray(window.ANATOMY_DATA_RU.tickets) && window.ANATOMY_DATA_RU.tickets.length) {
      return window.ANATOMY_DATA_RU.tickets;
    }
    return (window.ANATOMY_DATA && window.ANATOMY_DATA.tickets) ? window.ANATOMY_DATA.tickets : [];
  };
  let tickets = getTickets();

  let currentTab = 'all';
  let currentTicketNum = 1;
  let activeCategoryFilter = 'all';
  let serverFreeMode = new URLSearchParams(window.location.search).get('free') === '1';

  // DOM Elements
  const containerRandom = document.getElementById('viewRandom');
  const containerAll = document.getElementById('viewAll');
  const containerSearch = document.getElementById('viewSearch');
  const containerContact = document.getElementById('viewContact');
  const randomTicketBox = document.getElementById('randomTicketContent');
  const ticketPillsGrid = document.getElementById('ticketPillsGrid');
  const searchResultsBox = document.getElementById('searchResultsBox');
  const searchInput = document.getElementById('searchInput');

  // MODERN VECTOR SVG ICONS (NO OLD EMOJIS)
  const SVG_ICONS = {
    'Osteologiya': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 10c.7-.7 1.6-1 2.5-.7 1.3.4 1.8 1.9 1 2.9-.6.7-.6 1.7 0 2.4.8 1 .3 2.5-1 2.9-.9.3-1.8 0-2.5-.7l-7.3-7.3c-.7-.7-1-1.6-.7-2.5.4-1.3 1.9-1.8 2.9-1 .7.6 1.7.6 2.4 0 1-.8 2.5-.3 2.9 1 .3.9 0 1.8-.7 2.5z"/></svg>`,
    'Miologiya': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 18h8a6 6 0 0 0 0-12H6a6 6 0 0 0 0 12z"/><path d="M6 9h8"/><path d="M6 15h8"/></svg>`,
    'Splanxnologiya': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a5 5 0 0 0-5 5v5a5 5 0 0 0 10 0V7a5 5 0 0 0-5-5z"/><path d="M7 12a5 5 0 0 0-5 5v1a4 4 0 0 0 4 4h12a4 4 0 0 0 4-4v-1a5 5 0 0 0-5-5"/></svg>`,
    'Angiologiya': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/></svg>`,
    'Nevrologiya': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 4.44-5.04z"/><path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-4.44-5.04z"/></svg>`,
    'Chevron': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`,
    'Shuffle': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 3 21 3 21 8"></polyline><line x1="4" y1="20" x2="21" y2="3"></line><polyline points="21 16 21 21 16 21"></polyline><line x1="15" y1="15" x2="21" y2="21"></line><line x1="4" y1="4" x2="9" y2="9"></line></svg>`,
    'Ticket': `<svg class="svg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="6" width="20" height="12" rx="2"></rect><line x1="6" y1="12" x2="6" y2="12"></line><line x1="10" y1="12" x2="14" y2="12"></line><line x1="18" y1="12" x2="18" y2="12"></line></svg>`
  };

  const BADGE_CLASSES = {
    'Osteologiya': 'q-badge-osteo',
    'Кости': 'q-badge-osteo',
    'Suyak': 'q-badge-osteo',
    'Miologiya': 'q-badge-myo',
    'Мышцы': 'q-badge-myo',
    'Muskul': 'q-badge-myo',
    'Splanxnologiya': 'q-badge-splanx',
    'Внутренние органы': 'q-badge-splanx',
    'Ichki a\'zo': 'q-badge-splanx',
    'Angiologiya': 'q-badge-angio',
    'Сердечно-сосудистая система': 'q-badge-angio',
    'Yurak-qon': 'q-badge-angio',
    'Nevrologiya': 'q-badge-neuro',
    'Нервная система': 'q-badge-neuro',
    'Nerv': 'q-badge-neuro',
    'Суставы': 'q-badge-osteo',
    'Bo\'g\'im': 'q-badge-osteo'
  };

  const CAT_ICON_MAP = {
    'Osteologiya': 'Osteologiya', 'Кости': 'Osteologiya', 'Suyak': 'Osteologiya', 'Суставы': 'Osteologiya', "Bo'g'im": 'Osteologiya',
    'Miologiya': 'Miologiya', 'Мышцы': 'Miologiya', 'Muskul': 'Miologiya',
    'Splanxnologiya': 'Splanxnologiya', 'Внутренние органы': 'Splanxnologiya', "Ichki a'zo": 'Splanxnologiya',
    'Angiologiya': 'Angiologiya', 'Сердечно-сосудистая система': 'Angiologiya', 'Yurak-qon': 'Angiologiya',
    'Nevrologiya': 'Nevrologiya', 'Нервная система': 'Nevrologiya', 'Nerv': 'Nevrologiya'
  };

  // Format clean HTML from answer text
  function formatAnswerHTML(rawText) {
    if (!rawText) return '';
    let formatted = rawText
      .replace(/\*\*(.*?)\*\*/g, '<strong style="color:var(--text-pure); font-weight:800;">$1</strong>')
      .replace(/\n\n/g, '<br><br>')
      .replace(/\n/g, '<br>')
      .replace(/<br>\s*<(div|\/div|h2|h3|h4|ul|\/ul|li|\/li)/gi, '<$1')
      .replace(/<\/(div|h2|h3|h4|ul|li)>\s*<br>/gi, '</$1>')
      .replace(/(<br>){3,}/g, '<br><br>')
      .replace(/\(\s*<span class="latin-term">/g, '(<span class="latin-term">')
      .replace(/<\/span>\s*\)/g, '</span>)');
    return formatted;
  }

  // 1. Render Question Accordion Item
  function renderQuestionAccordion(q, isExpanded = false) {
    const badgeCls = BADGE_CLASSES[q.category] || 'q-badge-osteo';
    const catIcon = SVG_ICONS[CAT_ICON_MAP[q.category] || q.category] || '';
    const activeCls = isExpanded ? 'active' : '';

    let figureHTML = '';
    if (q.figure) {
      figureHTML = `
        <div class="anatomy-figure-box">
          <div class="anatomy-figure-header">
            <span style="display:flex; align-items:center; gap:0.5rem; font-weight:800;">🖼️ ${tr('Anatomik Chizma / Rasm', 'Страница учебника (М. Р. Сапин)')}</span>
            <div style="display:flex; align-items:center; gap:0.45rem;">
              <button class="figure-zoom-btn" onclick="event.stopPropagation(); window.openImageModal('${q.figure}', '${q.question.replace(/'/g, "\\'")}', '${q.id}')">
                🔍 ${tr('Zoom (Kattalashtirish)', 'Увеличить (Zoom)')}
              </button>
            </div>
          </div>
          <div class="anatomy-figure-img-wrap" onclick="window.openImageModal('${q.figure}', '${q.question.replace(/'/g, "\\'")}', '${q.id}')">
            <img src="${q.figure}" alt="${q.question}" class="anatomy-figure-img" loading="lazy">
          </div>
          <div class="anatomy-figure-caption">
            <strong>${tr('Anatomik tuzilma:', 'Тема вопроса:')}</strong> ${q.question}<br>
            <span style="font-size:0.86rem; color:var(--primary); font-weight:700;">💡 ${tr("Rasm ustiga yoki «🔍 Zoom» tugmasiga bosing — anatomik tasvirni kattalashtirib va ko'rsatkichlari bilan ko'rishingiz mumkin.", 'Нажмите на страницу или «🔍 Увеличить», чтобы открыть страницу учебника М. Р. Сапина в высоком качестве.')}</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="question-item ${activeCls}" data-qid="${q.id}">
        <div class="question-header">
          <span class="q-badge ${badgeCls}">
            ${catIcon}
            <span>${q.q_num}-${tr('savol', 'вопрос')} • ${q.category}</span>
          </span>
          <div class="question-title">${q.question}</div>
          <span class="toggle-arrow">${SVG_ICONS['Chevron']}</span>
        </div>
        <div class="question-body">
          ${figureHTML}
          <div class="answer-box">
            ${formatAnswerHTML(q.answer)}
          </div>
        </div>
      </div>
    `;
  }

  // PRO & Free Mode Helpers
  const isProUnlocked = () => {
    if (serverFreeMode) {
      return true;
    }

    // 1. Check URL parameters (?pro=1, ?pro=true)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('free') === '1') {
      serverFreeMode = true;
      return true;
    }
    if (urlParams.get('pro') === '1' || urlParams.get('pro') === 'true' || urlParams.get('pro') === 'ok') {
      localStorage.setItem('anatomy_pro_unlocked', 'true');
      return true;
    }
    // the bot opens the app with ?pro=<telegram id> for a PRO user; it counts only for that same user
    const proHint = urlParams.get('pro');
    const tgSelf = window.Telegram?.WebApp?.initDataUnsafe?.user?.id;
    if (proHint && tgSelf && proHint === String(tgSelf)) {
      return true;
    }

    // 2. Check localStorage
    if (localStorage.getItem('anatomy_pro_unlocked') === 'true') {
      return true;
    }

    // 3. Check Telegram WebApp user ID against whitelist & pro_users
    if (window.Telegram && window.Telegram.WebApp && window.Telegram.WebApp.initDataUnsafe) {
      const u = window.Telegram.WebApp.initDataUnsafe.user;
      if (u) {
        if (u.id === 8007230026 || u.username === 'xazra') {
          return true;
        }
        if (window.PRO_USERS && Array.isArray(window.PRO_USERS) && (window.PRO_USERS.includes(u.id) || window.PRO_USERS.includes(Number(u.id)))) {
          localStorage.setItem('anatomy_pro_unlocked', 'true');
          return true;
        }
      }
    }

    return false;
  };

  window.copyDonateCard = function() {
    const card = '9860080128483288';
    const btn = document.getElementById('copyDonateCardBtn');
    const onCopied = () => {
      if (btn) {
        const orig = btn.innerHTML;
        btn.innerHTML = '✅ Karta raqami nusxalandi!';
        setTimeout(() => { btn.innerHTML = orig; }, 2200);
      }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(card).then(onCopied).catch(() => {
        prompt('Karta raqamini nusxalang:', card);
      });
    } else {
      const ta = document.createElement('textarea');
      ta.value = card;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); onCopied(); } catch (e) {}
      document.body.removeChild(ta);
    }
  };

  const updateHeaderProBadge = () => {
    const btn = document.getElementById('headerProBtn');
    if (!btn) return;
    if (serverFreeMode || isProUnlocked()) {
      btn.textContent = serverFreeMode ? tr('💝 Donat', '💝 Донат') : tr('🌟 PRO • Donat', '🌟 PRO • Донат');
      btn.style.background = serverFreeMode
        ? 'linear-gradient(135deg, #f59e0b, #f43f5e)'
        : 'linear-gradient(135deg, #10b981, #06b6d4)';
      btn.removeAttribute('href');
      btn.style.cursor = 'pointer';
      btn.onclick = (e) => {
        e.preventDefault();
        switchView('contact');
      };
    } else {
      btn.textContent = tr("⭐ PRO (19 990 so'm)", '⭐ PRO (19 990 сум)');
    }
  };
  updateHeaderProBadge();

  function applyLanguageUI() {
    const langBtn = document.getElementById('langSwitchBtn');
    if (langBtn) {
      langBtn.textContent = currentLang === 'ru' ? '🇷🇺 RU • Русский' : "🇺🇿 UZ • O'zbekcha";
    }
    const brandTitle = document.getElementById('brandTitle');
    const brandSub = document.getElementById('brandSub');
    const headerTicketsText = document.getElementById('headerTicketsText');
    const allTicketsTitle = document.getElementById('allTicketsTitle');
    const allTicketsSub = document.getElementById('allTicketsSub');
    if (brandTitle) brandTitle.textContent = tr('Anatomiya Yordamchi', 'Помощник по анатомии');
    if (brandSub) brandSub.textContent = tr("2-KURS OG'ZAKI IMTIHON (50 BILET)", 'УСТНЫЙ ЭКЗАМЕН • М. Р. САПИН Т.1–2');
    if (headerTicketsText) headerTicketsText.textContent = tr('50 Bilet', '50 Билетов');
    if (allTicketsTitle) allTicketsTitle.textContent = tr("Barcha 50 ta Biletlar Ro'yxati", 'Список всех 50 билетов');
    if (allTicketsSub) allTicketsSub.textContent = tr("Kerakli bilet raqamini tanlang va savollarini o'qing:", 'Выберите нужный номер билета и изучите вопросы:');
    if (searchInput) searchInput.placeholder = tr(
      "Termin, suyak yoki a'zo nomini yozing (peshona, aorta, vagus, diafragma)...",
      'Введите термин, кость или орган (лобная, аорта, блуждающий, диафрагма)...'
    );
    const tabLabels = {
      random: tr('Bilet Olish', 'Случайный'),
      all: tr('Biletlar', 'Билеты'),
      search: tr('Qidiruv', 'Поиск'),
      duel: tr('Duel', 'Дуэль'),
      rating: tr('Reyting', 'Рейтинг'),
      settings: tr('Sozlamalar', 'Настройки'),
      contact: tr('Aloqa / Donat', 'Связь / Донат')
    };
    document.querySelectorAll('.bottom-tab').forEach(tab => {
      const span = tab.querySelector('span:last-child');
      if (span && tabLabels[tab.dataset.view]) span.textContent = tabLabels[tab.dataset.view];
    });
    updateHeaderProBadge();
  }

  const langSwitchBtn = document.getElementById('langSwitchBtn');
  if (langSwitchBtn) {
    langSwitchBtn.addEventListener('click', () => {
      currentLang = currentLang === 'uz' ? 'ru' : 'uz';
      localStorage.setItem('anatomy_lang', currentLang);
      tickets = getTickets();
      applyLanguageUI();
      const curT = tickets.find(t => t.ticket === currentTicketNum) || tickets[0];
      if (curT && randomTicketBox) renderTicket(curT, randomTicketBox);
      renderAllTicketsGrid();
      if (currentTab === 'search') executeSearch(searchInput ? searchInput.value : '');
    });
  }
  applyLanguageUI();

  // 2. Render Single Ticket View
  function renderTicket(ticketObj, targetContainer) {
    if (!ticketObj) return;

    const isLocked = ticketObj.ticket > 7 && !isProUnlocked();

    let html = `
      <div class="ticket-hero">
        <div class="ticket-hero-header">
          <div class="ticket-number-badge">
            <span style="color:var(--primary); display:inline-flex;">${SVG_ICONS['Ticket']}</span>
            <span><span class="ticket-num-highlight">${ticketObj.ticket}-${tr('Bilet', 'Билет')} ${isLocked ? '🔒' : ''}</span></span>
          </div>
          <button class="btn-primary-action" id="randomizeBtn">
            ${SVG_ICONS['Shuffle']}
            <span>${tr('Boshqa Bilet Olish', 'Другой билет')}</span>
          </button>
        </div>
        <p class="ticket-intro-desc">
          ${tr(
            "Odam anatomiyasining 5 ta asosiy bo'limi (Osteologiya, Miologiya, Splanxnologiya, Angiologiya, Nevrologiya) bo'yicha imtihon savollari.",
            'Экзаменационные вопросы по основным разделам анатомии человека (по учебнику М. Р. Сапина, Т. 1–2).'
          )} ${isLocked ? '' : tr("Savol ustiga bosib to'liq javobini o'qing:", 'Нажмите на вопрос, чтобы открыть полный ответ и страницу учебника:')}
        </p>
      </div>
    `;

    if (isLocked) {
      html += `
        <div class="pro-banner-card" style="background: linear-gradient(135deg, rgba(14,22,40,0.96) 0%, rgba(20,30,55,0.96) 100%); border: 1px solid rgba(0,242,254,0.3); border-radius: 20px; padding: 2rem 1.25rem; text-align: center; margin-top: 1rem; box-shadow: 0 10px 30px rgba(0,0,0,0.4);">
          <div style="font-size: 2.8rem; margin-bottom: 0.6rem;">🔒</div>
          <h3 style="color: #fff; font-size: 1.35rem; font-weight: 900; margin-bottom: 0.5rem;">
            ${ticketObj.ticket}-${tr('Bilet PRO Obunada Mavjud', 'Билет доступен в PRO-подписке')}
          </h3>
          <p style="color: var(--text-muted); font-size: 0.95rem; max-width: 520px; margin: 0 auto 1.25rem; line-height: 1.6;">
            ${tr(
              "1–7-biletlar barcha talabalar uchun bepul ochiq. 8-dan 50-gacha bo'lgan barcha imtihon biletlari, to'liq rasmiy javoblar va A.G'. Ahmedov darsligi sahifalarini ochish uchun PRO obunani faollashtiring.",
              'Билеты 1–7 открыты бесплатно. Активируйте PRO-подписку, чтобы открыть все билеты с 8 по 50, полные ответы и страницы учебника М. Р. Сапина (Том 1 и 2).'
            )}
          </p>
          <div style="background: #090e1a; border: 1px solid rgba(0,242,254,0.35); border-radius: 14px; padding: 1.25rem; max-width: 440px; margin: 0 auto 1.4rem; text-align: left;">
            <div style="color: var(--primary); font-size: 0.8rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 0.35rem;">
              💳 ${tr("To'lov Ma'lumotlari:", 'Реквизиты для оплаты:')}
            </div>
            <div style="color: #fff; font-size: 1.2rem; font-family: monospace; font-weight: 900; letter-spacing: 1.2px; margin-bottom: 0.45rem; user-select: all;">
              9860 0801 2848 3288
            </div>
            <div style="color: var(--accent-amber); font-weight: 800; font-size: 1rem;">
              💰 ${tr("Narxi: 19 990 so'm (1 martalik to'lov)", 'Стоимость: 19 990 сум (единоразово)')}
            </div>
            <p style="color: #94a3b8; font-size: 0.82rem; margin-top: 0.65rem; border-top: 1px dashed rgba(255,255,255,0.1); padding-top: 0.55rem; line-height: 1.5;">
              ❤️ ${tr("Ushbu summa loyihani qo'llab-quvvatlashga va yanada rivojlantirishga qo'shilgan beminnat hissangizdir.", 'Эта сумма направляется на поддержку и развитие учебного проекта.')}
            </p>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.6rem; align-items:center; max-width:380px; margin:0 auto;">
            <a href="https://t.me/Anatomyaexam_bot?start=pro" target="_blank" class="btn-primary-action" style="text-decoration: none; width:100%; justify-content:center; display: inline-flex; align-items: center; gap: 0.55rem; font-size: 1.02rem; padding: 0.85rem 1.6rem; border-radius: 12px; font-weight: 800;">
              🤖 ${tr('Telegram Botda PRO Olish / Chek Yuborish', 'Получить PRO / Отправить чек в боте')}
            </a>
          </div>
        </div>
      `;
    } else {
      html += `<div class="questions-list">`;
      ticketObj.questions.forEach((q, idx) => {
        html += renderQuestionAccordion(q, idx === 0);
      });
      html += `</div>`;
    }

    targetContainer.innerHTML = html;

    if (!isLocked) {
      targetContainer.querySelectorAll('.question-header').forEach(header => {
        header.addEventListener('click', () => {
          const item = header.parentElement;
          item.classList.toggle('active');
        });
      });
    }

    // Attach randomize button
    const randBtn = targetContainer.querySelector('#randomizeBtn');
    if (randBtn) {
      randBtn.addEventListener('click', getRandomTicket);
    }
  }

  // 3. Get Random Ticket
  function getRandomTicket() {
    let pool = tickets;
    if (!isProUnlocked()) {
      pool = tickets.filter(t => t.ticket <= 7);
    }
    if (!pool.length) pool = tickets;
    const randIdx = Math.floor(Math.random() * pool.length);
    currentTicketNum = pool[randIdx].ticket;
    renderTicket(pool[randIdx], randomTicketBox);
  }

  // 4. Render All 50 Ticket Pills
  function renderAllTicketsGrid() {
    ticketPillsGrid.innerHTML = '';
    const unlocked = isProUnlocked();
    tickets.forEach(t => {
      const isLocked = t.ticket > 7 && !unlocked;
      const cell = document.createElement('div');
      cell.className = `ticket-cell ${t.ticket === currentTicketNum ? 'active' : ''} ${isLocked ? 'ticket-cell-locked' : ''}`;
      cell.textContent = isLocked ? `🔒 ${t.ticket}` : `${t.ticket}`;
      cell.title = isLocked ? `${t.ticket}-bilet (PRO)` : `${t.ticket}-bilet`;
      cell.addEventListener('click', () => {
        document.querySelectorAll('.ticket-cell').forEach(c => c.classList.remove('active'));
        cell.classList.add('active');
        currentTicketNum = t.ticket;
        const selectedTicketContainer = document.getElementById('selectedTicketView');
        renderTicket(t, selectedTicketContainer);
        selectedTicketContainer.scrollIntoView({ behavior: 'smooth' });
      });
      ticketPillsGrid.appendChild(cell);
    });

    const selectedTicketContainer = document.getElementById('selectedTicketView');
    renderTicket(tickets.find(t => t.ticket === currentTicketNum) || tickets[0], selectedTicketContainer);
  }

  // 5. Search Across All 250 Questions
  function executeSearch(query) {
    const cleanQ = query.trim().toLowerCase();
    if (!cleanQ) {
      searchResultsBox.innerHTML = `<div style="text-align:center; color:var(--text-muted); padding:3rem 1rem; font-size:1.05rem;">${tr("Qidirmoqchi bo'lgan anatomik termin yoki suyak nomini kiriting...", 'Введите анатомический термин, кость или орган для поиска...')}</div>`;
      return;
    }

    let matches = [];
    tickets.forEach(t => {
      t.questions.forEach(q => {
        if (activeCategoryFilter !== 'all') {
          const normCat = CAT_ICON_MAP[q.category] || q.category;
          if (normCat.toLowerCase() !== activeCategoryFilter.toLowerCase() && q.category.toLowerCase() !== activeCategoryFilter.toLowerCase()) {
            return;
          }
        }

        if (q.question.toLowerCase().includes(cleanQ) || q.answer.toLowerCase().includes(cleanQ)) {
          matches.push({ ticket: t.ticket, q: q });
        }
      });
    });

    if (matches.length === 0) {
      searchResultsBox.innerHTML = `
        <div style="text-align:center; color:var(--accent-rose); padding:3rem 1rem; font-size:1.1rem; font-weight:700;">
          «${query}» bo'yicha hech qanday savol topilmadi.<br>
          <span style="font-size:0.9rem; color:var(--text-muted); font-weight:normal; margin-top:0.5rem; display:inline-block;">
            Boshqa so'z bilan izlab ko'ring (masalan: peshona, aorta, vagus, diafragma, jigar).
          </span>
        </div>
      `;
      return;
    }

    let html = `<div style="color:var(--primary); font-weight:900; font-size:1.1rem; margin-bottom:1.25rem;">Topilgan natijalar: ${matches.length} ta savol</div>`;
    const unlocked = isProUnlocked();
    matches.forEach((m, idx) => {
      if (m.ticket > 7 && !unlocked) {
        html += `
          <div style="font-size:0.85rem; color:var(--primary); margin-top:1rem; margin-bottom:0.35rem; font-weight:800; text-transform:uppercase;">
            🏛️ ${m.ticket}-BILET SAVOLI:
          </div>
          <div class="question-item" style="border-left: 3px solid var(--accent-amber);">
            <div class="question-header">
              <span class="q-badge q-badge-osteo">
                <span>${m.q.q_num}-savol • ${m.q.category}</span>
              </span>
              <div class="question-title">${m.q.question}</div>
            </div>
            <div class="question-body active" style="padding:1rem; text-align:center;">
              <p style="color:var(--text-muted); font-size:0.92rem; margin-bottom:0.85rem;">
                🔒 Ushbu savolning to'liq javobi va darslik rasmi ${m.ticket}-biletda bo'lib, PRO obuna orqali ochiladi.
              </p>
              <a href="https://t.me/Anatomyaexam_bot?start=pro" target="_blank" class="btn-primary-action" style="text-decoration:none; display:inline-flex; align-items:center; gap:0.4rem; font-size:0.88rem; padding:0.5rem 1rem;">
                ⭐ PRO Obuna Olish (19 990 so'm)
              </a>
            </div>
          </div>
        `;
      } else {
        html += `
          <div style="font-size:0.85rem; color:var(--primary); margin-top:1rem; margin-bottom:0.35rem; font-weight:800; text-transform:uppercase;">
            🏛️ ${m.ticket}-BILET SAVOLI:
          </div>
        `;
        html += renderQuestionAccordion(m.q, idx === 0);
      }
    });

    searchResultsBox.innerHTML = html;

    searchResultsBox.querySelectorAll('.question-header').forEach(header => {
      header.addEventListener('click', () => {
        header.parentElement.classList.toggle('active');
      });
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      executeSearch(e.target.value);
    });
  }

  // Category filter pills in search
  document.querySelectorAll('.cat-filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.cat-filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      activeCategoryFilter = btn.dataset.cat;
      executeSearch(searchInput ? searchInput.value : '');
    });
  });

  // 6. Bottom Navigation Tabs & View Switcher
  const bottomTabs = document.querySelectorAll('.bottom-tab');
  function switchView(target) {
    if (target === 'home' || target === 'random') target = 'all';   // duel.v8.js says "home" for the first tab
    if (target === 'help') target = 'settings';
    currentTab = target;
    bottomTabs.forEach(t => {
      if (t.dataset.view === target) t.classList.add('active');
      else t.classList.remove('active');
    });
    if (containerRandom) containerRandom.style.display = target === 'random' ? 'block' : 'none';
    if (containerAll) containerAll.style.display = target === 'all' ? 'block' : 'none';
    if (containerSearch) containerSearch.style.display = target === 'search' ? 'block' : 'none';
    if (containerContact) containerContact.style.display = target === 'contact' ? 'block' : 'none';
    // Duel and Reyting (js/duel.v8.js draws them)
    const viewDuel = document.getElementById('viewDuel');
    const viewRating = document.getElementById('viewRating');
    if (viewDuel) viewDuel.style.display = target === 'duel' ? 'block' : 'none';
    if (viewRating) viewRating.style.display = target === 'rating' ? 'block' : 'none';
    const viewSettings = document.getElementById('viewSettings');
    if (viewSettings) viewSettings.style.display = target === 'settings' ? 'block' : 'none';
    if (target === 'settings' && window.AnatomySettings) window.AnatomySettings.enter();
    if (window.AnatomyDuel) {
      if (target === 'duel') window.AnatomyDuel.enter();
      else window.AnatomyDuel.leave();
      if (target === 'rating') window.AnatomyDuel.enterRating();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  // duel.v8.js switches tabs through this (e.g. "Duel o'ynash" on the rating page)
  window.AnatomyApp = { switchTab: switchView };

  bottomTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      switchView(tab.dataset.view);
    });
  });

  // ========================================================
  // PRO MEDICAL HIGH-RES ZOOM VIEWER CONTROLLER
  // ========================================================
  let currentZoom = 1.0;
  let panX = 0;
  let panY = 0;
  let isPanning = false;
  let startX = 0;
  let startY = 0;

  const modal = document.getElementById('imageModal');
  const modalImg = document.getElementById('imageModalImg');
  const modalCanvas = document.getElementById('modalCanvas');
  const modalViewport = document.getElementById('modalViewport');
  const modalImgTitle = document.getElementById('modalImgTitle');
  const zoomPercentBadge = document.getElementById('zoomPercentBadge');

  function updateTransform() {
    if (modalCanvas) {
      modalCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${currentZoom})`;
    }
    if (zoomPercentBadge) {
      zoomPercentBadge.textContent = `${Math.round(currentZoom * 100)}%`;
    }
  }

  function setZoom(newZoom) {
    currentZoom = Math.min(Math.max(newZoom, 0.3), 4.5);
    updateTransform();
  }

  function fitToViewport() {
    if (modalViewport && modalImg && modalImg.naturalWidth && modalImg.naturalHeight) {
      const padX = 40;
      const padY = 40;
      const scaleX = (modalViewport.clientWidth - padX) / modalImg.naturalWidth;
      const scaleY = (modalViewport.clientHeight - padY) / modalImg.naturalHeight;
      currentZoom = Math.min(scaleX, scaleY, 1.0);
      panX = 0;
      panY = 0;
      updateTransform();
    }
  }

  // Image Modal Elements
  const imageZoomControls = document.getElementById('imageZoomControls');

  function showImageControls() {
    if (modalViewport) modalViewport.style.display = 'flex';
    if (imageZoomControls) imageZoomControls.style.display = 'inline-flex';
    fitToViewport();
  }

  window.openImageModal = function(src, title, qId) {
    if (!modal) return;

    if (modalImg) {
      modalImg.onload = () => fitToViewport();
      modalImg.src = src;
      modalImg.alt = title || 'Anatomik rasm';
    }

    if (modalImgTitle) {
      modalImgTitle.textContent = title || 'Anatomik Rasm';
    }

    // Find question and setup digital legend drawer
    const drawer = document.getElementById('modalLegendDrawer');
    const drawerContent = document.getElementById('modalLegendDrawerContent');
    const toggleBtn = document.getElementById('legendToggleBtn');

    let targetQ = null;
    if (qId) {
      for (const t of tickets) {
        for (const q of t.questions) {
          if (q.id === qId) {
            targetQ = q;
            break;
          }
        }
        if (targetQ) break;
      }
    }

    if (drawerContent && targetQ && targetQ.legend_html) {
      drawerContent.innerHTML = targetQ.legend_html;
      if (toggleBtn) toggleBtn.style.display = 'inline-flex';
    } else {
      if (toggleBtn) toggleBtn.style.display = 'none';
      if (drawer) drawer.classList.remove('active');
    }

    showImageControls();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  window.closeImageModal = function() {
    if (modal) {
      modal.classList.remove('active');
      const drawer = document.getElementById('modalLegendDrawer');
      if (drawer) drawer.classList.remove('active');
      document.body.style.overflow = '';
      currentZoom = 1.0;
      panX = 0;
      panY = 0;
      updateTransform();
    }
  };

  // Legend Drawer Toggle Handlers
  const legendToggleBtn = document.getElementById('legendToggleBtn');
  const modalLegendCloseBtn = document.getElementById('modalLegendCloseBtn');
  const modalLegendDrawer = document.getElementById('modalLegendDrawer');

  if (legendToggleBtn && modalLegendDrawer) {
    legendToggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      modalLegendDrawer.classList.toggle('active');
    });
  }

  if (modalLegendCloseBtn && modalLegendDrawer) {
    modalLegendCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      modalLegendDrawer.classList.remove('active');
    });
  }

  // Zoom Button Handlers
  const zoomInBtn = document.getElementById('zoomInBtn');
  const zoomOutBtn = document.getElementById('zoomOutBtn');
  const zoomResetBtn = document.getElementById('zoomResetBtn');
  const zoom2xBtn = document.getElementById('zoom2xBtn');
  const zoomFitBtn = document.getElementById('zoomFitBtn');
  const modalCloseBtn = document.getElementById('modalCloseBtn');

  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setZoom(currentZoom + 0.35);
    });
  }

  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      setZoom(currentZoom - 0.35);
    });
  }

  if (zoomResetBtn) {
    zoomResetBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      currentZoom = 1.0;
      panX = 0;
      panY = 0;
      updateTransform();
    });
  }

  if (zoom2xBtn) {
    zoom2xBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      currentZoom = 2.0;
      panX = 0;
      panY = 0;
      updateTransform();
    });
  }

  if (zoomFitBtn) {
    zoomFitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      fitToViewport();
    });
  }

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      window.closeImageModal();
    });
  }

  // Mouse Drag / Pan
  if (modalViewport) {
    modalViewport.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      isPanning = true;
      startX = e.clientX - panX;
      startY = e.clientY - panY;
      modalViewport.style.cursor = 'grabbing';
      e.preventDefault();
    });

    window.addEventListener('mousemove', (e) => {
      if (!isPanning) return;
      panX = e.clientX - startX;
      panY = e.clientY - startY;
      updateTransform();
    });

    window.addEventListener('mouseup', () => {
      isPanning = false;
      if (modalViewport) modalViewport.style.cursor = 'grab';
    });

    // Mouse Wheel Zoom
    modalViewport.addEventListener('wheel', (e) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      setZoom(currentZoom + delta);
    }, { passive: false });
  }

  // Touch Pinch-to-Zoom and Touch Pan
  let initialPinchDist = null;
  let initialPinchZoom = 1.0;

  if (modalViewport) {
    modalViewport.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        isPanning = true;
        startX = e.touches[0].clientX - panX;
        startY = e.touches[0].clientY - panY;
      } else if (e.touches.length === 2) {
        isPanning = false;
        initialPinchDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        initialPinchZoom = currentZoom;
      }
    }, { passive: true });

    modalViewport.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && isPanning) {
        panX = e.touches[0].clientX - startX;
        panY = e.touches[0].clientY - startY;
        updateTransform();
      } else if (e.touches.length === 2 && initialPinchDist) {
        const currentDist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const factor = currentDist / initialPinchDist;
        setZoom(initialPinchZoom * factor);
      }
    }, { passive: true });

    modalViewport.addEventListener('touchend', (e) => {
      if (e.touches.length === 0) {
        isPanning = false;
        initialPinchDist = null;
      }
    });
  }

  // Keyboard Shortcuts: Esc to close, +/- to zoom
  window.addEventListener('keydown', (e) => {
    if (!modal || !modal.classList.contains('active')) return;
    if (e.key === 'Escape') {
      window.closeImageModal();
    } else if (e.key === '+' || e.key === '=') {
      setZoom(currentZoom + 0.3);
    } else if (e.key === '-') {
      setZoom(currentZoom - 0.3);
    } else if (e.key === '0') {
      currentZoom = 1.0;
      panX = 0;
      panY = 0;
      updateTransform();
    }
  });

  // Init default views (the "Bilet olish" tab is gone: the app opens on the 50 tickets)
  renderAllTicketsGrid();

  // Sync free_mode and user PRO status live from backend
  // POST with Telegram's signed init_data: the bot checks it and answers with this user's real PRO status
  const tgUid = window.Telegram?.WebApp?.initDataUnsafe?.user?.id || 0;
  fetch('https://anatomiya-bot.onrender.com/api/config', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ init_data: window.Telegram?.WebApp?.initData || '' })
  })
    .then(r => r.ok ? r.json() : null)
    .then(cfg => {
      if (!cfg) return;
      let needsRefresh = false;
      if (typeof cfg.free_mode === 'boolean' && cfg.free_mode !== serverFreeMode) {
        serverFreeMode = cfg.free_mode;
        needsRefresh = true;
      }
      if (cfg.is_pro && !isProUnlocked()) {
        localStorage.setItem('anatomy_pro_unlocked', 'true');
        needsRefresh = true;
      } else if (cfg.revoked && tgUid && tgUid !== 8007230026) {
        if (localStorage.getItem('anatomy_pro_unlocked') === 'true') {
          localStorage.removeItem('anatomy_pro_unlocked');
          needsRefresh = true;
        }
      }
      if (needsRefresh) {
        updateHeaderProBadge();
        const curTicket = tickets.find(t => t.ticket === currentTicketNum);
        if (curTicket) {
          renderTicket(curTicket, randomTicketBox);
        }
        renderAllTicketsGrid();
        if (searchInput && searchInput.value.trim()) {
          executeSearch(searchInput.value);
        }
      }
    })
    .catch(() => {});
});
