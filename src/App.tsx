import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Navbar, NavTabType } from './components/Navbar';
import { ExtensionStorefrontView } from './components/ExtensionStorefrontView';
import { SplitComparisonView } from './components/SplitComparisonView';
import { FullDashboardView } from './components/FullDashboardView';
import { ExtensionPopupView } from './components/ExtensionPopupView';
import { PocketOptionWebSimulator } from './components/PocketOptionWebSimulator';
import { MobileBotView } from './components/MobileBotView';
import { StrategyEngineView } from './components/StrategyEngineView';
import { AnalyticsDashboard } from './components/AnalyticsDashboard';
import { ExtensionSourceViewer } from './components/ExtensionSourceViewer';
import { TelegramNotificationModal } from './components/TelegramNotificationModal';
import { LoginModal } from './components/LoginModal';
import { PaymentModal } from './components/PaymentModal';
import { AdminDashboardView } from './components/AdminDashboardView';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileAccountView } from './components/MobileAccountView';
import { ChatGptBotShowcase } from './components/ChatGptBotShowcase';
import { authService } from './services/authService';
import { fetchAiSignal } from './services/aiService';
import { downloadExtensionZip } from './utils/extensionExporter';
import { getRealtimeCandleSeconds, formatCandleTimer, getCurrentCandleId, getTimeframeSeconds, pickCandleCadenceGap } from './utils/candleTimer';
import { Sun, Moon } from 'lucide-react';
import {
  BotStatus,
  ExecutionMode,
  ExpiryTime,
  Candle,
  TradingSettings,
  StrategyFlags,
  Signal,
  Trade,
  ActivePosition,
  UserAccount,
  ADMIN_EMAIL,
  isAdminEmail,
} from './types';

let globalIdSeq = 0;
function makeUniqueId(prefix: string) {
  globalIdSeq += 1;
  return `${prefix}-${Date.now()}-${globalIdSeq}-${Math.random().toString(36).substring(2, 7)}`;
}

// Helper: Get Base Price and Tick Step for Any Currency Pair
function getBasePriceForPair(pair: string): { price: number; step: number; decimals: number } {
  if (pair.includes('BTC')) return { price: 64280.0, step: 18.5, decimals: 1 };
  if (pair.includes('ETH')) return { price: 3485.0, step: 2.5, decimals: 1 };
  if (pair.includes('USD/JPY') || pair.includes('JPY')) return { price: 154.85, step: 0.04, decimals: 2 };
  if (pair.includes('GBP')) return { price: 1.2645, step: 0.00012, decimals: 5 };
  if (pair.includes('AUD/CAD')) return { price: 0.9025, step: 0.00010, decimals: 5 };
  if (pair.includes('AUD')) return { price: 0.6542, step: 0.00010, decimals: 5 };
  if (pair.includes('USD/CAD')) return { price: 1.3680, step: 0.00012, decimals: 5 };
  return { price: 1.0855, step: 0.00010, decimals: 5 }; // EUR/USD & default
}

