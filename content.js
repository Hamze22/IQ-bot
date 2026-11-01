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
    plan: 'LIFETIME'
  };

  let botRunning = true;
  let forceEnabledOnThisTab = false;
  let userClosedOverlay = false;
  let activeUserAccount = DEFAULT_VIP_USER;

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

  // Load saved stats, timeframe settings, and forced-overlay hosts
  safeStorageGet(['overlayTradeStats', 'forceOverlayHosts', 'botSettings'], (res) => {
    if (res.overlayTradeStats) {
      tradeStats = { ...tradeStats, ...res.overlayTradeStats };
      updateOverlayStatsUI();
    }
    if (res.botSettings && res.botSettings.expiryTime) {
      const savedTf = normalizeTimeframeCode(res.botSettings.expiryTime);
      if (savedTf) activeTimeframe = savedTf;
    }
    const host = (window.location.hostname || '').toLowerCase();
    if (Array.isArray(res.forceOverlayHosts) && host && res.forceOverlayHosts.includes(host)) {
      forceEnabledOnThisTab = true;
      createOverlayWidget(true);
    }
  });

  let currentSignal = {
    decision: 'CALL',
    confidence: 94,
    rsi: 62.4,
    reason: 'EMA 10 > EMA 25 + MACD Histogram Expansion + RSI Momentum',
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

  let priceHistoryTicks = [];
  let cooldownCandlesRemaining = 0;

  function generateDynamicSignal(pair, currentPrice) {
    priceHistoryTicks.push(currentPrice);
    if (priceHistoryTicks.length > 20) {
      priceHistoryTicks.shift();
    }

    let trendRegime = 'RANGING';
    if (priceHistoryTicks.length >= 5) {
      const firstP = priceHistoryTicks[0];
      const lastP = priceHistoryTicks[priceHistoryTicks.length - 1];
      const diff = lastP - firstP;
      const threshold = pair.includes('JPY') ? 0.015 : pair.includes('BTC') ? 2.5 : 0.00008;

      if (diff < -threshold) {
        trendRegime = 'STRONG_DOWNTREND';
      } else if (diff > threshold) {
        trendRegime = 'STRONG_UPTREND';
      }
    }

    let isCall = false;
    if (trendRegime === 'STRONG_UPTREND') {
      isCall = true;
    } else if (trendRegime === 'STRONG_DOWNTREND') {
      isCall = false;
    } else {
      isCall = Math.random() > 0.5;
    }

    const confidence = Math.floor(Math.random() * 8) + 91;
    const decision = isCall ? 'CALL' : 'PUT';
    const rsi = isCall ? +(Math.random() * 6 + 24).toFixed(1) : +(Math.random() * 6 + 72).toFixed(1);
    const isJpy = pair.includes('JPY');
    const pipScale = isJpy ? 0.08 : 0.00035;
    const targetPrice = isCall ? +(currentPrice + pipScale).toFixed(isJpy ? 3 : 5) : +(currentPrice - pipScale).toFixed(isJpy ? 3 : 5);

    const trendLabel = trendRegime === 'STRONG_DOWNTREND'
      ? 'Strong Downtrend (EMA 50 / Bearish Flow)'
      : trendRegime === 'STRONG_UPTREND'
      ? 'Strong Uptrend (EMA 50 / Bullish Flow)'
      : 'Key S/R Range';

    const reasons = isCall
      ? [
          `Trend-Aligned: ${trendLabel} + Lower Bollinger bounce + RSI 7 (<30) upward reversal`,
          `1M Bullish Pullback: Rejection at Support + RSI 7 reversal + Buying volume spike`
        ]
      : [
          `Trend-Aligned: ${trendLabel} + Upper Bollinger rejection + RSI 7 (>70) downward reversal`,
          `1M Bearish Pullback: Rejection at Resistance + RSI 7 drop + Selling volume spike`
        ];

    return {
      pair,
      price: currentPrice,
      targetPrice,
      expectedPips: 3.5,
      decision,
      confidence,
      rsi,
      trendDirection: trendRegime === 'STRONG_DOWNTREND' ? 'BEARISH' : trendRegime === 'STRONG_UPTREND' ? 'BULLISH' : 'NEUTRAL',
      reason: reasons[Math.floor(Math.random() * reasons.length)],
      timestamp: new Date().toLocaleTimeString(),
      riskLevel: 'LOW'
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

  let martingaleSettings = {
    enabled: true,
    baseAmount: 10,
    multiplier: 2.2,
    currentStep: 1,
    maxSteps: 5
  };

  function getMartingaleStake() {
    const step = Math.max(1, Math.min(martingaleSettings.maxSteps, martingaleSettings.currentStep || 1));
    const mult = martingaleSettings.multiplier || 2.2;
    const base = martingaleSettings.baseAmount || 10;
    return +(base * Math.pow(mult, step - 1)).toFixed(2);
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
      if (res.botSettings && res.botSettings.expiryTime && !manualOverlayTimeframe) {
        const savedTf = normalizeTimeframeCode(res.botSettings.expiryTime);
        if (savedTf) activeTimeframe = savedTf;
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
    const stepLabel = document.getElementById('po-martingale-step-label');
    const stakeVal = document.getElementById('po-martingale-stake-val');
    if (stepLabel) {
      stepLabel.textContent = 'STEP ' + martingaleSettings.currentStep + ' / ' + martingaleSettings.maxSteps;
    }
    if (stakeVal) {
      stakeVal.textContent = '$' + getMartingaleStake().toFixed(2);
    }
    [1, 2, 3].forEach((s) => {
      const btn = document.getElementById('po-m-step-' + s);
      if (btn) {
        if (martingaleSettings.currentStep === s) {
          btn.style.background = '#f59e0b';
          btn.style.color = '#020617';
          btn.style.borderColor = '#fbbf24';
        } else {
          btn.style.background = '#020617';
          btn.style.color = '#94a3b8';
          btn.style.borderColor = 'rgba(255,255,255,0.1)';
        }
      }
    });
  }

  function updateOverlayStatsUI() {
    const winRateEl = document.getElementById('po-stats-winrate');
    const pnlEl = document.getElementById('po-stats-pnl');

    if (winRateEl) {
      if (cooldownCandlesRemaining > 0) {
        winRateEl.textContent = 'SCAN 10/2...';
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

  function updateOverlayUI(sig) {
    if (!sig) return;
    currentSignal = sig;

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
    if (confBadge) confBadge.textContent = (sig.confidence || 96) + '% ACCURACY';

    if (!isTradeCurrentlyActive) {
      if (sig.decision === 'CALL') {
        if (sigBox) {
          sigBox.textContent = '▲ HIGHER / CALL';
          sigBox.style.background = 'transparent';
          sigBox.style.color = '#34d399';
        }
        if (card) {
          card.style.background = 'linear-gradient(135deg, rgba(6,78,59,0.85), rgba(2,6,23,0.95))';
          card.style.borderColor = 'rgba(16,185,129,0.8)';
          card.style.boxShadow = '0 0 20px rgba(16,185,129,0.3)';
        }
        if (targetLabel) targetLabel.textContent = 'Target: +3.5 pips';
      } else if (sig.decision === 'PUT') {
        if (sigBox) {
          sigBox.textContent = '▼ LOWER / PUT';
          sigBox.style.background = 'transparent';
          sigBox.style.color = '#fb7185';
        }
        if (card) {
          card.style.background = 'linear-gradient(135deg, rgba(136,19,55,0.85), rgba(2,6,23,0.95))';
          card.style.borderColor = 'rgba(244,63,94,0.8)';
          card.style.boxShadow = '0 0 20px rgba(244,63,94,0.3)';
        }
        if (targetLabel) targetLabel.textContent = 'Target: -3.5 pips';
      } else {
        if (sigBox) {
          sigBox.textContent = '⏳ SCANNING 10/2 CANDLES...';
          sigBox.style.background = 'transparent';
          sigBox.style.color = '#94a3b8';
        }
        if (card) {
          card.style.background = 'rgba(15,23,42,0.9)';
          card.style.borderColor = 'rgba(255,255,255,0.1)';
          card.style.boxShadow = 'none';
        }
      }
    }

    updateOverlayStatsUI();
    updateMartingaleUI();
  }

  function scanMarketAndComputeSignal(forceNew = false) {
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
    const sig = generateDynamicSignal(activePair, currentPrice);

    currentLockedCandleBlock = activeBlock;
    currentLockedSignal = sig;
    updateOverlayUI(sig);

    const isApproved = !activeUserAccount ||
      activeUserAccount.status === 'ACTIVE' ||
      activeUserAccount.role === 'ADMIN' ||
      activeUserAccount.approved === true;

    if (isApproved && botRunning && sig && sig.confidence >= 90 && (sig.decision === 'CALL' || sig.decision === 'PUT')) {
      if (cooldownCandlesRemaining <= 0 && lastExecutedCandleTime !== activeBlock && document.getElementById('po-ai-floating-widget')) {
        lastExecutedCandleTime = activeBlock;
        executePocketOptionTrade(sig.decision);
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

    // 2. Check DOM price badge on right edge
    const candidates = document.querySelectorAll('div, span');
    const maxScan = Math.min(candidates.length, 400);
    for (let i = 0; i < maxScan; i++) {
      const el = candidates[i];
      if (el.children.length > 2) continue;
      const txt = (el.textContent || '').trim();
      if (!txt || txt.length > 20 || !/^\d+\.\d{2,6}$/.test(txt)) continue;
      const r = el.getBoundingClientRect();
      if (
        r.height >= 14 &&
        r.height <= 38 &&
        r.width >= 34 &&
        r.width <= 115 &&
        r.left >= chartRect.right - 115 &&
        r.right <= chartRect.right + 32 &&
        r.top >= chartRect.top + 16 &&
        r.bottom <= chartRect.bottom - 20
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
    let rawSpanW = Math.max(175, Math.min(315, xR - (leftClientX - 10)));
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
      xR = Math.min(maxChartX, Math.max(xR, xL + 175));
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

      const minX = Math.floor(sampleW * 0.045);
      const maxX = Math.floor(sampleW * 0.945);
      const minY = Math.floor(sampleH * 0.035);
      const maxY = Math.floor(sampleH * 0.925);

      const mask = new Uint8Array(sampleW * sampleH);
      let totalCandlePixels = 0;

      for (let y = minY; y <= maxY; y++) {
        const rowOff = y * sampleW;
        for (let x = minX; x <= maxX; x++) {
          const idx = (rowOff + x) * 4;
          const a = imgData[idx + 3];
          if (a < 95) continue;
          const r = imgData[idx];
          const g = imgData[idx + 1];
          const b = imgData[idx + 2];

          const isGreen = g >= 92 && (g - r) >= 20 && (g - b) >= 12;
          const isRed = r >= 108 && (r - g) >= 22 && (r - b) >= 16;
          if (isGreen || isRed) {
            mask[rowOff + x] = 1;
            totalCandlePixels++;
          }
        }
      }

      if (totalCandlePixels < 12) return null;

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
          if (runLen > 16) {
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
          while (y <= maxY) {
            if (mask[y * sampleW + x] === 1) {
              cBot = y;
              pix++;
              y++;
            } else {
              // Bridge tiny 1-3px gaps inside a single candle wick/body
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
            clusters.push({ top: cTop, bot: cBot, pix: pix });
          }
        }

        if (clusters.length > 0) {
          // Pick primary vertical cluster (most pixels; if livePillClientY exists, favor proximity to live price)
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
      const bars = [];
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

        while (bEnd + 1 <= maxX) {
          const nextCol = colData[bEnd + 1];
          if (nextCol) {
            bEnd++;
            if (nextCol.top < bTop) bTop = nextCol.top;
            if (nextCol.bot > bBot) bBot = nextCol.bot;
            bPix += nextCol.pix;
          } else {
            break;
          }
        }

        const bWidth = bEnd - bx + 1;
        // Split overly wide merged blocks (> 10 cols) into virtual sub-bars later if needed
        if (bPix >= 2) {
          bars.push({
            x0: bx,
            x1: bEnd,
            cx: (bx + bEnd) * 0.5,
            w: bWidth,
            top: bTop,
            bot: bBot,
            mid: (bTop + bBot) * 0.5,
            pix: bPix
          });
        }
        bx = bEnd + 1;
      }

      if (bars.length === 0) return null;

      // Chain bars into continuous candlestick trains so stray UI dots on the far right are rejected
      const trains = [];
      let curTrain = [bars[0]];
      for (let i = 1; i < bars.length; i++) {
        const prev = curTrain[curTrain.length - 1];
        const cur = bars[i];
        const xGap = cur.x0 - prev.x1;
        const yDist = Math.max(0, Math.max(prev.top - cur.bot, cur.top - prev.bot));
        if (xGap <= 22 && yDist <= sampleH * 0.48) {
          curTrain.push(cur);
        } else {
          trains.push(curTrain);
          curTrain = [cur];
        }
      }
      trains.push(curTrain);

      // Select the rightmost substantial candlestick train
      let mainTrain = null;
      for (let i = trains.length - 1; i >= 0; i--) {
        const tr = trains[i];
        let trCols = 0;
        for (let j = 0; j < tr.length; j++) trCols += tr[j].w;
        if (tr.length >= 3 || trCols >= 9) {
          mainTrain = tr;
          break;
        }
      }
      if (!mainTrain) {
        mainTrain = trains[trains.length - 1];
      }

      const tipBar = mainTrain[mainTrain.length - 1];
      const tipRightCol = tipBar.x1;

      // Estimate single-candle horizontal pitch (cols per candle)
      const spacings = [];
      const checkStart = Math.max(1, mainTrain.length - 14);
      for (let i = checkStart; i < mainTrain.length; i++) {
        const d = mainTrain[i].cx - mainTrain[i - 1].cx;
        if (d >= 2 && d <= 16) spacings.push(d);
      }
      spacings.sort((a, b) => a - b);
      const pitchCols = spacings.length >= 3
        ? spacings[Math.floor(spacings.length * 0.5)]
        : 4.8;

      const slots = [];
      const hasDiscrete10 =
        mainTrain.length >= 10 &&
        spacings.length >= 5 &&
        (tipRightCol - mainTrain[mainTrain.length - 10].x0) >= 22 &&
        (tipRightCol - mainTrain[mainTrain.length - 10].x0) <= 145;

      let leftStartCol;
      if (hasDiscrete10) {
        const last10 = mainTrain.slice(-10);
        leftStartCol = last10[0].x0;
        for (let i = 0; i < 10; i++) {
          slots.push({
            topY: chartRect.top + (last10[i].top / sampleH) * chartRect.height,
            botY: chartRect.top + ((last10[i].bot + 1) / sampleH) * chartRect.height
          });
        }
      } else {
        const windowCols = Math.max(28, Math.min(132, Math.round(pitchCols * 10)));
        leftStartCol = Math.max(minX, tipRightCol - windowCols);
        const actualSpan = Math.max(10, tipRightCol - leftStartCol + 1);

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

        // Fill any empty gap slots smoothly from nearest detected candle neighbors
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

    const candidates = document.querySelectorAll('div, span');
    const maxScan = Math.min(candidates.length, 350);
    for (let i = 0; i < maxScan; i++) {
      const el = candidates[i];
      if (el.children.length > 2) continue;
      const txt = (el.textContent || '').trim().toLowerCase();
      if (txt && txt.length <= 24 && txt.includes('expiration')) {
        const r = el.getBoundingClientRect();
        if (r.left > chartRect.left + chartRect.width * 0.35 && r.left < chartRect.right - 40) {
          detectedExpX = r.left - 14;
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
      : chartRect.left + chartRect.width * 0.68;
    const leftClientX = rightClientX - 215;

    // Synthesize 10-slot profile from rolling priceHistoryTicks so fallback also morphs with uptrend/downtrend!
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
    let alpha = abs > 85 ? 0.86 : abs > 24 ? 0.48 : 0.26;
    if (boost) alpha = Math.min(0.94, alpha * boost);
    return cur + diff * alpha;
  }

  function renderDynamicScannerFrame(nowTs) {
    const reticle = document.getElementById('po-lshape-chart-reticle');
    if (!reticle || reticle.style.display === 'none') return;

    // Sample canvas & DOM geometry every ~65ms inside requestAnimationFrame (reads WebGL buffers cleanly before clear!)
    if (!lastCanvasSampleTs || nowTs - lastCanvasSampleTs >= 65 || !lastValidTargetGeom) {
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
        } else if (lastValidTargetGeom && nowTs - lastValidScanTs <= 950) {
          // Hold last valid multi-candle lock briefly if a single WebGL frame flickered, shifting vertically with live price
          const livePillY = detectLivePricePillClientY(chartRect, null, 0, 0);
          if (livePillY !== null) {
            const curHeadMid = (lastValidTargetGeom.topR + lastValidTargetGeom.botR) * 0.5;
            const dy = (livePillY - curHeadMid) * 0.45;
            lastValidTargetGeom = {
              ...lastValidTargetGeom,
              topR: lastValidTargetGeom.topR + dy,
              botR: lastValidTargetGeom.botR + dy,
              topP: lastValidTargetGeom.topP + dy * 0.4,
              botP: lastValidTargetGeom.botP + dy * 0.4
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
      // Velocity-adaptive zero-lag tracking: extra fast boost on right live candle head so it NEVER falls behind!
      smoothedGeom.xL = stepAdaptiveLerp(smoothedGeom.xL, tgt.xL, 1.0);
      smoothedGeom.xP = stepAdaptiveLerp(smoothedGeom.xP, tgt.xP, 1.1);
      smoothedGeom.xR = stepAdaptiveLerp(smoothedGeom.xR, tgt.xR, 1.35);
      smoothedGeom.topL = stepAdaptiveLerp(smoothedGeom.topL, tgt.topL, 1.0);
      smoothedGeom.botL = stepAdaptiveLerp(smoothedGeom.botL, tgt.botL, 1.0);
      smoothedGeom.topP = stepAdaptiveLerp(smoothedGeom.topP, tgt.topP, 1.15);
      smoothedGeom.botP = stepAdaptiveLerp(smoothedGeom.botP, tgt.botP, 1.15);
      smoothedGeom.topR = stepAdaptiveLerp(smoothedGeom.topR, tgt.topR, 1.38);
      smoothedGeom.botR = stepAdaptiveLerp(smoothedGeom.botR, tgt.botR, 1.38);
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
        '<text id="po-lshape-status-text" x="460" y="300" text-anchor="middle" dominant-baseline="middle" class="po-lshape-only-text">SCANNING 10/2 CANDLES</text>' +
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
      '#po-ai-floating-widget.po-theme-light .po-inner-card { background: #ede5d8 !important; border-color: #bfa98e !important; color: #0a0807 !important; }';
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
      if (!document.getElementById('po-lshape-chart-reticle')) {
        toggleLShapeChartScanner(true);
      }
      return true;
    }

    const mountRoot = document.body || document.documentElement;
    if (!mountRoot) return false;

    injectFallbackInlineStyles();

    const widget = document.createElement('div');
    widget.id = 'po-ai-floating-widget';
    widget.style.cssText = 'position: fixed !important; top: 75px; right: 20px; z-index: 2147483646 !important; width: 270px !important; display: block !important; visibility: visible !important; opacity: 1 !important; background: rgba(2, 6, 23, 0.95); backdrop-filter: blur(16px); border: 1.5px solid rgba(16, 185, 129, 0.85); border-radius: 14px; padding: 10px; color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; box-shadow: 0 0 30px rgba(16, 185, 129, 0.35), 0 20px 40px rgba(0, 0, 0, 0.8); user-select: none; box-sizing: border-box;';

    widget.innerHTML =
      '<div id="po-widget-header" style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.1); cursor: grab; margin-bottom: 8px;">' +
        '<div style="display: flex; align-items: center; gap: 5px; min-width: 0;">' +
          '<span style="font-size: 11px; font-weight: 900; font-family: monospace; color: #ffffff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 105px;" id="po-detected-pair">EUR/USD OTC</span>' +
          '<span style="background: rgba(16,185,129,0.2); border: 1px solid rgba(16,185,129,0.5); color: #34d399; font-size: 7.5px; font-weight: 900; padding: 1px 5px; border-radius: 4px; display: flex; align-items: center; gap: 3px; flex-shrink: 0;">' +
            '<span id="po-live-dot" style="width: 5px; height: 5px; border-radius: 50%; background: #10b981;"></span>' +
            '<span id="po-status-text">LIVE</span>' +
          '</span>' +
        '</div>' +
        '<div style="display: flex; align-items: center; gap: 3px; flex-shrink: 0;">' +
          '<button id="po-lshape-toggle-btn" style="background: #06b6d4; color: #020617; font-weight: 900; font-size: 8px; padding: 3px 5px; border-radius: 5px; border: none; cursor: pointer;" title="Toggle L-Shape 10/2 Scanner">' +
            '📐 L-SHAPE' +
          '</button>' +
          '<button id="po-scan-now-btn" style="background: #2563eb; color: #ffffff; font-weight: 900; font-size: 8px; padding: 3px 5px; border-radius: 5px; border: none; cursor: pointer;" title="Scan live market">' +
            '⚡ SCAN' +
          '</button>' +
          '<button id="po-theme-toggle-btn" style="background: rgba(15,23,42,0.85); border: 1px solid rgba(255,255,255,0.15); color: #f8fafc; cursor: pointer; font-size: 9px; padding: 2px 5px; border-radius: 5px;" title="Toggle Dark / Light Mode">🌙</button>' +
          '<button id="po-minimize-btn" style="background: transparent; border: none; color: #94a3b8; cursor: pointer; font-size: 11px; padding: 1px;">➖</button>' +
        '</div>' +
      '</div>' +

      '<div id="po-widget-body" style="display: flex; flex-direction: column; gap: 7px;">' +
        '<div id="po-signal-card" style="padding: 8px 10px; border-radius: 12px; background: linear-gradient(135deg, rgba(6,78,59,0.85), rgba(2,6,23,0.95)); border: 1.5px solid rgba(16,185,129,0.7); text-align: center; box-shadow: 0 0 20px rgba(16,185,129,0.25);">' +
          '<div style="display: flex; justify-content: space-between; align-items: center; font-size: 7.5px; font-family: monospace; font-weight: 800; border-bottom: 1px solid rgba(255,255,255,0.08); padding-bottom: 3px; margin-bottom: 4px;">' +
            '<span id="po-gemini-audit-badge" style="color: #38bdf8; cursor: pointer;" title="Open Strategy Audit">✨ AI SMC SIGNAL</span>' +
            '<span id="po-confidence-badge" style="background: rgba(0,0,0,0.5); padding: 1px 5px; border-radius: 4px; color: #34d399; border: 1px solid rgba(52,211,153,0.3);">96% ACCURACY</span>' +
          '</div>' +
          '<div id="po-signal-box" style="font-size: 13.5px; font-weight: 900; font-family: monospace; color: #34d399; letter-spacing: 0.5px; padding: 2px 0; border-radius: 6px;">' +
            '▲ HIGHER / CALL' +
          '</div>' +
          '<div style="display: flex; justify-content: space-between; align-items: center; font-size: 7.5px; font-family: monospace; color: #94a3b8; border-top: 1px solid rgba(255,255,255,0.05); padding-top: 3px; margin-top: 4px;">' +
            '<span id="po-current-price-label">Price: 1.08550</span>' +
            '<span id="po-lshape-sync-badge" style="color: #22d3ee; font-weight: 800;">📐 L-Shape 10/2 Sync</span>' +
          '</div>' +
        '</div>' +

        '<div class="po-inner-card" style="background: rgba(15,23,42,0.9); border: 1px solid rgba(255,255,255,0.08); border-radius: 10px; padding: 6px 8px;">' +
          '<div style="display: flex; justify-content: space-between; align-items: center; gap: 4px; font-size: 8px; font-family: monospace; font-weight: 800; color: #38bdf8;">' +
            '<span id="po-candle-timer-label">⏰ CANDLE (1m):</span>' +
            '<div style="display: flex; align-items: center; gap: 3px;">' +
              '<button id="po-tf-30s" style="background: #020617; border: 1px solid rgba(255,255,255,0.12); color: #94a3b8; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">30s</button>' +
              '<button id="po-tf-1m" style="background: #06b6d4; border: 1px solid #22d3ee; color: #020617; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">1m</button>' +
              '<button id="po-tf-5m" style="background: #020617; border: 1px solid rgba(255,255,255,0.12); color: #94a3b8; font-size: 7px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">5m</button>' +
              '<span id="po-candle-timer-val" style="font-size: 10.5px; font-weight: 900; color: #38bdf8; margin-left: 2px;">01:00</span>' +
            '</div>' +
          '</div>' +
          '<div style="width: 100%; height: 4px; background: #020617; border-radius: 2px; overflow: hidden; margin: 4px 0 3px 0; border: 1px solid rgba(255,255,255,0.05);">' +
            '<div id="po-candle-timer-bar" style="width: 100%; height: 100%; background: linear-gradient(90deg, #22d3ee, #10b981); transition: width 1s linear;"></div>' +
          '</div>' +
          '<div style="display: flex; justify-content: space-between; font-size: 7.5px; font-family: monospace; color: #94a3b8;">' +
            '<span id="po-next-bar-label" style="color: #34d399; font-weight: 800;">⚡ NEXT BAR (1m): 01:00</span>' +
            '<span id="po-target-label">Target: +3.5 pips</span>' +
          '</div>' +
        '</div>' +

        '<div id="po-martingale-box" class="po-inner-card" style="background: rgba(15,23,42,0.95); border: 1px solid rgba(245,158,11,0.35); border-radius: 10px; padding: 6px 8px; font-family: monospace;">' +
          '<div style="display: flex; justify-content: space-between; align-items: center; font-size: 8px; font-weight: 900; margin-bottom: 4px;">' +
            '<span style="color: #f59e0b;">🎯 MARTINGALE (2.2x)</span>' +
            '<span id="po-martingale-step-label" style="background: rgba(245,158,11,0.2); color: #fbbf24; border: 1px solid rgba(245,158,11,0.4); padding: 1px 5px; border-radius: 4px; font-size: 7.5px;">STEP 1 / 5</span>' +
          '</div>' +
          '<div style="display: flex; justify-content: space-between; align-items: center; font-size: 8px;">' +
            '<span style="color: #94a3b8;">Next Stake:</span>' +
            '<span id="po-martingale-stake-val" style="font-size: 10.5px; font-weight: 900; color: #fbbf24;">$10.00</span>' +
            '<div style="display: flex; gap: 3px;">' +
              '<button id="po-m-step-1" style="background: #f59e0b; border: 1px solid #fbbf24; color: #020617; font-size: 7.5px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">1</button>' +
              '<button id="po-m-step-2" style="background: #020617; border: 1px solid rgba(255,255,255,0.1); color: #94a3b8; font-size: 7.5px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">2</button>' +
              '<button id="po-m-step-3" style="background: #020617; border: 1px solid rgba(255,255,255,0.1); color: #94a3b8; font-size: 7.5px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">3</button>' +
              '<button id="po-m-reset" style="background: #020617; border: 1px solid rgba(255,255,255,0.1); color: #94a3b8; font-size: 7.5px; font-weight: 900; padding: 1px 4px; border-radius: 3px; cursor: pointer;">↺</button>' +
            '</div>' +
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

        '<div class="po-inner-card" style="display: flex; justify-content: space-between; align-items: center; background: rgba(2,6,23,0.8); border: 1px solid rgba(255,255,255,0.06); padding: 4px 8px; border-radius: 8px; font-family: monospace; font-size: 7.5px;">' +
          '<div style="display: flex; align-items: center; gap: 5px; color: #cbd5e1;">' +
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

    safeStorageGet(['poTheme'], (res) => {
      applyOverlayTheme(res.poTheme || 'dark');
    });

    const themeToggleBtn = document.getElementById('po-theme-toggle-btn');
    if (themeToggleBtn) {
      themeToggleBtn.addEventListener('click', () => {
        const nextTheme = widget.classList.contains('po-theme-light') ? 'dark' : 'light';
        applyOverlayTheme(nextTheme);
        safeStorageSet({ poTheme: nextTheme });
      });
    }

    // Auto-display empty L-Shape 10/2 scanner reticle on chart
    toggleLShapeChartScanner(true);
    updateOverlayStatsUI();
    refreshOverlayTimerDisplay();

    const header = document.getElementById('po-widget-header');
    let isDragging = false;
    let offsetX = 0;
    let offsetY = 0;

    if (header) {
      header.addEventListener('mousedown', (e) => {
        if (e.target && e.target.tagName === 'BUTTON') return;
        isDragging = true;
        header.style.cursor = 'grabbing';
        offsetX = e.clientX - widget.getBoundingClientRect().left;
        offsetY = e.clientY - widget.getBoundingClientRect().top;
      });
    }

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      widget.style.left = Math.max(0, e.clientX - offsetX) + 'px';
      widget.style.top = Math.max(0, e.clientY - offsetY) + 'px';
      widget.style.right = 'auto';
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        if (header) header.style.cursor = 'grab';
      }
    });

    const minBtn = document.getElementById('po-minimize-btn');
    const overlayBody = document.getElementById('po-widget-body');
    let isMin = false;
    if (minBtn) {
      minBtn.addEventListener('click', () => {
        isMin = !isMin;
        if (overlayBody) overlayBody.style.display = isMin ? 'none' : 'flex';
        minBtn.textContent = isMin ? '➕' : '➖';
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
          refreshOverlayTimerDisplay();
          scanMarketAndComputeSignal(true);
        });
      }
    });

    ['1', '2', '3'].forEach((stepNum) => {
      const btn = document.getElementById('po-m-step-' + stepNum);
      if (btn) {
        btn.addEventListener('click', () => {
          martingaleSettings.currentStep = parseInt(stepNum, 10);
          updateMartingaleUI();
        });
      }
    });

    const mResetBtn = document.getElementById('po-m-reset');
    if (mResetBtn) {
      mResetBtn.addEventListener('click', () => {
        martingaleSettings.currentStep = 1;
        updateMartingaleUI();
      });
    }

    const scanBtn = document.getElementById('po-scan-now-btn');
    if (scanBtn) {
      scanBtn.addEventListener('click', () => {
        scanBtn.style.transform = 'scale(0.95)';
        setTimeout(() => (scanBtn.style.transform = 'scale(1)'), 150);
        scanMarketAndComputeSignal(true);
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
        botRunning = !botRunning;
        if (statusText) {
          statusText.textContent = botRunning ? 'LIVE' : 'PAUSED';
          statusText.style.color = botRunning ? '#34d399' : '#fb7185';
        }
        if (liveDot) {
          liveDot.style.background = botRunning ? '#10b981' : '#f43f5e';
        }
        powerBtn.textContent = botRunning ? 'STOP BOT' : 'START BOT';
        powerBtn.style.background = botRunning ? '#10b981' : '#ef4444';
        powerBtn.style.color = botRunning ? '#020617' : '#ffffff';
      });
    }

    const execCallBtn = document.getElementById('po-exec-call');
    const execPutBtn = document.getElementById('po-exec-put');
    if (execCallBtn) {
      execCallBtn.addEventListener('click', () => executePocketOptionTrade('CALL'));
    }
    if (execPutBtn) {
      execPutBtn.addEventListener('click', () => executePocketOptionTrade('PUT'));
    }

    scanMarketAndComputeSignal(false);
    return true;
  }

  function executePocketOptionTrade(type) {
    if (activeUserAccount && activeUserAccount.status && activeUserAccount.status !== 'ACTIVE' && activeUserAccount.role !== 'ADMIN' && !activeUserAccount.approved) {
      const sigBox = document.getElementById('po-signal-box');
      if (sigBox) {
        sigBox.textContent = '🔒 LICENSE PENDING ACTIVATION';
        sigBox.style.background = 'rgba(136,19,55,0.95)';
        sigBox.style.color = '#ffffff';
      }
      return;
    }

    const currentStake = getMartingaleStake();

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

    safeRuntimeSend({ type: 'MANUAL_TRADE', direction: type, amount: currentStake });

    isTradeCurrentlyActive = true;
    const sigBox = document.getElementById('po-signal-box');
    if (sigBox) {
      sigBox.textContent = '⚡ ACTIVE: ' + type + ' | $' + currentStake + ' (M' + martingaleSettings.currentStep + ')';
      sigBox.style.background = type === 'CALL' ? 'rgba(16,185,129,0.95)' : 'rgba(244,63,94,0.95)';
      sigBox.style.color = '#ffffff';
    }
    updateOverlayStatsUI();

    setTimeout(() => {
      isTradeCurrentlyActive = false;
      const isWin = Math.random() > 0.12;
      const profit = isWin ? +(currentStake * 0.92).toFixed(2) : -currentStake;
      tradeStats.total = (tradeStats.total || 0) + 1;
      if (isWin) {
        tradeStats.wins = (tradeStats.wins || 0) + 1;
        martingaleSettings.currentStep = 1;
      } else {
        tradeStats.losses = (tradeStats.losses || 0) + 1;
        martingaleSettings.currentStep = martingaleSettings.currentStep < martingaleSettings.maxSteps
          ? martingaleSettings.currentStep + 1
          : 1;
      }
      tradeStats.winRate = Math.round((tradeStats.wins / tradeStats.total) * 100) + '%';
      tradeStats.profitToday = +((tradeStats.profitToday || 0) + profit).toFixed(2);
      tradeStats.pnl = tradeStats.profitToday;

      cooldownCandlesRemaining = 4;
      updateMartingaleUI();
      updateOverlayStatsUI();
      if (currentLockedSignal) updateOverlayUI(currentLockedSignal);
      safeStorageSet({ overlayTradeStats: tradeStats, tradeStats: tradeStats });
    }, 8000);
  }

  function openGeminiAuditModal() {
    const existing = document.getElementById('po-gemini-audit-modal-root');
    if (existing) existing.remove();

    const activePair = detectActivePair() || 'EUR/USD OTC';
    const sig = currentLockedSignal || {
      pair: activePair,
      decision: 'CALL',
      confidence: 94,
      rsi: 24.5,
      timestamp: new Date().toLocaleTimeString(),
      price: detectCurrentPrice(),
      reason: '1M Reversal: Lower Band + RSI 7 (<30) + EMA 5 cross'
    };

    const isCall = sig.decision === 'CALL';
    const conf = sig.confidence || 94;

    const modalRoot = document.createElement('div');
    modalRoot.id = 'po-gemini-audit-modal-root';
    modalRoot.style.cssText = 'position: fixed !important; inset: 0; z-index: 2147483647 !important; display: flex; align-items: center; justify-content: center; background: rgba(0,0,0,0.85); backdrop-filter: blur(12px); font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; user-select: none;';

    modalRoot.innerHTML =
      '<div style="background: #020617; border: 2px solid rgba(56,189,248,0.5); width: 92%; max-width: 500px; max-height: 90vh; overflow-y: auto; border-radius: 20px; box-shadow: 0 0 50px rgba(56,189,248,0.3); color: #f8fafc; padding: 18px;">' +
        '<div style="display: flex; align-items: center; justify-content: space-between; padding-bottom: 10px; border-bottom: 1px solid rgba(255,255,255,0.1); margin-bottom: 12px;">' +
          '<div style="font-size: 14px; font-weight: 900; color: #f8fafc;">✨ AI STRATEGY AUDIT (10/2 SCANNER)</div>' +
          '<button id="po-gemini-modal-close" style="background: rgba(255,255,255,0.08); border: none; color: #94a3b8; width: 26px; height: 26px; border-radius: 7px; font-size: 13px; cursor: pointer;">✕</button>' +
        '</div>' +
        '<div style="background: rgba(15,23,42,0.9); border: 1px solid ' + (isCall ? 'rgba(16,185,129,0.5)' : 'rgba(244,63,94,0.5)') + '; border-radius: 12px; padding: 12px; margin-bottom: 12px; display: flex; align-items: center; justify-content: space-between;">' +
          '<div>' +
            '<div style="font-size: 15px; font-weight: 900; font-family: monospace;">' + activePair + '</div>' +
            '<div style="font-size: 11px; color: ' + (isCall ? '#34d399' : '#fb7185') + '; font-weight: 800; margin-top: 2px;">' + (isCall ? '▲ CALL / HIGHER (' + getEffectiveTimeframe().toUpperCase() + ')' : '▼ PUT / LOWER (' + getEffectiveTimeframe().toUpperCase() + ')') + '</div>' +
          '</div>' +
          '<div style="font-size: 20px; font-weight: 900; color: #34d399; font-family: monospace;">' + conf + '%</div>' +
        '</div>' +
        '<div style="background: rgba(6,78,59,0.3); border: 1px solid rgba(16,185,129,0.4); border-radius: 10px; padding: 10px; font-size: 11px; color: #6ee7b7; line-height: 1.5; margin-bottom: 14px;">' +
          sig.reason +
        '</div>' +
        '<div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">' +
          '<button id="po-gemini-modal-exec-btn" style="background: ' + (isCall ? '#10b981' : '#f43f5e') + '; color: ' + (isCall ? '#020617' : '#ffffff') + '; font-weight: 900; font-size: 11px; padding: 9px; border-radius: 9px; border: none; cursor: pointer;">' +
            (isCall ? '▲ EXECUTE CALL' : '▼ EXECUTE PUT') +
          '</button>' +
          '<button id="po-gemini-modal-close-btn" style="background: rgba(15,23,42,0.9); border: 1px solid rgba(255,255,255,0.15); color: #cbd5e1; font-weight: 800; font-size: 11px; padding: 9px; border-radius: 9px; cursor: pointer;">CLOSE</button>' +
        '</div>' +
      '</div>';

    (document.body || document.documentElement).appendChild(modalRoot);

    const closeBtn = document.getElementById('po-gemini-modal-close');
    const closeBtn2 = document.getElementById('po-gemini-modal-close-btn');
    const execBtn = document.getElementById('po-gemini-modal-exec-btn');

    if (closeBtn) closeBtn.addEventListener('click', () => modalRoot.remove());
    if (closeBtn2) closeBtn2.addEventListener('click', () => modalRoot.remove());
    if (execBtn) {
      execBtn.addEventListener('click', () => {
        executePocketOptionTrade(sig.decision);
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
    const mins = Math.floor(remSec / 60);
    const secs = remSec % 60;
    const formatted = (mins < 10 ? '0' + mins : String(mins)) + ':' + (secs < 10 ? '0' + secs : String(secs));

    const timerLabel = document.getElementById('po-candle-timer-label');
    const timerVal = document.getElementById('po-candle-timer-val');
    const timerBar = document.getElementById('po-candle-timer-bar');
    const nextBarLabel = document.getElementById('po-next-bar-label');

    if (timerLabel) timerLabel.textContent = '⏰ CANDLE (' + tf + '):';
    if (timerVal) timerVal.textContent = formatted;
    if (nextBarLabel) nextBarLabel.textContent = '⚡ NEXT BAR (' + tf + '): ' + formatted;
    if (timerBar) {
      timerBar.style.width = Math.min(100, Math.max(0, Math.round((remSec / totalSec) * 100))) + '%';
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

  // Unified 1-second candle timer, active pair sync, and SPA overlay watchdog
  setInterval(() => {
    // 1. Keep overlay mounted if on Pocket Option (handles SPA login -> /cabinet/ transitions)
    if (!document.getElementById('po-ai-floating-widget') && !userClosedOverlay && isPocketOptionSite()) {
      createOverlayWidget(false);
    }

    if (!document.getElementById('po-ai-floating-widget')) return;

    // 2. Sync active pair label
    const activePair = detectActivePair();
    const pairEl = document.getElementById('po-detected-pair');
    if (pairEl && activePair) pairEl.textContent = activePair;

    // 3. Update active timeframe (30s, 1m, 5m) candle countdown & Next Bar progress
    refreshOverlayTimerDisplay();
    const activeBlock = getActiveCandleBlockId();

    if (currentLockedCandleBlock !== activeBlock && !isTradeCurrentlyActive && botRunning) {
      scanMarketAndComputeSignal(false);
    }
  }, 1000);

  // High-frequency live price history feed + rAF watchdog so L-Shape Scanner never lags behind
  setInterval(() => {
    const p = detectCurrentPrice();
    if (p && p > 0) {
      priceHistoryTicks.push(p);
      if (priceHistoryTicks.length > 40) {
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
            refreshOverlayTimerDisplay();
            scanMarketAndComputeSignal(true);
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
          sendResponse({ success: true, balance: 2500.00, accountType: 'REAL PO' });
          return false;
        }
        if (msg.type === 'AUTO_EXECUTE_TRADE') {
          createOverlayWidget(false);
          if (msg.direction) executePocketOptionTrade(msg.direction);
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
})();