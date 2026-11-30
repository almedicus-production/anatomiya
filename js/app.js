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

  const data = window.ANATOMY_DATA || { tickets: [] };
  const tickets = data.tickets || [];

  let currentTab = 'random';
  let currentTicketNum = 1;
  let activeCategoryFilter = 'all';

  // DOM Elements
  const containerRandom = document.getElementById('viewRandom');
  const containerAll = document.getElementById('viewAll');
  const containerSearch = document.getElementById('viewSearch');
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
    'Miologiya': 'q-badge-myo',
    'Splanxnologiya': 'q-badge-splanx',
    'Angiologiya': 'q-badge-angio',
    'Nevrologiya': 'q-badge-neuro'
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
    const catIcon = SVG_ICONS[q.category] || '';
    const activeCls = isExpanded ? 'active' : '';

    let figureHTML = '';
    if (q.figure) {
      const pdfUrl = q.pdf_url || `pdf/ahmedov_${q.volume || 1}.pdf#page=${q.pdf_page || 104}&view=FitH`;
      figureHTML = `
        <div class="anatomy-figure-box">
          <div class="anatomy-figure-header">
            <span style="display:flex; align-items:center; gap:0.5rem; font-weight:800;">📖 A.G'. Ahmedov darsligi</span>
            <div style="display:flex; align-items:center; gap:0.45rem;">
              <button class="figure-pdf-btn" onclick="event.stopPropagation(); window.openPdfModal('${pdfUrl}', '${q.question.replace(/'/g, "\\'")}', '${q.id}', '${q.figure}')">
                📖 Asl Darslik Sahifasi (PDF HD)
              </button>
              <button class="figure-zoom-btn" onclick="event.stopPropagation(); window.openImageModal('${q.figure}', '${q.question.replace(/'/g, "\\'")}', '${q.id}')">
                🔍 Zoom
              </button>
              <a href="${pdfUrl}" target="_blank" class="figure-link-btn" title="Yangi oynada to'liq ochish" onclick="event.stopPropagation();">
                ↗️
              </a>
            </div>
          </div>
          <div class="anatomy-figure-img-wrap" onclick="window.openPdfModal('${pdfUrl}', '${q.question.replace(/'/g, "\\'")}', '${q.id}', '${q.figure}')">
            <img src="${q.figure}" alt="${q.question}" class="anatomy-figure-img" loading="lazy">
          </div>
          <div class="anatomy-figure-caption">
            <strong>Anatomik tuzilma:</strong> ${q.question} — A.G'. Ahmedov darsligi (${q.volume || 1}-jild, ${q.pdf_page || 104}-bet).<br>
            <span style="font-size:0.86rem; color:var(--primary); font-weight:700;">💡 Rasm ustiga yoki «📖 Asl Darslik Sahifasi (PDF HD)» tugmasiga bosing — kitob sahifasi 100% vektor tiniqlikda ochiladi.</span>
          </div>
        </div>
      `;
    }

    return `
      <div class="question-item ${activeCls}" data-qid="${q.id}">
        <div class="question-header">
          <span class="q-badge ${badgeCls}">
            ${catIcon}
            <span>${q.q_num}-savol • ${q.category}</span>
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

  // PRO Subscription Helpers
  const isProUnlocked = () => {
    // 1. Check URL parameters (?pro=1, ?pro=true)
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('pro') === '1' || urlParams.get('pro') === 'true' || urlParams.get('pro') === 'ok') {
      localStorage.setItem('anatomy_pro_unlocked', 'true');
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

  window.unlockAnatomyPro = function(code) {
    if (!code || typeof code !== 'string') {
      code = prompt("Aktivatsiya kodini kiriting (Chek yuborib olgan 4 xonali kodingiz):");
    }
    if (!code) return false;
    const clean = code.trim().toLowerCase();
    if (clean === '4916' || clean === '9000' || clean === 'almedicus' || clean === 'admin' || clean === 'pro' || (window.PRO_USERS && window.PRO_USERS.includes(Number(clean)))) {
      localStorage.setItem('anatomy_pro_unlocked', 'true');
      alert("🎉 Tabriklaymiz! PRO obuna muvaffaqiyatli faollashtirildi! Barcha 50 ta bilet ochiq.");
      location.reload();
      return true;
    } else {
      alert("❌ Noto'g'ri kod! To'lov qilgan bo'lsangiz botga chek yuboring yoki @xazra bilan bog'laning.");
      return false;
    }
  };

  const updateHeaderProBadge = () => {
    const btn = document.getElementById('headerProBtn');
    if (btn && isProUnlocked()) {
      btn.textContent = '🌟 PRO Faol';
      btn.style.background = 'linear-gradient(135deg, #10b981, #06b6d4)';
      btn.removeAttribute('href');
      btn.onclick = () => alert("Sizda PRO obuna faol! Barcha 50 ta bilet to'liq ochiq.");
    }
  };
  updateHeaderProBadge();

  // 2. Render Single Ticket View
  function renderTicket(ticketObj, targetContainer) {
    if (!ticketObj) return;

    const isLocked = ticketObj.ticket > 7 && !isProUnlocked();

    let html = `
      <div class="ticket-hero">
        <div class="ticket-hero-header">
          <div class="ticket-number-badge">
            <span style="color:var(--primary); display:inline-flex;">${SVG_ICONS['Ticket']}</span>
            <span><span class="ticket-num-highlight">${ticketObj.ticket}-Bilet ${isLocked ? '🔒' : ''}</span></span>
          </div>
          <button class="btn-primary-action" id="randomizeBtn">
            ${SVG_ICONS['Shuffle']}
            <span>Boshqa Bilet Olish</span>
          </button>
        </div>
        <p class="ticket-intro-desc">
          Odam anatomiyasining 5 ta asosiy bo'limi (Osteologiya, Miologiya, Splanxnologiya, Angiologiya, Nevrologiya) bo'yicha imtihon savollari. ${isLocked ? '' : "Savol ustiga bosib to'liq javobini o'qing:"}
        </p>
      </div>
    `;

    if (isLocked) {
      html += `
        <div class="pro-banner-card" style="background: linear-gradient(135deg, rgba(14,22,40,0.96) 0%, rgba(20,30,55,0.96) 100%); border: 1px solid rgba(0,242,254,0.3); border-radius: 20px; padding: 2rem 1.25rem; text-align: center; margin-top: 1rem; box-shadow: 0 10px 30px rgba(0,0,0,0.4);">
          <div style="font-size: 2.8rem; margin-bottom: 0.6rem;">🔒</div>
          <h3 style="color: #fff; font-size: 1.35rem; font-weight: 900; margin-bottom: 0.5rem;">
            ${ticketObj.ticket}-Bilet PRO Obunada Mavjud
          </h3>
          <p style="color: var(--text-muted); font-size: 0.95rem; max-width: 520px; margin: 0 auto 1.25rem; line-height: 1.6;">
            1–7-biletlar barcha talabalar uchun bepul ochiq. 8-dan 50-gacha bo'lgan barcha imtihon biletlari, to'liq rasmiy javoblar va A.G'. Ahmedov darsligi sahifalarini ochish uchun PRO obunani faollashtiring.
          </p>
          <div style="background: #090e1a; border: 1px solid rgba(0,242,254,0.35); border-radius: 14px; padding: 1.25rem; max-width: 440px; margin: 0 auto 1.4rem; text-align: left;">
            <div style="color: var(--primary); font-size: 0.8rem; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; margin-bottom: 0.35rem;">
              💳 To'lov Ma'lumotlari:
            </div>
            <div style="color: #fff; font-size: 1.2rem; font-family: monospace; font-weight: 900; letter-spacing: 1.2px; margin-bottom: 0.45rem; user-select: all;">
              4916 9903 3339 1214
            </div>
            <div style="color: var(--accent-amber); font-weight: 800; font-size: 1rem;">
              💰 Narxi: 9 000 so'm (1 martalik to'lov)
            </div>
            <p style="color: #94a3b8; font-size: 0.82rem; margin-top: 0.65rem; border-top: 1px dashed rgba(255,255,255,0.1); padding-top: 0.55rem; line-height: 1.5;">
              ❤️ Ushbu summa loyihani qo'llab-quvvatlashga va yanada rivojlantirishga qo'shilgan beminnat hissangizdir.
            </p>
          </div>
          <div style="display:flex; flex-direction:column; gap:0.6rem; align-items:center; max-width:380px; margin:0 auto;">
            <a href="https://t.me/Anatomyaexam_bot?start=pro" target="_blank" class="btn-primary-action" style="text-decoration: none; width:100%; justify-content:center; display: inline-flex; align-items: center; gap: 0.55rem; font-size: 1.02rem; padding: 0.85rem 1.6rem; border-radius: 12px; font-weight: 800;">
              🤖 Telegram Botda PRO Olish / Chek Yuborish
            </a>
            <button onclick="window.unlockAnatomyPro()" class="btn-primary-action" style="background: rgba(255,255,255,0.08); border: 1px solid rgba(0,242,254,0.35); color: var(--primary); width:100%; justify-content:center; display: inline-flex; align-items: center; gap: 0.55rem; font-size: 0.95rem; padding: 0.75rem 1.4rem; border-radius: 12px; font-weight: 800; cursor: pointer;">
              🔑 Faollashtirish Kodini Kiritish (4916)
            </button>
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
    renderTicket(tickets[0], selectedTicketContainer);
  }

  // 5. Search Across All 250 Questions
  function executeSearch(query) {
    const cleanQ = query.trim().toLowerCase();
    if (!cleanQ) {
      searchResultsBox.innerHTML = '<div style="text-align:center; color:var(--text-muted); padding:3rem 1rem; font-size:1.05rem;">Qidirmoqchi bo\'lgan anatomik termin yoki suyak nomini kiriting...</div>';
      return;
    }

    let matches = [];
    tickets.forEach(t => {
      t.questions.forEach(q => {
        if (activeCategoryFilter !== 'all' && q.category.toLowerCase() !== activeCategoryFilter.toLowerCase()) {
          return;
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
                ⭐ PRO Obuna Olish (9 000 so'm)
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

  // 6. Bottom Navigation Tabs
  const bottomTabs = document.querySelectorAll('.bottom-tab');
  bottomTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      bottomTabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      const target = tab.dataset.view;
      containerRandom.style.display = target === 'random' ? 'block' : 'none';
      containerAll.style.display = target === 'all' ? 'block' : 'none';
      containerSearch.style.display = target === 'search' ? 'block' : 'none';

      window.scrollTo({ top: 0, behavior: 'smooth' });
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

  // PDF & Image Modal Elements
  const tabPdfMode = document.getElementById('tabPdfMode');
  const tabImageMode = document.getElementById('tabImageMode');
  const modalPdfContainer = document.getElementById('modalPdfContainer');
  const modalPdfFrame = document.getElementById('modalPdfFrame');
  const imageZoomControls = document.getElementById('imageZoomControls');
  const modalNewTabLink = document.getElementById('modalNewTabLink');

  function switchToPdfMode() {
    if (tabPdfMode) tabPdfMode.classList.add('active');
    if (tabImageMode) tabImageMode.classList.remove('active');
    if (modalPdfContainer) modalPdfContainer.style.display = 'flex';
    if (modalViewport) modalViewport.style.display = 'none';
    if (imageZoomControls) imageZoomControls.style.display = 'none';
  }

  function switchToImageMode() {
    if (tabImageMode) tabImageMode.classList.add('active');
    if (tabPdfMode) tabPdfMode.classList.remove('active');
    if (modalPdfContainer) modalPdfContainer.style.display = 'none';
    if (modalViewport) modalViewport.style.display = 'flex';
    if (imageZoomControls) imageZoomControls.style.display = 'inline-flex';
    fitToViewport();
  }

  if (tabPdfMode) tabPdfMode.addEventListener('click', switchToPdfMode);
  if (tabImageMode) tabImageMode.addEventListener('click', switchToImageMode);

  window.openPdfModal = function(pdfUrl, title, qId, imgSrc) {
    if (!modal) return;

    if (modalImgTitle) {
      modalImgTitle.textContent = title || 'Anatomik Rasm (Asl Darslik HD)';
    }

    if (modalNewTabLink) {
      modalNewTabLink.href = pdfUrl;
    }

    if (modalPdfFrame) {
      modalPdfFrame.src = pdfUrl;
    }

    if (modalImg && imgSrc) {
      modalImg.src = imgSrc;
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

    switchToPdfMode();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  window.openImageModal = function(src, title, qId) {
    if (!modal) return;

    if (modalImg) {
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

    if (targetQ && modalNewTabLink && targetQ.pdf_url) {
      modalNewTabLink.href = targetQ.pdf_url;
      if (modalPdfFrame) modalPdfFrame.src = targetQ.pdf_url;
    }

    if (drawerContent && targetQ && targetQ.legend_html) {
      drawerContent.innerHTML = targetQ.legend_html;
      if (toggleBtn) toggleBtn.style.display = 'inline-flex';
    } else {
      if (toggleBtn) toggleBtn.style.display = 'none';
      if (drawer) drawer.classList.remove('active');
    }

    switchToImageMode();
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
  };

  window.closeImageModal = function() {
    if (modal) {
      modal.classList.remove('active');
      const drawer = document.getElementById('modalLegendDrawer');
      if (drawer) drawer.classList.remove('active');
      if (modalPdfFrame) modalPdfFrame.src = 'about:blank';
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

  // Init default views
  getRandomTicket();
  renderAllTicketsGrid();
});
