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
  const GW = 16;
  const GH = 24;
  let CACHED_TEMPLATES = null;

  function buildDigitTemplates() {
    if (CACHED_TEMPLATES) return CACHED_TEMPLATES;
    const templates = {};
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 64;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    const fonts = [
      'bold 46px Arial, Helvetica, sans-serif',
      '46px Arial, Helvetica, sans-serif',
      'bold 46px "Roboto", "Segoe UI", sans-serif',
      'bold 44px "Courier New", monospace',
      '900 46px Impact, "Arial Black", sans-serif'
    ];

    for (let d = 0; d <= 9; d++) {
      const ch = String(d);
      templates[ch] = [];
      if (!ctx) continue;

      for (const font of fonts) {
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = '#fff';
        ctx.font = font;
        ctx.textBaseline = 'top';
        ctx.fillText(ch, 8, 6);

        const img = ctx.getImageData(0, 0, c.width, c.height).data;
        let minX = c.width, maxX = 0, minY = c.height, maxY = 0;
        for (let y = 0; y < c.height; y++) {
          for (let x = 0; x < c.width; x++) {
            if (img[(y * c.width + x) * 4] > 90) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX <= minX || maxY <= minY) continue;

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const vec = new Float32Array(GW * GH);
        let mean = 0;
        for (let gy = 0; gy < GH; gy++) {
          const sy = Math.min(maxY, minY + Math.floor(((gy + 0.5) / GH) * bh));
          for (let gx = 0; gx < GW; gx++) {
            const sx = Math.min(maxX, minX + Math.floor(((gx + 0.5) / GW) * bw));
            const val = img[(sy * c.width + sx) * 4] / 255;
            vec[gy * GW + gx] = val;
            mean += val;
          }
        }
        mean /= GW * GH;
        let norm = 0;
        for (let i = 0; i < vec.length; i++) {
          vec[i] -= mean;
          norm += vec[i] * vec[i];
        }
        norm = Math.sqrt(norm) || 1;
        for (let i = 0; i < vec.length; i++) vec[i] /= norm;
        templates[ch].push(vec);
      }
    }
    CACHED_TEMPLATES = templates;
    return templates;
  }

  function extractCandidatesFromPolar(bin, targetW, targetH, templates) {
    const total = targetW * targetH;
    const visited = new Uint8Array(total);
    const stack = new Int32Array(total);
    const allBlobs = [];

    for (let y = 1; y < targetH - 1; y++) {
      for (let x = 1; x < targetW - 1; x++) {
        const idx = y * targetW + x;
        if (!bin[idx] || visited[idx]) continue;

        let top = 0;
        stack[top++] = idx;
        visited[idx] = 1;
        let minX = x, maxX = x, minY = y, maxY = y, area = 0;

        while (top > 0) {
          const cur = stack[--top];
          const cx = cur % targetW;
          const cy = (cur / targetW) | 0;
          area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          for (let dy = -1; dy <= 1; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= targetH) continue;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = cx + dx;
              if (nx < 0 || nx >= targetW) continue;
              const nb = ny * targetW + nx;
              if (bin[nb] && !visited[nb]) {
                visited[nb] = 1;
                stack[top++] = nb;
              }
            }
          }
        }

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (area >= 4 && bw <= targetW * 0.5 && bh <= targetH * 0.9) {
          allBlobs.push({ minX, maxX, minY, maxY, bw, bh, area });
        }
      }
    }

    const digitBoxes = allBlobs.filter(
      (b) => b.bh >= targetH * 0.16 && b.bh <= targetH * 0.86 && b.bw >= 3 && b.bw <= b.bh * 1.15 && b.area >= 20
    );
    if (!digitBoxes.length) return [];

    const centerX = targetW / 2;
    const centerY = targetH / 2;
    digitBoxes.sort((a, b) => {
      const scoreA = a.bh - Math.abs((a.minY + a.maxY) / 2 - centerY) * 0.35 - Math.abs((a.minX + a.maxX) / 2 - centerX) * 0.08;
      const scoreB = b.bh - Math.abs((b.minY + b.maxY) / 2 - centerY) * 0.35 - Math.abs((b.minX + b.maxX) / 2 - centerX) * 0.08;
      return scoreB - scoreA;
    });

    const anchor = digitBoxes[0];
    const refH = anchor.bh;
    const refMidY = (anchor.minY + anchor.maxY) / 2;
    const baseLineY = anchor.maxY;

    const lineDigits = digitBoxes
      .filter((b) => Math.abs((b.minY + b.maxY) / 2 - refMidY) < refH * 0.42 && b.bh >= refH * 0.58)
      .sort((a, b) => a.minX - b.minX);

    if (!lineDigits.length || lineDigits.length > 9) return [];

    const dotBoxes = allBlobs.filter(
      (b) =>
        b.bh >= 2 &&
        b.bh <= refH * 0.32 &&
        b.bw <= refH * 0.28 &&
        Math.abs(b.maxY - baseLineY) <= refH * 0.25 &&
        b.minX > lineDigits[0].minX &&
        b.maxX < lineDigits[lineDigits.length - 1].maxX
    );

    const tokens = [
      ...lineDigits.map((box) => ({ type: 'digit', box })),
      ...dotBoxes.map((box) => ({ type: 'dot', x: (box.minX + box.maxX) / 2 }))
    ].sort((a, b) => (a.type === 'digit' ? a.box.minX : a.x) - (b.type === 'digit' ? b.box.minX : b.x));

    let primaryStr = '';
    let altStr = '';
    let hasDot = false;
    let prevRightX = null;

    for (const tok of tokens) {
      if (tok.type === 'dot') {
        if (!hasDot && primaryStr.length > 0) {
          primaryStr += '.';
          altStr += '.';
          hasDot = true;
        }
        continue;
      }

      const b = tok.box;
      if (prevRightX !== null) {
        const gap = b.minX - prevRightX;
        if (gap > refH * 0.75 && primaryStr.length >= 1) break;
      }
      prevRightX = b.maxX;

      if (b.bw / b.bh < 0.33) {
        primaryStr += '1';
        altStr += '1';
        continue;
      }

      const vec = new Float32Array(GW * GH);
      let mean = 0;
      for (let gy = 0; gy < GH; gy++) {
        const sy = Math.min(b.maxY, b.minY + Math.floor(((gy + 0.5) / GH) * b.bh));
        for (let gx = 0; gx < GW; gx++) {
          const sx = Math.min(b.maxX, b.minX + Math.floor(((gx + 0.5) / GW) * b.bw));
          const val = bin[sy * targetW + sx];
          vec[gy * GW + gx] = val;
          mean += val;
        }
      }
      mean /= GW * GH;
      let norm = 0;
      for (let i = 0; i < vec.length; i++) {
        vec[i] -= mean;
        norm += vec[i] * vec[i];
      }
      norm = Math.sqrt(norm) || 1;
      for (let i = 0; i < vec.length; i++) vec[i] /= norm;

      let bestDigit = '';
      let bestScore = -2;
      let secondDigit = '';
      let secondScore = -2;

      for (const [d, tplList] of Object.entries(templates)) {
        let maxForDigit = -2;
        for (const tpl of tplList) {
          let dot = 0;
          for (let i = 0; i < vec.length; i++) dot += vec[i] * tpl[i];
          if (dot > maxForDigit) maxForDigit = dot;
        }
        if (maxForDigit > bestScore) {
          secondScore = bestScore;
          secondDigit = bestDigit;
          bestScore = maxForDigit;
          bestDigit = d;
        } else if (maxForDigit > secondScore) {
          secondScore = maxForDigit;
          secondDigit = d;
        }
      }

      if (bestScore >= 0.25) {
        primaryStr += bestDigit;
        altStr += secondScore >= 0.25 && bestScore - secondScore < 0.08 ? secondDigit : bestDigit;
      }
    }

    const out = [];
    const addNum = (s) => {
      const clean = s.replace(/\.$/, '');
      const v = parseFloat(clean);
      if (Number.isFinite(v) && v > 0 && !out.includes(v)) out.push(v);
    };

    addNum(primaryStr);
    addNum(altStr);

    if (!hasDot && primaryStr.length >= 3 && primaryStr.length <= 6) {
      addNum(primaryStr.slice(0, -2) + '.' + primaryStr.slice(-2));
    }
    return out;
  }

  function smartRecognizePrice(canvas, source, cropCenter) {
    const sw = source.videoWidth || source.naturalWidth || source.width;
    const sh = source.videoHeight || source.naturalHeight || source.height;
    if (!sw || !sh) return { primary: null, candidates: [] };

    const sx = cropCenter ? Math.floor(sw * 0.14) : 0;
    const sy = cropCenter ? Math.floor(sh * 0.32) : Math.floor(sh * 0.12);
    const cw = cropCenter ? Math.floor(sw * 0.72) : sw;
    const ch = cropCenter ? Math.floor(sh * 0.36) : Math.floor(sh * 0.76);

    const targetW = Math.min(480, cw);
    const scale = targetW / cw;
    const targetH = Math.max(48, Math.round(ch * scale));

    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { primary: null, candidates: [] };

    ctx.drawImage(source, sx, sy, cw, ch, 0, 0, targetW, targetH);
    const data = ctx.getImageData(0, 0, targetW, targetH).data;
    const total = targetW * targetH;
    const rawGray = new Uint8Array(total);

    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      rawGray[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
    }

    const gray = new Uint8Array(total);
    const hist = new Uint32Array(256);
    for (let y = 0; y < targetH; y++) {
      for (let x = 0; x < targetW; x++) {
        const idx = y * targetW + x;
        if (x === 0 || y === 0 || x === targetW - 1 || y === targetH - 1) {
          gray[idx] = rawGray[idx];
        } else {
          const sum3 =
            rawGray[idx - targetW - 1] +
            rawGray[idx - targetW] * 2 +
            rawGray[idx - targetW + 1] +
            rawGray[idx - 1] * 2 +
            rawGray[idx] * 4 +
            rawGray[idx + 1] * 2 +
            rawGray[idx + targetW - 1] +
            rawGray[idx + targetW] * 2 +
            rawGray[idx + targetW + 1];
          gray[idx] = sum3 >> 4;
        }
        hist[gray[idx]]++;
      }
    }

    let sum = 0;
    for (let t = 0; t < 256; t++) sum += t * hist[t];
    let sumB = 0, wB = 0, maxVar = 0, threshold = 128;
    for (let t = 0; t < 256; t++) {
      wB += hist[t];
      if (wB === 0) continue;
      const wF = total - wB;
      if (wF === 0) break;
      sumB += t * hist[t];
      const mB = sumB / wB;
      const mF = (sum - sumB) / wF;
      const varBetween = wB * wF * (mB - mF) * (mB - mF);
      if (varBetween > maxVar) {
        maxVar = varBetween;
        threshold = t;
      }
    }

    const templates = buildDigitTemplates();
    const darkBin = new Uint8Array(total);
    const lightBin = new Uint8Array(total);
    let darkCount = 0;

    for (let i = 0; i < total; i++) {
      const isDark = gray[i] < threshold;
      if (isDark) darkCount++;
      darkBin[i] = isDark ? 1 : 0;
      lightBin[i] = isDark ? 0 : 1;
    }

    const firstBin = darkCount < total * 0.55 ? darkBin : lightBin;
    const secondBin = darkCount < total * 0.55 ? lightBin : darkBin;

    const c1 = extractCandidatesFromPolar(firstBin, targetW, targetH, templates);
    const c2 = c1.length === 0 ? extractCandidatesFromPolar(secondBin, targetW, targetH, templates) : [];

    const merged = [];
    for (const v of [...c1, ...c2]) {
      if (!merged.includes(v)) merged.push(v);
    }

    return {
      primary: merged.length > 0 ? merged[0] : null,
      candidates: merged.slice(0, 4)
    };
  }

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
    const res = smartRecognizePrice(el.canvas, el.previewImg, false);
    state.candidates = res.candidates;
    if (res.primary !== null) {
      state.amount = String(res.primary);
      el.amountInput.value = state.amount;
      notify('Распознано с фото: ' + res.primary);
    } else {
      notify('Фото загружено — введите или уточните сумму');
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
    if (state.uploadedPhoto && el.previewImg) {
      res = smartRecognizePrice(el.canvas, el.previewImg, false);
    } else if (el.video && el.video.readyState >= 2) {
      res = smartRecognizePrice(el.canvas, el.video, true);
    }

    state.candidates = res.candidates;
    if (res.primary !== null) {
      state.amount = String(res.primary);
      el.amountInput.value = state.amount;
      notify('Считана цена: ' + res.primary);
    } else {
      notify('Пересчитано по текущему курсу');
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
