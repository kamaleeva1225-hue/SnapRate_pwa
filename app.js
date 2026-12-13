(function () {
  'use strict';

  const CURRENCIES = [
    { code: 'RUB', symbol: '₽', country: '(Россия)', rate: 92.5 },
    { code: 'USD', symbol: '$', country: '(США)', rate: 1.0 },
    { code: 'EUR', symbol: '€', country: '(Евросоюз)', rate: 0.92 },
    { code: 'CNY', symbol: '¥', country: '(Китай)', rate: 7.24 },
    { code: 'TRY', symbol: '₺', country: '(Турция)', rate: 34.2 },
    { code: 'KZT', symbol: '₸', country: '(Казахстан)', rate: 485.0 },
    { code: 'BYN', symbol: 'Br', country: '(Беларусь)', rate: 3.28 },
    { code: 'AED', symbol: 'د.إ', country: '(ОАЭ)', rate: 3.67 },
    { code: 'THB', symbol: '฿', country: '(Таиланд)', rate: 33.8 },
    { code: 'GBP', symbol: '£', country: '(Великобритания)', rate: 0.79 },
    { code: 'JPY', symbol: '¥', country: '(Япония)', rate: 153.0 },
    { code: 'KRW', symbol: '₩', country: '(Южная Корея)', rate: 1380.0 },
    { code: 'GEL', symbol: '₾', country: '(Грузия)', rate: 2.72 },
    { code: 'AMD', symbol: '֏', country: '(Армения)', rate: 387.0 },
    { code: 'UZS', symbol: 'сўм', country: '(Узбекистан)', rate: 12750.0 },
    { code: 'AZN', symbol: '₼', country: '(Азербайджан)', rate: 1.7 },
    { code: 'KGS', symbol: 'с', country: '(Кыргызстан)', rate: 86.2 },
    { code: 'TJS', symbol: 'SM', country: '(Таджикистан)', rate: 10.65 },
    { code: 'UAH', symbol: '₴', country: '(Украина)', rate: 41.3 },
    { code: 'PLN', symbol: 'zł', country: '(Польша)', rate: 4.02 },
    { code: 'CHF', symbol: 'Fr', country: '(Швейцария)', rate: 0.88 },
    { code: 'CAD', symbol: 'C$', country: '(Канада)', rate: 1.39 },
    { code: 'AUD', symbol: 'A$', country: '(Австралия)', rate: 1.52 },
    { code: 'INR', symbol: '₹', country: '(Индия)', rate: 84.1 },
    { code: 'VND', symbol: '₫', country: '(Вьетнам)', rate: 25300.0 },
    { code: 'IDR', symbol: 'Rp', country: '(Индонезия)', rate: 15700.0 },
    { code: 'MYR', symbol: 'RM', country: '(Малайзия)', rate: 4.38 },
    { code: 'SGD', symbol: 'S$', country: '(Сингапур)', rate: 1.34 },
    { code: 'HKD', symbol: 'HK$', country: '(Гонконг)', rate: 7.77 },
    { code: 'EGP', symbol: 'E£', country: '(Египет)', rate: 48.7 },
    { code: 'SAR', symbol: '﷼', country: '(Саудовская Аравия)', rate: 3.75 },
    { code: 'ILS', symbol: '₪', country: '(Израиль)', rate: 3.72 },
    { code: 'RSD', symbol: 'дин', country: '(Сербия)', rate: 108.0 },
    { code: 'CZK', symbol: 'Kč', country: '(Чехия)', rate: 23.4 },
    { code: 'SEK', symbol: 'kr', country: '(Швеция)', rate: 10.65 },
    { code: 'NOK', symbol: 'kr', country: '(Норвегия)', rate: 10.95 },
    { code: 'BRL', symbol: 'R$', country: '(Бразилия)', rate: 5.75 },
    { code: 'MXN', symbol: 'Mex$', country: '(Мексика)', rate: 20.1 }
  ];

  const STORAGE_KEY = 'snaprate_appmint_v3';
  const DEFAULT_API = 'https://open.er-api.com/v6/latest/USD';
  // Состояние приложения
  const initialRates = {};
  CURRENCIES.forEach((c) => { initialRates[c.code] = c.rate; });

  const state = {
    fromCode: 'USD',
    toCode: 'RUB',
    rates: initialRates,
    lastUpdated: null,
    apiUrl: DEFAULT_API,
    manualRate: null,
    amount: '100',
    candidates: [],
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : false,
    syncingNet: false,
    camError: null,
    uploadedPhoto: null,
    pickingSide: null,
    searchQuery: ''
  };

  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      if (p.fromCode) state.fromCode = p.fromCode;
      if (p.toCode) state.toCode = p.toCode;
      if (p.rates) state.rates = { ...state.rates, ...p.rates };
      if (p.lastUpdated) state.lastUpdated = p.lastUpdated;
      if (p.apiUrl) state.apiUrl = p.apiUrl;
      if (p.manualRate) state.manualRate = p.manualRate;
    }
  } catch {}

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        fromCode: state.fromCode,
        toCode: state.toCode,
        rates: state.rates,
        lastUpdated: state.lastUpdated,
        apiUrl: state.apiUrl,
        manualRate: state.manualRate
      }));
    } catch {}
  }

  // DOM элементы
  const el = {
    netBadge: document.getElementById('netBadge'),
    netText: document.getElementById('netText'),
    video: document.getElementById('camVideo'),
    camFallback: document.getElementById('camFallback'),
    camErrorText: document.getElementById('camErrorText'),
    shutterFlash: document.getElementById('shutterFlash'),
    photoOverlay: document.getElementById('photoOverlay'),
    previewImg: document.getElementById('previewImg'),
    fileInput: document.getElementById('fileInput'),
    candidatesBar: document.getElementById('candidatesBar'),
    candidatesChips: document.getElementById('candidatesChips'),
    fromMain: document.getElementById('fromMain'),
    fromCountry: document.getElementById('fromCountry'),
    toMain: document.getElementById('toMain'),
    toCountry: document.getElementById('toCountry'),
    amountInput: document.getElementById('amountInput'),
    resultBox: document.getElementById('resultBox'),
    resultValue: document.getElementById('resultValue'),
    rateLeft: document.getElementById('rateLeft'),
    rateRight: document.getElementById('rateRight'),
    canvas: document.getElementById('ocrCanvas'),
    toast: document.getElementById('toast'),
    pickerModal: document.getElementById('pickerModal'),
    searchInput: document.getElementById('searchInput'),
    currencyList: document.getElementById('currencyList'),
    apiModal: document.getElementById('apiModal'),
    draftApiUrl: document.getElementById('draftApiUrl'),
    draftManualRate: document.getElementById('draftManualRate')
  };

  let toastTimer = null;
  function notify(msg) {
    el.toast.textContent = msg;
    el.toast.style.display = 'block';
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.toast.style.display = 'none'; }, 2200);
  }

  function renderUI() {
    el.netBadge.classList.toggle('online', state.isOnline);
    el.netText.textContent = state.syncingNet
      ? 'Проверка...'
      : state.isOnline
      ? 'Онлайн • Авто'
      : 'Офлайн • Кэш';

    if (state.camError) {
      el.camFallback.style.display = 'flex';
      el.camErrorText.textContent = state.camError;
    } else {
      el.camFallback.style.display = 'none';
    }

    if (state.uploadedPhoto) {
      el.photoOverlay.style.display = 'flex';
      if (el.previewImg.src !== state.uploadedPhoto) {
        el.previewImg.src = state.uploadedPhoto;
      }
    } else {
      el.photoOverlay.style.display = 'none';
    }

    if (state.candidates.length > 0) {
      el.candidatesBar.style.display = 'flex';
      el.candidatesChips.innerHTML = '';
      state.candidates.forEach((cand) => {
        const btn = document.createElement('button');
        btn.className = 'cand-chip' + (Number(state.amount) === cand ? ' active' : '');
        btn.textContent = String(cand);
        btn.onclick = () => {
          state.amount = String(cand);
          el.amountInput.value = state.amount;
          renderUI();
        };
        el.candidatesChips.appendChild(btn);
      });
    } else {
      el.candidatesBar.style.display = 'none';
    }

    const fromObj = CURRENCIES.find((c) => c.code === state.fromCode) || CURRENCIES[1];
    const toObj = CURRENCIES.find((c) => c.code === state.toCode) || CURRENCIES[0];

    el.fromMain.textContent = `${fromObj.symbol} ${fromObj.code}`;
    el.fromCountry.textContent = fromObj.country;
    el.toMain.textContent = `${toObj.symbol} ${toObj.code}`;
    el.toCountry.textContent = toObj.country;

    const activeRate = state.manualRate && state.manualRate > 0
      ? state.manualRate
      : (state.rates[state.toCode] || 1) / (state.rates[state.fromCode] || 1);

    const parsedAmount = parseFloat(String(state.amount).replace(',', '.'));
    const numericAmount = Number.isFinite(parsedAmount) ? parsedAmount : 0;
    const convertedValue = numericAmount * activeRate;

    const formattedResult = convertedValue >= 1000
      ? convertedValue.toLocaleString('ru-RU', { maximumFractionDigits: 2 })
      : convertedValue.toLocaleString('ru-RU', { maximumFractionDigits: 4 });

    const fullResult = `${formattedResult} ${toObj.symbol}`;
    el.resultValue.textContent = fullResult;
    el.resultValue.style.fontSize = formattedResult.length > 10 ? '15px' : formattedResult.length > 7 ? '17px' : '20px';

    el.rateLeft.textContent = `1 ${fromObj.code} = ${activeRate >= 10 ? activeRate.toFixed(2) : activeRate.toFixed(4)} ${toObj.code}`;
    el.rateRight.textContent = state.manualRate
      ? 'Ручной курс'
      : state.lastUpdated
      ? `Обновлено: ${state.lastUpdated}`
      : 'Офлайн-курс';
  }

  function renderCurrencyList() {
    const q = state.searchQuery.trim().toLowerCase();
    const list = CURRENCIES.filter((c) =>
      c.code.toLowerCase().includes(q) ||
      c.country.toLowerCase().includes(q) ||
      c.symbol.toLowerCase().includes(q)
    );
    el.currencyList.innerHTML = '';
    list.forEach((c) => {
      const selected = (state.pickingSide === 'from' ? state.fromCode : state.toCode) === c.code;
      const item = document.createElement('div');
      item.className = 'currency-item' + (selected ? ' selected' : '');
      item.innerHTML = `
        <div>
          <strong>${c.symbol} ${c.code}</strong>
          <span style="color: var(--muted); font-size: 13px; margin-left: 6px;">${c.country}</span>
        </div>
        <span style="color: var(--accent); font-weight: 700;">${selected ? '✓' : ''}</span>
      `;
      item.onclick = () => {
        if (state.pickingSide === 'from') state.fromCode = c.code;
        else state.toCode = c.code;
        state.manualRate = null;
        state.pickingSide = null;
        el.pickerModal.style.display = 'none';
        saveState();
        renderUI();
      };
      el.currencyList.appendChild(item);
    });
  }

  // Камера
  let currentStream = null;
  let startingCam = false;

  async function refreshCamera(forceRestart = false) {
    if (startingCam) return;
    const existingTracks = currentStream ? currentStream.getVideoTracks() : [];
    const hasLiveTrack = existingTracks.some((t) => t.readyState === 'live' && t.enabled);

    if (!forceRestart && hasLiveTrack && el.video) {
      if (el.video.srcObject !== currentStream) el.video.srcObject = currentStream;
      await el.video.play().catch(() => {});
      state.camError = null;
      renderUI();
      return;
    }

    startingCam = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Камера не поддерживается в этом браузере');
      }
      if (forceRestart && currentStream) {
        currentStream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
        currentStream = null;
        el.video.srcObject = null;
        await new Promise((r) => setTimeout(r, 120));
      }

      const constraintsList = [
        { video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
        { video: { facingMode: 'environment' }, audio: false },
        { video: true, audio: false }
      ];

      let stream = null;
      let lastErr = null;
      for (const c of constraintsList) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(c);
          if (stream) break;
        } catch (err) {
          lastErr = err;
        }
      }

      if (!stream) throw lastErr || new Error('Нет доступа к камере');
      currentStream = stream;
      el.video.srcObject = stream;
      await el.video.play().catch(() => {});
      state.camError = null;
    } catch (err) {
      state.camError = 'Камера недоступна (' + (err && err.message ? err.message : 'проверьте разрешения') + ')';
    } finally {
      startingCam = false;
      renderUI();
    }
  }

  // Синхронизация курсов
  async function syncRates(targetApiUrl = state.apiUrl, showFeedback = false) {
    state.syncingNet = true;
    renderUI();
    try {
      const onlineNow = typeof navigator !== 'undefined' ? navigator.onLine : false;
      if (!onlineNow) {
        state.isOnline = false;
        if (showFeedback) notify('Нет интернета — используется кэш');
        return;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(targetApiUrl || DEFAULT_API, { signal: controller.signal });
      clearTimeout(timer);

      if (!res.ok) {
        state.isOnline = false;
        if (showFeedback) notify('Сервер курсов недоступен — кэш');
        return;
      }

      const data = await res.json();
      const incoming = data.rates || data.conversion_rates;
      if (incoming && typeof incoming === 'object') {
        Object.keys(state.rates).forEach((code) => {
          if (typeof incoming[code] === 'number' && incoming[code] > 0) {
            state.rates[code] = incoming[code];
          }
        });
        const now = new Date();
        state.lastUpdated = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        state.isOnline = true;
        saveState();
        if (showFeedback) notify('Подключение и курсы обновлены');
      }
    } catch {
      state.isOnline = false;
      if (showFeedback) notify('Офлайн — используются сохранённые курсы');
    } finally {
      state.syncingNet = false;
      renderUI();
    }
  }

  // Обработчики событий
  const guideModal = document.getElementById('guideModal');
  document.getElementById('openGuideBtn').onclick = () => { guideModal.style.display = 'flex'; };
  document.getElementById('closeGuideBtn').onclick = () => { guideModal.style.display = 'none'; };
  document.getElementById('okGuideBtn').onclick = () => { guideModal.style.display = 'none'; };
  guideModal.onclick = (e) => { if (e.target === guideModal) guideModal.style.display = 'none'; };

  document.getElementById('openApiBtn').onclick = () => {
    el.draftApiUrl.value = state.apiUrl;
    el.draftManualRate.value = state.manualRate ? String(state.manualRate) : '';
    el.apiModal.style.display = 'flex';
  };
  document.getElementById('closeApiBtn').onclick = () => { el.apiModal.style.display = 'none'; };
  el.apiModal.onclick = (e) => { if (e.target === el.apiModal) el.apiModal.style.display = 'none'; };

  document.getElementById('saveApiBtn').onclick = () => {
    const nextUrl = el.draftApiUrl.value.trim() || DEFAULT_API;
    state.apiUrl = nextUrl;
    const parsedMan = parseFloat(el.draftManualRate.value.replace(',', '.'));
    state.manualRate = Number.isFinite(parsedMan) && parsedMan > 0 ? parsedMan : null;
    saveState();
    el.apiModal.style.display = 'none';
    if (!state.manualRate) syncRates(nextUrl, true);
    renderUI();
    notify('Настройки сохранены');
  };

  document.getElementById('syncNetBtn').onclick = () => syncRates(state.apiUrl, true);
  document.getElementById('galleryBtn').onclick = () => el.fileInput.click();

  el.fileInput.onchange = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      state.uploadedPhoto = String(reader.result);
      renderUI();
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  el.previewImg.onload = () => {
    if (!state.uploadedPhoto) return;
    const res = snapRateOcr.recognizeSource(el.canvas, el.previewImg);
    state.candidates = res.candidates;
    if (res.primary !== null) {
      state.amount = String(res.primary);
      el.amountInput.value = state.amount;
      notify('Распознано с фото: ' + res.primary);
    } else {
      notify('Цена не найдена. Введите сумму вручную');
    }
    renderUI();
  };

  document.getElementById('closePhotoBtn').onclick = () => {
    state.uploadedPhoto = null;
    renderUI();
    requestAnimationFrame(() => {
      const live = currentStream && currentStream.getVideoTracks().some((t) => t.readyState === 'live');
      refreshCamera(!live);
    });
  };

  document.getElementById('camRefreshBtn').onclick = () => {
    refreshCamera(true);
    notify('Камера обновляется...');
  };
  document.getElementById('retryCamBtn').onclick = () => refreshCamera(true);

  document.getElementById('fromCurrBtn').onclick = () => {
    state.pickingSide = 'from';
    state.searchQuery = '';
    el.searchInput.value = '';
    renderCurrencyList();
    el.pickerModal.style.display = 'flex';
  };
  document.getElementById('toCurrBtn').onclick = () => {
    state.pickingSide = 'to';
    state.searchQuery = '';
    el.searchInput.value = '';
    renderCurrencyList();
    el.pickerModal.style.display = 'flex';
  };
  document.getElementById('closePickerBtn').onclick = () => { el.pickerModal.style.display = 'none'; };
  el.pickerModal.onclick = (e) => { if (e.target === el.pickerModal) el.pickerModal.style.display = 'none'; };

  el.searchInput.oninput = (e) => {
    state.searchQuery = e.target.value;
    renderCurrencyList();
  };

  document.getElementById('swapBtn').onclick = () => {
    const tmp = state.fromCode;
    state.fromCode = state.toCode;
    state.toCode = tmp;
    if (state.manualRate && state.manualRate > 0) {
      state.manualRate = +(1 / state.manualRate).toFixed(6);
    }
    saveState();
    renderUI();
  };

  el.amountInput.oninput = (e) => {
    state.amount = e.target.value;
    renderUI();
  };

  el.resultBox.onclick = () => {
    const txt = el.resultValue.textContent;
    if (navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
    notify('Скопировано: ' + txt);
  };

  document.getElementById('translateBtn').onclick = () => {
    el.shutterFlash.classList.add('active');
    setTimeout(() => el.shutterFlash.classList.remove('active'), 160);

    let res = { primary: null, candidates: [] };
    const hasPhoto = state.uploadedPhoto && el.previewImg.complete && el.previewImg.naturalWidth;
    const hasCameraFrame = !state.uploadedPhoto && el.video.readyState >= 2;
    if (hasPhoto) {
      res = snapRateOcr.recognizeSource(el.canvas, el.previewImg);
    } else if (hasCameraFrame) {
      res = snapRateOcr.recognizeSource(el.canvas, el.video, document.querySelector('.reticle'));
    }

    state.candidates = res.candidates;
    if (res.primary !== null) {
      state.amount = String(res.primary);
      el.amountInput.value = state.amount;
      notify('Считана цена: ' + res.primary);
    } else {
      notify(hasPhoto || hasCameraFrame ? 'Цена не найдена. Проверьте сумму' : 'Пересчитано по текущему курсу');
    }
    renderUI();
  };

  window.addEventListener('online', () => {
    state.isOnline = true;
    syncRates(state.apiUrl, false);
    notify('Сеть появилась — курсы обновлены');
  });
  window.addEventListener('offline', () => {
    state.isOnline = false;
    renderUI();
    notify('Офлайн-режим (работает из кэша)');
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshCamera(false);
  });

  // Старт
  renderUI();
  refreshCamera(false);
  if (navigator.onLine) syncRates(state.apiUrl, false);
})();
