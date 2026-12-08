const PAGE_SIZE = 24;

const state = {
  allEvents: [],
  filtered: [],
  visibleCount: PAGE_SIZE,
  city: 'ALL',
  category: 'ALL',
  freeOnly: true,
  weekendOnly: false,
  keyword: '',
};

const els = {
  statTotal: document.getElementById('statTotal'),
  statFree: document.getElementById('statFree'),
  statWeekend: document.getElementById('statWeekend'),
  statUpdated: document.getElementById('statUpdated'),
  searchInput: document.getElementById('searchInput'),
  citySelect: document.getElementById('citySelect'),
  quickCities: document.getElementById('quickCities'),
  categoryTabs: document.getElementById('categoryTabs'),
  freeOnlyToggle: document.getElementById('freeOnlyToggle'),
  weekendOnlyToggle: document.getElementById('weekendOnlyToggle'),
  resultCount: document.getElementById('resultCount'),
  weekendHint: document.getElementById('weekendHint'),
  eventsGrid: document.getElementById('eventsGrid'),
  loadMoreBtn: document.getElementById('loadMoreBtn'),
  modal: document.getElementById('eventModal'),
  modalClose: document.getElementById('modalClose'),
  modalBadges: document.getElementById('modalBadges'),
  modalTitle: document.getElementById('modalTitle'),
  modalInfoList: document.getElementById('modalInfoList'),
  modalDesc: document.getElementById('modalDesc'),
  modalActions: document.getElementById('modalActions'),
};

function escapeHtml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildGoogleCalendarUrl(ev) {
  const start = ev.startDate.replace(/-/g, '');
  const end = ev.endDate.replace(/-/g, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${start}/${end}`,
    location: `${ev.locationName} ${ev.address}`.trim(),
    details: `${ev.description.slice(0, 200)}\n${ev.url || ''}`.trim(),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function populateCities(events) {
  const counts = new Map();
  for (const ev of events) {
    counts.set(ev.city, (counts.get(ev.city) || 0) + 1);
  }
  const sortedCities = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  for (const [city, count] of sortedCities) {
    const opt = document.createElement('option');
    opt.value = city;
    opt.textContent = `${city} (${count})`;
    els.citySelect.appendChild(opt);
  }
}

function applyFilters() {
  const kw = state.keyword.trim().toLowerCase();
  state.filtered = state.allEvents.filter((ev) => {
    if (state.freeOnly && !ev.isFree) return false;
    if (state.weekendOnly && !ev.isThisWeekend) return false;
    if (state.city !== 'ALL' && ev.city !== state.city) return false;
    if (state.category !== 'ALL' && ev.category !== state.category) return false;
    if (kw) {
      const hay = `${ev.title} ${ev.city} ${ev.locationName} ${ev.address} ${ev.description} ${ev.organizer}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });
  state.visibleCount = PAGE_SIZE;
  renderEvents();
}

function renderEvents() {
  const total = state.filtered.length;
  els.resultCount.textContent = `共找到 ${total} 筆符合條件的活動`;

  if (total === 0) {
    els.eventsGrid.innerHTML = `
      <div class="empty-state">
        <p style="font-size:1.1rem;font-weight:700;margin-bottom:6px;">目前這個條件沒有找到活動</p>
        <p>試著取消「只看免費」或切換到「全部縣市」看看更多好去處！</p>
      </div>
    `;
    els.loadMoreBtn.hidden = true;
    return;
  }

  const slice = state.filtered.slice(0, state.visibleCount);
  els.eventsGrid.innerHTML = slice
    .map(
      (ev, idx) => `
    <article class="event-card" data-idx="${idx}" tabindex="0">
      <div class="card-badges">
        ${ev.isFree ? '<span class="badge badge-free">免費</span>' : ''}
        ${ev.isThisWeekend ? '<span class="badge badge-weekend">本週末</span>' : ''}
        <span class="badge badge-city">${escapeHtml(ev.city)}</span>
        <span class="badge badge-cat">${escapeHtml(ev.category)}</span>
      </div>
      <h3 class="event-title">${escapeHtml(ev.title)}</h3>
      <div class="event-info">
        <span>📅 ${escapeHtml(ev.startDate)} ～ ${escapeHtml(ev.endDate)}</span>
        <span>📍 ${escapeHtml(ev.locationName)}</span>
      </div>
      <p class="event-snippet">${escapeHtml(ev.description || '點擊查看詳細地點與活動說明。')}</p>
      <div class="card-footer">
        <span class="card-price">${escapeHtml(ev.price)}</span>
        <span class="card-more">查看詳情 →</span>
      </div>
    </article>
  `
    )
    .join('');

  els.loadMoreBtn.hidden = state.visibleCount >= total;
}

