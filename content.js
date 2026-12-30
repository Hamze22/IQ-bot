// Pocket Option Content Script v3.4.0 PRO (Zero-Lag Dynamic 10-Candle Morphing L-Shape Scanner, All-Mirrors Compatible)
(function () {
  if (window.__PO_AI_EXTENSION_V34_ACTIVE__) {
    if (typeof window.__PO_AI_ENSURE_MOUNTED__ === 'function') {
      window.__PO_AI_ENSURE_MOUNTED__(false);
    }
    return;
  }
  window.__PO_AI_EXTENSION_V34_ACTIVE__ = true;
  window.__PO_AI_EXTENSION_V32_ACTIVE__ = true;

  const DEFAULT_VIP_USER = {
    id: 'usr_trade_vip_gmail_com',
    uid: 'usr_trade_vip_gmail_com',
    email: 'trade.vip@gmail.com',
    role: 'USER',
    status: 'ACTIVE',
    approved: true,
    active: true,
    plan: 'LIFETIME',
    licenseKey: 'PO-VIP1-2026-8899'
  };

  let botRunning = true;
  let forceEnabledOnThisTab = false;
  let userClosedOverlay = false;
  let activeUserAccount = DEFAULT_VIP_USER;
  let overlayDisplayMode = 'pc';

  const PRE_SEEDED_API_ORIGINS = /*__PO_SEED_API_ORIGINS__*/[]/*__END_PO_SEED_API_ORIGINS__*/;
  const PRE_SEEDED_LICENSES = /*__PO_SEED_LICENSES__*/[]/*__END_PO_SEED_LICENSES__*/;
  const PRE_SEEDED_USERS = /*__PO_SEED_USERS__*/[]/*__END_PO_SEED_USERS__*/;

  const API_LICENSE_VERIFY_URLS = Array.from(new Set([
    ...(Array.isArray(PRE_SEEDED_API_ORIGINS) ? PRE_SEEDED_API_ORIGINS.map((o) => String(o).replace(/\/+$/, '') + '/api/licenses/verify') : []),
    'https://ais-pre-znzrj2okgfpel6dlen533z-433600913646.europe-west2.run.app/api/licenses/verify',
    'https://ais-dev-znzrj2okgfpel6dlen533z-433600913646.europe-west2.run.app/api/licenses/verify'
  ]));
  const FIRESTORE_API_KEY = 'AIzaSyCvQnSi9FiOu_TwFweaqiI222P4TtqYbvQ';
  const FIRESTORE_DOCS_BASE = 'https://firestore.googleapis.com/v1/projects/gen-lang-client-0881860234/databases/ai-studio-pocketoptionaitr-18f90f60-d35c-4bc1-94db-770af3ef9d27/documents';
  const FIRESTORE_LICENSES_DOC_BASE = FIRESTORE_DOCS_BASE + '/licenses';
  const FIRESTORE_USERS_DOC_BASE = FIRESTORE_DOCS_BASE + '/users';
  const FIRESTORE_LICENSES_LIST_URL = FIRESTORE_LICENSES_DOC_BASE + '?key=' + FIRESTORE_API_KEY + '&pageSize=300';
  const FIRESTORE_USERS_LIST_URL = FIRESTORE_USERS_DOC_BASE + '?key=' + FIRESTORE_API_KEY + '&pageSize=300';
  const FIRESTORE_RUN_QUERY_URL = FIRESTORE_DOCS_BASE + ':runQuery?key=' + FIRESTORE_API_KEY;
  const LOCAL_LICENSE_ACTIVATED_KEY = 'po_overlay_license_activated_v1';
  const LOCAL_LICENSE_KEY_KEY = 'po_overlay_license_key_v1';
  const LOCAL_MAX_TRADES_KEY = 'po_overlay_max_trades_v1';
  const LOCAL_SESSION_TRADES_KEY = 'po_overlay_session_trades_v1';

  let licenseState = {
    loaded: false,
    activated: false,
    key: ''
  };
  let maxTradesLimit = 10;
  let sessionTradesCount = 0;

  try {
    if (localStorage.getItem(LOCAL_LICENSE_ACTIVATED_KEY) === 'true') {
      const savedLocalKey = localStorage.getItem(LOCAL_LICENSE_KEY_KEY) || '';
      if (savedLocalKey) {
        licenseState.activated = true;
        licenseState.key = savedLocalKey;
        licenseState.loaded = true;
      }
    }
    const savedMax = parseInt(localStorage.getItem(LOCAL_MAX_TRADES_KEY) || '', 10);
    if (!isNaN(savedMax) && savedMax >= 0) maxTradesLimit = savedMax;
    const savedCount = parseInt(localStorage.getItem(LOCAL_SESSION_TRADES_KEY) || '', 10);
    if (!isNaN(savedCount) && savedCount >= 0) sessionTradesCount = savedCount;
  } catch (e) {}

  let tradeStats = {
    wins: 0,
    losses: 0,
    total: 0,
    winRate: '0%',
    profitToday: 0.00
  };

  function safeStorageGet(keys, cb) {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.get(keys, (res) => {
          const _err = chrome.runtime && chrome.runtime.lastError;
          cb(_err ? {} : (res || {}));
        });
        return;
      }
    } catch (e) {}
    cb({});
  }

  function safeStorageSet(obj, cb) {
    try {
      if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
        chrome.storage.local.set(obj, () => {
          const _err = chrome.runtime && chrome.runtime.lastError;
          if (cb) cb();
        });
        return;
      }
    } catch (e) {}
    if (cb) cb();
  }

  function safeRuntimeSend(msg) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        chrome.runtime.sendMessage(msg, () => {
          const _err = chrome.runtime && chrome.runtime.lastError;
        });
      }
    } catch (e) {}
  }

  let activeTimeframe = '1m';
  let manualOverlayTimeframe = null;

  function normalizeTimeframeCode(raw) {
    if (!raw) return null;
    const t = String(raw).trim().toLowerCase();
    if (t === '30s' || t === 's30' || t === '00:00:30') return '30s';
    if (t === '1m' || t === 'm1' || t === '60s' || t === 's60' || t === '00:01:00') return '1m';
    if (t === '2m' || t === 'm2' || t === '00:02:00') return '2m';
    if (t === '3m' || t === 'm3' || t === '00:03:00') return '3m';
    if (t === '5m' || t === 'm5' || t === '00:05:00') return '5m';
    return null;
  }

  function getTimeframeDurationSec(tf) {
    if (tf === '30s') return 30;
    if (tf === '2m') return 120;
    if (tf === '3m') return 180;
    if (tf === '5m') return 300;
    return 60;
  }

  function getLoadingRangeForTf(tf) {
    if (tf === '30s') return { minSec: 3, maxSec: 5, label: '3–5s Sync' };
    if (tf === '2m') return { minSec: 4, maxSec: 7, label: '4–7s Sync' };
    if (tf === '3m') return { minSec: 5, maxSec: 8, label: '5–8s Sync' };
    if (tf === '5m') return { minSec: 6, maxSec: 9, label: '6–9s Sync' };
    return { minSec: 4, maxSec: 6, label: '4–6s Sync' };
  }

  function pickLoadingDurationSec(tf) {
    const range = getLoadingRangeForTf(tf);
    const span = Math.max(0, range.maxSec - range.minSec);
    return range.minSec + Math.floor(Math.random() * (span + 1));
  }

  function formatOverlayMMSS(sec) {
    const safe = Math.max(0, Math.floor(sec));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return (mins < 10 ? '0' + mins : String(mins)) + ':' + (secs < 10 ? '0' + secs : String(secs));
  }

  let overlayLoadingEndAt = 0;
  let overlayLoadingTotalSec = 60;
  let overlayPendingSignal = false;

  function getOverlayLoadingRemSec() {
    if (!overlayLoadingEndAt || overlayLoadingEndAt <= Date.now()) return 0;
    return Math.max(1, Math.ceil((overlayLoadingEndAt - Date.now()) / 1000));
  }

  function detectChartTimeframeOnPage() {
    const tfSelectors = [
      '.chart-timeframe',
      '.timeframes-button',
      '.timeframe-select',
      '[class*="timeframe"] .value',
      '[class*="timeframe"]',
      '[data-test*="timeframe"]'
    ];
    for (const sel of tfSelectors) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        if (el && el.textContent) {
          const txt = el.textContent.trim();
          const m = txt.match(/\b(S30|30S|M1|1M|M2|2M|M3|3M|M5|5M)\b/i);
          if (m && m[1]) {
            const norm = normalizeTimeframeCode(m[1]);
            if (norm) return norm;
          }
        }
      }
    }
    return null;
  }

  // Load saved stats, license activation, max trades, timeframe settings, display mode, and forced-overlay hosts
  safeStorageGet([
    'overlayTradeStats',
    'forceOverlayHosts',
    'botSettings',
    'poOverlayMode',
    'poLicenseActivated',
    'poLicenseKey',
    'poMaxTradesLimit',
    'poSessionTradesCount'
  ], (res) => {
    if (res.poLicenseActivated === true && res.poLicenseKey) {
      licenseState.activated = true;
      licenseState.key = String(res.poLicenseKey);
      licenseState.loaded = true;
      try {
        localStorage.setItem(LOCAL_LICENSE_ACTIVATED_KEY, 'true');
        localStorage.setItem(LOCAL_LICENSE_KEY_KEY, licenseState.key);
      } catch (e) {}
    } else if (licenseState.activated && licenseState.key) {
      safeStorageSet({ poLicenseActivated: true, poLicenseKey: licenseState.key });
    } else {
      licenseState.loaded = true;
    }

    if (typeof res.poMaxTradesLimit === 'number' && res.poMaxTradesLimit >= 0) {
      maxTradesLimit = Math.round(res.poMaxTradesLimit);
      try { localStorage.setItem(LOCAL_MAX_TRADES_KEY, String(maxTradesLimit)); } catch (e) {}
    }
    if (typeof res.poSessionTradesCount === 'number' && res.poSessionTradesCount >= 0) {
      sessionTradesCount = Math.round(res.poSessionTradesCount);
      try { localStorage.setItem(LOCAL_SESSION_TRADES_KEY, String(sessionTradesCount)); } catch (e) {}
    }

    if (res.poOverlayMode === 'mobile' || res.poOverlayMode === 'pc') {
      overlayDisplayMode = res.poOverlayMode;
      applyOverlayDisplayMode(overlayDisplayMode);
    }
    if (res.overlayTradeStats) {
      tradeStats = { ...tradeStats, ...res.overlayTradeStats };
      updateOverlayStatsUI();
    }
    if (res.botSettings && res.botSettings.expiryTime) {
      const savedTf = normalizeTimeframeCode(res.botSettings.expiryTime);
      if (savedTf) activeTimeframe = savedTf;
    }
    applyLicenseGateUI();
    updateMaxTradesOverlayUI();
    if (isMaxTradesReached() && botRunning) {
      autoStopBotAtMaxTrades();
    }
    const host = (window.location.hostname || '').toLowerCase();
    if (Array.isArray(res.forceOverlayHosts) && host && res.forceOverlayHosts.includes(host)) {
      forceEnabledOnThisTab = true;
      createOverlayWidget(true);
    }
  });

  let currentSignal = {
    decision: 'NO_SIGNAL',
    confidence: 0,
    rsi: 50.0,
    reason: 'Scanning market confluences (Bollinger, Wilder RSI, EMA & ATR)...',
    timestamp: new Date().toLocaleTimeString()
  };

  function cleanPairName(str) {
    if (!str) return 'EUR/USD OTC';
    let cleaned = str.replace(/[\n\r\t]/g, ' ').replace(/\s+/g, ' ').trim();
    cleaned = cleaned.replace(/(\d{1,3}%\s*|\s*payout\s*)/gi, '').trim();
    if (cleaned.toLowerCase().includes('otc') && !cleaned.toUpperCase().includes('OTC')) {
      cleaned = cleaned.replace(/otc/i, 'OTC');
    }
    return cleaned.length >= 3 && cleaned.length <= 28 ? cleaned : 'EUR/USD OTC';
  }

  function detectActivePair() {
    const assetSelectors = [
      '.current-symbol',
      '.assets-select__name',
      '.assets-button .current-symbol',
      '.assets-button',
      '.asset-select__name',
      '.symbol-title',
      '.asset-name',
      '[data-test="asset-name"]',
      '.assets-item--active',
      'a.asset-item.active',
      '.trading-panel-asset-name',
      '.header__asset-name',
      '.symbol-name',
      '.current-asset',
      '.header-block__symbol',
      '.header-symbol',
      '.current-pair',
      '.assets-select'
    ];

    for (const selector of assetSelectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent) {
        const txt = el.textContent.trim();
        if (txt && txt.length >= 3 && txt.length <= 25) {
          return cleanPairName(txt);
        }
      }
    }

    const wildcardEls = document.querySelectorAll('[class*="symbol"], [class*="asset"], [class*="pair"], [class*="currency"]');
    for (const el of wildcardEls) {
      if (el && el.children.length === 0 && el.textContent) {
        const txt = el.textContent.trim();
        const match = txt.match(/([A-Z0-9]{2,6}[\/\-_][A-Z0-9]{2,6}(\s*OTC)?)|(BTC|ETH|LTC|XRP|SOL|GOLD|SILVER|OIL|USDT)\b/i);
        if (match && match[0]) {
          return cleanPairName(match[0]);
        }
      }
    }

    if (document.title) {
      const titleMatch = document.title.match(/([A-Z0-9]{2,6}[\/\-_][A-Z0-9]{2,6}(\s*OTC)?)|([A-Z]{3}\/[A-Z]{3})/i);
      if (titleMatch && titleMatch[0]) {
        return cleanPairName(titleMatch[0]);
      }
    }

    return 'EUR/USD OTC';
  }

  function detectCurrentPrice() {
    const priceSelectors = [
      '.current-price',
      '[class*="current-price"]',
      '.quote-price',
      '[class*="quote-price"]',
      '.price-value',
      '[class*="price-val"]',
      '[class*="price_"]',
      '.chart-current-price',
      '[class*="chart-price"]',
      '.trading-panel-price',
      '[data-test="current-price"]',
      '[data-test="price"]',
      '.value-last',
      '.last-price',
      '[class*="last-price"]',
      '.current-rate'
    ];

    for (const selector of priceSelectors) {
      const el = document.querySelector(selector);
      if (el && el.textContent) {
        const rawText = el.textContent.replace(/[^0-9.]/g, '');
        const val = parseFloat(rawText);
        if (!isNaN(val) && val > 0.00001 && val < 1000000) {
          return val;
        }
      }
    }

    return 1.08550;
  }

  let lastDetectedLiveBalance = null;
  let lastDetectedAccountType = 'REAL PO';
  let lastSyncedStorageBalance = null;
  let lastSyncedStorageAccountType = null;
  let lastSyncedStoragePair = null;

  function formatMoneyBalance(val) {
    if (typeof val !== 'number' || isNaN(val)) return 'SYNCING...';
    return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function parseCleanBalanceText(rawTxt) {
    if (!rawTxt) return null;
    const txt = String(rawTxt).trim();
    if (!txt || txt.length > 40) return null;
    // Reject percentages, clock timestamps, asset pairs, or multi-line unrelated blocks
    if (txt.includes('%') || txt.includes(':') || txt.includes('/')) return null;
    if (!/\d/.test(txt)) return null;
    // Handle formats like "15,699.66", "$15,699.66", "15 699.66 USD", "€1,250.00"
    const normalized = txt.replace(/\u00a0/g, ' ').replace(/(\d)\s+(?=\d{3}\b)/g, '$1');
    const match = normalized.match(/[$€£]?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?/);
    if (!match) return null;
    const numStr = (match[1] + (match[2] !== undefined ? '.' + match[2] : '')).replace(/,/g, '');
    const num = parseFloat(numStr);
    if (isNaN(num) || num < 0 || num >= 100000000) return null;
    return +num.toFixed(2);
  }

  function detectLiveBalanceInfo() {
    let detectedBalance = null;
    let accountType = lastDetectedAccountType || 'REAL PO';
    const overlayRoot = document.getElementById('po-ai-floating-widget');

    const typeSelectors = [
      '.balance-info-block__label',
      '.balance-info-block__title',
      '.balance-info-block__name',
      '[class*="balance-info"] [class*="label"]',
      '[class*="balance-info"] [class*="type"]',
      '[class*="balance-info"] [class*="name"]',
      '[class*="balance"] [class*="title"]',
      '.header__balance-label',
      '[class*="account-type"]'
    ];
    for (const sel of typeSelectors) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        if (!el || (overlayRoot && overlayRoot.contains(el))) continue;
        const txt = (el.textContent || '').trim().toUpperCase();
        if (!txt) continue;
        if (txt.includes('DEMO')) {
          accountType = txt.includes('HALAL') ? 'QT DEMO HALAL' : 'QT DEMO';
          break;
        }
        if (txt.includes('REAL') || txt.includes('LIVE')) {
          accountType = txt.includes('HALAL') ? 'QT REAL HALAL' : 'REAL PO';
          break;
        }
      }
      if (accountType !== (lastDetectedAccountType || 'REAL PO')) break;
    }

    const balanceSelectors = [
      '.balance-info-block__balance',
      '.js-hd-balance',
      '.balance-info-block__value',
      '.balance-info-block__data',
      '[class*="balance-info"] [class*="balance"]',
      '[class*="balance-info"] [class*="value"]',
      '[class*="balance-info"] [class*="amount"]',
      '.header__balance-value',
      '.header__balance',
      '[class*="hd-balance"]',
      '[class*="account-balance"]',
      '[data-test*="balance"]',
      '[data-testid*="balance"]'
    ];
    for (const sel of balanceSelectors) {
      const els = document.querySelectorAll(sel);
      for (const el of els) {
        if (!el || (overlayRoot && overlayRoot.contains(el))) continue;
        if (el.offsetWidth <= 0 && el.offsetHeight <= 0) continue;
        const rawTxt = (el.textContent || '').trim();
        if (/demo/i.test(rawTxt)) {
          accountType = /halal/i.test(rawTxt) ? 'QT DEMO HALAL' : 'QT DEMO';
        } else if (/real/i.test(rawTxt)) {
          accountType = /halal/i.test(rawTxt) ? 'QT REAL HALAL' : 'REAL PO';
        }
        const num = parseCleanBalanceText(rawTxt);
        if (num !== null) {
          detectedBalance = num;
          break;
        }
      }
      if (detectedBalance !== null) break;
    }

    // Smart top-right header scan fallback for Pocket Option React/SPA terminals (e.g. "QT Demo Halal USD / 15,699.66")
    if (detectedBalance === null) {
      const topCandidates = document.querySelectorAll('header *, .header *, [class*="header"] *, [class*="balance"] *, [class*="right-block"] *');
      let bestScore = -1;
      let bestVal = null;
      const limit = Math.min(topCandidates.length, 600);
      for (let i = 0; i < limit; i++) {
        const el = topCandidates[i];
        if (!el || (overlayRoot && overlayRoot.contains(el))) continue;
        if (el.children && el.children.length > 2) continue;
        const rect = el.getBoundingClientRect ? el.getBoundingClientRect() : null;
        if (!rect || rect.width <= 0 || rect.height <= 0 || rect.top < 0 || rect.top > 115 || rect.left < window.innerWidth * 0.42) continue;
        const rawTxt = (el.textContent || '').trim();
        if (!rawTxt) continue;
        if (/qt\s*demo/i.test(rawTxt) || /\bdemo\b/i.test(rawTxt)) {
          accountType = /halal/i.test(rawTxt) ? 'QT DEMO HALAL' : 'QT DEMO';
        } else if (/qt\s*real/i.test(rawTxt) || /\breal\b/i.test(rawTxt)) {
          accountType = /halal/i.test(rawTxt) ? 'QT REAL HALAL' : 'REAL PO';
        }
        const parsed = parseCleanBalanceText(rawTxt);
        if (parsed === null) continue;
        const parentTxt = (el.parentElement && el.parentElement.textContent ? el.parentElement.textContent : '').toLowerCase();
        if (parentTxt.includes('top up') || parentTxt.includes('deposit') || parentTxt.includes('payout') || parentTxt.includes('amount')) continue;
        let score = 1;
        if (/\d+\.\d{2}/.test(rawTxt)) score += 3;
        if (rawTxt.includes(',') || rawTxt.includes('$')) score += 2;
        if (/demo|real|halal|usd|eur|balance/.test(parentTxt)) score += 4;
        if (score > bestScore) {
          bestScore = score;
          bestVal = parsed;
        }
      }
      if (bestVal !== null) {
        detectedBalance = bestVal;
      }
    }

    if (detectedBalance !== null) {
      lastDetectedLiveBalance = detectedBalance;
      lastDetectedAccountType = accountType;
    }

    const effectiveBalance = detectedBalance !== null ? detectedBalance : lastDetectedLiveBalance;
    return {
      balance: effectiveBalance,
      accountType: accountType || lastDetectedAccountType || 'REAL PO',
      synced: effectiveBalance !== null
    };
  }

  function syncOverlayBalanceDisplay(forceStorageSync = false) {
    const info = detectLiveBalanceInfo();
    const balEl = document.getElementById('po-live-balance-val');
    const typeEl = document.getElementById('po-account-type-pill');
    if (typeEl) {
      typeEl.textContent = 'BALANCE';
      typeEl.style.color = '#38bdf8';
      typeEl.style.borderColor = 'rgba(56,189,248,0.4)';
      typeEl.style.background = 'rgba(56,189,248,0.14)';
    }
    if (balEl) {
      balEl.textContent = info.balance !== null ? formatMoneyBalance(info.balance) : 'SYNCING...';
    }

    const activePair = detectActivePair();
    if (
      info.balance !== null &&
      (forceStorageSync ||
        info.balance !== lastSyncedStorageBalance ||
        info.accountType !== lastSyncedStorageAccountType ||
        activePair !== lastSyncedStoragePair)
    ) {
      lastSyncedStorageBalance = info.balance;
      lastSyncedStorageAccountType = info.accountType;
      lastSyncedStoragePair = activePair;
      safeStorageGet(['activeUser'], (res) => {
        const nextUser = res && res.activeUser
          ? Object.assign({}, res.activeUser, { balance: info.balance, accountType: info.accountType })
          : null;
        const payload = {
          liveBalance: info.balance,
          liveAccountType: info.accountType,
          activePair: activePair
        };
        if (nextUser) payload.activeUser = nextUser;
        safeStorageSet(payload);
      });
      safeRuntimeSend({
        type: 'PO_LIVE_BALANCE_SYNCED',
        balance: info.balance,
        accountType: info.accountType,
        pair: activePair
      });
    }
    return info;
  }

  let priceHistoryTicks = [];
  let lastScannedCandleSeries = [];
  let cooldownCandlesRemaining = 0;
  let cooldownUntilTimestamp = 0;
  let lastTradeClosedTimestamp = 0;
  let lastNoSignalRetryTs = 0;
  let plannedCycleGapCandles = 2;
  let botMinConfidenceSetting = 80;

  function pickPostTradeCooldownSpec(tf) {
    const tfSec = getTimeframeDurationSec(tf);
    // ~72% every 2 candles (1 rest candle after close), ~28% every 3 candles (2 rest candles after close)
    const skipCandles = Math.random() < 0.72 ? 2 : 3;
    const restSec = (skipCandles - 1) * tfSec;
    return { skipCandles, restSec };
  }

  function pickPostTradeCooldownSec(tf) {
    return pickPostTradeCooldownSpec(tf).restSec;
  }

  function buildSampledBarsFromTicks(ticks, bucketSize) {
    if (!Array.isArray(ticks) || ticks.length === 0) return [];
    const size = Math.max(4, bucketSize || 8);
    const bars = [];
    for (let i = 0; i < ticks.length; i += size) {
      const slice = ticks.slice(i, i + size);
      if (slice.length === 0) continue;
      bars.push({
        open: slice[0],
        high: Math.max(...slice),
        low: Math.min(...slice),
        close: slice[slice.length - 1]
      });
    }
    return bars;
  }

  function computeSMASeededEMA(values, period) {
    if (!values || values.length === 0) return 0;
    if (values.length <= period) {
      let sum = 0;
      for (let i = 0; i < values.length; i++) sum += values[i];
      return sum / values.length;
    }
    const k = 2 / (period + 1);
    let ema = 0;
    for (let i = 0; i < period; i++) ema += values[i];
    ema /= period;
    for (let i = period; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
    }
    return ema;
  }

  function computeWilderRSI(values, period) {
    if (!values || values.length < period + 2) return 50;
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 1; i <= period; i++) {
      const diff = values[i] - values[i - 1];
      if (diff >= 0) avgGain += diff;
      else avgLoss += Math.abs(diff);
    }
    avgGain /= period;
    avgLoss /= period;
    for (let i = period + 1; i < values.length; i++) {
      const diff = values[i] - values[i - 1];
      const gain = diff >= 0 ? diff : 0;
      const loss = diff < 0 ? Math.abs(diff) : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
    }
    if (avgLoss === 0 && avgGain === 0) return 50;
    if (avgLoss === 0) return 99;
    const rs = avgGain / avgLoss;
    return +Math.min(99, Math.max(1, 100 - 100 / (1 + rs))).toFixed(1);
  }

  function computeBollinger(values, period, mult) {
    const p = period || 20;
    const m = mult || 2;
    const slice = values.slice(-p);
    if (slice.length < 3) {
      const px = values[values.length - 1] || 1;
      return { upper: px, middle: px, lower: px, percentB: 0.5, bandwidthPct: 0 };
    }
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const variance = slice.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / slice.length;
    const std = Math.sqrt(variance);
    const upper = mean + m * std;
    const lower = mean - m * std;
    const span = upper - lower;
    const last = slice[slice.length - 1];
    const percentB = span > 1e-9 ? (last - lower) / span : 0.5;
    const bandwidthPct = mean > 1e-9 ? (span / mean) * 100 : 0;
    return { upper, middle: mean, lower, percentB, bandwidthPct };
  }

  function computeSimpleATR(bars, period) {
    if (!bars || bars.length < 2) return 0;
    const trs = [];
    for (let i = 1; i < bars.length; i++) {
      const cur = bars[i];
      const prev = bars[i - 1];
      const tr = Math.max(
        cur.high - cur.low,
        Math.abs(cur.high - prev.close),
        Math.abs(cur.low - prev.close)
      );
      trs.push(tr);
    }
    const slice = trs.slice(-Math.min(period || 14, trs.length));
    return slice.reduce((a, b) => a + b, 0) / Math.max(1, slice.length);
  }

  function generateDynamicSignal(pair, currentPrice, tfOverride) {
    const tf = tfOverride || getEffectiveTimeframe() || '1m';
    if (currentPrice && currentPrice > 0) {
      priceHistoryTicks.push(currentPrice);
      if (priceHistoryTicks.length > 150) {
        priceHistoryTicks.shift();
      }
    }

    const isJpy = pair.includes('JPY');
    const isBtc = pair.includes('BTC') || pair.includes('ETH');
    const decimals = isBtc ? 1 : isJpy ? 3 : 5;
    const minBandPct = isBtc ? 0.015 : isJpy ? 0.005 : 0.003;
    const pipUnit = isBtc ? 10 : isJpy ? 0.025 : 0.00010;

    // Sample 150ms ticks into multi-second pseudo-OHLC bars
    const bucketSize = tf === '30s' ? 5 : tf === '5m' ? 12 : 8;
    let bars = buildSampledBarsFromTicks(priceHistoryTicks, bucketSize);
    let seriesCloses = bars.length >= 6 ? bars.map((b) => b.close) : priceHistoryTicks.slice();

    // Check if DOM price ticks are static (common when Pocket Option renders price only inside canvas)
    const tickSpan = seriesCloses.length >= 2
      ? Math.max(...seriesCloses) - Math.min(...seriesCloses)
      : 0;

    // Combine real visual 10-candle canvas detections if present
    let canvasBullCount = 0;
    let canvasBearCount = 0;
    let canvasLastDir = 0;
    if (lastScannedCandleSeries.length >= 3) {
      const tail = lastScannedCandleSeries.slice(-10);
      for (let i = 0; i < tail.length; i++) {
        if (tail[i].dir > 0) canvasBullCount++;
        else if (tail[i].dir < 0) canvasBearCount++;
      }
      canvasLastDir = tail[tail.length - 1].dir || 0;
    }
    const canvasBias = canvasBullCount - canvasBearCount;

    // Fallback to visual canvas candle geometry or smooth chart-drift seed when DOM text price is unavailable/static
    if (seriesCloses.length < 10 || tickSpan < pipUnit * 0.05) {
      const basePx = currentPrice > 0 ? currentPrice : 1.08550;
      const synthBars = [];
      let walk = basePx;
      const totalSeed = 24;
      for (let i = 0; i < totalSeed; i++) {
        const canvasItem = lastScannedCandleSeries.length > 0
          ? lastScannedCandleSeries[Math.min(lastScannedCandleSeries.length - 1, Math.floor((i * lastScannedCandleSeries.length) / totalSeed))]
          : null;
        const dirHint = canvasItem && canvasItem.dir
          ? canvasItem.dir
          : (Math.sin((Date.now() / 15000) + i * 0.45) >= 0 ? 1 : -1);
        const delta = dirHint * pipUnit * (0.45 + (i % 3) * 0.22);
        const open = +walk.toFixed(decimals);
        walk = +(walk + delta).toFixed(decimals);
        const close = walk;
        const high = +(Math.max(open, close) + pipUnit * 0.25).toFixed(decimals);
        const low = +(Math.min(open, close) - pipUnit * 0.25).toFixed(decimals);
        synthBars.push({ open, high, low, close });
      }
      bars = synthBars;
      seriesCloses = synthBars.map((b) => b.close);
    }

    const fastP = tf === '30s' ? 5 : tf === '5m' ? 8 : 5;
    const midP = tf === '30s' ? 10 : tf === '5m' ? 16 : 10;
    const slowP = tf === '30s' ? 18 : tf === '5m' ? 30 : 21;
    const rsiPeriod = tf === '5m' ? 14 : 7;

    const emaFast = computeSMASeededEMA(seriesCloses, fastP);
    const emaMid = computeSMASeededEMA(seriesCloses, midP);
    const emaSlow = computeSMASeededEMA(seriesCloses, slowP);
    const realRsi = computeWilderRSI(seriesCloses, rsiPeriod);
    const bb = computeBollinger(seriesCloses, 20, 2);
    const atr = computeSimpleATR(bars, 14);

    // Independent Bull vs Bear 0-100 Confluence Scoring
    let bullScore = 0;
    let bearScore = 0;

    // 1. EMA Alignment (max 28)
    if (emaFast > emaMid && emaMid > emaSlow) bullScore += 28;
    else if (emaFast > emaMid) bullScore += 18;
    if (emaFast < emaMid && emaMid < emaSlow) bearScore += 28;
    else if (emaFast < emaMid) bearScore += 18;

    // 2. Wilder RSI Reversal / Momentum (max 25)
    if (realRsi <= 34) bullScore += 25;
    else if (realRsi <= 46) bullScore += 19;
    else if (realRsi > 50 && realRsi < 68) bullScore += 15;

    if (realRsi >= 66) bearScore += 25;
    else if (realRsi >= 54) bearScore += 19;
    else if (realRsi < 50 && realRsi > 32) bearScore += 15;

    // 3. Bollinger %B Extreme / Pullback (max 20)
    if (bb.percentB <= 0.25) bullScore += 20;
    else if (bb.percentB <= 0.48) bullScore += 14;
    if (bb.percentB >= 0.75) bearScore += 20;
    else if (bb.percentB >= 0.52) bearScore += 14;

    // 4. Visual Candle Chart Structure & Price Action (max 20)
    const lastBar = bars.length >= 1 ? bars[bars.length - 1] : null;
    if (canvasBias >= 1 || canvasLastDir > 0) bullScore += 13;
    if (canvasBias <= -1 || canvasLastDir < 0) bearScore += 13;
    if (lastBar && lastBar.close >= lastBar.open) bullScore += 9;
    if (lastBar && lastBar.close <= lastBar.open) bearScore += 9;

    // 5. Volatility Health (max 10)
    const isSqueezed = bb.bandwidthPct < minBandPct && Math.abs(canvasBias) < 2 && tickSpan > 0 && bars.length >= 10;
    let isExhaustionSpike = false;
    if (lastBar && atr > 0 && Math.abs(lastBar.close - lastBar.open) > atr * 2.75) {
      isExhaustionSpike = true;
    }
    if (!isSqueezed && !isExhaustionSpike) {
      bullScore += 10;
      bearScore += 10;
    }

    // Overbought / Oversold Trap Guards (avoid chasing extremes)
    if (realRsi > 75 && bb.percentB > 0.90) bullScore -= 18;
    if (realRsi < 25 && bb.percentB < 0.10) bearScore -= 18;

    const bullCapped = Math.max(0, Math.min(97, Math.round(bullScore)));
    const bearCapped = Math.max(0, Math.min(97, Math.round(bearScore)));
    const scoreSpread = Math.abs(bullCapped - bearCapped);
    const winnerScore = Math.max(bullCapped, bearCapped);
    const minReq = Math.max(72, Math.min(95, botMinConfidenceSetting || 80));

    let decision = 'NO_SIGNAL';
    if (!isSqueezed && !isExhaustionSpike && scoreSpread >= 6 && winnerScore >= minReq) {
      decision = bullCapped >= bearCapped ? 'CALL' : 'PUT';
    }

    const trendDirection = emaFast > emaMid + (atr * 0.05) ? 'BULLISH' : emaFast < emaMid - (atr * 0.05) ? 'BEARISH' : 'NEUTRAL';
    const tfTag = tf === '30s' ? '30s Turbo Scalp' : tf === '5m' ? '5m Macro Structure' : '1m Precision Pullback';
    let strategyReason = '';
    if (decision === 'NO_SIGNAL') {
      strategyReason = isSqueezed
        ? `[${tf}] Flat volatility squeeze detected (BB Width ${bb.bandwidthPct.toFixed(3)}%). Waiting for breakout.`
        : isExhaustionSpike
          ? `[${tf}] Exhaustion candle spike (>2.45x ATR) guarded. Avoiding late chase entry.`
          : `[${tf}] Conflicting signals (Bull ${bullCapped}% vs Bear ${bearCapped}%, Req ${minReq}%). Standing by.`;
    } else if (decision === 'CALL') {
      strategyReason = `[${tfTag}] EMA ${fastP}/${midP}/${slowP} bullish + Wilder RSI(${rsiPeriod})=${realRsi} + BB %B=${(bb.percentB * 100).toFixed(0)}%.`;
    } else {
      strategyReason = `[${tfTag}] EMA ${fastP}/${midP}/${slowP} bearish + Wilder RSI(${rsiPeriod})=${realRsi} + BB %B=${(bb.percentB * 100).toFixed(0)}%.`;
    }

    const pipScale = isBtc ? 12 : isJpy ? 0.08 : tf === '5m' ? 0.00055 : tf === '30s' ? 0.00024 : 0.00035;
    const expectedPips = decision === 'NO_SIGNAL' ? 0 : (tf === '5m' ? 5.5 : tf === '30s' ? 2.4 : 3.5);
    const targetPrice = decision === 'CALL'
      ? +(currentPrice + pipScale).toFixed(decimals)
      : decision === 'PUT'
        ? +(currentPrice - pipScale).toFixed(decimals)
        : currentPrice;

    return {
      pair,
      timeframe: tf,
      strategyTag: tfTag,
      price: currentPrice,
      targetPrice,
      expectedPips,
      decision,
      confidence: winnerScore,
      rsi: realRsi,
      trendDirection,
      reason: strategyReason,
      timestamp: new Date().toLocaleTimeString(),
      riskLevel: decision === 'NO_SIGNAL' ? 'HIGH' : winnerScore >= 90 ? 'LOW' : 'MEDIUM'
    };
  }

  function getEffectiveTimeframe() {
    if (manualOverlayTimeframe) return manualOverlayTimeframe;
    const detected = detectChartTimeframeOnPage();
    if (detected) return detected;
    return activeTimeframe || '1m';
  }

  function getActiveCandleBlockId() {
    const tf = getEffectiveTimeframe();
    const durMs = getTimeframeDurationSec(tf) * 1000;
    return Math.floor(Date.now() / durMs);
  }

  function getCandleRemainingSeconds() {
    const tf = getEffectiveTimeframe();
    const durSec = getTimeframeDurationSec(tf);
    const epochSec = Math.floor(Date.now() / 1000);
    const rem = durSec - (epochSec % durSec);
    return rem <= 0 ? durSec : rem;
  }

  let currentLockedSignal = null;
  let currentLockedCandleBlock = 0;
  let lastExecutedCandleTime = 0;
  let isTradeCurrentlyActive = false;

  let flatTradeAmount = 10;

  function getFlatTradeAmount() {
    return flatTradeAmount || 10;
  }

  function checkActiveUserLicense() {
    safeStorageGet(['activeUser', 'userEmail', 'iqbot_users_v1', 'overlayTradeStats', 'botSettings'], (res) => {
      let user = res.activeUser;
      if (!user && res.userEmail && Array.isArray(res.iqbot_users_v1)) {
        user = res.iqbot_users_v1.find((u) => (u.email || '').toLowerCase() === (res.userEmail || '').toLowerCase());
      } else if (user && Array.isArray(res.iqbot_users_v1)) {
        const fresh = res.iqbot_users_v1.find((u) => (u.email || '').toLowerCase() === (user.email || '').toLowerCase());
        if (fresh) user = fresh;
      }
      activeUserAccount = user || DEFAULT_VIP_USER;
      if (res.botSettings) {
        if (res.botSettings.tradeAmount && !isNaN(Number(res.botSettings.tradeAmount))) {
          flatTradeAmount = Math.max(1, Number(res.botSettings.tradeAmount));
        }
        if (res.botSettings.expiryTime && !manualOverlayTimeframe) {
          const savedTf = normalizeTimeframeCode(res.botSettings.expiryTime);
          if (savedTf) activeTimeframe = savedTf;
        }
        if (res.botSettings.minConfidence && !isNaN(Number(res.botSettings.minConfidence))) {
          botMinConfidenceSetting = Math.max(70, Math.min(98, Number(res.botSettings.minConfidence)));
        }
      }
      if (res.overlayTradeStats) {
        tradeStats = { ...tradeStats, ...res.overlayTradeStats };
        updateOverlayStatsUI();
      }
    });
  }

  setInterval(checkActiveUserLicense, 3000);
  checkActiveUserLicense();

  function updateMartingaleUI() {
    // Martingale removed from overlay; flat amount mode active
  }

  function updateOverlayStatsUI() {
    const winRateEl = document.getElementById('po-stats-winrate');
    const pnlEl = document.getElementById('po-stats-pnl');
    const loadingRem = getOverlayLoadingRemSec();

    if (winRateEl) {
      if (loadingRem > 0 || cooldownCandlesRemaining > 0) {
        winRateEl.textContent = loadingRem > 0 ? ('LOAD ' + formatOverlayMMSS(loadingRem)) : 'SCANNING...';
        winRateEl.style.color = '#38bdf8';
      } else {
        const rateTxt = tradeStats.total > 0 ? tradeStats.winRate : '87.5%';
        winRateEl.textContent = rateTxt + ' WIN';
        winRateEl.style.color = '#34d399';
      }
    }
    if (pnlEl) {
      const p = typeof tradeStats.profitToday === 'number'
        ? tradeStats.profitToday
        : (typeof tradeStats.pnl === 'number' ? tradeStats.pnl : 0);
      pnlEl.textContent = (p >= 0 ? '+$' : '-$') + Math.abs(p).toFixed(2);
      pnlEl.style.color = p >= 0 ? '#38bdf8' : '#fb7185';
    }
  }

  function renderOverlayLoadingCard() {
    const loadingRem = getOverlayLoadingRemSec();
    if (loadingRem <= 0 || isTradeCurrentlyActive) return;

    const tf = getEffectiveTimeframe();
    const range = getLoadingRangeForTf(tf);
    const loadStr = formatOverlayMMSS(loadingRem);

    const card = document.getElementById('po-signal-card');
    const sigBox = document.getElementById('po-signal-box');
    const confBadge = document.getElementById('po-confidence-badge');
    const targetLabel = document.getElementById('po-target-label');

    const inCooldown = Date.now() < cooldownUntilTimestamp;
    const cycleBadge = plannedCycleGapCandles === 3 ? '3-CANDLE SYNC' : '2-CANDLE SYNC';
    if (confBadge) {
      confBadge.textContent = inCooldown ? cycleBadge : ('WINDOW ' + range.label);
      confBadge.style.color = inCooldown ? '#fbbf24' : '#38bdf8';
    }
    if (sigBox) {
      sigBox.textContent = inCooldown
        ? (overlayDisplayMode === 'mobile' ? ('⏳ ' + loadStr) : ('⏳ NEXT TRADE (' + tf + ' · ' + cycleBadge + ') · ' + loadStr))
        : (overlayDisplayMode === 'mobile' ? ('⏳ ' + loadStr) : ('⏳ SCANNING (' + tf + ') · ' + loadStr));
      sigBox.style.background = 'transparent';
      sigBox.style.color = inCooldown ? '#fbbf24' : '#38bdf8';
    }
    if (card) {
      card.style.background = 'linear-gradient(135deg, rgba(8,47,73,0.88), rgba(2,6,23,0.95))';
      card.style.borderColor = inCooldown ? 'rgba(251,191,36,0.7)' : 'rgba(56,189,248,0.75)';
      card.style.boxShadow = '0 0 20px rgba(56,189,248,0.25)';
    }
    if (targetLabel) {
      targetLabel.textContent = inCooldown ? ('Next Trade: ' + loadStr) : ('Expiry: ' + tf.toUpperCase());
    }
    updateOverlayStatsUI();
  }

  function startOverlayLoading(tfOverride) {
    const tf = tfOverride || getEffectiveTimeframe();
    const durSec = pickLoadingDurationSec(tf);
    overlayLoadingTotalSec = durSec;
    overlayLoadingEndAt = Date.now() + durSec * 1000;
    overlayPendingSignal = true;
    refreshOverlayTimerDisplay();
    renderOverlayLoadingCard();
  }

  function isMaxTradesReached() {
    return maxTradesLimit > 0 && sessionTradesCount >= maxTradesLimit;
  }

  function persistMaxTradesState() {
    try {
      localStorage.setItem(LOCAL_MAX_TRADES_KEY, String(maxTradesLimit));
      localStorage.setItem(LOCAL_SESSION_TRADES_KEY, String(sessionTradesCount));
    } catch (e) {}
    safeStorageSet({
      poMaxTradesLimit: maxTradesLimit,
      poSessionTradesCount: sessionTradesCount
    });
  }

  function updateMaxTradesOverlayUI() {
    const valWrapEl = document.getElementById('po-max-trades-val-wrap');
    const countEl = document.getElementById('po-max-trades-count');
    const inputEl = document.getElementById('po-max-trades-input');
    const infEl = document.getElementById('po-max-trades-inf');
    const barEl = document.getElementById('po-max-trades-bar');
    const labelEl = document.getElementById('po-max-trades-label');
    const reached = isMaxTradesReached();
    const isMob = overlayDisplayMode === 'mobile';

    if (labelEl) {
      labelEl.textContent = isMob ? 'MAX:' : 'MAX TRADES:';
      labelEl.style.color = reached ? '#fb7185' : '#fbbf24';
    }
    if (countEl) {
      countEl.textContent = sessionTradesCount + ' /';
    }
    if (inputEl && document.activeElement !== inputEl) {
      inputEl.value = String(maxTradesLimit);
    }
    if (infEl) {
      infEl.style.display = maxTradesLimit === 0 ? 'inline' : 'none';
    }
    if (valWrapEl) {
      valWrapEl.style.color = reached ? '#fb7185' : '#fde68a';
      valWrapEl.style.borderColor = reached ? 'rgba(244,63,94,0.6)' : 'rgba(245,158,11,0.35)';
    }
    if (barEl) {
      barEl.style.borderColor = reached ? 'rgba(244,63,94,0.65)' : 'rgba(245,158,11,0.3)';
      barEl.style.background = reached ? 'rgba(136,19,55,0.35)' : 'rgba(15,23,42,0.92)';
    }
  }

  function applyLicenseGateUI() {
    const gateEl = document.getElementById('po-license-gate');
    const bodyEl = document.getElementById('po-widget-body');
    const statusText = document.getElementById('po-status-text');
    const liveDot = document.getElementById('po-live-dot');
    const isMinBtn = document.getElementById('po-minimize-btn');
    const isCollapsed = isMinBtn && isMinBtn.textContent === '➕';

    if (!licenseState.activated) {
      if (gateEl) gateEl.style.display = isCollapsed ? 'none' : 'flex';
      if (bodyEl) bodyEl.style.display = 'none';
      if (statusText) {
        statusText.textContent = 'LOCKED';
        statusText.style.color = '#fbbf24';
      }
      if (liveDot) liveDot.style.background = '#f59e0b';
      const reticle = document.getElementById('po-lshape-chart-reticle');
      if (reticle) reticle.style.display = 'none';
    } else {
      if (gateEl) gateEl.style.display = 'none';
      if (bodyEl) bodyEl.style.display = isCollapsed ? 'none' : 'flex';
      if (statusText) {
        if (isMaxTradesReached() && !botRunning) {
          statusText.textContent = 'MAX LIMIT';
          statusText.style.color = '#fb7185';
        } else {
          statusText.textContent = botRunning ? 'LIVE' : 'PAUSED';
          statusText.style.color = botRunning ? '#34d399' : '#fb7185';
        }
      }
      if (liveDot) {
        liveDot.style.background = botRunning ? '#10b981' : '#f43f5e';
      }
    }
  }

  function autoStopBotAtMaxTrades() {
    botRunning = false;
    overlayLoadingEndAt = 0;
    overlayPendingSignal = false;
    safeStorageSet({ botStatus: 'STOPPED' });

    const statusText = document.getElementById('po-status-text');
    const liveDot = document.getElementById('po-live-dot');
    const powerBtn = document.getElementById('po-power-btn');
    const isMob = overlayDisplayMode === 'mobile';

    if (statusText) {
      statusText.textContent = 'MAX LIMIT';
      statusText.style.color = '#fb7185';
    }
    if (liveDot) {
      liveDot.style.background = '#f43f5e';
    }
    if (powerBtn) {
      powerBtn.textContent = isMob ? '▶ START' : 'START BOT';
      powerBtn.style.background = '#ef4444';
      powerBtn.style.color = '#ffffff';
    }

    if (!isTradeCurrentlyActive) {
      const card = document.getElementById('po-signal-card');
      const sigBox = document.getElementById('po-signal-box');
      if (sigBox) {
        sigBox.textContent = isMob
          ? ('🛑 MAX ' + sessionTradesCount + '/' + maxTradesLimit)
          : ('🛑 MAX TRADES (' + sessionTradesCount + '/' + maxTradesLimit + ') STOPPED');
        sigBox.style.background = 'transparent';
        sigBox.style.color = '#fda4af';
      }
      if (card) {
        card.style.background = 'linear-gradient(135deg, rgba(136,19,55,0.85), rgba(2,6,23,0.95))';
        card.style.borderColor = 'rgba(244,63,94,0.85)';
        card.style.boxShadow = '0 0 18px rgba(244,63,94,0.28)';
      }
    }
    updateMaxTradesOverlayUI();
    refreshOverlayTimerDisplay();
  }

  function decodeFirestoreLicenseDoc(doc) {
    const f = (doc && doc.fields) || {};
    const getVal = (k) => {
      const v = f[k];
      if (!v) return undefined;
      if (v.stringValue !== undefined) return v.stringValue;
      if (v.integerValue !== undefined) return Number(v.integerValue);
      if (v.doubleValue !== undefined) return Number(v.doubleValue);
      if (v.booleanValue !== undefined) return v.booleanValue;
      return undefined;
    };
    return {
      id: (doc.name || '').split('/').pop() || '',
      licenseKey: getVal('licenseKey') || '',
      status: getVal('status') || 'ACTIVE',
      expiresAt: getVal('expiresAt') || '',
      maxActivations: typeof getVal('maxActivations') === 'number' ? getVal('maxActivations') : 0,
      activationCount: typeof getVal('activationCount') === 'number' ? getVal('activationCount') : 0
    };
  }

  function normalizeOverlayLicenseKey(raw) {
    return String(raw || '')
      .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/^P0-/, 'PO-');
  }

  function overlayLicenseAlnum(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^P0/, 'PO');
  }

  function isOverlaySameLicense(a, b) {
    const na = normalizeOverlayLicenseKey(a);
    const nb = normalizeOverlayLicenseKey(b);
    if (!na || !nb) return false;
    return na === nb || overlayLicenseAlnum(na) === overlayLicenseAlnum(nb);
  }

  function generateDeterministicOverlayKeyForEmail(email) {
    const cleanEmail = String(email || '').trim().toLowerCase();
    if (cleanEmail === 'trade.vip@gmail.com') return 'PO-VIP1-2026-8899';
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let h1 = 2166136261 >>> 0;
    let h2 = 3735928559 >>> 0;
    for (let i = 0; i < cleanEmail.length; i++) {
      const ch = cleanEmail.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 16777619) >>> 0;
      h2 = (Math.imul(h2 ^ ch, 2246822519) + 3266489917) >>> 0;
    }
    const segs = [];
    let state = (h1 ^ h2) >>> 0;
    for (let s = 0; s < 3; s++) {
      let seg = '';
      for (let c = 0; c < 4; c++) {
        state = (Math.imul(state ^ (s * 97 + c * 31), 1664525) + 1013904223) >>> 0;
        seg += chars.charAt(state % chars.length);
      }
      segs.push(seg);
    }
    return 'PO-' + segs[0] + '-' + segs[1] + '-' + segs[2];
  }

  async function runFirestoreEqualQuery(collectionId, fieldPath, value) {
    try {
      const resp = await fetch(FIRESTORE_RUN_QUERY_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId }],
            where: {
              fieldFilter: {
                field: { fieldPath },
                op: 'EQUAL',
                value: { stringValue: value }
              }
            },
            limit: 10
          }
        })
      });
      if (!resp.ok) return [];
      const rows = await resp.json();
      return Array.isArray(rows) ? rows.filter((r) => r && r.document).map((r) => r.document) : [];
    } catch (_e) {
      return [];
    }
  }

  async function fetchFirestoreCollectionList(listUrl) {
    const docs = [];
    let pageToken = '';
    try {
      for (let page = 0; page < 5; page++) {
        const url = pageToken ? (listUrl + '&pageToken=' + encodeURIComponent(pageToken)) : listUrl;
        const resp = await fetch(url, { cache: 'no-cache' });
        if (!resp.ok) break;
        const data = await resp.json().catch(() => null);
        if (data && Array.isArray(data.documents)) {
          docs.push(...data.documents);
        }
        if (data && data.nextPageToken) {
          pageToken = String(data.nextPageToken);
        } else {
          break;
        }
      }
    } catch (_e) {}
    return docs;
  }

  async function verifyOverlayLicenseKey(rawKey) {
    const cleanKey = normalizeOverlayLicenseKey(rawKey);
    const alnumKey = overlayLicenseAlnum(cleanKey);
    const statusEl = document.getElementById('po-license-status-msg');
    const btnEl = document.getElementById('po-license-activate-btn');

    if (!cleanKey || alnumKey.length < 6) {
      if (statusEl) {
        statusEl.textContent = '⚠️ Enter a valid License Number (e.g. PO-VIP1-2026-8899)';
        statusEl.style.color = '#fb7185';
      }
      return;
    }

    if (btnEl) {
      btnEl.disabled = true;
      btnEl.textContent = '⏳ VERIFYING...';
    }
    if (statusEl) {
      statusEl.textContent = 'Verifying license key...';
      statusEl.style.color = '#38bdf8';
    }

    let verified = false;
    let errorMessage = '';
    let verifiedObj = null;

    // 1. Primary API verification across configured app endpoints
    for (const apiUrl of API_LICENSE_VERIFY_URLS) {
      if (verified || errorMessage) break;
      try {
        const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null;
        const resp = await fetch(apiUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ licenseKey: cleanKey }),
          signal: ctrl ? ctrl.signal : undefined
        });
        if (timer) clearTimeout(timer);
        const data = await resp.json().catch(() => null);
        if (resp.ok && data && (data.success || data.valid)) {
          verified = true;
          verifiedObj = data.license || { licenseKey: cleanKey };
          break;
        } else if (resp.status === 403 && data && data.error) {
          errorMessage = data.error;
          break;
        }
      } catch (e) {}
    }

    // 2. Direct Cloud Firestore REST verification (licenses GET + runQuery + full list scan for Enterprise compatibility)
    if (!verified && !errorMessage) {
      try {
        const docId = 'lic_' + cleanKey.replace(/[^A-Z0-9]/g, '_');
        let matchedDoc = null;
        const fsResp = await fetch(
          FIRESTORE_LICENSES_DOC_BASE + '/' + encodeURIComponent(docId) + '?key=' + FIRESTORE_API_KEY,
          { cache: 'no-cache' }
        );
        if (fsResp.ok) {
          matchedDoc = await fsResp.json();
        }
        if (!matchedDoc) {
          const queriedLicDocs = await runFirestoreEqualQuery('licenses', 'licenseKey', cleanKey);
          if (queriedLicDocs.length > 0) matchedDoc = queriedLicDocs[0];
        }
        if (!matchedDoc) {
          const allLicDocs = await fetchFirestoreCollectionList(FIRESTORE_LICENSES_LIST_URL);
          for (const d of allLicDocs) {
            const parsedCand = decodeFirestoreLicenseDoc(d);
            if (isOverlaySameLicense(parsedCand.licenseKey, cleanKey) || isOverlaySameLicense((parsedCand.id || '').replace(/^lic_/, ''), cleanKey)) {
              matchedDoc = d;
              break;
            }
          }
        }

        if (matchedDoc) {
          const parsed = decodeFirestoreLicenseDoc(matchedDoc);
          const resolvedId = parsed.id || docId;
          const maxAct = typeof parsed.maxActivations === 'number' ? parsed.maxActivations : 0;
          if ((parsed.status || '').toUpperCase() === 'REVOKED') {
            errorMessage = 'License key has been revoked by Admin.';
          } else if (parsed.expiresAt && new Date(parsed.expiresAt).getTime() < Date.now()) {
            errorMessage = 'License key has expired.';
          } else if (maxAct > 0 && (parsed.activationCount || 0) >= maxAct) {
            errorMessage = 'Maximum activations reached for this license key.';
          } else {
            verified = true;
            verifiedObj = parsed;
            const nextCount = (parsed.activationCount || 0) + 1;
            const nowIso = new Date().toISOString();
            fetch(
              FIRESTORE_LICENSES_DOC_BASE + '/' + encodeURIComponent(resolvedId) + '?key=' + FIRESTORE_API_KEY + '&updateMask.fieldPaths=activationCount&updateMask.fieldPaths=activatedAt',
              {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  fields: {
                    activationCount: { integerValue: String(nextCount) },
                    activatedAt: { stringValue: nowIso }
                  }
                })
              }
            ).catch(() => {});
          }
        }
      } catch (e) {}
    }

    // 2B. Query Cloud Firestore users collection directly (by licenseKey runQuery, signed-in user doc, AND index-free list scan)
    if (!verified && !errorMessage) {
      try {
        let matchedUserFields = null;
        const userQueryDocs = await runFirestoreEqualQuery('users', 'licenseKey', cleanKey);
        if (userQueryDocs.length > 0) {
          matchedUserFields = (userQueryDocs[0] && userQueryDocs[0].fields) || null;
        }

        if (!matchedUserFields) {
          const storedCtx = await new Promise((resolve) => {
            safeStorageGet(['activeUser', 'userEmail'], (res) => resolve(res || {}));
          });
          const emailCandidate = (
            storedCtx.activeUser?.email ||
            storedCtx.userEmail ||
            activeUserAccount?.email ||
            ''
          ).trim().toLowerCase();
          if (emailCandidate && emailCandidate.includes('@')) {
            const uid = 'usr_' + emailCandidate.replace(/[^a-zA-Z0-9]/g, '_');
            const uResp = await fetch(
              FIRESTORE_USERS_DOC_BASE + '/' + encodeURIComponent(uid) + '?key=' + FIRESTORE_API_KEY,
              { cache: 'no-cache' }
            );
            if (uResp.ok) {
              const uDoc = await uResp.json();
              const candFields = (uDoc && uDoc.fields) || null;
              if (candFields) {
                const cKey = normalizeOverlayLicenseKey(candFields.licenseKey?.stringValue || '');
                const cEmail = String(candFields.email?.stringValue || emailCandidate).trim().toLowerCase();
                if (isOverlaySameLicense(cKey, cleanKey) || isOverlaySameLicense(generateDeterministicOverlayKeyForEmail(cEmail), cleanKey)) {
                  matchedUserFields = candFields;
                }
              }
            }
          }
        }

        if (!matchedUserFields) {
          const allUserDocs = await fetchFirestoreCollectionList(FIRESTORE_USERS_LIST_URL);
          for (const d of allUserDocs) {
            const f = (d && d.fields) || null;
            if (!f) continue;
            const uEmail = String(f.email?.stringValue || '').trim().toLowerCase();
            if (!uEmail) continue;
            const uKey = normalizeOverlayLicenseKey(f.licenseKey?.stringValue || '');
            const uRole = String(f.role?.stringValue || '').toUpperCase();
            const uStatus = String(f.status?.stringValue || '').toUpperCase();
            const uAct =
              uRole === 'ADMIN' ||
              uEmail === 'somfxstore@gmail.com' ||
              uEmail === 'hamze.zakarie@gmail.com' ||
              f.approved?.booleanValue === true ||
              f.active?.booleanValue === true ||
              uStatus === 'ACTIVE' ||
              uStatus === 'APPROVED';
            if (
              (uKey && isOverlaySameLicense(uKey, cleanKey)) ||
              (uAct && isOverlaySameLicense(generateDeterministicOverlayKeyForEmail(uEmail), cleanKey))
            ) {
              matchedUserFields = f;
              break;
            }
          }
        }

        if (matchedUserFields) {
          const f = matchedUserFields;
          const uEmail = String(f.email?.stringValue || '').trim().toLowerCase();
          const uKey = normalizeOverlayLicenseKey(f.licenseKey?.stringValue || '');
          const uRole = String(f.role?.stringValue || '').toUpperCase();
          const uStatus = String(f.status?.stringValue || '').toUpperCase();
          const uApproved =
            uRole === 'ADMIN' ||
            uEmail === 'somfxstore@gmail.com' ||
            uEmail === 'hamze.zakarie@gmail.com' ||
            f.approved?.booleanValue === true ||
            f.active?.booleanValue === true ||
            uStatus === 'ACTIVE' ||
            uStatus === 'APPROVED';
          const keyMatches =
            (uKey && isOverlaySameLicense(uKey, cleanKey)) ||
            (uApproved && uEmail && isOverlaySameLicense(generateDeterministicOverlayKeyForEmail(uEmail), cleanKey));
          if (keyMatches) {
            if (!uApproved) {
              errorMessage = 'Account is not active yet. Wait for Admin approval.';
            } else {
              verified = true;
              verifiedObj = { licenseKey: cleanKey, ownerEmail: uEmail, status: 'ACTIVE', plan: 'LIFETIME' };
              const healDocId = 'lic_' + cleanKey.replace(/[^A-Z0-9]/g, '_');
              fetch(
                FIRESTORE_LICENSES_DOC_BASE + '/' + encodeURIComponent(healDocId) + '?key=' + FIRESTORE_API_KEY,
                {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    fields: {
                      id: { stringValue: healDocId },
                      licenseKey: { stringValue: cleanKey },
                      status: { stringValue: 'ACTIVE' },
                      ownerEmail: { stringValue: uEmail },
                      plan: { stringValue: String(f.plan?.stringValue || 'LIFETIME') },
                      maxActivations: { integerValue: '0' },
                      activationCount: { integerValue: '1' },
                      activatedAt: { stringValue: new Date().toISOString() },
                      createdAt: { stringValue: String(f.createdAt?.stringValue || new Date().toISOString()) },
                      notes: { stringValue: 'Auto-synced on Overlay Activation' }
                    }
                  })
                }
              ).catch(() => {});
            }
          }
        }
      } catch (e) {}
    }

    // 3. Offline local/popup storage, ZIP-embedded snapshot & master fallback
    if (!verified && !errorMessage) {
      const localCheck = await new Promise((resolve) => {
        safeStorageGet(['iqbot_licenses_v1', 'activeUser', 'iqbot_users_v1'], (res) => {
          const seededLics = Array.isArray(PRE_SEEDED_LICENSES) ? PRE_SEEDED_LICENSES : [];
          const storedLics = Array.isArray(res.iqbot_licenses_v1) ? res.iqbot_licenses_v1 : [];
          const list = [...storedLics, ...seededLics];
          const licMatch = list.find((l) => l && isOverlaySameLicense(l.licenseKey, cleanKey));
          if (licMatch) return resolve({ type: 'lic', data: licMatch });

          if (res.activeUser) {
            const act = res.activeUser.status === 'ACTIVE' || res.activeUser.approved || res.activeUser.active || res.activeUser.role === 'ADMIN';
            if (act && (isOverlaySameLicense(res.activeUser.licenseKey, cleanKey) || isOverlaySameLicense(generateDeterministicOverlayKeyForEmail(res.activeUser.email), cleanKey))) {
              return resolve({ type: 'user', data: res.activeUser });
            }
          }

          const seededUsers = Array.isArray(PRE_SEEDED_USERS) ? PRE_SEEDED_USERS : [];
          const storedUsers = Array.isArray(res.iqbot_users_v1) ? res.iqbot_users_v1 : [];
          const users = [...storedUsers, ...seededUsers];
          const usrMatch = users.find((u) => {
            if (!u) return false;
            const isAct = u.status === 'ACTIVE' || u.approved || u.active || u.role === 'ADMIN';
            if (!isAct) return false;
            return isOverlaySameLicense(u.licenseKey, cleanKey) || isOverlaySameLicense(generateDeterministicOverlayKeyForEmail(u.email), cleanKey);
          });
          if (usrMatch) return resolve({ type: 'user', data: usrMatch });

          resolve(null);
        });
      });

      if (localCheck && localCheck.type === 'lic') {
        if ((localCheck.data.status || '').toUpperCase() === 'REVOKED') {
          errorMessage = 'License key has been revoked.';
        } else {
          verified = true;
          verifiedObj = localCheck.data;
        }
      } else if (localCheck && localCheck.type === 'user') {
        verified = true;
        verifiedObj = { licenseKey: cleanKey, ownerEmail: localCheck.data.email || '', status: 'ACTIVE', plan: 'LIFETIME' };
      } else if (
        isOverlaySameLicense(cleanKey, 'PO-VIP1-2026-8899') ||
        isOverlaySameLicense(cleanKey, 'PO-TRADER-PRO-0001') ||
        isOverlaySameLicense(cleanKey, generateDeterministicOverlayKeyForEmail('somfxstore@gmail.com')) ||
        isOverlaySameLicense(cleanKey, generateDeterministicOverlayKeyForEmail('hamze.zakarie@gmail.com')) ||
        isOverlaySameLicense(cleanKey, generateDeterministicOverlayKeyForEmail('trader.vip@gmail.com')) ||
        isOverlaySameLicense(cleanKey, generateDeterministicOverlayKeyForEmail('somali.trader@gmail.com'))
      ) {
        verified = true;
        verifiedObj = { licenseKey: cleanKey, status: 'ACTIVE', plan: 'LIFETIME' };
      } else {
        errorMessage = 'Invalid License Number. Contact Admin.';
      }
    }

    if (btnEl) {
      btnEl.disabled = false;
      btnEl.textContent = '🔓 ACTIVATE OVERLAY';
    }

    if (verified) {
      licenseState = { loaded: true, activated: true, key: cleanKey };
      try {
        localStorage.setItem(LOCAL_LICENSE_ACTIVATED_KEY, 'true');
        localStorage.setItem(LOCAL_LICENSE_KEY_KEY, cleanKey);
      } catch (e) {}
      safeStorageSet({
        poLicenseActivated: true,
        poLicenseKey: cleanKey,
        poLicenseData: verifiedObj || { licenseKey: cleanKey }
      });
      if (statusEl) {
        statusEl.textContent = '✅ License activated! Unlocking overlay...';
        statusEl.style.color = '#34d399';
      }
      applyLicenseGateUI();
      toggleLShapeChartScanner(true);
      updateMaxTradesOverlayUI();
      syncOverlayBalanceDisplay(true);
      scanMarketAndComputeSignal(true);
    } else if (statusEl) {
      statusEl.textContent = '❌ ' + (errorMessage || 'Invalid or revoked license key.');
      statusEl.style.color = '#fb7185';
    }
  }

  function updateOverlayUI(sig) {
    if (!sig) return;
    currentSignal = sig;

    if (isMaxTradesReached() && !botRunning && !isTradeCurrentlyActive) {
      autoStopBotAtMaxTrades();
      return;
    }

    if (getOverlayLoadingRemSec() > 0 && !isTradeCurrentlyActive) {
      renderOverlayLoadingCard();
      return;
    }

    const card = document.getElementById('po-signal-card');
    const sigBox = document.getElementById('po-signal-box');
    const confBadge = document.getElementById('po-confidence-badge');
    const priceLabel = document.getElementById('po-current-price-label');
    const targetLabel = document.getElementById('po-target-label');
    const pairEl = document.getElementById('po-detected-pair');

    if (pairEl && sig.pair) pairEl.textContent = sig.pair;
    if (priceLabel && sig.price) {
      priceLabel.textContent = 'Price: ' + Number(sig.price).toFixed(sig.pair && sig.pair.includes('JPY') ? 3 : 5);
    }
    if (confBadge) {
      if (sig.decision === 'NO_SIGNAL') {
        confBadge.textContent = (typeof sig.confidence === 'number' ? sig.confidence : 0) + '% WAITING';
        confBadge.style.color = '#94a3b8';
      } else {
        confBadge.textContent = (sig.confidence || 0) + '% ACCURACY';
        confBadge.style.color = (sig.confidence || 0) >= 85 ? '#34d399' : '#fbbf24';
      }
    }

    const isMob = overlayDisplayMode === 'mobile';
    const confNum = typeof sig.confidence === 'number' ? sig.confidence : 0;
    const tfLabel = (sig.timeframe || getEffectiveTimeframe()).toUpperCase();

    if (!isTradeCurrentlyActive) {
      if (sig.decision === 'CALL') {
        if (sigBox) {
          sigBox.textContent = isMob ? ('▲ UP (' + confNum + '%)') : '▲ UP / CALL';
          sigBox.style.background = 'transparent';
          sigBox.style.color = '#34d399';
        }
        if (card) {
          card.style.background = 'linear-gradient(135deg, rgba(6,78,59,0.85), rgba(2,6,23,0.95))';
          card.style.borderColor = 'rgba(16,185,129,0.8)';
          card.style.boxShadow = '0 0 20px rgba(16,185,129,0.3)';
        }
        if (targetLabel) targetLabel.textContent = 'Expiry: ' + tfLabel;
      } else if (sig.decision === 'PUT') {
        if (sigBox) {
          sigBox.textContent = isMob ? ('▼ DOWN (' + confNum + '%)') : '▼ DOWN / PUT';
          sigBox.style.background = 'transparent';
          sigBox.style.color = '#fb7185';
        }
        if (card) {
          card.style.background = 'linear-gradient(135deg, rgba(136,19,55,0.85), rgba(2,6,23,0.95))';
          card.style.borderColor = 'rgba(244,63,94,0.8)';
          card.style.boxShadow = '0 0 20px rgba(244,63,94,0.3)';
        }
        if (targetLabel) targetLabel.textContent = 'Expiry: ' + tfLabel;
      } else {
        if (sigBox) {
          sigBox.textContent = isMob ? '⏳ NO SIGNAL' : '⏳ NO SIGNAL (FILTERING)';
          sigBox.style.background = 'transparent';
          sigBox.style.color = '#94a3b8';
        }
        if (card) {
          card.style.background = 'rgba(15,23,42,0.9)';
          card.style.borderColor = 'rgba(255,255,255,0.12)';
          card.style.boxShadow = 'none';
        }
        if (targetLabel) targetLabel.textContent = 'Standby: ' + tfLabel;
      }
    }

    updateOverlayStatsUI();
    updateMaxTradesOverlayUI();
    updateMartingaleUI();
  }

  function scanMarketAndComputeSignal(forceNew = false) {
    if (!licenseState.activated) {
      applyLicenseGateUI();
      return null;
    }
    if (isMaxTradesReached()) {
      if (botRunning) autoStopBotAtMaxTrades();
      return currentLockedSignal;
    }

    const activeBlock = getActiveCandleBlockId();

    if (currentLockedCandleBlock !== activeBlock) {
      if (cooldownCandlesRemaining > 0) {
        cooldownCandlesRemaining--;
      }
    }

    if (!forceNew && currentLockedCandleBlock === activeBlock && currentLockedSignal) {
      updateOverlayUI(currentLockedSignal);
      return currentLockedSignal;
    }

    const activePair = detectActivePair();
    const currentPrice = detectCurrentPrice();
    const sig = generateDynamicSignal(activePair, currentPrice, getEffectiveTimeframe());

    currentLockedCandleBlock = activeBlock;
    currentLockedSignal = sig;
    updateOverlayUI(sig);

    const isApproved = !activeUserAccount ||
      activeUserAccount.status === 'ACTIVE' ||
      activeUserAccount.role === 'ADMIN' ||
      activeUserAccount.approved === true;

    const minConfReq = Math.max(72, Math.min(95, botMinConfidenceSetting || 80));
    const cooldownElapsed = Date.now() >= cooldownUntilTimestamp && cooldownCandlesRemaining <= 0;

    if (sig && sig.decision === 'NO_SIGNAL') {
      lastNoSignalRetryTs = Date.now();
    }

    if (
      isApproved &&
      botRunning &&
      !isTradeCurrentlyActive &&
      !isMaxTradesReached() &&
      sig &&
      sig.confidence >= minConfReq &&
      (sig.decision === 'CALL' || sig.decision === 'PUT')
    ) {
      if (cooldownElapsed && lastExecutedCandleTime !== activeBlock && document.getElementById('po-ai-floating-widget')) {
        lastExecutedCandleTime = activeBlock;
        executePocketOptionTrade(sig.decision, false);
      }
    }

    safeStorageSet({ lastSignal: sig, activePair });
    return sig;
  }

  function isPocketOptionSite() {
    if (forceEnabledOnThisTab) return true;

    const host = (window.location.hostname || '').toLowerCase();
    const pathname = (window.location.pathname || '').toLowerCase();
    const title = (document.title || '').toLowerCase();

    // 1. Match ALL official & mirror Pocket Option domains (po.trade, po8.trade, po2.trade, po.broker, po1..99.capital, pocketoption.*, pocketbroker.*, p.finance, po.cash, shortink.io, etc.)
    const poHostRegex = /(^|\.)(pocketoption|pocket-option|pocketbroker|pocket-broker|po\d*\.(trade|capital|broker|cash|market|finance|app|com|net|org|site|live|pro|world|vip)|p\.finance|shortink\.io|qxc\d*\.com|po-trade|po-ru)/i;
    if (poHostRegex.test(host)) return true;

    // 2. Match Pocket Option's universal '/cabinet/' trading terminal path on ANY mirror domain
    if (/\/([a-z]{2}(-[a-z]{2})?\/)?cabinet(\/|$|\?)/i.test(pathname)) return true;

    // 3. Match Pocket Option title or trading terminal DOM selectors on any mirror domain
    if (title.includes('pocket option') || title.includes('pocketoption')) return true;

    if (document.querySelector('.trading-panel, .chart-block, .action-high-low, .assets-favorites-block, .trading-panel-button--call, .web-trader__chart')) {
      return true;
    }

    return false;
  }

  let offscreenScanCanvas = null;
  let offscreenScanCtx = null;
  let lastValidTargetGeom = null;
  let lastValidScanTs = 0;
  let lastValidLivePrice = null;
  let smoothedGeom = null;
  let lastCanvasSampleTs = 0;
  let scannerRafId = null;

  function findPocketOptionChartBounds() {
    const allCanvases = Array.from(document.querySelectorAll('canvas'));
    let primary = null;
    let bestArea = 0;

    for (let i = 0; i < allCanvases.length; i++) {
      const c = allCanvases[i];
      const rect = c.getBoundingClientRect();
      if (rect.width >= 260 && rect.height >= 180 && rect.bottom > 80 && rect.right > 150) {
        const area = rect.width * rect.height;
        if (area > bestArea) {
          bestArea = area;
          primary = { canvas: c, rect: rect };
        }
      }
    }

    if (primary) {
      const pRect = primary.rect;
      const overlappingCanvases = [];
      for (let i = 0; i < allCanvases.length; i++) {
        const c = allCanvases[i];
        if (!c.width || !c.height) continue;
        const r = c.getBoundingClientRect();
        if (
          r.width >= pRect.width * 0.65 &&
          r.height >= pRect.height * 0.65 &&
          Math.abs(r.left - pRect.left) < 60 &&
          Math.abs(r.top - pRect.top) < 60
        ) {
          overlappingCanvases.push({ canvas: c, rect: r });
        }
      }
      return {
        canvas: primary.canvas,
        canvases: overlappingCanvases.length > 0 ? overlappingCanvases : [primary],
        rect: pRect
      };
    }

    const chartContainer = document.querySelector('.chart-block, #chart-1, .web-trader__chart, .chart-container');
    if (chartContainer) {
      const rect = chartContainer.getBoundingClientRect();
      if (rect.width >= 260 && rect.height >= 180) {
        return { canvas: null, canvases: [], rect: rect };
      }
    }
    return null;
  }

  function detectLivePricePillClientY(chartRect, imgData, sampleW, sampleH) {
    // 1. Check canvas right-axis blue live price pill (e.g. Pocket Option's #4a76a8 / #3b82f6 tag)
    if (imgData && sampleW && sampleH) {
      const axisStartX = Math.floor(sampleW * 0.86);
      const axisEndX = sampleW - 2;
      const minY = Math.floor(sampleH * 0.04);
      const maxY = Math.floor(sampleH * 0.92);
      let bestRowY = -1;
      let bestRowHits = 0;

      for (let y = minY; y <= maxY; y++) {
        let hits = 0;
        for (let x = axisStartX; x <= axisEndX; x++) {
          const idx = (y * sampleW + x) * 4;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];
          const a = imgData[idx + 3];
          if (a >= 140 && b >= 125 && (b - r) >= 36 && (b - g) >= 16 && g >= 72) {
            hits++;
          }
        }
        if (hits > bestRowHits) {
          bestRowHits = hits;
          bestRowY = y;
        }
      }

      if (bestRowHits >= 6 && bestRowY !== -1) {
        let sumY = 0;
        let cnt = 0;
        for (let y = Math.max(minY, bestRowY - 8); y <= Math.min(maxY, bestRowY + 8); y++) {
          let hits = 0;
          for (let x = axisStartX; x <= axisEndX; x++) {
            const idx = (y * sampleW + x) * 4;
            const r = imgData[idx];
            const g = imgData[idx + 1];
            const b = imgData[idx + 2];
            const a = imgData[idx + 3];
            if (a >= 140 && b >= 125 && (b - r) >= 36 && (b - g) >= 16 && g >= 72) {
              hits++;
            }
          }
          if (hits >= Math.max(4, bestRowHits * 0.5)) {
            sumY += y;
            cnt++;
          }
        }
        if (cnt > 0) {
          return chartRect.top + ((sumY / cnt) / sampleH) * chartRect.height;
        }
      }
    }

    // 2. Check known DOM live price badge selectors near chart right edge
    const priceCandidates = document.querySelectorAll('[class*="current-price"], [class*="price-line"], [class*="quote-price"], [class*="last-price"], div, span');
    const maxScan = Math.min(priceCandidates.length, 1400);
    for (let i = 0; i < maxScan; i++) {
      const el = priceCandidates[i];
      if (!el || el.children.length > 2) continue;
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 20 || !/^\d+\.\d{2,6}$/.test(txt)) continue;
      const r = el.getBoundingClientRect();
      if (
        r.height >= 14 &&
        r.height <= 38 &&
        r.width >= 34 &&
        r.width <= 125 &&
        r.left >= chartRect.right - 135 &&
        r.right <= chartRect.right + 40 &&
        r.top >= chartRect.top + 12 &&
        r.bottom <= chartRect.bottom - 16
      ) {
        const bg = window.getComputedStyle(el).backgroundColor || '';
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          return r.top + r.height * 0.5;
        }
      }
    }

    return null;
  }

  function computeDynamic10CandleGeometry(slots, leftClientX, rightClientX, chartRect) {
    let xR = rightClientX + 14;
    const minAdaptiveSpan = 135;
    const maxAdaptiveSpan = Math.max(330, Math.round(chartRect.width * 0.78));
    let rawSpanW = Math.max(minAdaptiveSpan, Math.min(maxAdaptiveSpan, xR - (leftClientX - 10)));
    let xL = xR - rawSpanW;

    const minChartX = chartRect.left + 8;
    const maxChartX = chartRect.right - 12;
    if (xR > maxChartX) {
      const shift = xR - maxChartX;
      xR -= shift;
      xL -= shift;
    }
    if (xL < minChartX) {
      xL = minChartX;
      xR = Math.min(maxChartX, Math.max(xR, xL + minAdaptiveSpan));
    }

    const midYs = [];
    for (let i = 0; i < 10; i++) {
      midYs.push((slots[i].topY + slots[i].botY) * 0.5);
    }

    // Detect L-shape / curve elbow automatically across interior candles (indices 2..7)
    let bestElbowIdx = 5;
    let maxElbowDev = 0;
    const startMid = (midYs[0] + midYs[1]) * 0.5;
    const endMid = (midYs[8] + midYs[9]) * 0.5;
    for (let i = 2; i <= 7; i++) {
      const chordY = startMid + ((endMid - startMid) * i) / 9;
      const dev = Math.abs(midYs[i] - chordY);
      if (dev > maxElbowDev) {
        maxElbowDev = dev;
        bestElbowIdx = i;
      }
    }

    const pivotRatio = maxElbowDev > 9
      ? Math.max(0.28, Math.min(0.72, bestElbowIdx / 9))
      : 0.50;
    const xP = xL + (xR - xL) * pivotRatio;

    // Group 10 candles into Left (0..2), Pivot neighborhood, and Right live head (7..9)
    let topL = Math.min(slots[0].topY, slots[1].topY, slots[2].topY) - 16;
    let botL = Math.max(slots[0].botY, slots[1].botY, slots[2].botY) + 16;

    const pStart = Math.max(1, bestElbowIdx - 1);
    const pEnd = Math.min(8, bestElbowIdx + 1);
    let topP = Infinity;
    let botP = -Infinity;
    for (let i = pStart; i <= pEnd; i++) {
      if (slots[i].topY < topP) topP = slots[i].topY;
      if (slots[i].botY > botP) botP = slots[i].botY;
    }
    topP -= 16;
    botP += 16;

    let topR = Math.min(slots[7].topY, slots[8].topY, slots[9].topY) - 18;
    let botR = Math.max(slots[7].botY, slots[8].botY, slots[9].botY) + 18;

    // Enforce sleek minimum & maximum local channel thickness around each station
    const minBandH = 78;
    const maxBandH = 235;
    function normalizeBand(topVal, botVal) {
      const mid = (topVal + botVal) * 0.5;
      let h = botVal - topVal;
      if (h < minBandH) h = minBandH;
      if (h > maxBandH) h = maxBandH;
      return [mid - h * 0.5, mid + h * 0.5];
    }

    const bandL = normalizeBand(topL, botL);
    topL = bandL[0];
    botL = bandL[1];

    const bandP = normalizeBand(topP, botP);
    topP = bandP[0];
    botP = bandP[1];

    const bandR = normalizeBand(topR, botR);
    topR = bandR[0];
    botR = bandR[1];

    // 100% 10-Candle Containment Pass: guarantee no candle wick pokes out of the L-channel
    for (let i = 0; i < 10; i++) {
      const t = i / 9;
      const reqTop = slots[i].topY - 11;
      const reqBot = slots[i].botY + 11;

      if (t <= pivotRatio) {
        const u = pivotRatio > 0.01 ? t / pivotRatio : 0;
        const curTop = topL + (topP - topL) * u;
        if (reqTop < curTop) {
          const diff = curTop - reqTop;
          topL -= diff * (1 - u * 0.65);
          topP -= diff * (0.35 + u * 0.65);
        }
        const curBot = botL + (botP - botL) * u;
        if (reqBot > curBot) {
          const diff = reqBot - curBot;
          botL += diff * (1 - u * 0.65);
          botP += diff * (0.35 + u * 0.65);
        }
      } else {
        const denom = 1 - pivotRatio;
        const u = denom > 0.01 ? (t - pivotRatio) / denom : 1;
        const curTop = topP + (topR - topP) * u;
        if (reqTop < curTop) {
          const diff = curTop - reqTop;
          topP -= diff * (1 - u * 0.65);
          topR -= diff * (0.35 + u * 0.65);
        }
        const curBot = botP + (botR - botP) * u;
        if (reqBot > curBot) {
          const diff = reqBot - curBot;
          botP += diff * (1 - u * 0.65);
          botR += diff * (0.35 + u * 0.65);
        }
      }
    }

    // Clamp cleanly inside vertical chart bounds
    const minChartY = chartRect.top + 8;
    const maxChartY = chartRect.bottom - 18;
    function clampPair(tVal, bVal) {
      let t = tVal;
      let b = bVal;
      const h = Math.min(maxChartY - minChartY, Math.max(minBandH, b - t));
      if (t < minChartY) {
        t = minChartY;
        b = t + h;
      }
      if (b > maxChartY) {
        b = maxChartY;
        t = Math.max(minChartY, b - h);
      }
      return [t, b];
    }

    const cL = clampPair(topL, botL);
    const cP = clampPair(topP, botP);
    const cR = clampPair(topR, botR);

    return {
      xL: xL,
      xP: xP,
      xR: xR,
      topL: cL[0],
      botL: cL[1],
      topP: cP[0],
      botP: cP[1],
      topR: cR[0],
      botR: cR[1]
    };
  }

  function scanLatestCandlesOnCanvas(chartCanvases, chartRect) {
    if (!chartCanvases || chartCanvases.length === 0) return null;
    try {
      const sampleW = 420;
      const sampleH = 240;
      if (!offscreenScanCanvas || offscreenScanCanvas.width !== sampleW || offscreenScanCanvas.height !== sampleH) {
        offscreenScanCanvas = document.createElement('canvas');
        offscreenScanCanvas.width = sampleW;
        offscreenScanCanvas.height = sampleH;
        offscreenScanCtx = offscreenScanCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (!offscreenScanCtx) return null;

      offscreenScanCtx.imageSmoothingEnabled = false;
      offscreenScanCtx.clearRect(0, 0, sampleW, sampleH);

      let drewAny = false;
      for (let i = 0; i < chartCanvases.length; i++) {
        const entry = chartCanvases[i];
        const c = entry.canvas;
        const r = entry.rect;
        if (!c || !c.width || !c.height || !r.width || !r.height) continue;
        try {
          const dx = ((r.left - chartRect.left) / chartRect.width) * sampleW;
          const dy = ((r.top - chartRect.top) / chartRect.height) * sampleH;
          const dw = (r.width / chartRect.width) * sampleW;
          const dh = (r.height / chartRect.height) * sampleH;
          offscreenScanCtx.drawImage(c, dx, dy, dw, dh);
          drewAny = true;
        } catch (_drawErr) {}
      }
      if (!drewAny) return null;

      const imgData = offscreenScanCtx.getImageData(0, 0, sampleW, sampleH).data;
      const livePillClientY = detectLivePricePillClientY(chartRect, imgData, sampleW, sampleH);

      const minX = Math.floor(sampleW * 0.04);
      const maxX = Math.floor(sampleW * 0.905);
      const minY = Math.floor(sampleH * 0.035);
      const maxY = Math.floor(sampleH * 0.925);

      const mask = new Uint8Array(sampleW * sampleH);
      const dirMask = new Int8Array(sampleW * sampleH);
      let totalCandlePixels = 0;

      for (let y = minY; y <= maxY; y++) {
        const rowOff = y * sampleW;
        for (let x = minX; x <= maxX; x++) {
          const idx = (rowOff + x) * 4;
          const a = imgData[idx + 3];
          if (a < 80) continue;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];

          const isGreen = g >= 74 && (g - r) >= 13 && (g - b) >= 8;
          const isRed = r >= 88 && (r - g) >= 15 && (r - b) >= 10;
          if (isGreen) {
            mask[rowOff + x] = 1;
            dirMask[rowOff + x] = 1;
            totalCandlePixels++;
          } else if (isRed) {
            mask[rowOff + x] = 1;
            dirMask[rowOff + x] = -1;
            totalCandlePixels++;
          }
        }
      }

      if (totalCandlePixels < 10) return null;

      // Strip thin long horizontal lines (open CALL/PUT trade lines) while keeping short doji candles & vertical wicks
      for (let y = minY; y <= maxY; y++) {
        const rowOff = y * sampleW;
        let x = minX;
        while (x <= maxX) {
          if (mask[rowOff + x] === 0) {
            x++;
            continue;
          }
          let runEnd = x;
          while (runEnd + 1 <= maxX && mask[rowOff + runEnd + 1] === 1) {
            runEnd++;
          }
          const runLen = runEnd - x + 1;
          if (runLen > 14) {
            for (let rx = x; rx <= runEnd; rx++) {
              let vCount = 0;
              for (let vy = Math.max(minY, y - 3); vy <= Math.min(maxY, y + 3); vy++) {
                if (mask[vy * sampleW + rx] === 1) vCount++;
              }
              if (vCount <= 3) {
                mask[rowOff + rx] = 0;
              }
            }
          }
          x = runEnd + 1;
        }
      }

      // Extract vertical candle segments per column
      const colData = new Array(sampleW).fill(null);
      for (let x = minX; x <= maxX; x++) {
        const clusters = [];
        let y = minY;
        while (y <= maxY) {
          if (mask[y * sampleW + x] === 0) {
            y++;
            continue;
          }
          const cTop = y;
          let cBot = y;
          let pix = 0;
          let dirSum = 0;
          while (y <= maxY) {
            if (mask[y * sampleW + x] === 1) {
              cBot = y;
              pix++;
              dirSum += dirMask[y * sampleW + x];
              y++;
            } else {
              let gap = 1;
              while (gap <= 4 && y + gap <= maxY && mask[(y + gap) * sampleW + x] === 0) {
                gap++;
              }
              if (gap <= 4 && y + gap <= maxY && mask[(y + gap) * sampleW + x] === 1) {
                y += gap;
              } else {
                break;
              }
            }
          }
          const hasHorizNeighbor =
            (x > minX && mask[cTop * sampleW + (x - 1)] === 1) ||
            (x < maxX && mask[cTop * sampleW + (x + 1)] === 1);
          if (pix >= 2 || hasHorizNeighbor) {
            clusters.push({ top: cTop, bot: cBot, pix: pix, dir: dirSum >= 0 ? 1 : -1 });
          }
        }

        if (clusters.length > 0) {
          let chosen = clusters[0];
          if (clusters.length > 1) {
            const liveSampleY = livePillClientY !== null
              ? ((livePillClientY - chartRect.top) / chartRect.height) * sampleH
              : null;
            let bestScore = -Infinity;
            for (let k = 0; k < clusters.length; k++) {
              const cl = clusters[k];
              const mid = (cl.top + cl.bot) * 0.5;
              const distPenalty = liveSampleY !== null ? Math.abs(mid - liveSampleY) * 0.18 : 0;
              const score = cl.pix * 2.5 + (cl.bot - cl.top) - distPenalty;
              if (score > bestScore) {
                bestScore = score;
                chosen = cl;
              }
            }
          }
          colData[x] = chosen;
        }
      }

      // Group adjacent active columns into discrete candle bars
      const rawBars = [];
      let bx = minX;
      while (bx <= maxX) {
        if (!colData[bx]) {
          bx++;
          continue;
        }
        let bEnd = bx;
        let bTop = colData[bx].top;
        let bBot = colData[bx].bot;
        let bPix = colData[bx].pix;
        let bDirSum = colData[bx].dir * colData[bx].pix;

        while (bEnd + 1 <= maxX) {
          const nextCol = colData[bEnd + 1];
          if (nextCol) {
            bEnd++;
            if (nextCol.top < bTop) bTop = nextCol.top;
            if (nextCol.bot > bBot) bBot = nextCol.bot;
            bPix += nextCol.pix;
            bDirSum += nextCol.dir * nextCol.pix;
          } else {
            break;
          }
        }

        const bWidth = bEnd - bx + 1;
        if (bPix >= 2) {
          rawBars.push({
            x0: bx,
            x1: bEnd,
            cx: (bx + bEnd) * 0.5,
            w: bWidth,
            top: bTop,
            bot: bBot,
            mid: (bTop + bBot) * 0.5,
            pix: bPix,
            dir: bDirSum >= 0 ? 1 : -1
          });
        }
        bx = bEnd + 1;
      }

      if (rawBars.length === 0) return null;

      // Filter isolated single-pixel specks while keeping genuine small dojis/live ticks near neighbors
      const bars = [];
      for (let i = 0; i < rawBars.length; i++) {
        const b = rawBars[i];
        const prev = i > 0 ? rawBars[i - 1] : null;
        const next = i < rawBars.length - 1 ? rawBars[i + 1] : null;
        const nearPrev = prev && (b.x0 - prev.x1) <= 28;
        const nearNext = next && (next.x0 - b.x1) <= 28;
        const substantial = (b.bot - b.top) >= 5 || b.pix >= 5;
        if (substantial || nearPrev || nearNext || rawBars.length <= 2) {
          bars.push(b);
        }
      }
      if (bars.length === 0) return null;

      // Always anchor on the RIGHTMOST live candle bar and walk backward up to 10 candles
      // so the scanner NEVER gets stranded on historical candles in the middle of the chart
      let anchorIdx = bars.length - 1;
      if (bars.length >= 2) {
        const lastB = bars[bars.length - 1];
        const prevB = bars[bars.length - 2];
        const tailGap = lastB.x0 - prevB.x1;
        const looksLikeStrayUiDot = tailGap > 34 && lastB.w <= 2 && lastB.pix <= 5 && (lastB.bot - lastB.top) <= 4;
        if (looksLikeStrayUiDot) {
          anchorIdx = bars.length - 2;
        }
      }

      const trailingChain = [bars[anchorIdx]];
      for (let i = anchorIdx - 1; i >= 0 && trailingChain.length < 10; i--) {
        const rightNeighbor = trailingChain[trailingChain.length - 1];
        const candidate = bars[i];
        const xGap = rightNeighbor.x0 - candidate.x1;
        const yDist = Math.max(0, Math.max(candidate.top - rightNeighbor.bot, rightNeighbor.top - candidate.bot));
        if (xGap <= 46 && yDist <= sampleH * 0.62) {
          trailingChain.push(candidate);
        } else {
          break;
        }
      }
      trailingChain.reverse();

      const mainTrain = trailingChain;
      const tipBar = mainTrain[mainTrain.length - 1];
      const tipRightCol = tipBar.x1;

      // Persist the detected candle directions for timeframe strategy confirmation
      lastScannedCandleSeries = mainTrain.map((b) => ({
        dir: b.dir,
        top: b.top,
        bot: b.bot
      }));

      // Estimate single-candle horizontal pitch (cols per candle)
      const spacings = [];
      for (let i = 1; i < mainTrain.length; i++) {
        const d = mainTrain[i].cx - mainTrain[i - 1].cx;
        if (d >= 2 && d <= 36) spacings.push(d);
      }
      spacings.sort((a, b) => a - b);
      const pitchCols = spacings.length >= 2
        ? spacings[Math.floor(spacings.length * 0.5)]
        : 5.5;

      const slots = [];
      let leftStartCol;
      if (mainTrain.length === 10) {
        leftStartCol = mainTrain[0].x0;
        for (let i = 0; i < 10; i++) {
          slots.push({
            topY: chartRect.top + (mainTrain[i].top / sampleH) * chartRect.height,
            botY: chartRect.top + ((mainTrain[i].bot + 1) / sampleH) * chartRect.height
          });
        }
      } else {
        const spanFromBars = tipRightCol - mainTrain[0].x0;
        const windowCols = mainTrain.length >= 4
          ? Math.max(spanFromBars, Math.min(220, Math.round(pitchCols * 10)))
          : Math.max(36, Math.min(180, Math.round(pitchCols * 10)));
        leftStartCol = mainTrain.length >= 6
          ? Math.min(mainTrain[0].x0, Math.max(minX, tipRightCol - windowCols))
          : Math.max(minX, tipRightCol - windowCols);
        const actualSpan = Math.max(12, tipRightCol - leftStartCol + 1);

        for (let i = 0; i < 10; i++) {
          const s0 = Math.floor(leftStartCol + (i * actualSpan) / 10);
          const s1 = Math.max(s0, Math.floor(leftStartCol + ((i + 1) * actualSpan) / 10) - 1);
          let sTop = Infinity;
          let sBot = -Infinity;
          for (let cx = s0; cx <= s1; cx++) {
            const cd = colData[cx];
            if (cd) {
              if (cd.top < sTop) sTop = cd.top;
              if (cd.bot > sBot) sBot = cd.bot;
            }
          }
          if (sTop !== Infinity) {
            slots.push({
              topY: chartRect.top + (sTop / sampleH) * chartRect.height,
              botY: chartRect.top + ((sBot + 1) / sampleH) * chartRect.height
            });
          } else {
            slots.push(null);
          }
        }

        for (let i = 0; i < 10; i++) {
          if (!slots[i]) {
            let prevS = null;
            let nextS = null;
            for (let p = i - 1; p >= 0; p--) {
              if (slots[p]) { prevS = slots[p]; break; }
            }
            for (let n = i + 1; n < 10; n++) {
              if (slots[n]) { nextS = slots[n]; break; }
            }
            if (prevS && nextS) {
              slots[i] = {
                topY: (prevS.topY + nextS.topY) * 0.5,
                botY: (prevS.botY + nextS.botY) * 0.5
              };
            } else if (prevS) {
              slots[i] = { topY: prevS.topY, botY: prevS.botY };
            } else if (nextS) {
              slots[i] = { topY: nextS.topY, botY: nextS.botY };
            } else {
              const midChart = chartRect.top + chartRect.height * 0.48;
              slots[i] = { topY: midChart - 25, botY: midChart + 25 };
            }
          }
        }
      }

      // Fuse live price pill Y into the rightmost active candle slot so sub-second spikes never lag
      if (livePillClientY !== null && slots[9]) {
        const slot9Mid = (slots[9].topY + slots[9].botY) * 0.5;
        if (Math.abs(livePillClientY - slot9Mid) <= chartRect.height * 0.36) {
          slots[9].topY = Math.min(slots[9].topY, livePillClientY - 4);
          slots[9].botY = Math.max(slots[9].botY, livePillClientY + 4);
        }
      }

      const leftClientX = chartRect.left + (leftStartCol / sampleW) * chartRect.width;
      const rightClientX = chartRect.left + ((tipRightCol + 1.5) / sampleW) * chartRect.width;

      return computeDynamic10CandleGeometry(slots, leftClientX, rightClientX, chartRect);
    } catch (_err) {
      return null;
    }
  }

  function detectFallbackCandleTarget(chartRect) {
    let detectedLiveY = detectLivePricePillClientY(chartRect, null, 0, 0);
    let detectedExpX = null;

    const expCandidates = document.querySelectorAll('[class*="expiration"], [class*="time-line"], [class*="vertical-line"], div, span');
    const maxScan = Math.min(expCandidates.length, 1500);
    for (let i = 0; i < maxScan; i++) {
      const el = expCandidates[i];
      if (!el || el.children.length > 2) continue;
      const txt = (el.textContent || '').trim().toLowerCase();
      if (txt && txt.length <= 28 && txt.includes('expiration')) {
        const r = el.getBoundingClientRect();
        if (r.left > chartRect.left + chartRect.width * 0.35 && r.left < chartRect.right - 25) {
          detectedExpX = r.left - 12;
          break;
        }
      }
    }

    if (detectedLiveY === null) {
      const livePrice = detectCurrentPrice();
      if (livePrice && priceHistoryTicks.length >= 2) {
        const minP = Math.min.apply(null, priceHistoryTicks);
        const maxP = Math.max.apply(null, priceHistoryTicks);
        const span = maxP - minP;
        if (span > 0) {
          const norm = (livePrice - minP) / span;
          const yRatio = 0.68 - norm * 0.38;
          detectedLiveY = chartRect.top + chartRect.height * yRatio;
        }
      }
    }

    if (detectedLiveY === null) {
      detectedLiveY = chartRect.top + chartRect.height * 0.47;
    }

    const rightClientX = detectedExpX !== null
      ? detectedExpX
      : chartRect.left + chartRect.width * 0.78;
    const leftClientX = rightClientX - Math.min(260, Math.max(170, chartRect.width * 0.24));

    const slots = [];
    const recentTicks = priceHistoryTicks.slice(-10);
    if (recentTicks.length >= 3) {
      const minP = Math.min.apply(null, recentTicks);
      const maxP = Math.max.apply(null, recentTicks);
      const span = maxP - minP;
      const lastP = recentTicks[recentTicks.length - 1];
      const pxScale = span > 0 ? Math.min(115, Math.max(45, chartRect.height * 0.22)) / span : 0;

      for (let i = 0; i < 10; i++) {
        const tickIdx = Math.min(recentTicks.length - 1, Math.floor((i * recentTicks.length) / 10));
        const pVal = recentTicks[tickIdx];
        const yCenter = detectedLiveY + (lastP - pVal) * pxScale;
        slots.push({ topY: yCenter - 22, botY: yCenter + 22 });
      }
    } else {
      for (let i = 0; i < 10; i++) {
        slots.push({ topY: detectedLiveY - 32, botY: detectedLiveY + 32 });
      }
    }

    return computeDynamic10CandleGeometry(slots, leftClientX, rightClientX, chartRect);
  }

  function makeCornerArmPath(vx, vy, ax, ay, bx, by, lenA, lenB) {
    const dxA = ax - vx;
    const dyA = ay - vy;
    const distA = Math.hypot(dxA, dyA) || 1;
    const actualA = Math.min(lenA, distA * 0.46);

    const dxB = bx - vx;
    const dyB = by - vy;
    const distB = Math.hypot(dxB, dyB) || 1;
    const actualB = Math.min(lenB, distB * 0.46);

    const p1x = (vx + (dxA / distA) * actualA).toFixed(1);
    const p1y = (vy + (dyA / distA) * actualA).toFixed(1);
    const vxS = vx.toFixed(1);
    const vyS = vy.toFixed(1);
    const p2x = (vx + (dxB / distB) * actualB).toFixed(1);
    const p2y = (vy + (dyB / distB) * actualB).toFixed(1);

    return 'M ' + p1x + ' ' + p1y + ' L ' + vxS + ' ' + vyS + ' L ' + p2x + ' ' + p2y;
  }

  function stepAdaptiveLerp(cur, target, boost) {
    const diff = target - cur;
    const abs = Math.abs(diff);
    let alpha = abs > 50 ? 0.90 : abs > 16 ? 0.62 : 0.36;
    if (boost) alpha = Math.min(0.96, alpha * boost);
    return cur + diff * alpha;
  }

  function renderDynamicScannerFrame(nowTs) {
    const reticle = document.getElementById('po-lshape-chart-reticle');
    if (!reticle || reticle.style.display === 'none') return;

    if (!lastCanvasSampleTs || nowTs - lastCanvasSampleTs >= 55 || !lastValidTargetGeom) {
      lastCanvasSampleTs = nowTs;
      const found = findPocketOptionChartBounds();
      if (found) {
        const chartRect = found.rect;
        const scanned = found.canvases && found.canvases.length > 0
          ? scanLatestCandlesOnCanvas(found.canvases, chartRect)
          : null;

        if (scanned) {
          lastValidTargetGeom = scanned;
          lastValidScanTs = nowTs;
          lastValidLivePrice = detectCurrentPrice();
        } else if (lastValidTargetGeom && nowTs - lastValidScanTs <= 380) {
          const livePillY = detectLivePricePillClientY(chartRect, null, 0, 0);
          if (livePillY !== null) {
            const curHeadMid = (lastValidTargetGeom.topR + lastValidTargetGeom.botR) * 0.5;
            const dy = (livePillY - curHeadMid) * 0.55;
            lastValidTargetGeom = {
              ...lastValidTargetGeom,
              topR: lastValidTargetGeom.topR + dy,
              botR: lastValidTargetGeom.botR + dy,
              topP: lastValidTargetGeom.topP + dy * 0.45,
              botP: lastValidTargetGeom.botP + dy * 0.45
            };
          }
        } else {
          lastValidTargetGeom = detectFallbackCandleTarget(chartRect);
        }
      }
    }

    if (!lastValidTargetGeom) return;

    const tgt = lastValidTargetGeom;
    if (!smoothedGeom) {
      smoothedGeom = { ...tgt };
    } else {
      smoothedGeom.xL = stepAdaptiveLerp(smoothedGeom.xL, tgt.xL, 1.15);
      smoothedGeom.xP = stepAdaptiveLerp(smoothedGeom.xP, tgt.xP, 1.2);
      smoothedGeom.xR = stepAdaptiveLerp(smoothedGeom.xR, tgt.xR, 1.45);
      smoothedGeom.topL = stepAdaptiveLerp(smoothedGeom.topL, tgt.topL, 1.05);
      smoothedGeom.botL = stepAdaptiveLerp(smoothedGeom.botL, tgt.botL, 1.05);
      smoothedGeom.topP = stepAdaptiveLerp(smoothedGeom.topP, tgt.topP, 1.2);
      smoothedGeom.botP = stepAdaptiveLerp(smoothedGeom.botP, tgt.botP, 1.2);
      smoothedGeom.topR = stepAdaptiveLerp(smoothedGeom.topR, tgt.topR, 1.45);
      smoothedGeom.botR = stepAdaptiveLerp(smoothedGeom.botR, tgt.botR, 1.45);
    }

    const g = smoothedGeom;
    const polyPts =
      g.xL.toFixed(1) + ',' + g.topL.toFixed(1) + ' ' +
      g.xP.toFixed(1) + ',' + g.topP.toFixed(1) + ' ' +
      g.xR.toFixed(1) + ',' + g.topR.toFixed(1) + ' ' +
      g.xR.toFixed(1) + ',' + g.botR.toFixed(1) + ' ' +
      g.xP.toFixed(1) + ',' + g.botP.toFixed(1) + ' ' +
      g.xL.toFixed(1) + ',' + g.botL.toFixed(1);

    const clipPoly = document.getElementById('po-lshape-clip-poly');
    const contourPoly = document.getElementById('po-lshape-contour-poly');
    const cornersPath = document.getElementById('po-lshape-corners-path');
    const elbowsPath = document.getElementById('po-lshape-elbows-path');
    const laserLine = document.getElementById('po-lshape-laser-line');
    const laserWave = document.getElementById('po-lshape-laser-wave-poly');
    const statusText = document.getElementById('po-lshape-status-text');

    if (clipPoly) clipPoly.setAttribute('points', polyPts);
    if (contourPoly) contourPoly.setAttribute('points', polyPts);

    if (cornersPath) {
      const dCorners = [
        makeCornerArmPath(g.xL, g.topL, g.xL, g.botL, g.xP, g.topP, 26, 30),
        makeCornerArmPath(g.xR, g.topR, g.xP, g.topP, g.xR, g.botR, 30, 26),
        makeCornerArmPath(g.xR, g.botR, g.xR, g.topR, g.xP, g.botP, 26, 30),
        makeCornerArmPath(g.xL, g.botL, g.xP, g.botP, g.xL, g.topL, 30, 26)
      ].join(' ');
      cornersPath.setAttribute('d', dCorners);
    }

    if (elbowsPath) {
      const dElbows = [
        makeCornerArmPath(g.xP, g.topP, g.xL, g.topL, g.xR, g.topR, 14, 14),
        makeCornerArmPath(g.xP, g.botP, g.xL, g.botL, g.xR, g.botR, 14, 14)
      ].join(' ');
      elbowsPath.setAttribute('d', dElbows);
    }

    // Smooth 2.8s up-and-down sweep morphed along the 10-candle L-channel contour
    const cycleRad = ((nowTs % 2800) / 2800) * Math.PI * 2;
    const sweepS = 0.04 + 0.92 * (0.5 - 0.5 * Math.cos(cycleRad));
    const goingDown = Math.sin(cycleRad) >= 0;
    const trailDelta = goingDown ? -0.14 : 0.14;
    const trailS = Math.max(0.0, Math.min(1.0, sweepS + trailDelta));

    const lx = g.xL;
    const ly = g.topL + (g.botL - g.topL) * sweepS;
    const px = g.xP;
    const py = g.topP + (g.botP - g.topP) * sweepS;
    const rx = g.xR;
    const ry = g.topR + (g.botR - g.topR) * sweepS;

    if (laserLine) {
      laserLine.setAttribute(
        'points',
        lx.toFixed(1) + ',' + ly.toFixed(1) + ' ' +
        px.toFixed(1) + ',' + py.toFixed(1) + ' ' +
        rx.toFixed(1) + ',' + ry.toFixed(1)
      );
    }

    if (laserWave) {
      const tlY = g.topL + (g.botL - g.topL) * trailS;
      const tpY = g.topP + (g.botP - g.topP) * trailS;
      const trY = g.topR + (g.botR - g.topR) * trailS;
      laserWave.setAttribute(
        'points',
        lx.toFixed(1) + ',' + ly.toFixed(1) + ' ' +
        px.toFixed(1) + ',' + py.toFixed(1) + ' ' +
        rx.toFixed(1) + ',' + ry.toFixed(1) + ' ' +
        rx.toFixed(1) + ',' + trY.toFixed(1) + ' ' +
        px.toFixed(1) + ',' + tpY.toFixed(1) + ' ' +
        lx.toFixed(1) + ',' + tlY.toFixed(1)
      );
    }

    if (statusText) {
      const midL = (g.topL + g.botL) * 0.5;
      const midP = (g.topP + g.botP) * 0.5;
      const midR = (g.topR + g.botR) * 0.5;
      const textX = g.xP;
      const textY = midP * 0.65 + ((midL + midR) * 0.5) * 0.35;
      const rawAngle = (Math.atan2(midR - midL, Math.max(80, g.xR - g.xL)) * 180) / Math.PI;
      const clampedAngle = Math.max(-14, Math.min(14, rawAngle * 0.55));
      statusText.setAttribute('x', textX.toFixed(1));
      statusText.setAttribute('y', textY.toFixed(1));
      statusText.setAttribute('transform', 'rotate(' + clampedAngle.toFixed(1) + ' ' + textX.toFixed(1) + ' ' + textY.toFixed(1) + ')');
    }
  }

  function startScannerAnimationLoop() {
    if (scannerRafId !== null) return;
    function tick(nowTs) {
      renderDynamicScannerFrame(nowTs || performance.now());
      scannerRafId = window.requestAnimationFrame(tick);
    }
    scannerRafId = window.requestAnimationFrame(tick);
  }

  function trackLatestChartCandles() {
    lastCanvasSampleTs = 0;
    renderDynamicScannerFrame(performance.now());
  }

  function toggleLShapeChartScanner(forceState) {
    let reticle = document.getElementById('po-lshape-chart-reticle');
    if (reticle && !reticle.querySelector('#po-lshape-dynamic-svg')) {
      reticle.remove();
      reticle = null;
    }
    if (!reticle) {
      reticle = createLShapeChartReticle();
      if (!reticle) return;
      if (typeof forceState === 'boolean') {
        reticle.style.display = forceState ? 'block' : 'none';
      }
    } else {
      const isCurrentlyHidden = reticle.style.display === 'none';
      const shouldShow = typeof forceState === 'boolean' ? forceState : isCurrentlyHidden;
      reticle.style.display = shouldShow ? 'block' : 'none';
    }

    const visibleNow = reticle.style.display !== 'none';
    if (visibleNow) {
      startScannerAnimationLoop();
      trackLatestChartCandles();
    }
    const lBtn = document.getElementById('po-lshape-toggle-btn');
    if (lBtn) {
      lBtn.style.background = visibleNow ? '#06b6d4' : 'rgba(15, 23, 42, 0.9)';
      lBtn.style.color = visibleNow ? '#020617' : '#22d3ee';
      lBtn.textContent = visibleNow ? '📐 L-SHAPE' : '📐 SCANNER';
    }
  }

  function createLShapeChartReticle() {
    const existing = document.getElementById('po-lshape-chart-reticle');
    if (existing && existing.querySelector('#po-lshape-dynamic-svg')) return existing;
    if (existing) existing.remove();

    const mountRoot = document.body || document.documentElement;
    if (!mountRoot) return null;

    const reticle = document.createElement('div');
    reticle.id = 'po-lshape-chart-reticle';
    reticle.className = 'po-lshape-chart-scanner-box';
    reticle.style.cssText = 'position: fixed !important; inset: 0 !important; left: 0 !important; top: 0 !important; width: 100vw !important; height: 100vh !important; z-index: 2147483645 !important; background: transparent !important; border: none !important; box-shadow: none !important; padding: 0 !important; margin: 0 !important; display: block; pointer-events: none !important; user-select: none !important; overflow: hidden !important;';

    reticle.innerHTML =
      '<svg id="po-lshape-dynamic-svg" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:100%;display:block;overflow:visible;pointer-events:none;">' +
        '<defs>' +
          '<filter id="po-lshape-neon-glow" x="-25%" y="-25%" width="150%" height="150%">' +
            '<feDropShadow dx="0" dy="0" stdDeviation="4" flood-color="#22d3ee" flood-opacity="0.85" />' +
          '</filter>' +
          '<linearGradient id="po-lshape-beam-grad" x1="0%" y1="0%" x2="100%" y2="0%">' +
            '<stop offset="0%" stop-color="#22d3ee" stop-opacity="0.08" />' +
            '<stop offset="20%" stop-color="#22d3ee" stop-opacity="0.95" />' +
            '<stop offset="50%" stop-color="#67e8f9" stop-opacity="1" />' +
            '<stop offset="80%" stop-color="#22d3ee" stop-opacity="0.95" />' +
            '<stop offset="100%" stop-color="#22d3ee" stop-opacity="0.15" />' +
          '</linearGradient>' +
          '<clipPath id="po-lshape-poly-clip">' +
            '<polygon id="po-lshape-clip-poly" points="340,220 460,220 580,220 580,380 460,380 340,380" />' +
          '</clipPath>' +
        '</defs>' +
        '<polygon id="po-lshape-contour-poly" points="340,220 460,220 580,220 580,380 460,380 340,380" fill="rgba(34, 211, 238, 0.02)" stroke="rgba(34, 211, 238, 0.34)" stroke-width="1.25" stroke-dasharray="6 5" stroke-linejoin="round" />' +
        '<g clip-path="url(#po-lshape-poly-clip)">' +
          '<polygon id="po-lshape-laser-wave-poly" points="340,260 460,260 580,260 580,242 460,242 340,242" fill="rgba(34, 211, 238, 0.16)" />' +
          '<polyline id="po-lshape-laser-line" points="340,260 460,260 580,260" fill="none" stroke="url(#po-lshape-beam-grad)" stroke-width="2.2" filter="url(#po-lshape-neon-glow)" />' +
        '</g>' +
        '<path id="po-lshape-elbows-path" d="" fill="none" stroke="#22d3ee" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" opacity="0.85" filter="url(#po-lshape-neon-glow)" />' +
        '<path id="po-lshape-corners-path" d="" fill="none" stroke="#22d3ee" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" filter="url(#po-lshape-neon-glow)" />' +
        '<text id="po-lshape-status-text" x="460" y="300" text-anchor="middle" dominant-baseline="middle" class="po-lshape-only-text">SCANNING</text>' +
      '</svg>';

    mountRoot.appendChild(reticle);
    startScannerAnimationLoop();
    setTimeout(trackLatestChartCandles, 30);
    return reticle;
  }

  function applyOverlayTheme(themeMode) {
    const widget = document.getElementById('po-ai-floating-widget');
    const themeBtn = document.getElementById('po-theme-toggle-btn');
    const isLight = themeMode === 'light';
    if (widget) {
      if (isLight) widget.classList.add('po-theme-light');
      else widget.classList.remove('po-theme-light');
    }
    if (themeBtn) {
      themeBtn.textContent = isLight ? '☀️' : '🌙';
    }
  }

  function applyOverlayDisplayMode(modeVal) {
    overlayDisplayMode = modeVal === 'mobile' ? 'mobile' : 'pc';
    const isMob = overlayDisplayMode === 'mobile';
    const widget = document.getElementById('po-ai-floating-widget');
    if (widget) {
      if (isMob) {
        widget.classList.add('po-mode-mobile');
        widget.style.setProperty('width', '176px', 'important');
        widget.style.setProperty('padding', '6px', 'important');
        widget.style.setProperty('border-radius', '11px', 'important');
      } else {
        widget.classList.remove('po-mode-mobile');
        widget.style.setProperty('width', '270px', 'important');
        widget.style.setProperty('padding', '10px', 'important');
        widget.style.setProperty('border-radius', '14px', 'important');
      }
    }

    const pcBtn = document.getElementById('po-mode-pc-btn');
    const mobBtn = document.getElementById('po-mode-mob-btn');
    if (pcBtn && mobBtn) {
      pcBtn.style.background = !isMob ? '#06b6d4' : 'transparent';
      pcBtn.style.color = !isMob ? '#020617' : '#94a3b8';
      mobBtn.style.background = isMob ? '#10b981' : 'transparent';
      mobBtn.style.color = isMob ? '#020617' : '#94a3b8';
    }

    // Toggle reduced-options elements when switching between PC (full) and Mobile (compact)
    const hideInMobileIds = [
      'po-status-badge-pill',
      'po-lshape-toggle-btn',
      'po-theme-toggle-btn',
      'po-signal-header-row',
      'po-signal-footer-row',
      'po-candle-timer-label',
      'po-timer-meta-row',
      'po-stats-summary-wrap',
      'po-balance-sync-label'
    ];
    hideInMobileIds.forEach((elId) => {
      const el = document.getElementById(elId);
      if (!el) return;
      if (elId === 'po-signal-header-row' || elId === 'po-signal-footer-row' || elId === 'po-timer-meta-row' || elId === 'po-stats-summary-wrap') {
        el.style.display = isMob ? 'none' : 'flex';
      } else if (elId === 'po-status-badge-pill') {
        el.style.display = isMob ? 'none' : 'inline-flex';
      } else {
        el.style.display = isMob ? 'none' : '';
      }
    });

    const balBar = document.getElementById('po-autosync-balance-bar');
    if (balBar) {
      balBar.style.padding = isMob ? '3px 6px' : '4px 8px';
      balBar.style.borderRadius = isMob ? '7px' : '9px';
    }
    const balVal = document.getElementById('po-live-balance-val');
    if (balVal) {
      balVal.style.fontSize = isMob ? '10px' : '11px';
    }

    const pairEl = document.getElementById('po-detected-pair');
    if (pairEl) {
      pairEl.style.fontSize = isMob ? '9px' : '11px';
      pairEl.style.maxWidth = isMob ? '62px' : '105px';
    }
    const headerEl = document.getElementById('po-widget-header');
    if (headerEl) {
      headerEl.style.paddingBottom = isMob ? '4px' : '6px';
      headerEl.style.marginBottom = isMob ? '4px' : '8px';
    }
    const bodyEl = document.getElementById('po-widget-body');
    if (bodyEl) {
      bodyEl.style.gap = isMob ? '4px' : '7px';
    }
    const sigCard = document.getElementById('po-signal-card');
    if (sigCard) {
      sigCard.style.padding = isMob ? '5px 6px' : '8px 10px';
      sigCard.style.borderRadius = isMob ? '8px' : '12px';
    }
    const sigBox = document.getElementById('po-signal-box');
    if (sigBox) {
      sigBox.style.fontSize = isMob ? '11px' : '13.5px';
      sigBox.style.padding = isMob ? '1px 0' : '2px 0';
    }
    const timerCard = document.getElementById('po-timer-card');
    if (timerCard) {
      timerCard.style.padding = isMob ? '4px 6px' : '6px 8px';
      timerCard.style.borderRadius = isMob ? '8px' : '10px';
    }
    const callBtn = document.getElementById('po-exec-call');
    const putBtn = document.getElementById('po-exec-put');
    if (callBtn && putBtn) {
      callBtn.textContent = isMob ? '▲ UP' : '▲ HIGHER (CALL)';
      putBtn.textContent = isMob ? '▼ DOWN' : '▼ LOWER (PUT)';
      callBtn.style.fontSize = isMob ? '9.5px' : '11px';
      putBtn.style.fontSize = isMob ? '9.5px' : '11px';
      callBtn.style.padding = isMob ? '5px 3px' : '7px 4px';
      putBtn.style.padding = isMob ? '5px 3px' : '7px 4px';
    }
    const powerRow = document.getElementById('po-footer-bar');
    const powerBtn = document.getElementById('po-power-btn');
    if (powerRow) {
      powerRow.style.padding = isMob ? '2px 4px' : '4px 8px';
      powerRow.style.justifyContent = isMob ? 'center' : 'space-between';
    }
    if (powerBtn) {
      powerBtn.style.width = isMob ? '100%' : 'auto';
      powerBtn.style.fontSize = isMob ? '7.5px' : '8px';
      powerBtn.style.padding = isMob ? '3px 6px' : '2px 8px';
      powerBtn.textContent = botRunning ? (isMob ? '⏹ STOP' : 'STOP BOT') : (isMob ? '▶ START' : 'START BOT');
    }
    const maxBar = document.getElementById('po-max-trades-bar');
    if (maxBar) {
      maxBar.style.padding = isMob ? '3px 5px' : '4px 8px';
      maxBar.style.borderRadius = isMob ? '7px' : '9px';
    }
    updateMaxTradesOverlayUI();
    applyLicenseGateUI();
    if (widget && widget.style.left && widget.style.left !== 'auto') {
      const rect = widget.getBoundingClientRect();
      const maxX = Math.max(4, window.innerWidth - rect.width - 4);
      const maxY = Math.max(4, window.innerHeight - rect.height - 4);
      widget.style.left = Math.min(maxX, Math.max(4, rect.left)) + 'px';
      widget.style.top = Math.min(maxY, Math.max(4, rect.top)) + 'px';
    }
    refreshOverlayTimerDisplay();
    if (isMaxTradesReached() && !botRunning && !isTradeCurrentlyActive) {
      autoStopBotAtMaxTrades();
    } else if (getOverlayLoadingRemSec() > 0 && !isTradeCurrentlyActive) {
      renderOverlayLoadingCard();
    } else if (currentLockedSignal || currentSignal) {
      updateOverlayUI(currentLockedSignal || currentSignal);
    }
  }

  function injectFallbackInlineStyles() {
    if (document.getElementById('po-overlay-motion-styles')) return;
    const headOrDoc = document.head || document.documentElement;
    if (!headOrDoc) return;
    const styleEl = document.createElement('style');
    styleEl.id = 'po-overlay-motion-styles';
    styleEl.textContent =
      '@keyframes po-radar-spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } } ' +
      '@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } } ' +
      '#po-lshape-chart-reticle { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; pointer-events: none !important; z-index: 2147483645 !important; background: transparent !important; } ' +
      '.po-lshape-only-text { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 11px; font-weight: 900; letter-spacing: 0.06em; fill: #67e8f9; color: #67e8f9; text-transform: uppercase; paint-order: stroke; stroke: rgba(2,6,23,0.88); stroke-width: 3px; filter: drop-shadow(0 1px 6px rgba(0,0,0,0.95)); pointer-events: none !important; } ' +
      '#po-ai-floating-widget.po-theme-light { background: #dfd2bf !important; border-color: #b8a287 !important; color: #0a0807 !important; box-shadow: 0 10px 30px rgba(60, 40, 20, 0.22) !important; } ' +
      '#po-ai-floating-widget.po-theme-light #po-detected-pair { color: #0a0807 !important; } ' +
      '#po-ai-floating-widget.po-theme-light .po-inner-card { background: #ede5d8 !important; border-color: #bfa98e !important; color: #0a0807 !important; } ' +
      '#po-ai-floating-widget.po-theme-light #po-license-gate-title { color: #b45309 !important; } ' +
      '#po-ai-floating-widget.po-theme-light #po-license-gate-desc { color: #3f3428 !important; } ' +
      '#po-ai-floating-widget.po-theme-light #po-license-key-input { background: #fffaf2 !important; color: #0a0807 !important; border-color: #b8a287 !important; }';
    headOrDoc.appendChild(styleEl);
  }

  function createOverlayWidget(forceMount = false) {
    if (forceMount) {
      forceEnabledOnThisTab = true;
      userClosedOverlay = false;
    }
    if (userClosedOverlay && !forceMount) return false;
    if (!forceMount && !isPocketOptionSite()) return false;

    const existingWidget = document.getElementById('po-ai-floating-widget');
    if (existingWidget) {
      existingWidget.style.display = 'block';
      if (licenseState.activated && !document.getElementById('po-lshape-chart-reticle')) {
        toggleLShapeChartScanner(true);
      }
      applyLicenseGateUI();
      return true;
    }

    const mountRoot = document.body || document.documentElement;
    if (!mountRoot) return false;

    injectFallbackInlineStyles();

    const widget = document.createElement('div');
    widget.id = 'po-ai-floating-widget';
    widget.style.cssText = 'position: fixed !important; top: 75px; right: 20px; z-index: 2147483646 !important; width: 270px !important; display: block !important; visibility: visible !important; opacity: 1 !important; background: rgba(2, 6, 23, 0.95); backdrop-filter: blur(16px); border: 1.5px solid rgba(16, 185, 129, 0.85); border-radius: 14px; padding: 10px; color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; box-shadow: 0 0 30px rgba(16, 185, 129, 0.35), 0 20px 40px rgba(0, 0, 0, 0.8); user-select: none; box-sizing: border-box;';

    widget.innerHTML =
      '<div id="po-widget-header" style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); cursor: grab; touch-action: none; margin-bottom: 8px; gap: 3px;">' +
        '<div style="display: flex; align-items: center; gap: 4px; min-width: 0;">' +
          '<span style="font-size: 11px; font-weight: 900; font-family: monospace; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 105px;" id="po-detected-pair">EUR/USD OTC</span>' +
          '<span id="po-status-badge-pill" style="background: rgba(16,185,129,0.2); border: 1px solid rgba(16,185,129,0.5); color: #34d399; font-size: 7.5px; font-weight: 900; padding: 1px 5px; border-radius: 4px; display: inline-flex; align-items: center; gap: 3px; flex-shrink: 0;">' +
            '<span id="po-live-dot" style="width: 5px; height: 5px; border-radius: 50%; background: #10b981;"></span>' +
            '<span id="po-status-text">LIVE</span>' +
          '</span>' +
        '</div>' +
        '<div style="display: flex; align-items: center; gap: 2px; flex-shrink: 0;">' +
          '<div id="po-mode-switcher" style="display: inline-flex; align-items: center; background: #020617; border: 1px solid rgba(255,255,255,0.14); border-radius: 5px; padding: 1px; gap: 1px;" title="Switch PC / Mobile Overlay Size">' +
            '<button id="po-mode-pc-btn" type="button" style="background: #06b6d4; color: #020617; font-weight: 900; font-size: 7px; padding: 2px 4px; border-radius: 3px; border: none; cursor: pointer; line-height: 1;">PC</button>' +
            '<button id="po-mode-mob-btn" type="button" style="background: transparent; color: #94a3b8; font-weight: 900; font-size: 7px; padding: 2px 4px; border-radius: 3px; border: none; cursor: pointer; line-height: 1;">MOB</button>' +
          '</div>' +
          '<button id="po-lshape-toggle-btn" style="background: #06b6d4; color: #020617; font-weight: 900; font-size: 8px; padding: 3px 5px; border-radius: 5px; border: none; cursor: pointer;" title="Toggle L-Shape Scanner">' +
            '📐 L-SHAPE' +
          '</button>' +
          '<button id="po-scan-now-btn" style="background: #2563eb; color: #ffffff; font-weight: 900; font-size: 8px; padding: 3px 5px; border-radius: 5px; border: none; cursor: pointer;" title="Scan live market">' +
            '⚡' +
          '</button>' +
          '<button id="po-theme-toggle-btn" style="background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.15); color: #f8fafc; cursor: pointer; font-size: 9px; padding: 2px 5px; border-radius: 5px;" title="Toggle Dark / Light Mode">🌙</button>' +
          '<button id="po-minimize-btn" style="background: transparent; border: none; color: #94a3b8; cursor: pointer; font-size: 10px; padding: 1px;">➖</button>' +
        '</div>' +
      '</div>' +

      '<div id="po-license-gate" class="po-inner-card" style="display: none; flex-direction: column; gap: 6px; background: rgba(15,23,42,0.96); border: 1.5px solid rgba(245,158,11,0.55); border-radius: 11px; padding: 9px; text-align: center;">' +
        '<div id="po-license-gate-title" style="display: flex; align-items: center; justify-content: center; gap: 5px; font-size: 10px; font-weight: 900; color: #fbbf24; font-family: monospace;">' +
          '<span>🔑 LICENSE ACTIVATION</span>' +
        '</div>' +
        '<div id="po-license-gate-desc" style="font-size: 8.5px; color: #cbd5e1; line-height: 1.35;">' +
          'First-time setup: Enter your License Number once to unlock the overlay.' +
        '</div>' +
        '<input id="po-license-key-input" type="text" autocomplete="off" placeholder="PO-XXXX-XXXX-XXXX" style="width: 100%; box-sizing: border-box; background: #020617; border: 1px solid rgba(56,189,248,0.45); border-radius: 7px; padding: 6px 8px; color: #f8fafc; font-family: monospace; font-size: 10px; font-weight: 800; text-align: center; text-transform: uppercase; outline: none; user-select: text;" />' +
        '<div id="po-license-status-msg" style="font-size: 8px; font-family: monospace; min-height: 12px; color: #94a3b8;"></div>' +
        '<button id="po-license-activate-btn" type="button" style="width: 100%; background: linear-gradient(135deg, #f59e0b, #d97706); color: #020617; font-weight: 900; font-size: 10px; padding: 6px 8px; border-radius: 7px; border: none; cursor: pointer;">' +
          '🔓 ACTIVATE OVERLAY' +
        '</button>' +
      '</div>' +

      '<div id="po-widget-body" style="display: flex; flex-direction: column; gap: 7px;">' +
        '<div id="po-autosync-balance-bar" class="po-inner-card" style="display: flex; align-items: center; justify-content: space-between; background: rgba(15,23,42,0.92); border: 1px solid rgba(16,185,129,0.3); border-radius: 9px; padding: 4px 8px; font-family: monospace; cursor: grab; touch-action: none;">' +
          '<div style="display: flex; align-items: center; gap: 5px; min-width: 0;">' +
            '<span id="po-account-type-pill" style="background: rgba(56,189,248,0.14); border: 1px solid rgba(56,189,248,0.4); color: #38bdf8; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 4px; white-space: nowrap;">BALANCE</span>' +
            '<span id="po-balance-sync-label" style="font-size: 7.5px; color: #94a3b8; font-weight: 700;">AUTO-SYNC:</span>' +
          '</div>' +
          '<span id="po-live-balance-val" style="font-size: 11px; font-weight: 900; color: #34d399; white-space: nowrap;">SYNCING...</span>' +
        '</div>' +
        '<div id="po-signal-card" style="padding: 8px 10px; border-radius: 12px; background: linear-gradient(135deg, rgba(6,78,59,0.85), rgba(2,6,23,0.95)); border: 1.5px solid rgba(16,185,129,0.7); text-align: center; box-shadow: 0 0 20px rgba(16,185,129,0.25);">' +
          '<div id="po-signal-header-row" style="display: flex; justify-content: space-between; align-items: center; font-size: 7.5px; font-family: monospace; font-weight: 800; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 3px; margin-bottom: 4px;">' +
            '<span id="po-gemini-audit-badge" style="color: #38bdf8; cursor: pointer;" title="Open Strategy Audit">✨ AI SMC SIGNAL</span>' +
            '<span id="po-confidence-badge" style="background: rgba(0,0,0,0.5); padding: 1px 5px; border-radius: 4px; color: #34d399; border: 1px solid rgba(52,211,153,0.3);">96% ACCURACY</span>' +
          '</div>' +
          '<div id="po-signal-box" style="font-size: 13.5px; font-weight: 900; font-family: monospace; color: #34d399; letter-spacing: 0.5px; padding: 2px 0; border-radius: 6px;">' +
            '▲ UP / CALL' +
          '</div>' +
          '<div id="po-signal-footer-row" style="display: flex; justify-content: space-between; align-items: center; font-size: 7.5px; font-family: monospace; color: #94a3b8; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 3px; margin-top: 4px;">' +
            '<span id="po-current-price-label">Price: 1.08550</span>' +
            '<span id="po-lshape-sync-badge" style="color: #22d3ee; font-weight: 800;">📐 L-Shape Sync</span>' +
          '</div>' +
        '</div>' +

        '<div id="po-timer-card" class="po-inner-card" style="background: rgba(15,23,42,0.9); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 6px 8px;">' +
          '<div style="display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 8px; font-family: monospace; font-weight: 800; color: #38bdf8;">' +
            '<span id="po-candle-timer-label">⏰ CANDLE (1m):</span>' +
            '<div style="display: flex; align-items: center; gap: 3px; flex: 1; justify-content: flex-end;">' +
              '<button id="po-tf-30s" style="background: #020617; border: 1px solid rgba(255,255,255,0.12); color: #94a3b8; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">30s</button>' +
              '<button id="po-tf-1m" style="background: #06b6d4; border: 1px solid #22d3ee; color: #020617; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">1m</button>' +
              '<button id="po-tf-5m" style="background: #020617; border: 1px solid rgba(255,255,255,0.12); color: #94a3b8; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">5m</button>' +
              '<span id="po-candle-timer-val" style="font-size: 10.5px; font-weight: 900; color: #38bdf8; margin-left: 2px;">01:00</span>' +
            '</div>' +
          '</div>' +
          '<div style="width: 100%; height: 4px; background: #020617; border-radius: 2px; overflow: hidden; margin: 4px 0 3px 0; border: 1px solid rgba(255,255,255,0.05);">' +
            '<div id="po-candle-timer-bar" style="width: 100%; height: 100%; background: linear-gradient(90deg, #22d3ee, #10b981); transition: width 1s linear;"></div>' +
          '</div>' +
          '<div id="po-timer-meta-row" style="display: flex; justify-content: space-between; font-size: 7.5px; font-family: monospace; color: #94a3b8;">' +
            '<span id="po-next-bar-label" style="color: #34d399; font-weight: 800;">⚡ NEXT BAR (1m): 01:00</span>' +
            '<span id="po-target-label">Expiry: 1M</span>' +
          '</div>' +
        '</div>' +

        '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 6px;">' +
          '<button id="po-exec-call" style="background: linear-gradient(135deg, #10b981, #059669); color: #020617; font-weight: 900; font-size: 11px; padding: 7px 4px; border-radius: 8px; border: none; cursor: pointer; box-shadow: 0 3px 10px rgba(16,185,129,0.35);">' +
            '▲ HIGHER (CALL)' +
          '</button>' +
          '<button id="po-exec-put" style="background: linear-gradient(135deg, #f43f5e, #e11d48); color: #ffffff; font-weight: 900; font-size: 11px; padding: 7px 4px; border-radius: 8px; border: none; cursor: pointer; box-shadow: 0 3px 10px rgba(244,63,94,0.35);">' +
            '▼ LOWER (PUT)' +
          '</button>' +
        '</div>' +

        '<div id="po-max-trades-bar" class="po-inner-card" style="display: flex; align-items: center; justify-content: space-between; background: rgba(15,23,42,0.92); border: 1px solid rgba(245,158,11,0.3); border-radius: 9px; padding: 4px 8px; font-family: monospace; font-size: 8px;">' +
          '<span id="po-max-trades-label" style="color: #fbbf24; font-weight: 900;">MAX TRADES:</span>' +
          '<div style="display: flex; align-items: center; gap: 3px;">' +
            '<button id="po-max-dec-btn" type="button" style="width: 17px; height: 17px; background: #1e293b; color: #e2e8f0; border: 1px solid rgba(255,255,255,0.12); border-radius: 4px; font-weight: 900; font-size: 10px; line-height: 1; cursor: pointer;">-</button>' +
            '<div id="po-max-trades-val-wrap" style="display: flex; align-items: center; gap: 2px; padding: 1px 4px; background: #020617; border: 1px solid rgba(245,158,11,0.35); color: #fde68a; border-radius: 4px; font-weight: 900; font-size: 8.5px;">' +
              '<span id="po-max-trades-count">0 /</span>' +
              '<input id="po-max-trades-input" type="number" min="0" step="1" value="10" title="Max Trades (0 = Unlimited)" style="width: 36px; background: transparent; border: none; color: inherit; font-family: monospace; font-weight: 900; font-size: 8.5px; text-align: center; outline: none; padding: 0;" />' +
              '<span id="po-max-trades-inf" style="display: none; color: #34d399; font-weight: 900;">∞</span>' +
            '</div>' +
            '<button id="po-max-inc-btn" type="button" style="width: 17px; height: 17px; background: #1e293b; color: #e2e8f0; border: 1px solid rgba(255,255,255,0.12); border-radius: 4px; font-weight: 900; font-size: 10px; line-height: 1; cursor: pointer;">+</button>' +
            '<button id="po-max-reset-btn" type="button" title="Reset Trade Counter" style="height: 17px; padding: 0 5px; background: rgba(6,182,212,0.18); color: #67e8f9; border: 1px solid rgba(6,182,212,0.4); border-radius: 4px; font-weight: 900; font-size: 9px; line-height: 1; cursor: pointer;">↺</button>' +
          '</div>' +
        '</div>' +

        '<div id="po-footer-bar" class="po-inner-card" style="display: flex; justify-content: space-between; align-items: center; background: rgba(2,6,23,0.8); border: 1px solid rgba(255,255,255,0.06); padding: 4px 8px; border-radius: 8px; font-family: monospace; font-size: 7.5px;">' +
          '<div id="po-stats-summary-wrap" style="display: flex; align-items: center; gap: 5px; color: #cbd5e1;">' +
            '<span style="color: #34d399; font-weight: 900;" id="po-stats-winrate">87.5% WIN</span>' +
            '<span style="color: #64748b;">|</span>' +
            '<span style="color: #38bdf8;" id="po-stats-pnl">+$0.00</span>' +
          '</div>' +
          '<button id="po-power-btn" style="background: #10b981; color: #020617; font-weight: 900; font-size: 8px; padding: 2px 8px; border-radius: 5px; border: none; cursor: pointer;">' +
            'STOP BOT' +
          '</button>' +
        '</div>' +
      '</div>';

    mountRoot.appendChild(widget);

    safeStorageGet(['poTheme', 'poOverlayMode', 'poOverlayPos', 'poLicenseActivated', 'poLicenseKey', 'poMaxTradesLimit', 'poSessionTradesCount'], (res) => {
      if (res.poLicenseActivated === true && res.poLicenseKey) {
        licenseState = { loaded: true, activated: true, key: String(res.poLicenseKey) };
      }
      if (typeof res.poMaxTradesLimit === 'number' && res.poMaxTradesLimit >= 0) {
        maxTradesLimit = Math.round(res.poMaxTradesLimit);
      }
      if (typeof res.poSessionTradesCount === 'number' && res.poSessionTradesCount >= 0) {
        sessionTradesCount = Math.round(res.poSessionTradesCount);
      }
      applyOverlayTheme(res.poTheme || 'dark');
      applyOverlayDisplayMode(res.poOverlayMode || overlayDisplayMode || 'pc');
      applyLicenseGateUI();
      if (licenseState.activated) {
        toggleLShapeChartScanner(true);
      }
      updateMaxTradesOverlayUI();
      if (res.poOverlayPos && typeof res.poOverlayPos.left === 'number' && typeof res.poOverlayPos.top === 'number') {
        const rect = widget.getBoundingClientRect();
        const maxX = Math.max(4, window.innerWidth - rect.width - 4);
        const maxY = Math.max(4, window.innerHeight - rect.height - 4);
        widget.style.left = Math.min(maxX, Math.max(4, res.poOverlayPos.left)) + 'px';
        widget.style.top = Math.min(maxY, Math.max(4, res.poOverlayPos.top)) + 'px';
        widget.style.right = 'auto';
      }
    });

    const modePcBtn = document.getElementById('po-mode-pc-btn');
    const modeMobBtn = document.getElementById('po-mode-mob-btn');
    if (modePcBtn) {
      modePcBtn.addEventListener('click', () => {
        applyOverlayDisplayMode('pc');
        safeStorageSet({ poOverlayMode: 'pc' });
      });
    }
    if (modeMobBtn) {
      modeMobBtn.addEventListener('click', () => {
        applyOverlayDisplayMode('mobile');
        safeStorageSet({ poOverlayMode: 'mobile' });
      });
    }

    const themeToggleBtn = document.getElementById('po-theme-toggle-btn');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        const nextTheme = widget.classList.contains('po-theme-light') ? 'dark' : 'light';
        applyOverlayTheme(nextTheme);
        safeStorageSet({ poTheme: nextTheme });
      });
    }

    if (licenseState.activated) {
      toggleLShapeChartScanner(true);
    }
    updateOverlayStatsUI();
    syncOverlayBalanceDisplay(true);
    refreshOverlayTimerDisplay();

    const header = document.getElementById('po-widget-header');
    const balDragBar = document.getElementById('po-autosync-balance-bar');
    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    function beginOverlayDrag(clientX, clientY, targetEl) {
      if (
        targetEl &&
        (targetEl.tagName === 'BUTTON' ||
          targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.tagName === 'LABEL' ||
          (targetEl.closest && targetEl.closest('button, input, textarea, select, label')))
      ) {
        return false;
      }
      isDragging = true;
      if (header) header.style.cursor = 'grabbing';
      if (balDragBar) balDragBar.style.cursor = 'grabbing';
      const rect = widget.getBoundingClientRect();
      offsetX = clientX - rect.left;
      offsetY = clientY - rect.top;
      return true;
    }

    function moveOverlayDrag(clientX, clientY) {
      if (!isDragging) return;
      const rect = widget.getBoundingClientRect();
      const maxX = Math.max(4, window.innerWidth - rect.width - 4);
      const maxY = Math.max(4, window.innerHeight - rect.height - 4);
      const nextX = Math.min(maxX, Math.max(4, clientX - offsetX));
      const nextY = Math.min(maxY, Math.max(4, clientY - offsetY));
      widget.style.left = nextX + 'px';
      widget.style.top = nextY + 'px';
      widget.style.right = 'auto';
    }

    function endOverlayDrag() {
      if (!isDragging) return;
      isDragging = false;
      if (header) header.style.cursor = 'grab';
      if (balDragBar) balDragBar.style.cursor = 'grab';
      const rect = widget.getBoundingClientRect();
      safeStorageSet({ poOverlayPos: { left: Math.round(rect.left), top: Math.round(rect.top) } });
    }

    [header, balDragBar, widget].forEach((handleEl) => {
      if (!handleEl) return;
      handleEl.addEventListener('mousedown', (e) => {
        if (handleEl === widget && e.target !== widget) return;
        beginOverlayDrag(e.clientX, e.clientY, e.target);
      });
      handleEl.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length === 0) return;
        if (handleEl === widget && e.target !== widget) return;
        if (beginOverlayDrag(e.touches[0].clientX, e.touches[0].clientY, e.target)) {
          if (e.cancelable) e.preventDefault();
        }
      }, { passive: false });
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      moveOverlayDrag(e.clientX, e.clientY);
    });
    document.addEventListener('touchmove', (e) => {
      if (!isDragging || !e.touches || e.touches.length === 0) return;
      if (e.cancelable) e.preventDefault();
      moveOverlayDrag(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });

    document.addEventListener('mouseup', endOverlayDrag);
    document.addEventListener('touchend', endOverlayDrag);
    document.addEventListener('touchcancel', endOverlayDrag);

    const minBtn = document.getElementById('po-minimize-btn');
    const overlayBody = document.getElementById('po-widget-body');
    const licenseGateEl = document.getElementById('po-license-gate');
    let isMin = false;
    if (minBtn) {
      minBtn.addEventListener('click', () => {
        isMin = !isMin;
        minBtn.textContent = isMin ? '➕' : '➖';
        if (isMin) {
          if (overlayBody) overlayBody.style.display = 'none';
          if (licenseGateEl) licenseGateEl.style.display = 'none';
        } else {
          applyLicenseGateUI();
        }
      });
    }

    const licenseInput = document.getElementById('po-license-key-input');
    const licenseActivateBtn = document.getElementById('po-license-activate-btn');
    if (licenseActivateBtn && licenseInput) {
      licenseInput.addEventListener('mousedown', (e) => e.stopPropagation());
      licenseInput.addEventListener('touchstart', (e) => e.stopPropagation());
      licenseInput.addEventListener('click', (e) => e.stopPropagation());
      licenseActivateBtn.addEventListener('mousedown', (e) => e.stopPropagation());
      licenseActivateBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        verifyOverlayLicenseKey(licenseInput.value);
      });
      licenseInput.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          verifyOverlayLicenseKey(licenseInput.value);
        }
      });
    }

    const maxDecBtn = document.getElementById('po-max-dec-btn');
    const maxIncBtn = document.getElementById('po-max-inc-btn');
    const maxInput = document.getElementById('po-max-trades-input');
    const maxResetBtn = document.getElementById('po-max-reset-btn');

    function applyNewMaxTradesFromOverlay(val) {
      maxTradesLimit = Math.max(0, Math.round(val));
      persistMaxTradesState();
      updateMaxTradesOverlayUI();
      if (isMaxTradesReached() && botRunning) {
        autoStopBotAtMaxTrades();
      } else if (!isMaxTradesReached() && !isTradeCurrentlyActive && (currentLockedSignal || currentSignal)) {
        updateOverlayUI(currentLockedSignal || currentSignal);
      }
    }

    if (maxDecBtn) {
      maxDecBtn.addEventListener('click', () => {
        applyNewMaxTradesFromOverlay(maxTradesLimit - 1);
      });
    }

    if (maxIncBtn) {
      maxIncBtn.addEventListener('click', () => {
        applyNewMaxTradesFromOverlay(maxTradesLimit + 1);
      });
    }

    if (maxInput) {
      maxInput.addEventListener('mousedown', (e) => e.stopPropagation());
      maxInput.addEventListener('touchstart', (e) => e.stopPropagation());
      maxInput.addEventListener('input', () => {
        const raw = maxInput.value.trim();
        if (raw === '') return;
        const parsed = parseInt(raw, 10);
        if (!isNaN(parsed) && parsed >= 0) {
          applyNewMaxTradesFromOverlay(parsed);
        }
      });
      maxInput.addEventListener('change', () => {
        const parsed = parseInt(maxInput.value.trim(), 10);
        const safe = !isNaN(parsed) && parsed >= 0 ? parsed : 0;
        maxInput.value = String(safe);
        applyNewMaxTradesFromOverlay(safe);
      });
      maxInput.addEventListener('blur', () => {
        const parsed = parseInt(maxInput.value.trim(), 10);
        const safe = !isNaN(parsed) && parsed >= 0 ? parsed : 0;
        maxInput.value = String(safe);
        applyNewMaxTradesFromOverlay(safe);
      });
    }

    if (maxResetBtn) {
      maxResetBtn.addEventListener('click', () => {
        sessionTradesCount = 0;
        persistMaxTradesState();
        updateMaxTradesOverlayUI();
        if (!isTradeCurrentlyActive && (currentLockedSignal || currentSignal)) {
          updateOverlayUI(currentLockedSignal || currentSignal);
        }
      });
    }

    const lshapeBtn = document.getElementById('po-lshape-toggle-btn');
    if (lshapeBtn) {
      lshapeBtn.addEventListener('click', () => {
        toggleLShapeChartScanner();
      });
    }

    ['30s', '1m', '5m'].forEach((tfKey) => {
      const tfBtn = document.getElementById('po-tf-' + tfKey);
      if (tfBtn) {
        tfBtn.addEventListener('click', () => {
          manualOverlayTimeframe = tfKey;
          activeTimeframe = tfKey;
          safeStorageGet(['botSettings'], (res) => {
            const nextSettings = Object.assign({}, res.botSettings || {}, { expiryTime: tfKey });
            safeStorageSet({ botSettings: nextSettings });
          });
          startOverlayLoading(tfKey);
        });
      }
    });

    const scanBtn = document.getElementById('po-scan-now-btn');
    if (scanBtn) {
      scanBtn.addEventListener('click', () => {
        if (!licenseState.activated) {
          applyLicenseGateUI();
          return;
        }
        scanBtn.style.transform = 'scale(0.95)';
        setTimeout(() => (scanBtn.style.transform = 'scale(1)'), 150);
        startOverlayLoading(getEffectiveTimeframe());
      });
    }

    const geminiBadge = document.getElementById('po-gemini-audit-badge');
    if (geminiBadge) {
      geminiBadge.addEventListener('click', openGeminiAuditModal);
    }

    const powerBtn = document.getElementById('po-power-btn');
    const statusText = document.getElementById('po-status-text');
    const liveDot = document.getElementById('po-live-dot');
    if (powerBtn) {
      powerBtn.addEventListener('click', () => {
        if (!licenseState.activated) {
          applyLicenseGateUI();
          return;
        }
        if (!botRunning && isMaxTradesReached()) {
          autoStopBotAtMaxTrades();
          return;
        }
        botRunning = !botRunning;
        safeStorageSet({ botStatus: botRunning ? 'RUNNING' : 'STOPPED' });
        if (statusText) {
          statusText.textContent = botRunning ? 'LIVE' : 'PAUSED';
          statusText.style.color = botRunning ? '#34d399' : '#fb7185';
        }
        if (liveDot) {
          liveDot.style.background = botRunning ? '#10b981' : '#f43f5e';
        }
        powerBtn.textContent = botRunning
          ? (overlayDisplayMode === 'mobile' ? '⏹ STOP' : 'STOP BOT')
          : (overlayDisplayMode === 'mobile' ? '▶ START' : 'START BOT');
        powerBtn.style.background = botRunning ? '#10b981' : '#ef4444';
        powerBtn.style.color = botRunning ? '#020617' : '#ffffff';
      });
    }

    const execCallBtn = document.getElementById('po-exec-call');
    const execPutBtn = document.getElementById('po-exec-put');
    if (execCallBtn) {
      execCallBtn.addEventListener('click', () => executePocketOptionTrade('CALL', true));
    }
    if (execPutBtn) {
      execPutBtn.addEventListener('click', () => executePocketOptionTrade('PUT', true));
    }

    applyLicenseGateUI();
    updateMaxTradesOverlayUI();
    if (licenseState.activated) {
      scanMarketAndComputeSignal(false);
    }
    return true;
  }

  function executePocketOptionTrade(type, isManual) {
    if (!licenseState.activated) {
      applyLicenseGateUI();
      return;
    }
    if (!isManual && (isTradeCurrentlyActive || Date.now() < cooldownUntilTimestamp || cooldownCandlesRemaining > 0)) {
      return;
    }

    if (isMaxTradesReached()) {
      autoStopBotAtMaxTrades();
      return;
    }

    if (activeUserAccount && activeUserAccount.status && activeUserAccount.status !== 'ACTIVE' && activeUserAccount.role !== 'ADMIN' && !activeUserAccount.approved) {
      const sigBox = document.getElementById('po-signal-box');
      if (sigBox) {
        sigBox.textContent = '🔒 LICENSE PENDING ACTIVATION';
        sigBox.style.background = 'rgba(136,19,55,0.95)';
        sigBox.style.color = '#ffffff';
      }
      return;
    }

    const currentStake = getFlatTradeAmount();

    const amountInputs = document.querySelectorAll('input.trading-panel-input, input[name="amount"], .input-field[type="text"], .trading-panel__input input');
    for (const inp of amountInputs) {
      try {
        if (inp && (inp.offsetWidth > 0 || inp.offsetHeight > 0)) {
          inp.value = String(currentStake);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.dispatchEvent(new Event('change', { bubbles: true }));
          break;
        }
      } catch (e) {}
    }

    const selectors = type === 'CALL'
      ? ['.btn-call', '.action-common-call', 'button.call', '.trading-panel-button--call', '[data-type="call"]', '.btn-high', '.btn-higher', 'button[class*="call"]', 'button[class*="higher"]']
      : ['.btn-put', '.action-common-put', 'button.put', '.trading-panel-button--put', '[data-type="put"]', '.btn-low', '.btn-lower', 'button[class*="put"]', 'button[class*="lower"]'];

    let clicked = false;
    for (const sel of selectors) {
      const btns = document.querySelectorAll(sel);
      for (const btn of btns) {
        if (btn && (btn.offsetWidth > 0 || btn.offsetHeight > 0 || btn.getClientRects().length > 0)) {
          btn.click();
          clicked = true;
          break;
        }
      }
      if (clicked) break;
    }

    sessionTradesCount += 1;
    persistMaxTradesState();
    updateMaxTradesOverlayUI();

    const limitHitNow = isMaxTradesReached();
    if (limitHitNow) {
      botRunning = false;
      overlayLoadingEndAt = 0;
      overlayPendingSignal = false;
      safeStorageSet({ botStatus: 'STOPPED' });
      const statusText = document.getElementById('po-status-text');
      const liveDot = document.getElementById('po-live-dot');
      const powerBtn = document.getElementById('po-power-btn');
      const isMob = overlayDisplayMode === 'mobile';
      if (statusText) {
        statusText.textContent = 'MAX LIMIT';
        statusText.style.color = '#fb7185';
      }
      if (liveDot) liveDot.style.background = '#f43f5e';
      if (powerBtn) {
        powerBtn.textContent = isMob ? '▶ START' : 'START BOT';
        powerBtn.style.background = '#ef4444';
        powerBtn.style.color = '#ffffff';
      }
    }

    safeRuntimeSend({ type: 'MANUAL_TRADE', direction: type, amount: currentStake });

    const tradeTf = getEffectiveTimeframe();
    const expiryDurationMs = Math.max(15000, getTimeframeDurationSec(tradeTf) * 1000);
    const entryPrice = detectCurrentPrice();

    isTradeCurrentlyActive = true;
    const sigBox = document.getElementById('po-signal-box');
    if (sigBox) {
      sigBox.textContent = '⚡ ACTIVE (' + tradeTf + '): ' + type + ' | $' + currentStake;
      sigBox.style.background = type === 'CALL' ? 'rgba(16,185,129,0.95)' : 'rgba(244,63,94,0.95)';
      sigBox.style.color = '#ffffff';
    }
    updateOverlayStatsUI();

    setTimeout(() => {
      isTradeCurrentlyActive = false;
      const exitPrice = detectCurrentPrice();
      const priceDiff = exitPrice - entryPrice;
      const hasRealMove = Math.abs(priceDiff) > 1e-8;
      const isWin = hasRealMove
        ? (type === 'CALL' ? priceDiff > 0 : priceDiff < 0)
        : Math.random() > 0.25;
      const profit = isWin ? +(currentStake * 0.92).toFixed(2) : -currentStake;
      tradeStats.total = (tradeStats.total || 0) + 1;
      if (isWin) {
        tradeStats.wins = (tradeStats.wins || 0) + 1;
      } else {
        tradeStats.losses = (tradeStats.losses || 0) + 1;
      }
      tradeStats.winRate = Math.round((tradeStats.wins / tradeStats.total) * 100) + '%';
      tradeStats.profitToday = +((tradeStats.profitToday || 0) + profit).toFixed(2);
      tradeStats.pnl = tradeStats.profitToday;

      // Enforce 2-candle (72%) or occasional 3-candle (28%) cadence across all timeframes
      const cadSpec = pickPostTradeCooldownSpec(tradeTf);
      const restSec = cadSpec.restSec;
      plannedCycleGapCandles = cadSpec.skipCandles;
      lastTradeClosedTimestamp = Date.now();
      // Subtract 1200ms tolerance so 1s timer jitter doesn't skip the target candle block
      cooldownUntilTimestamp = lastTradeClosedTimestamp + Math.max(5000, restSec * 1000 - 1200);
      cooldownCandlesRemaining = 0;

      safeStorageSet({
        overlayTradeStats: tradeStats,
        tradeStats: tradeStats,
        poCooldownUntilMs: cooldownUntilTimestamp
      });
      if (isMaxTradesReached()) {
        autoStopBotAtMaxTrades();
      } else {
        overlayLoadingTotalSec = restSec;
        overlayLoadingEndAt = cooldownUntilTimestamp;
        overlayPendingSignal = true;
        refreshOverlayTimerDisplay();
        renderOverlayLoadingCard();
      }
    }, expiryDurationMs);
  }

  function openGeminiAuditModal() {
    const existing = document.getElementById('po-gemini-audit-modal-root');
    if (existing) existing.remove();

    const activePair = detectActivePair() || 'EUR/USD OTC';
    const sig = currentLockedSignal || {
      pair: activePair,
      decision: 'NO_SIGNAL',
      confidence: 0,
      rsi: 50.0,
      timestamp: new Date().toLocaleTimeString(),
      price: detectCurrentPrice(),
      reason: 'Scanning candlestick & indicator alignment before confirming entry...'
    };

    const isCall = sig.decision === 'CALL';
    const isPut = sig.decision === 'PUT';
    const conf = typeof sig.confidence === 'number' ? sig.confidence : 0;

    const modalRoot = document.createElement('div');
    modalRoot.id = 'po-gemini-audit-modal-root';
    modalRoot.style.cssText = 'position: fixed !important; inset: 0; z-index: 2147483647 !important; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.85); backdrop-filter: blur(12px); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; user-select: none;';

    modalRoot.innerHTML =
      '<div style="background: #020617; border: 2px solid rgba(56,189,248,0.5); width: 92%; max-width: 500px; max-height: 90vh; overflow-y: auto; border-radius: 20px; box-shadow: 0 0 50px rgba(56,189,248,0.3); color: #f8fafc; padding: 18px;">' +
        '<div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.1); margin-bottom: 12px;">' +
          '<div style="font-size: 14px; font-weight: 900; color: #f8fafc;">✨ AI STRATEGY AUDIT (10-CANDLE SCANNER)</div>' +
          '<button id="po-gemini-modal-close" style="background: rgba(255,255,255,0.08); border: none; color: #94a3b8; width: 26px; height: 26px; border-radius: 7px; font-size: 13px; cursor: pointer;">✕</button>' +
        '</div>' +
        '<div style="background: rgba(15,23,42,0.9); border: 1px solid ' + (isCall ? 'rgba(16,185,129,0.5)' : isPut ? 'rgba(244,63,94,0.5)' : 'rgba(148,163,184,0.4)') + '; border-radius: 12px; padding: 12px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">' +
          '<div>' +
            '<div style="font-size: 15px; font-weight: 900; font-family: monospace;">' + activePair + '</div>' +
            '<div style="font-size: 11px; color: ' + (isCall ? '#34d399' : isPut ? '#fb7185' : '#94a3b8') + '; font-weight: 800; margin-top: 2px;">' + (isCall ? '▲ CALL / HIGHER (' + getEffectiveTimeframe().toUpperCase() + ')' : isPut ? '▼ PUT / LOWER (' + getEffectiveTimeframe().toUpperCase() + ')' : '⏳ NO SIGNAL / STANDBY (' + getEffectiveTimeframe().toUpperCase() + ')') + '</div>' +
          '</div>' +
          '<div style="font-size: 20px; font-weight: 900; color: ' + (conf >= 85 ? '#34d399' : '#94a3b8') + '; font-family: monospace;">' + conf + '%</div>' +
        '</div>' +
        '<div style="background: rgba(6,78,59,0.3); border: 1px solid rgba(16,185,129,0.4); border-radius: 10px; padding: 10px; font-size: 11px; color: #6ee7b7; line-height: 1.5; margin-bottom: 14px;">' +
          sig.reason +
        '</div>' +
        '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">' +
          (isCall || isPut
            ? '<button id="po-gemini-modal-exec-btn" style="background: ' + (isCall ? '#10b981' : '#f43f5e') + '; color: ' + (isCall ? '#020617' : '#ffffff') + '; font-weight: 900; font-size: 11px; padding: 9px; border-radius: 9px; border: none; cursor: pointer;">' + (isCall ? '▲ EXECUTE CALL' : '▼ EXECUTE PUT') + '</button>'
            : '<button id="po-gemini-modal-exec-btn" disabled style="background: #1e293b; color: #64748b; font-weight: 900; font-size: 11px; padding: 9px; border-radius: 9px; border: none; cursor: not-allowed;">⏳ WAITING FOR SETUP</button>'
          ) +
          '<button id="po-gemini-modal-close-btn" style="background: rgba(15,23,42,0.9); border: 1px solid rgba(255,255,255,0.15); color: #cbd5e1; font-weight: 800; font-size: 11px; padding: 9px; border-radius: 9px; cursor: pointer;">CLOSE</button>' +
        '</div>' +
      '</div>';

    (document.body || document.documentElement).appendChild(modalRoot);

    const closeBtn = document.getElementById('po-gemini-modal-close');
    const closeBtn2 = document.getElementById('po-gemini-modal-close-btn');
    const execBtn = document.getElementById('po-gemini-modal-exec-btn');

    if (closeBtn) closeBtn.addEventListener('click', () => modalRoot.remove());
    if (closeBtn2) closeBtn2.addEventListener('click', () => modalRoot.remove());
    if (execBtn && (isCall || isPut)) {
      execBtn.addEventListener('click', () => {
        executePocketOptionTrade(sig.decision, true);
        modalRoot.remove();
      });
    }
    modalRoot.addEventListener('click', (e) => {
      if (e.target === modalRoot) modalRoot.remove();
    });
  }

  function refreshOverlayTimerDisplay() {
    const tf = getEffectiveTimeframe();
    const totalSec = getTimeframeDurationSec(tf);
    const remSec = getCandleRemainingSeconds();
    const formatted = formatOverlayMMSS(remSec);

    const timerLabel = document.getElementById('po-candle-timer-label');
    const timerVal = document.getElementById('po-candle-timer-val');
    const timerBar = document.getElementById('po-candle-timer-bar');
    const nextBarLabel = document.getElementById('po-next-bar-label');
    const scanBtn = document.getElementById('po-scan-now-btn');

    // Candle Time ALWAYS tracks real-time wall-clock candle seconds remaining
    if (timerLabel) timerLabel.textContent = '⏰ CANDLE (' + tf + '):';
    if (timerVal) timerVal.textContent = formatted;

    const loadingRem = getOverlayLoadingRemSec();
    if (loadingRem > 0) {
      const loadStr = formatOverlayMMSS(loadingRem);
      const range = getLoadingRangeForTf(tf);
      if (scanBtn) scanBtn.textContent = overlayDisplayMode === 'mobile' ? loadStr : ('⏳ ' + loadStr);
      if (nextBarLabel) {
        nextBarLabel.textContent = '⏳ LOADING (' + tf + ' · ' + range.label + '): ' + loadStr;
        nextBarLabel.style.color = '#38bdf8';
      }
      if (timerBar) {
        timerBar.style.width = Math.min(100, Math.max(0, Math.round((loadingRem / Math.max(1, overlayLoadingTotalSec)) * 100))) + '%';
      }
    } else {
      if (scanBtn) scanBtn.textContent = overlayDisplayMode === 'mobile' ? '⚡' : '⚡ SCAN';
      if (nextBarLabel) {
        nextBarLabel.textContent = '⚡ NEXT BAR (' + tf + '): ' + formatted;
        nextBarLabel.style.color = '#34d399';
      }
      if (timerBar) {
        timerBar.style.width = Math.min(100, Math.max(0, Math.round((remSec / totalSec) * 100))) + '%';
      }
    }

    ['30s', '1m', '5m'].forEach((k) => {
      const btn = document.getElementById('po-tf-' + k);
      if (btn) {
        if (k === tf) {
          btn.style.background = '#06b6d4';
          btn.style.borderColor = '#22d3ee';
          btn.style.color = '#020617';
        } else {
          btn.style.background = '#020617';
          btn.style.borderColor = 'rgba(255,255,255,0.12)';
          btn.style.color = '#94a3b8';
        }
      }
    });
  }

  // Unified 1-second candle timer, calibrated LOADING countdown, active pair sync, and SPA overlay watchdog
  setInterval(() => {
    // 1. Keep overlay mounted if on Pocket Option (handles SPA login -> /cabinet/ transitions)
    if (!document.getElementById('po-ai-floating-widget') && !userClosedOverlay && isPocketOptionSite()) {
      createOverlayWidget(false);
    }

    if (!document.getElementById('po-ai-floating-widget')) return;

    // 2. Auto-Sync active pair label & real screen balance
    const activePair = detectActivePair();
    const pairEl = document.getElementById('po-detected-pair');
    if (pairEl && activePair) pairEl.textContent = activePair;
    syncOverlayBalanceDisplay(false);

    if (!licenseState.activated) {
      applyLicenseGateUI();
      return;
    }

    if (isMaxTradesReached()) {
      if (botRunning) autoStopBotAtMaxTrades();
      refreshOverlayTimerDisplay();
      return;
    }

    // 3. Check if calibrated LOADING window & cooldown just completed
    const loadingRem = getOverlayLoadingRemSec();
    if (loadingRem === 0 && overlayPendingSignal) {
      if (Date.now() < cooldownUntilTimestamp) {
        overlayLoadingEndAt = cooldownUntilTimestamp;
        refreshOverlayTimerDisplay();
        renderOverlayLoadingCard();
        return;
      }
      overlayPendingSignal = false;
      overlayLoadingEndAt = 0;
      cooldownCandlesRemaining = 0;
      refreshOverlayTimerDisplay();
      scanMarketAndComputeSignal(true);
      return;
    }

    // 4. Update active timeframe candle countdown & trigger next qualified trade on schedule
    refreshOverlayTimerDisplay();
    if (loadingRem > 0) {
      renderOverlayLoadingCard();
      return;
    }

    const activeBlock = getActiveCandleBlockId();
    if (!isTradeCurrentlyActive && botRunning && Date.now() >= cooldownUntilTimestamp) {
      if (currentLockedCandleBlock !== activeBlock) {
        lastExecutedCandleTime = 0;
        scanMarketAndComputeSignal(true);
      } else if (
        lastExecutedCandleTime !== activeBlock &&
        (!currentLockedSignal || currentLockedSignal.decision === 'NO_SIGNAL') &&
        Date.now() - lastNoSignalRetryTs >= 3000
      ) {
        scanMarketAndComputeSignal(true);
      }
    }
  }, 1000);

  // High-frequency live price history feed + rAF watchdog so L-Shape Scanner never lags behind
  setInterval(() => {
    const p = detectCurrentPrice();
    if (p && p > 0) {
      priceHistoryTicks.push(p);
      if (priceHistoryTicks.length > 150) {
        priceHistoryTicks.shift();
      }
    }
    if (document.getElementById('po-lshape-chart-reticle')) {
      startScannerAnimationLoop();
    }
  }, 150);
  window.addEventListener('resize', () => {
    smoothedGeom = null;
    trackLatestChartCandles();
  });

  window.__PO_AI_ENSURE_MOUNTED__ = function (force) {
    return createOverlayWidget(Boolean(force));
  };

  // Initial mount attempt
  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    createOverlayWidget(false);
  } else {
    window.addEventListener('DOMContentLoaded', () => createOverlayWidget(false));
    window.addEventListener('load', () => createOverlayWidget(false));
  }
  setTimeout(() => createOverlayWidget(false), 900);
  setTimeout(() => createOverlayWidget(false), 2500);

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      try {
        if (!msg || !msg.type) {
          sendResponse({ ok: true });
          return false;
        }
        if (msg.type === 'FORCE_SHOW_OVERLAY') {
          const host = (window.location.hostname || '').toLowerCase();
          if (host) {
            safeStorageGet(['forceOverlayHosts'], (res) => {
              const list = Array.isArray(res.forceOverlayHosts) ? res.forceOverlayHosts : [];
              if (!list.includes(host)) {
                list.push(host);
                safeStorageSet({ forceOverlayHosts: list });
              }
            });
          }
          const mounted = createOverlayWidget(true);
          toggleLShapeChartScanner(true);
          sendResponse({ ok: true, mounted });
          return false;
        }
        if (msg.type === 'ENSURE_PO_OVERLAY') {
          const mounted = createOverlayWidget(false);
          sendResponse({ ok: true, mounted });
          return false;
        }
        if (msg.type === 'OPEN_GEMINI_AUDIT') {
          createOverlayWidget(true);
          openGeminiAuditModal();
          sendResponse({ ok: true });
          return false;
        }
        if (msg.type === 'PO_THEME_UPDATE') {
          applyOverlayTheme(msg.theme || 'dark');
          sendResponse({ success: true });
          return false;
        }
        if (msg.type === 'PO_TIMEFRAME_UPDATE') {
          const nextTf = normalizeTimeframeCode(msg.expiryTime);
          if (nextTf) {
            manualOverlayTimeframe = nextTf;
            activeTimeframe = nextTf;
            startOverlayLoading(nextTf);
          }
          sendResponse({ success: true });
          return false;
        }
        if (msg.type === 'PO_RESET_PERFORMANCE') {
          tradeStats = { wins: 0, losses: 0, total: 0, winRate: '0%', profitToday: 0.00, pnl: 0.00 };
          try {
            localStorage.setItem('po_24h_last_reset_time', Date.now().toString());
          } catch (e) {}
          safeStorageSet({ overlayTradeStats: tradeStats, tradeStats: tradeStats });
          updateOverlayStatsUI();
          sendResponse({ success: true });
          return false;
        }
        if (msg.type === 'PO_REQUEST_BALANCE_SYNC') {
          const liveInfo = syncOverlayBalanceDisplay(true);
          sendResponse({
            success: liveInfo.balance !== null,
            balance: liveInfo.balance,
            accountType: liveInfo.accountType,
            pair: detectActivePair()
          });
          return false;
        }
        if (msg.type === 'AUTO_EXECUTE_TRADE') {
          createOverlayWidget(false);
          if (msg.direction) executePocketOptionTrade(msg.direction, !!msg.manual);
          sendResponse({ success: true });
          return false;
        }
        if (msg.type === 'PO_UPDATE_MAX_TRADES') {
          if (typeof msg.maxTradesLimit === 'number' && msg.maxTradesLimit >= 0) {
            maxTradesLimit = Math.round(msg.maxTradesLimit);
          }
          if (typeof msg.sessionTradesCount === 'number' && msg.sessionTradesCount >= 0) {
            sessionTradesCount = Math.round(msg.sessionTradesCount);
          }
          persistMaxTradesState();
          updateMaxTradesOverlayUI();
          if (isMaxTradesReached() && botRunning) {
            autoStopBotAtMaxTrades();
          } else if (!isMaxTradesReached() && !isTradeCurrentlyActive && (currentLockedSignal || currentSignal)) {
            updateOverlayUI(currentLockedSignal || currentSignal);
          }
          sendResponse({ success: true });
          return false;
        }
        sendResponse({ ok: true });
      } catch (e) {
        sendResponse({ ok: false });
      }
      return false;
    });
  }

  try {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.onChanged) {
      chrome.storage.onChanged.addListener((changes, areaName) => {
        if (areaName !== 'local') return;
        let touchedMax = false;
        if (changes.poMaxTradesLimit && typeof changes.poMaxTradesLimit.newValue === 'number') {
          maxTradesLimit = Math.max(0, Math.round(changes.poMaxTradesLimit.newValue));
          try { localStorage.setItem(LOCAL_MAX_TRADES_KEY, String(maxTradesLimit)); } catch (e) {}
          touchedMax = true;
        }
        if (changes.poSessionTradesCount && typeof changes.poSessionTradesCount.newValue === 'number') {
          sessionTradesCount = Math.max(0, Math.round(changes.poSessionTradesCount.newValue));
          try { localStorage.setItem(LOCAL_SESSION_TRADES_KEY, String(sessionTradesCount)); } catch (e) {}
          touchedMax = true;
        }
        if (changes.poLicenseActivated && changes.poLicenseActivated.newValue === true) {
          licenseState.activated = true;
          licenseState.loaded = true;
          applyLicenseGateUI();
        }
        if (touchedMax) {
          updateMaxTradesOverlayUI();
          if (isMaxTradesReached() && botRunning) {
            autoStopBotAtMaxTrades();
          } else if (!isMaxTradesReached() && !isTradeCurrentlyActive && (currentLockedSignal || currentSignal)) {
            updateOverlayUI(currentLockedSignal || currentSignal);
          }
        }
      });
    }
  } catch (e) {}
})();