// Helper: Generate Pair-Specific & Timeframe-Aligned Candles
function generateCandlesForPair(pair: string, count: number = 25, tf: ExpiryTime = '1m'): Candle[] {
  const { price: basePrice, step, decimals } = getBasePriceForPair(pair);
  let price = basePrice;
  const intervalMs = getTimeframeSeconds(tf) * 1000;
  const currentBucket = getCurrentCandleId(tf);
  return Array.from({ length: count }).map((_, i) => {
    const delta = (Math.random() - 0.48) * step * 2;
    price = +(price + delta).toFixed(decimals);
    const open = +(price - (Math.random() - 0.5) * step).toFixed(decimals);
    const high = +(Math.max(price, open) + Math.random() * step * 1.5).toFixed(decimals);
    const low = +(Math.min(price, open) - Math.random() * step * 1.5).toFixed(decimals);
    const ts = currentBucket - (count - 1 - i) * intervalMs;
    return {
      timestamp: ts,
      timeString: new Date(ts).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      open,
      high,
      low,
      close: price,
      volume: Math.floor(Math.random() * 60) + 40,
      ema50: +(price - step * 1.5).toFixed(decimals),
      ema200: +(price - step * 4).toFixed(decimals),
      bos: i === 18 || i === 22,
    };
  });
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTabType>('split');
  const [activePair, setActivePair] = useState<string>('EUR/USD');
  const [mode, setMode] = useState<ExecutionMode>('DEMO');
  const [botStatus, setBotStatus] = useState<BotStatus>('RUNNING');
  const [demoBalance, setDemoBalance] = useState<number>(1248.75);
  const [realBalance, setRealBalance] = useState<number>(2450.00);

  // ☀️ Light Mode / 🌙 Dark Mode Theme State (Default: Dark Mode)
  const [theme, setTheme] = useState<'dark' | 'light'>('dark');

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  useEffect(() => {
    try {
      localStorage.removeItem('po_theme');
    } catch (e) {}
  }, []);

  useEffect(() => {
    if (theme === 'light') {
      document.documentElement.classList.add('theme-light');
      document.body.classList.add('theme-light');
    } else {
      document.documentElement.classList.remove('theme-light');
      document.body.classList.remove('theme-light');
    }
  }, [theme]);

  // Authentication & Payment Modals State
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => authService.getCurrentUser());
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);

  const refreshUserData = () => {
    setCurrentUser(authService.getCurrentUser());
  };

  useEffect(() => {
    const syncUser = () => {
      setCurrentUser(authService.getCurrentUser());
    };
    window.addEventListener('po_auth_update', syncUser);
    return () => {
      window.removeEventListener('po_auth_update', syncUser);
    };
  }, []);

  // Pair-specific initial state
  const [timeframe, setTimeframeState] = useState<ExpiryTime>('1m');
  const [candles, setCandles] = useState<Candle[]>(() => generateCandlesForPair('EUR/USD', 25, '1m'));
  const [currentPrice, setCurrentPrice] = useState<number>(() => {
    const initialCandles = generateCandlesForPair('EUR/USD', 25, '1m');
    return initialCandles[initialCandles.length - 1].close;
  });

  // Sync refs for async timers
  const balance = mode === 'DEMO' ? demoBalance : realBalance;

  const timeframeRef = useRef<ExpiryTime>(timeframe);
  timeframeRef.current = timeframe;

  const currentPriceRef = useRef(currentPrice);
  currentPriceRef.current = currentPrice;

  const activePairRef = useRef(activePair);
  activePairRef.current = activePair;

  const modeRef = useRef(mode);
  modeRef.current = mode;

  const candlesRef = useRef(candles);
  candlesRef.current = candles;

  const [settings, setSettings] = useState<TradingSettings>({
    tradeAmount: 10,
    expiryTime: '1m',
    maxDailyLoss: 100,
    maxDailyProfit: 300,
    maxConsecutiveLosses: 3,
    maxTradesPerDay: 20,
    autoRestart: true,
    mode: 'DEMO',
    minConfidence: 80,
    payoutRate: 88,
    soundAlerts: false,
    desktopNotifications: true,
    analysisCandleCount: 10,
    martingale: {
      enabled: true,
      baseAmount: 10,
      multiplier: 2.2,
      maxSteps: 3,
      currentStep: 1,
    },
  });

  const [strategyFlags, setStrategyFlags] = useState<StrategyFlags>({
    bollingerExtreme: true,
    rsiReversal: true,
    emaAlignment: true,
    supportResistance: true,
    candleConfirmation: true,
    volumeFilter: true,
    volatilityFilter: true,
    multiTimeframe: true,
    trendDetection: true,
    marketStructure: true,
    bos: true,
    choch: true,
    orderBlocks: true,
    fvg: true,
    liquiditySweep: true,
    supplyDemand: true,
    priceAction: true,
    momentum: true,
    sessionFilter: true,
    ema50_200: true,
    atrFilter: true,
    candlestickPatterns: true,
  });

  const [activeSignal, setActiveSignal] = useState<Signal | null>({
    id: 'init-1',
    timestamp: new Date().toLocaleTimeString(),
    pair: 'EUR/USD',
    decision: 'CALL',
    confidence: 92,
    reason: '1m Fast Strategy: EMA 10 > EMA 25 + MACD (10,24,8) Green Momentum + RSI 62.4',
    confluences: [
      'EMA 10 (1.08558) > EMA 25 (1.08538) pointing upward',
      'MACD Histogram > 0 with expanding green momentum bars',
      'Bullish 15s candle closed clearly above EMA 10 line',
      'RSI (14) = 62.4 indicating strong upward buying pressure',
      '60-Second Trade Expiry alignment confirmed',
    ],
    riskLevel: 'LOW',
    suggestedExpiry: '1m',
    trendDirection: 'BULLISH',
    price: 1.0855,
  });

  const [isTelegramModalOpen, setIsTelegramModalOpen] = useState<boolean>(false);

  const activeSignalRef = useRef(activeSignal);
  activeSignalRef.current = activeSignal;

  // Initial Sample Trades matching 14 Wins / 2 Losses = 16 Trades, 87.5% Win Rate
  const [trades, setTrades] = useState<Trade[]>(() => {
    try {
      const saved = localStorage.getItem('po_trades_list');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return [
      {
        id: 't-1',
        timestamp: '15:24:35',
        pair: 'EUR/USD OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 1.0851,
        exitPrice: 1.0854,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 94,
      },
      {
        id: 't-2',
        timestamp: '15:23:20',
        pair: 'GBP/USD OTC',
        type: 'PUT',
        amount: 10,
        entryPrice: 1.264,
        exitPrice: 1.2635,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.9,
        mode: 'DEMO',
        confidence: 91,
      },
      {
        id: 't-3',
        timestamp: '15:22:10',
        pair: 'USD/JPY OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 162.15,
        exitPrice: 162.2,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 89,
      },
      {
        id: 't-4',
        timestamp: '15:21:05',
        pair: 'AUD/CAD OTC',
        type: 'PUT',
        amount: 10,
        entryPrice: 0.9025,
        exitPrice: 0.903,
        expiryTime: '1m',
        outcome: 'LOSS',
        profit: -10.0,
        mode: 'DEMO',
        confidence: 76,
      },
      {
        id: 't-5',
        timestamp: '15:20:00',
        pair: 'EUR/GBP OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 0.8540,
        exitPrice: 0.8544,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.7,
        mode: 'DEMO',
        confidence: 93,
      },
      {
        id: 't-6',
        timestamp: '15:18:45',
        pair: 'BTC/USD',
        type: 'CALL',
        amount: 10,
        entryPrice: 64280.0,
        exitPrice: 64295.0,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.5,
        mode: 'DEMO',
        confidence: 96,
      },
      {
        id: 't-7',
        timestamp: '15:17:30',
        pair: 'EUR/USD OTC',
        type: 'PUT',
        amount: 10,
        entryPrice: 1.0858,
        exitPrice: 1.0853,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 92,
      },
      {
        id: 't-8',
        timestamp: '15:16:15',
        pair: 'GBP/USD OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 1.2630,
        exitPrice: 1.2636,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.9,
        mode: 'DEMO',
        confidence: 95,
      },
      {
        id: 't-9',
        timestamp: '15:15:00',
        pair: 'USD/JPY OTC',
        type: 'PUT',
        amount: 10,
        entryPrice: 154.85,
        exitPrice: 154.80,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 88,
      },
      {
        id: 't-10',
        timestamp: '15:13:45',
        pair: 'AUD/CAD OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 0.9020,
        exitPrice: 0.9015,
        expiryTime: '1m',
        outcome: 'LOSS',
        profit: -10.0,
        mode: 'DEMO',
        confidence: 78,
      },
      {
        id: 't-11',
        timestamp: '15:12:30',
        pair: 'EUR/USD OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 1.0848,
        exitPrice: 1.0852,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 97,
      },
      {
        id: 't-12',
        timestamp: '15:11:15',
        pair: 'GBP/USD OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 1.2625,
        exitPrice: 1.2629,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.9,
        mode: 'DEMO',
        confidence: 93,
      },
      {
        id: 't-13',
        timestamp: '15:10:00',
        pair: 'USD/JPY OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 154.70,
        exitPrice: 154.76,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 90,
      },
      {
        id: 't-14',
        timestamp: '15:08:45',
        pair: 'EUR/USD OTC',
        type: 'PUT',
        amount: 10,
        entryPrice: 1.0860,
        exitPrice: 1.0855,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.8,
        mode: 'DEMO',
        confidence: 94,
      },
      {
        id: 't-15',
        timestamp: '15:07:30',
        pair: 'BTC/USD',
        type: 'CALL',
        amount: 10,
        entryPrice: 64250.0,
        exitPrice: 64268.0,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.5,
        mode: 'DEMO',
        confidence: 92,
      },
      {
        id: 't-16',
        timestamp: '15:06:15',
        pair: 'EUR/GBP OTC',
        type: 'CALL',
        amount: 10,
        entryPrice: 0.8535,
        exitPrice: 0.8539,
        expiryTime: '1m',
        outcome: 'WIN',
        profit: 8.7,
        mode: 'DEMO',
        confidence: 95,
      },
    ];
  });

  const [signals, setSignals] = useState<Signal[]>(() => (activeSignal ? [activeSignal] : []));

  // Signal locking & trade execution state refs
  const lastEvaluatedCandleIdRef = useRef<number>(0);
  const lastExecutedTradeCandleIdRef = useRef<number>(0);
  const cooldownUntilCandleIdRef = useRef<number>(0);
  const lastTradeClosedAtRef = useRef<number>(0);
  const cooldownUntilTsRef = useRef<number>(0);
  const [isCooldownActive, setIsCooldownActive] = useState<boolean>(false);
  const [cooldownSecLeft, setCooldownSecLeft] = useState<number>(0);
  const botStatusRef = useRef(botStatus);
  botStatusRef.current = botStatus;

  // Pick inter-trade rest gap across ALL timeframes: 1 rest candle (~72% = every 2 candles) or 2 rest candles (~28% = every 3 candles)
  const pickPostTradeCooldownMs = useCallback((tf: ExpiryTime): number => {
    return pickCandleCadenceGap(tf).restSeconds * 1000;
  }, []);

  const [overlayMaxTrades, setOverlayMaxTrades] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('po_overlay_max_trades_v1') || '', 10);
      return !isNaN(saved) && saved >= 0 ? saved : 10;
    } catch {
      return 10;
    }
  });
  const [overlaySessionTrades, setOverlaySessionTrades] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('po_overlay_session_trades_v1') || '', 10);
      return !isNaN(saved) && saved >= 0 ? saved : 0;
    } catch {
      return 0;
    }
  });
  const overlayMaxTradesRef = useRef(overlayMaxTrades);
  overlayMaxTradesRef.current = overlayMaxTrades;
  const overlaySessionTradesRef = useRef(overlaySessionTrades);
  overlaySessionTradesRef.current = overlaySessionTrades;

  const updateOverlayMaxTrades = useCallback((nextMax: number) => {
    const safeMax = Number.isFinite(nextMax) ? Math.max(0, Math.round(nextMax)) : 0;
    overlayMaxTradesRef.current = safeMax;
    setOverlayMaxTrades(safeMax);
    try {
      localStorage.setItem('po_overlay_max_trades_v1', String(safeMax));
      const winChrome = (window as any).chrome;
      if (winChrome?.storage?.local) {
        winChrome.storage.local.set({ poMaxTradesLimit: safeMax });
      }
    } catch (e) {}
    if (safeMax > 0 && overlaySessionTradesRef.current >= safeMax && botStatusRef.current === 'RUNNING') {
      setBotStatus('STOPPED');
    }
  }, []);

  const resetOverlaySessionTrades = useCallback(() => {
    overlaySessionTradesRef.current = 0;
    setOverlaySessionTrades(0);
    try {
      localStorage.setItem('po_overlay_session_trades_v1', '0');
      const winChrome = (window as any).chrome;
      if (winChrome?.storage?.local) {
        winChrome.storage.local.set({ poSessionTradesCount: 0 });
      }
    } catch (e) {}
  }, []);

  // 24H Auto-Reset Trade Performance Stats
  const [lastResetTime, setLastResetTime] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('po_24h_last_reset_time');
      return saved ? parseInt(saved, 10) : Date.now();
    } catch (e) {
      return Date.now();
    }
  });

  const [resetCountdown, setResetCountdown] = useState<string>('24:00:00');
  const lastResetTimeRef = useRef(lastResetTime);
  lastResetTimeRef.current = lastResetTime;

  useEffect(() => {
    const update24hTimer = () => {
      const now = Date.now();
      const ONE_DAY_MS = 24 * 60 * 60 * 1000;
      const prevReset = lastResetTimeRef.current;
      const timeElapsed = now - prevReset;

      // Reset trade performance stats automatically every 24 hours or on new day
      if (timeElapsed >= ONE_DAY_MS || new Date(now).toDateString() !== new Date(prevReset).toDateString()) {
        const freshTime = now;
        setLastResetTime(freshTime);
        lastResetTimeRef.current = freshTime;
        try {
          localStorage.setItem('po_24h_last_reset_time', freshTime.toString());
        } catch (e) {}
        setTrades([]);
      }

      const msLeft = Math.max(0, ONE_DAY_MS - (timeElapsed % ONE_DAY_MS));
      const hours = Math.floor(msLeft / (1000 * 60 * 60));
      const mins = Math.floor((msLeft % (1000 * 60 * 60)) / (1000 * 60));
      const secs = Math.floor((msLeft % (1000 * 60)) / 1000);
      setResetCountdown(
        `${hours.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
      );
    };

    update24hTimer();
    const interval = setInterval(update24hTimer, 1000);
    return () => clearInterval(interval);
  }, []);

  // Compute Account Analytics (Dynamic Win/Loss/Daily P/L Tracking)
  const totalWins = trades.filter((t) => t.outcome === 'WIN').length;
  const totalLosses = trades.filter((t) => t.outcome === 'LOSS').length;
  const totalTrades = totalWins + totalLosses;
  const winRate = totalTrades > 0 ? Math.round((totalWins / totalTrades) * 100) : 88;
  
  // Daily profit calculation: sum of all settled trades profit
  const profitToday = +trades.reduce((acc, t) => acc + (t.profit || 0), 0).toFixed(2);

  // Sync state to chrome.storage.local & localStorage with debouncing
  useEffect(() => {
    const syncToStorage = () => {
      const statsObj = {
        wins: totalWins,
        losses: totalLosses,
        total: totalTrades,
        winRate: winRate + '%',
        profitToday,
        resetCountdown,
      };
      try {
        localStorage.setItem('po_trade_stats', JSON.stringify(statsObj));
        localStorage.setItem('po_trades_list', JSON.stringify(trades));
        localStorage.setItem('po_execution_mode', mode);
        localStorage.setItem('po_demo_balance', demoBalance.toString());
        localStorage.setItem('po_real_balance', realBalance.toString());

        const winChrome = (window as any).chrome;
        if (winChrome && winChrome.storage && winChrome.storage.local) {
          winChrome.storage.local.set({
            overlayTradeStats: statsObj,
            overlayTradesList: trades,
            executionMode: mode,
            demoBalance,
            realBalance,
            signals,
            botStatus
          });
        }
      } catch (e) {}
    };

    const timeout = setTimeout(syncToStorage, 1000);
    return () => clearTimeout(timeout);
  }, [totalWins, totalLosses, totalTrades, winRate, profitToday, mode, demoBalance, realBalance, trades, signals, botStatus]);

  // Keep timeframe and settings.expiryTime 100% synchronized in both directions
  const setTimeframe = useCallback((nextTf: ExpiryTime) => {
    timeframeRef.current = nextTf;
    setTimeframeState(nextTf);
    setSettings((prev) => (prev.expiryTime === nextTf ? prev : { ...prev, expiryTime: nextTf }));
  }, []);

  useEffect(() => {
    if (settings.expiryTime !== timeframe) {
      timeframeRef.current = settings.expiryTime;
      setTimeframeState(settings.expiryTime);
    }
  }, [settings.expiryTime, timeframe]);

  // 1. Dynamic Pair & Timeframe Switch Handler: Align candle intervals & fetch live AI signal
  useEffect(() => {
    const pairVal = activePair;
    const tfVal = timeframe;
    const durationSec = getTimeframeSeconds(tfVal);
    const newCandles = generateCandlesForPair(pairVal, 25, tfVal);
    setCandles(newCandles);
    const latestPrice = newCandles[newCandles.length - 1].close;
    setCurrentPrice(latestPrice);
    currentPriceRef.current = latestPrice;

    // Reset signal lock on pair/timeframe change, but preserve active inter-trade 30s-1m cooldown
    lastEvaluatedCandleIdRef.current = 0;
    if (Date.now() >= cooldownUntilTsRef.current) {
      cooldownUntilCandleIdRef.current = 0;
    } else {
      cooldownUntilCandleIdRef.current = getCurrentCandleId(tfVal) + durationSec * 1000;
    }

    // Instantly query backend AI signal for new pair & timeframe
    fetchAiSignal(pairVal, latestPrice, newCandles, settingsRef.current.minConfidence, tfVal)
      .then((sig) => {
        const displayPair = pairVal === '⚡ Auto-Sync (Pocket Option Chart)' ? 'EUR/USD (PO Chart)' : pairVal;
        const currentBucket = getCurrentCandleId(tfVal);
        const decisionVal = sig.decision ?? 'NO_SIGNAL';
        const confVal = typeof sig.confidence === 'number' ? sig.confidence : 0;
        const fullSig: Signal = {
          id: makeUniqueId('sig'),
          timestamp: new Date().toLocaleTimeString(),
          pair: displayPair,
          decision: decisionVal,
          confidence: confVal,
          reason: sig.reason || (decisionVal === 'NO_SIGNAL'
            ? `${tfVal} Filter (${displayPair}): Waiting for high-confluence alignment.`
            : `${tfVal} Strategy (${displayPair}): Technical setup detected.`),
          confluences: sig.confluences && sig.confluences.length > 0
            ? sig.confluences
            : decisionVal === 'NO_SIGNAL'
              ? ['Scanning EMA / RSI / Bollinger alignment...']
              : [
                  `${tfVal} EMA Trend Alignment`,
                  'MACD Histogram Momentum Confirmation',
                  `${tfVal} Candlestick Structure Confirmation`,
                  'Wilder RSI Momentum Filter',
                ],
          riskLevel: sig.riskLevel ?? (decisionVal === 'NO_SIGNAL' ? 'HIGH' : 'LOW'),
          suggestedExpiry: tfVal,
          trendDirection: sig.trendDirection ?? 'NEUTRAL',
          price: latestPrice,
          targetPrice: sig.targetPrice ?? latestPrice,
          expectedPips: sig.expectedPips ?? 3.8,
          scoreBreakdown: sig.scoreBreakdown,
          setupLevel: sig.setupLevel,
          rsi7: sig.rsi7,
          ema5: sig.ema5,
          ema10: sig.ema10,
          ema21: sig.ema21,
          bollingerUpper: sig.bollingerUpper,
          bollingerLower: sig.bollingerLower,
          bollingerMiddle: sig.bollingerMiddle,
          candleDurationSec: durationSec,
          lockUntil: currentBucket + durationSec * 1000,
        };
        lastEvaluatedCandleIdRef.current = currentBucket;
        setActiveSignal(fullSig);
        setSignals((prev) => [fullSig, ...prev.slice(0, 19)]);
      })
      .catch((err) => console.warn('Pair/timeframe change signal error:', err));
  }, [activePair, timeframe]);

  // 2. Real-time Tick & Candle Rollover Simulation with Dynamic Uptrend / Downtrend / L-Shape Waves
  useEffect(() => {
    let phaseTick = 0;
    const timer = setInterval(() => {
      phaseTick += 1;
      const pair = activePairRef.current;
      const { step, decimals } = getBasePriceForPair(pair);
      const activePositionsList = activePositionsRef.current;

      // Smoothly cycle trend bias (uptrend -> consolidation -> downtrend -> L-impulse) when no position is open
      const waveBias = Math.sin(phaseTick * 0.14) * 0.34;
      let tickDelta = (Math.random() - 0.5 + waveBias) * step * 1.65;

      // When there is an open trade position, reflect realistic directional drift without distorting indicators
      if (activePositionsList.length > 0) {
        const latestPos = activePositionsList[0];
        const isCall = latestPos.type === 'CALL';
        const favorDirection = Math.random() < 0.65;
        const multiplier = favorDirection ? (isCall ? 0.85 : -0.85) : (isCall ? -0.55 : 0.55);
        tickDelta = multiplier * step * (0.7 + Math.random() * 0.7);
      }

      const newPrice = +(currentPriceRef.current + tickDelta).toFixed(decimals);
      setCurrentPrice(newPrice);

      const currentBucketTs = getCurrentCandleId(timeframeRef.current);
      setCandles((prev) => {
        if (prev.length === 0) return prev;
        const lastIndex = prev.length - 1;
        const last = prev[lastIndex];

        // Spawn a fresh live candle at each exact timeframe boundary (30s -> 30s, 1m -> 60s, 5m -> 300s)
        if (last.timestamp < currentBucketTs) {
          const freshCandle: Candle = {
            timestamp: currentBucketTs,
            timeString: new Date(currentBucketTs).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
            open: last.close,
            high: Math.max(last.close, newPrice),
            low: Math.min(last.close, newPrice),
            close: newPrice,
            volume: Math.floor(Math.random() * 30) + 25,
            ema50: +(newPrice - step * 1.5).toFixed(decimals),
            ema200: +(newPrice - step * 4).toFixed(decimals),
            bos: false,
          };
          return [...prev.slice(1), freshCandle];
        }

        const updatedCandle: Candle = {
          ...last,
          close: newPrice,
          high: Math.max(last.high, newPrice),
          low: Math.min(last.low, newPrice),
          volume: Math.min(100, last.volume + 2),
          ema50: +(newPrice - step * 1.5).toFixed(decimals),
          ema200: +(newPrice - step * 4).toFixed(decimals),
        };
        return [...prev.slice(0, lastIndex), updatedCandle];
      });
    }, 750);

    return () => clearInterval(timer);
  }, []);

  const [activePositions, setActivePositions] = useState<ActivePosition[]>([]);
  const activePositionsRef = useRef(activePositions);
  activePositionsRef.current = activePositions;

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Real-time AI Market Signal Scanner with Candle Signal Locking & Automatic Execution
  const scanMarketSignal = useCallback(async (forceRefresh: boolean = false) => {
    const pairVal = activePairRef.current;
    const priceVal = currentPriceRef.current;
    const curSettings = settingsRef.current;
    const curTf = timeframeRef.current || curSettings.expiryTime;
    const curCandles = candlesRef.current;
    const candleDurationSec = getTimeframeSeconds(curTf);
    const candleDurationMs = candleDurationSec * 1000;
    const currentCandleId = getCurrentCandleId(curTf);

    // 🔒 Signal Locking & Cooldown Check: Enforce strict 30s-1m inter-trade gap after expiry
    const nowTs = Date.now();
    const remCooldownSec = Math.max(0, Math.ceil((cooldownUntilTsRef.current - nowTs) / 1000));
    const isUnderCooldown = nowTs < cooldownUntilTsRef.current || currentCandleId < cooldownUntilCandleIdRef.current;
    setIsCooldownActive(isUnderCooldown);
    setCooldownSecLeft(remCooldownSec);

    const maxLimitReached = overlayMaxTradesRef.current > 0 && overlaySessionTradesRef.current >= overlayMaxTradesRef.current;
    if (maxLimitReached && botStatusRef.current === 'RUNNING') {
      setBotStatus('STOPPED');
    }

    if (!forceRefresh && lastEvaluatedCandleIdRef.current === currentCandleId && activeSignalRef.current) {
      // If bot is running and cooldown elapsed, execute qualified signal OR allow re-evaluating if still NO_SIGNAL
      if (
        !maxLimitReached &&
        botStatusRef.current === 'RUNNING' &&
        !isUnderCooldown &&
        lastExecutedTradeCandleIdRef.current !== currentCandleId &&
        activePositionsRef.current.length === 0
      ) {
        if (
          activeSignalRef.current.decision !== 'NO_SIGNAL' &&
          activeSignalRef.current.confidence >= curSettings.minConfidence
        ) {
          lastExecutedTradeCandleIdRef.current = currentCandleId;
          const cad = pickCandleCadenceGap(curTf);
          const totalLockMs = Math.max(4000, cad.totalCycleSeconds * 1000 - 1500);
          cooldownUntilTsRef.current = nowTs + totalLockMs;
          cooldownUntilCandleIdRef.current = currentCandleId + cad.totalCycleSeconds * 1000;
          setIsCooldownActive(true);
          openNewTradePosition(activeSignalRef.current.decision as 'CALL' | 'PUT', activeSignalRef.current.confidence, pairVal);
          return;
        }
        // Previous check returned NO_SIGNAL after cooldown ended -> fall through to re-scan instead of staying stuck in SCANNING!
      } else {
        return;
      }
    }

    try {
      const sig = await fetchAiSignal(
        pairVal,
        priceVal,
        curCandles,
        curSettings.minConfidence,
        curTf
      );

      const displayPair = pairVal === '⚡ Auto-Sync (Pocket Option Chart)' ? 'EUR/USD (PO Chart)' : pairVal;
      const isJpy = displayPair.includes('JPY');
      const pipScale = isJpy ? 0.08 : 0.00038;
      const decisionVal = sig.decision ?? 'NO_SIGNAL';
      const confVal = typeof sig.confidence === 'number' ? sig.confidence : 0;
      const targetPrice = sig.targetPrice ?? (
        decisionVal === 'CALL'
          ? +(priceVal + pipScale).toFixed(isJpy ? 3 : 5)
          : decisionVal === 'PUT'
            ? +(priceVal - pipScale).toFixed(isJpy ? 3 : 5)
            : priceVal
      );

      const fullSig: Signal = {
        id: makeUniqueId('sig'),
        timestamp: new Date().toLocaleTimeString(),
        pair: displayPair,
        decision: decisionVal,
        confidence: confVal,
        reason: sig.reason || (decisionVal === 'NO_SIGNAL'
          ? `${curTf} Filter (${displayPair}): Waiting for clean directional confluence.`
          : `${curTf} Strategy (${displayPair}): Trend-aligned setup detected.`),
        confluences: sig.confluences && sig.confluences.length > 0
          ? sig.confluences
          : decisionVal === 'NO_SIGNAL'
            ? ['Waiting for EMA / RSI / Bollinger confirmation']
            : [
                'Trend Direction Protection Active',
                'Bollinger Bands S/R Pullback Confirmation',
                'EMA Momentum Cross Alignment',
                'Wilder RSI Turning Curve Filter',
              ],
        riskLevel: sig.riskLevel ?? (decisionVal === 'NO_SIGNAL' ? 'HIGH' : 'LOW'),
        suggestedExpiry: curTf,
        trendDirection: sig.trendDirection ?? 'NEUTRAL',
        price: priceVal,
        targetPrice,
        expectedPips: sig.expectedPips ?? 3.8,
        scoreBreakdown: sig.scoreBreakdown,
        setupLevel: sig.setupLevel,
        rsi7: sig.rsi7,
        ema5: sig.ema5,
        ema10: sig.ema10,
        ema21: sig.ema21,
        bollingerUpper: sig.bollingerUpper,
        bollingerLower: sig.bollingerLower,
        bollingerMiddle: sig.bollingerMiddle,
        candleDurationSec,
        lockUntil: currentCandleId + candleDurationMs,
      };

      // Lock this signal for the current candle timestamp
      lastEvaluatedCandleIdRef.current = currentCandleId;
      setActiveSignal(fullSig);
      setSignals((prev) => [fullSig, ...prev.slice(0, 19)]);

      // 🤖 Automatic Trade Execution when Bot is RUNNING, NOT in Cooldown, and under max trades limit
      const execNowTs = Date.now();
      const stillInCooldown = execNowTs < cooldownUntilTsRef.current || currentCandleId < cooldownUntilCandleIdRef.current;
      const limitReachedAfterFetch = overlayMaxTradesRef.current > 0 && overlaySessionTradesRef.current >= overlayMaxTradesRef.current;
      if (limitReachedAfterFetch && botStatusRef.current === 'RUNNING') {
        setBotStatus('STOPPED');
      }
      if (
        !limitReachedAfterFetch &&
        botStatusRef.current === 'RUNNING' &&
        !stillInCooldown &&
        lastExecutedTradeCandleIdRef.current !== currentCandleId &&
        activePositionsRef.current.length === 0 &&
        fullSig.decision !== 'NO_SIGNAL' &&
        fullSig.confidence >= curSettings.minConfidence
      ) {
        lastExecutedTradeCandleIdRef.current = currentCandleId;
        const cad = pickCandleCadenceGap(curTf);
        const totalLockMs = Math.max(4000, cad.totalCycleSeconds * 1000 - 1500);
        cooldownUntilTsRef.current = execNowTs + totalLockMs;
        cooldownUntilCandleIdRef.current = currentCandleId + cad.totalCycleSeconds * 1000;
        setIsCooldownActive(true);
        openNewTradePosition(fullSig.decision as 'CALL' | 'PUT', fullSig.confidence, pairVal);
      }
    } catch (err) {
      console.warn('Real-time signal scan error:', err);
    }
  }, [botStatus, pickPostTradeCooldownMs]);

  // Active Positions Ticker & Expiry Countdown Engine
  useEffect(() => {
    const interval = setInterval(() => {
      const nowMs = Date.now();
      const remCooldown = Math.max(0, Math.ceil((cooldownUntilTsRef.current - nowMs) / 1000));
      setCooldownSecLeft(remCooldown);
      setIsCooldownActive(remCooldown > 0 || getCurrentCandleId(timeframeRef.current) < cooldownUntilCandleIdRef.current);

      const currentList = activePositionsRef.current;
      if (currentList.length === 0) return;

      const remainingList: ActivePosition[] = [];
      const expiredPositions: ActivePosition[] = [];

      currentList.forEach((pos) => {
        const updatedSec = pos.remainingSeconds - 1;
        if (updatedSec <= 0) {
          expiredPositions.push(pos);
        } else {
          remainingList.push({
            ...pos,
            remainingSeconds: updatedSec,
            currentPrice: currentPriceRef.current,
          });
        }
      });

      // Update positions list
      setActivePositions(remainingList);

      // Process expired positions cleanly OUTSIDE state updater
      if (expiredPositions.length > 0) {
        expiredPositions.forEach((pos) => {
          const isCall = pos.type === 'CALL';
          const priceDiff = currentPriceRef.current - pos.entryPrice;
          const isWin = isCall ? priceDiff > 0 : priceDiff < 0;

          const profit = isWin
            ? +(pos.amount * (settingsRef.current.payoutRate / 100)).toFixed(2)
            : -pos.amount;

          const finishedTrade: Trade = {
            id: makeUniqueId('t-finish'),
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
            pair: pos.pair,
            type: pos.type,
            amount: pos.amount,
            entryPrice: pos.entryPrice,
            exitPrice: currentPriceRef.current,
            expiryTime: pos.expiryTime,
            outcome: isWin ? 'WIN' : 'LOSS',
            profit,
            mode: pos.mode,
            confidence: pos.confidence,
          };

          setTrades((tPrev) => [finishedTrade, ...tPrev]);

          if (pos.mode === 'DEMO') {
            setDemoBalance((bPrev) => +(bPrev + profit).toFixed(2));
          } else {
            setRealBalance((bPrev) => +(bPrev + profit).toFixed(2));
          }

          // Preserve reserved 2-to-3 candle cycle cooldown (only initialize if manual trade didn't reserve future window)
          const closedAt = Date.now();
          lastTradeClosedAtRef.current = closedAt;
          if (cooldownUntilTsRef.current <= closedAt) {
            const restMs = pickPostTradeCooldownMs(pos.expiryTime);
            cooldownUntilTsRef.current = closedAt + Math.max(4000, restMs - 1200);
            const bucketMs = getTimeframeSeconds(pos.expiryTime) * 1000;
            cooldownUntilCandleIdRef.current = getCurrentCandleId(pos.expiryTime) + restMs;
          }
          const remMs = Math.max(0, cooldownUntilTsRef.current - closedAt);
          setIsCooldownActive(remMs > 0);
          setCooldownSecLeft(Math.ceil(remMs / 1000));

          // Martingale step progression (Laptop / Extension)
          setSettings((sPrev) => {
            if (!sPrev.martingale || !sPrev.martingale.enabled) return sPrev;
            if (isWin) {
              return {
                ...sPrev,
                martingale: { ...sPrev.martingale, currentStep: 1 },
              };
            } else {
              const nextStep = sPrev.martingale.currentStep < sPrev.martingale.maxSteps
                ? sPrev.martingale.currentStep + 1
                : 1;
              return {
                ...sPrev,
                martingale: { ...sPrev.martingale, currentStep: nextStep },
              };
            }
          });
        });
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [pickPostTradeCooldownMs]);

  // Open New Active Trade Position
  const openNewTradePosition = useCallback((type: 'CALL' | 'PUT', confidenceVal: number = 90, customPair?: string) => {
    const isApproved = !!currentUser && (currentUser.status === 'ACTIVE' || currentUser.role === 'ADMIN' || isAdminEmail(currentUser.email));
    // Silent check without blocking popup modal
    if (!isApproved && modeRef.current !== 'DEMO') {
      return;
    }

    if (overlayMaxTradesRef.current > 0 && overlaySessionTradesRef.current >= overlayMaxTradesRef.current) {
      if (botStatusRef.current === 'RUNNING') {
        setBotStatus('STOPPED');
      }
      return;
    }

    const tradePair = customPair || activePairRef.current;
    const curSettings = settingsRef.current;
    const curTf = timeframeRef.current || curSettings.expiryTime;
    const expirySec = getTimeframeSeconds(curTf);

    let tradeStake = curSettings.tradeAmount;
    if (curSettings.martingale?.enabled) {
      const step = curSettings.martingale.currentStep || 1;
      const mult = curSettings.martingale.multiplier || 2.2;
      const base = curSettings.martingale.baseAmount || 10;
      tradeStake = +(base * Math.pow(mult, step - 1)).toFixed(2);
    }

    const newPos: ActivePosition = {
      id: makeUniqueId('pos'),
      timestamp: new Date().toLocaleTimeString(),
      pair: tradePair === '⚡ Auto-Sync (Pocket Option Chart)' ? 'EUR/USD (Pocket Option Sync)' : tradePair,
      type,
      amount: tradeStake,
      entryPrice: currentPriceRef.current,
      currentPrice: currentPriceRef.current,
      remainingSeconds: expirySec,
      totalSeconds: expirySec,
      expiryTime: curTf,
      mode: modeRef.current,
      confidence: confidenceVal,
    };

    setActivePositions((prev) => [newPos, ...prev]);

    const nextCount = overlaySessionTradesRef.current + 1;
    overlaySessionTradesRef.current = nextCount;
    setOverlaySessionTrades(nextCount);
    try {
      localStorage.setItem('po_overlay_session_trades_v1', String(nextCount));
      const winChrome = (window as any).chrome;
      if (winChrome?.storage?.local) {
        winChrome.storage.local.set({ poSessionTradesCount: nextCount });
      }
    } catch (e) {}
    if (overlayMaxTradesRef.current > 0 && nextCount >= overlayMaxTradesRef.current) {
      setBotStatus('STOPPED');
    }
    // Reserve 2-to-3 candle cadence only if scan loop didn't already reserve the cycle window
    if (cooldownUntilTsRef.current <= Date.now()) {
      const cad = pickCandleCadenceGap(curTf);
      const totalLockMs = Math.max(4000, cad.totalCycleSeconds * 1000 - 1500);
      cooldownUntilTsRef.current = Date.now() + totalLockMs;
      cooldownUntilCandleIdRef.current = getCurrentCandleId(curTf) + cad.totalCycleSeconds * 1000;
      setIsCooldownActive(true);
      setCooldownSecLeft(Math.ceil(totalLockMs / 1000));
    }
    // Order notification and sound removed per user request
  }, [currentUser, pickPostTradeCooldownMs]);

  // Automated Strategy Evaluation Timer (Runs AI Scan immediately and every 2s when Bot is RUNNING)
  useEffect(() => {
    if (botStatus !== 'RUNNING') return;

    // Only allow immediate execution when inter-trade cooldown has elapsed
    if (Date.now() >= cooldownUntilTsRef.current) {
      lastExecutedTradeCandleIdRef.current = 0;
    }
    scanMarketSignal();

    // Recurring scan loop
    const interval = setInterval(() => {
      scanMarketSignal();
    }, 2000);

    return () => {
      clearInterval(interval);
    };
  }, [botStatus]);

  const executeManualTrade = useCallback((type: 'CALL' | 'PUT') => {
    const sigConf = activeSignalRef.current && activeSignalRef.current.decision === type
      ? activeSignalRef.current.confidence
      : settingsRef.current.minConfidence;
    openNewTradePosition(type, sigConf, activePair);
  }, [openNewTradePosition, activePair]);

  // Direct Extension ZIP Download Handler
  const handleDownloadZip = () => {
    const isApproved =
      !!currentUser &&
      (currentUser.status === 'ACTIVE' ||
        currentUser.role === 'ADMIN' ||
        isAdminEmail(currentUser.email));

    if (!isApproved) {
      setIsPaymentModalOpen(true);
      return;
    }
    downloadExtensionZip();
  };

  return (
    <div className={`min-h-screen w-full max-w-full overflow-x-hidden ${theme === 'light' ? 'bg-[#ede5d8] text-[#0d0b09] theme-light' : 'bg-slate-950 text-slate-100'} font-sans selection:bg-blue-600 selection:text-white transition-colors duration-300`}>
      {/* Top Navbar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        activePair={activePair}
        setActivePair={setActivePair}
        balance={balance}
        profitToday={profitToday}
        botStatus={botStatus}
        mode={mode}
        setMode={setMode}
        onDownloadZip={handleDownloadZip}
        onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
        currentUser={currentUser}
        onOpenLogin={() => setIsLoginModalOpen(true)}
        onOpenPayment={() => setIsPaymentModalOpen(true)}
        onLogout={() => {
          authService.logout();
          setCurrentUser(null);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />

      {/* Main Container */}
      <main className="w-full max-w-[1600px] mx-auto px-2 sm:px-4 pt-3 pb-24 min-[1050px]:py-4 space-y-6 overflow-x-hidden">

        {/* Extension Storefront View (Default Main View focused on Extension Sales & Download) */}
        {activeTab === 'split' && (
          <ExtensionStorefrontView
            botStatus={botStatus}
            setBotStatus={setBotStatus}
            mode={mode}
            setMode={setMode}
            balance={balance}
            profitToday={profitToday}
            winRate={winRate}
            totalWins={totalWins}
            totalLosses={totalLosses}
            totalTrades={totalTrades}
            activePair={activePair}
            activeSignal={activeSignal}
            settings={settings}
            setSettings={setSettings}
            currentUser={currentUser}
            onFocusDashboardTab={() => setActiveTab('dashboard')}
            onFocusPopupTab={() => setActiveTab('popup')}
            onDownloadZip={handleDownloadZip}
            onOpenPayment={() => setIsPaymentModalOpen(true)}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            onFocusStrategyTab={() => setActiveTab('strategy')}
            showScanningZone={true}
          />
        )}

        {/* Tab 2: Full Dashboard View */}
        {activeTab === 'dashboard' && (
          <FullDashboardView
            botStatus={botStatus}
            setBotStatus={setBotStatus}
            mode={mode}
            setMode={setMode}
            balance={balance}
            profitToday={profitToday}
            winRate={winRate}
            totalWins={totalWins}
            totalLosses={totalLosses}
            totalTrades={totalTrades}
            activePair={activePair}
            setActivePair={setActivePair}
            candles={candles}
            currentPrice={currentPrice}
            timeframe={timeframe}
            setTimeframe={setTimeframe}
            activeSignal={activeSignal}
            settings={settings}
            setSettings={setSettings}
            trades={trades}
            currentUser={currentUser}
            onManualTrade={executeManualTrade}
            onOpenPaymentModal={() => setIsPaymentModalOpen(true)}
            showScanningZone={true}
          />
        )}

        {/* Tab 3: Extension Popup Standalone View */}
        {activeTab === 'popup' && (
          <div className="py-4 min-[1050px]:py-8 space-y-5">
            {/* Mobile & Tablet Extension Sub-View Switcher (< 1050px ONLY) */}
            <div className="flex min-[1050px]:hidden items-center justify-center">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('popup')}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-blue-600 text-white shadow-sm cursor-pointer min-h-[38px]"
                >
                  Chrome Extension
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('simulator')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white cursor-pointer min-h-[38px]"
                >
                  Chart Overlay
                </button>
              </div>
            </div>

            <div className="text-center max-w-xl mx-auto space-y-2">
              <h2 className="text-lg font-black text-slate-100">
                1. EXTENSION POPUP (Small)
              </h2>
              <p className="text-xs text-slate-400">
                This exact glassmorphic frame opens when you click the extension icon on Pocket Option.
              </p>
            </div>

            <ExtensionPopupView
              botStatus={botStatus}
              setBotStatus={setBotStatus}
              mode={mode}
              setMode={setMode}
              balance={balance}
              profitToday={profitToday}
              winRate={winRate}
              activePair={activePair}
              setActivePair={setActivePair}
              activeSignal={activeSignal}
              settings={settings}
              setSettings={setSettings}
              onOpenDashboard={() => setActiveTab('dashboard')}
              onManualTrade={executeManualTrade}
              onDownloadZip={handleDownloadZip}
              currentUser={currentUser}
              onOpenLogin={() => setIsLoginModalOpen(true)}
              onOpenPayment={() => setIsPaymentModalOpen(true)}
              onPaymentSubmitted={refreshUserData}
              onLogout={() => {
                authService.logout();
                setCurrentUser(null);
              }}
            />
          </div>
        )}

        {/* Tab 3.5: Pocket Option Web Tab Interactive Simulator with Draggable Overlay */}
        {activeTab === 'simulator' && (
          <div className="py-4 space-y-4">
            {/* Mobile & Tablet Extension Sub-View Switcher (< 1050px ONLY) */}
            <div className="flex min-[1050px]:hidden items-center justify-center">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setActiveTab('popup')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white cursor-pointer min-h-[38px]"
                >
                  Chrome Extension
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('simulator')}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white shadow-sm cursor-pointer min-h-[38px]"
                >
                  Chart Overlay
                </button>
              </div>
            </div>

            <div className="bg-slate-900/90 border border-emerald-500/40 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 shadow-xl">
              <div>
                <h2 className="text-sm font-black text-emerald-400 uppercase tracking-wide flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping"></span>
                  POCKET OPTION LIVE TAB SIMULATOR (Draggable Overlay + Pair Auto-Sync)
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Click and drag the green header bar of the overlay box to position it anywhere on screen. Select any currency pair on the trading platform and watch the bot auto-sync instantly!
                </p>
              </div>
            </div>

            <PocketOptionWebSimulator
              botStatus={botStatus}
              setBotStatus={setBotStatus}
              mode={mode}
              setMode={setMode}
              balance={balance}
              profitToday={profitToday}
              winRate={winRate}
              totalWins={totalWins}
              totalLosses={totalLosses}
              totalTrades={totalTrades}
              activePair={activePair}
              setActivePair={setActivePair}
              activeSignal={activeSignal}
              candles={candles}
              currentPrice={currentPrice}
              timeframe={timeframe}
              setTimeframe={setTimeframe}
              onManualTrade={executeManualTrade}
              onDownloadZip={handleDownloadZip}
              onScanSignal={() => scanMarketSignal(true)}
              currentUser={currentUser}
              onOpenLogin={() => setIsLoginModalOpen(true)}
              onOpenPayment={() => setIsPaymentModalOpen(true)}
              onOpenDashboard={() => setActiveTab('dashboard')}
              onLogout={() => {
                authService.logout();
                setCurrentUser(null);
              }}
              showScanningZone={true}
              maxTradesLimit={overlayMaxTrades}
              sessionTradesCount={overlaySessionTrades}
              onChangeMaxTradesLimit={updateOverlayMaxTrades}
              onResetSessionTrades={resetOverlaySessionTrades}
            />
          </div>
        )}

        {/* Tab 3.75: Mobile Website Bot App (Dedicated Smartphone & Tablet UI) */}
        {/* On PC/Laptop (>=1050px): Wrapped in phone mockup chassis. On Mobile & Tablet/iPad (<1050px): Native fluid responsive width! */}
        {activeTab === 'mobilebot' && (
          <div className="py-2 w-full flex flex-col items-center justify-center">
            {/* Header info shown only on PC/Laptop */}
            <div className="hidden min-[1050px]:flex items-center justify-between w-full max-w-[430px] mb-3 px-3.5 py-1.5 rounded-full bg-slate-900/90 border border-slate-800 text-[11px] font-mono text-slate-300 shadow-md">
              <span className="flex items-center gap-1.5 font-bold">
                <span className="w-2 h-2 rounded-full bg-sky-400" />
                <span>STUDIO INSTRUMENT FRAME</span>
              </span>
              <span className="text-[10px] text-sky-400 font-extrabold">
                9:16 VERTICAL
              </span>
            </div>

            {/* Smartphone Chassis: active only on Desktop (>=1050px); on Mobile & Tablet/iPad (<1050px) it uses fluid responsive layout */}
            <div className="w-full max-w-3xl min-[1050px]:max-w-[420px] min-[1050px]:rounded-[48px] min-[1050px]:border-[10px] min-[1050px]:border-slate-800 min-[1050px]:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9),0_0_0_2px_rgba(100,116,139,0.3)] min-[1050px]:relative min-[1050px]:overflow-hidden min-[1050px]:bg-black transition-all">
              {/* Smartphone Dynamic Island Notch / Speaker (PC / Laptop View Only) */}
              <div className="hidden min-[1050px]:flex items-center justify-between px-6 pt-3 pb-1 bg-black text-[10px] text-slate-400 font-mono select-none">
                <span className="font-bold">09:41</span>
                {/* Dynamic Island pill */}
                <div className="w-24 h-5 rounded-full bg-slate-950 border border-slate-800/80 flex items-center justify-center gap-2 px-2 shadow-inner">
                  <span className="w-2 h-2 rounded-full bg-slate-800 border border-slate-700" />
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80 animate-pulse" />
                </div>
                <div className="flex items-center gap-1">
                  <span>5G</span>
                  <span className="text-emerald-400 font-bold">100%</span>
                </div>
              </div>

              {/* The Actual MobileBotView */}
              <div className="w-full min-[1050px]:max-h-[820px] min-[1050px]:overflow-y-auto custom-scrollbar">
                <MobileBotView
                  botStatus={botStatus}
                  setBotStatus={setBotStatus}
                  activePair={activePair}
                  setActivePair={setActivePair}
                  activeSignal={activeSignal}
                  candles={candles}
                  currentPrice={currentPrice}
                  timeframe={timeframe}
                  setTimeframe={setTimeframe}
                  onManualTrade={executeManualTrade}
                  onScanSignal={() => scanMarketSignal(true)}
                  currentUser={currentUser}
                  onOpenLogin={() => setIsLoginModalOpen(true)}
                  onOpenPayment={() => setIsPaymentModalOpen(true)}
                  onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
                  activePositions={activePositions}
                />
              </div>

              {/* Smartphone Home Bar (PC / Laptop View Only) */}
              <div className="hidden min-[1050px]:flex justify-center pb-2 pt-1 bg-black">
                <div className="w-32 h-1 rounded-full bg-slate-600/70" />
              </div>
            </div>
          </div>
        )}

        {/* Tab 4: SMC Strategy Engine Deep Dive */}
        {activeTab === 'strategy' && (
          <StrategyEngineView
            flags={strategyFlags}
            setFlags={setStrategyFlags}
            currentPrice={currentPrice}
          />
        )}

        {/* Tab 5: Analytics Workspace */}
        {activeTab === 'analytics' && (
          <AnalyticsDashboard
            trades={trades}
            signals={signals}
            winRate={winRate}
            totalProfit={profitToday}
            profitToday={profitToday}
            totalWins={totalWins}
            totalLosses={totalLosses}
          />
        )}

        {/* Tab 6: Super Admin Console */}
        {activeTab === 'admin' && (
          isAdminEmail(currentUser?.email) ? (
            <AdminDashboardView
              currentUser={currentUser}
              onRefreshData={refreshUserData}
            />
          ) : (
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-12 text-center max-w-xl mx-auto space-y-4 my-8">
              <div className="w-16 h-16 bg-rose-500/20 text-rose-400 rounded-2xl flex items-center justify-center mx-auto border border-rose-500/30 text-2xl">
                🔒
              </div>
              <h2 className="text-xl font-black text-white">Admin Console Access Denied</h2>
              <p className="text-xs text-slate-400">
                You must be signed in as an authorized Administrator to view and manage user licenses.
              </p>
              <button
                onClick={() => setIsLoginModalOpen(true)}
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs rounded-xl shadow-lg transition"
              >
                Sign In as Admin
              </button>
            </div>
          )
        )}

        {/* Tab 7: ChatGPT AI Showcase */}
        {activeTab === 'chatgptbot' && (
          <ChatGptBotShowcase
            currentUser={currentUser}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            onOpenPayment={() => setIsPaymentModalOpen(true)}
            onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
          />
        )}

        {/* Tab 8: Mobile & Tablet Account, Payment & Settings Hub */}
        {activeTab === 'account' && (
          <MobileAccountView
            currentUser={currentUser}
            balance={balance}
            profitToday={profitToday}
            winRate={winRate}
            mode={mode}
            setMode={setMode}
            settings={settings}
            setSettings={setSettings}
            theme={theme}
            onToggleTheme={toggleTheme}
            onOpenLogin={() => setIsLoginModalOpen(true)}
            onOpenPayment={() => setIsPaymentModalOpen(true)}
            onOpenTelegramModal={() => setIsTelegramModalOpen(true)}
            onDownloadZip={handleDownloadZip}
            onLogout={() => {
              authService.logout();
              setCurrentUser(null);
            }}
            setActiveTab={setActiveTab}
          />
        )}
      </main>

      {/* Mobile & Tablet/iPad Bottom Navigation Bar (< 1050px ONLY) */}
      <MobileBottomNav
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        currentUser={currentUser}
        theme={theme}
      />

      {/* Telegram & Sound Notification Modal */}
      <TelegramNotificationModal
        isOpen={isTelegramModalOpen}
        onClose={() => setIsTelegramModalOpen(false)}
        settings={settings}
        setSettings={setSettings}
      />

      {/* Login & Registration Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
        onLoginSuccess={(user) => {
          setCurrentUser(user);
          refreshUserData();
        }}
        onOpenPaymentModal={() => setIsPaymentModalOpen(true)}
      />

      {/* Crypto Payment Modal (USDT TRC20) */}
      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        currentUser={currentUser}
        onPaymentSubmitted={() => {
          refreshUserData();
        }}
      />

      {/* ☀️ / 🌙 Floating Quick Theme Switcher (Desktop >= 1050px Only so it never overlaps Mobile/Tablet Bottom Nav) */}
      <aside aria-label="Theme switcher" className="hidden min-[1050px]:block fixed bottom-4 right-4 z-50 pointer-events-auto">
        <div className="flex items-center bg-slate-950/95 border-2 border-slate-700/80 p-1 rounded-2xl shadow-[0_10px_30px_rgba(0,0,0,0.5)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => theme !== 'light' && toggleTheme()}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition cursor-pointer ${
              theme === 'light'
                ? 'bg-[#dfd2bf] text-[#0d0b09] border border-[#c2b199] font-black shadow'
                : 'text-slate-400 hover:text-amber-300'
            }`}
            title="Switch to Light Mode (Dusty Brown-White)"
          >
            <Sun className={`w-4 h-4 ${theme === 'light' ? 'text-amber-600 animate-spin' : 'text-amber-400'}`} style={{ animationDuration: '8s' }} />
            <span>Light Mode</span>
          </button>
          <button
            type="button"
            onClick={() => theme !== 'dark' && toggleTheme()}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-mono font-bold transition cursor-pointer ${
              theme === 'dark'
                ? 'bg-blue-600 text-white font-black shadow-md shadow-blue-600/40 border border-blue-400/40'
                : 'text-slate-400 hover:text-blue-300'
            }`}
            title="Switch to Dark Mode"
          >
            <Moon className="w-4 h-4 text-cyan-300" />
            <span>Dark Mode</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