function openModal(ev) {
  els.modalBadges.innerHTML = `
    ${ev.isFree ? '<span class="badge badge-free">免費</span>' : ''}
    ${ev.isThisWeekend ? '<span class="badge badge-weekend">本週末</span>' : ''}
    <span class="badge badge-city">${escapeHtml(ev.city)}</span>
    <span class="badge badge-cat">${escapeHtml(ev.category)}</span>
  `;
  els.modalTitle.textContent = ev.title;
  els.modalInfoList.innerHTML = `
    <li><strong>📅 活動期間：</strong>${escapeHtml(ev.startDate)} ～ ${escapeHtml(ev.endDate)}</li>
    <li><strong>📍 活動場地：</strong>${escapeHtml(ev.locationName)}</li>
    ${ev.address ? `<li><strong>🗺️ 詳細地址：</strong>${escapeHtml(ev.address)}</li>` : ''}
    <li><strong>🎟️ 票價資訊：</strong>${escapeHtml(ev.price)}</li>
    ${ev.organizer ? `<li><strong>🏛️ 主辦單位：</strong>${escapeHtml(ev.organizer)}</li>` : ''}
  `;
  els.modalDesc.textContent = ev.description || '無詳細文字簡介，請點擊下方按鈕前往官方頁面或地圖查看。';

  const mapQuery = encodeURIComponent(ev.address || `${ev.city} ${ev.locationName}`);
  const actions = [];
  if (ev.url) {
    actions.push(`<a class="btn-primary" href="${escapeHtml(ev.url)}" target="_blank" rel="noopener noreferrer">前往官方活動頁 ↗</a>`);
  }
  actions.push(`<a class="btn-secondary" href="https://www.google.com/maps/search/?api=1&query=${mapQuery}" target="_blank" rel="noopener noreferrer">Google 地圖導航</a>`);
  actions.push(`<a class="btn-secondary" href="${escapeHtml(buildGoogleCalendarUrl(ev))}" target="_blank" rel="noopener noreferrer">加入 Google 日曆</a>`);

  els.modalActions.innerHTML = actions.join('');
  els.modal.hidden = false;
  document.body.style.overflow = 'hidden';
}

function closeModal() {
  els.modal.hidden = true;
  document.body.style.overflow = '';
}

function syncCityChips(city) {
  els.citySelect.value = city;
  els.quickCities.querySelectorAll('.chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.city === city);
  });
}

function bindEvents() {
  els.searchInput.addEventListener('input', (e) => {
    state.keyword = e.target.value;
    applyFilters();
  });

  els.citySelect.addEventListener('change', (e) => {
    state.city = e.target.value;
    syncCityChips(state.city);
    applyFilters();
  });

  els.quickCities.addEventListener('click', (e) => {
    const btn = e.target.closest('.chip');
    if (!btn) return;
    state.city = btn.dataset.city;
    syncCityChips(state.city);
    applyFilters();
  });

  els.categoryTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('.tab');
    if (!btn) return;
    state.category = btn.dataset.category;
    els.categoryTabs.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === btn));
    applyFilters();
  });

  els.freeOnlyToggle.addEventListener('change', (e) => {
    state.freeOnly = e.target.checked;
    applyFilters();
  });

  els.weekendOnlyToggle.addEventListener('change', (e) => {
    state.weekendOnly = e.target.checked;
    applyFilters();
  });

  els.loadMoreBtn.addEventListener('click', () => {
    state.visibleCount += PAGE_SIZE;
    renderEvents();
  });

  els.eventsGrid.addEventListener('click', (e) => {
    const card = e.target.closest('.event-card');
    if (!card) return;
    const ev = state.filtered[Number(card.dataset.idx)];
    if (ev) openModal(ev);
  });

  els.modalClose.addEventListener('click', closeModal);
  els.modal.addEventListener('click', (e) => {
    if (e.target === els.modal) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !els.modal.hidden) closeModal();
  });
}

async function init() {
  bindEvents();
  try {
    const res = await fetch('./data/events.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    state.allEvents = data.events || [];
    els.statTotal.textContent = data.totalCount ?? state.allEvents.length;
    els.statFree.textContent = data.freeCount ?? 0;
    els.statWeekend.textContent = data.weekendCount ?? 0;
    els.statUpdated.textContent = data.updatedDateTaipei || '--';

    if (data.weekendRange) {
      els.weekendHint.textContent = `本週末區間：${data.weekendRange.start} ～ ${data.weekendRange.end}`;
    }

    populateCities(state.allEvents);
    applyFilters();
  } catch (err) {
    console.error(err);
    els.resultCount.textContent = '無法載入活動資料，請先執行 npm run fetch 產生最新資料。';
  }
}

init();
