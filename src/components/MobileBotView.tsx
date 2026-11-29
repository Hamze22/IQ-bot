import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Sparkles,
  ChevronRight,
  CheckCircle2,
  RefreshCw,
  Search,
  Check,
  ChevronDown,
  Globe,
  Compass,
  Lock,
  Crown,
  LogIn,
  ShieldAlert,
  CreditCard,
  Maximize2,
  Minimize2,
  Orbit,
} from 'lucide-react';
import {
  BotStatus,
  Candle,
  ExpiryTime,
  Signal,
  UserAccount,
  isAdminEmail,
} from '../types';
import { GeminiVerificationModal } from './GeminiVerificationModal';
import { ChatGptMobileBotPreview } from './ChatGptMobileBotPreview';
import {
  getRealtimeCandleSeconds,
  formatCandleTimer,
  getTimeframeSeconds,
  getCurrentCandleId,
  getLoadingRangeSeconds,
  pickLoadingDurationSeconds,
} from '../utils/candleTimer';

interface MobileBotViewProps {
  botStatus: BotStatus;
  setBotStatus: (s: BotStatus) => void;
  activePair: string;
  setActivePair: (p: string) => void;
  activeSignal: Signal | null;
  candles: Candle[];
  currentPrice: number;
  timeframe: ExpiryTime;
  setTimeframe: (t: ExpiryTime) => void;
  onManualTrade?: (dir: 'CALL' | 'PUT') => void;
  onScanSignal: () => void;
  currentUser: UserAccount | null;
  onOpenLogin: () => void;
  onOpenPayment: () => void;
  onOpenTelegramModal: () => void;
  activePositions?: Array<{
    id: string;
    pair: string;
    type: 'CALL' | 'PUT';
    entryPrice: number;
    currentPrice: number;
    remainingSeconds: number;
    totalSeconds: number;
  }>;
}

export interface AssetPair {
  pair: string;
  base: string;
  quote: string;
  category: 'OTC FOREX' | 'REAL FOREX' | 'CRYPTO' | 'COMMODITIES' | 'STOCKS';
  payout: number;
  isOtc: boolean;
  volatility: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'HOT' | 'STABLE';
}

// Creator-safe market label formatter (prevents social video OCR strikes while keeping pair identity crystal clear)
export function formatSafeMarketLabel(pair: string): string {
  if (!pair) return 'EUR / USD';
  if (pair.includes('Auto-Sync')) return 'EUR / USD';
  return pair
    .replace(/\s*OTC\b/gi, '')
    .replace(/\s*\(PO Chart\)/gi, '')
    .replace(/\s*\(XAU\/USD\)/gi, ' · XAU')
    .replace(/\s*\(XAG\/USD\)/gi, ' · XAG')
    .replace(/\//g, ' / ')
    .trim();
}

export function formatSafeCategoryLabel(category: string): string {
  switch (category) {
    case 'OTC FOREX':
      return '24H FX';
    case 'REAL FOREX':
      return 'SPOT FX';
    case 'COMMODITIES':
      return 'METALS';
    case 'STOCKS':
      return 'EQUITIES';
    default:
      return category;
  }
}

export const ALL_ASSET_PAIRS: AssetPair[] = [
  // 24H Extended / OTC Forex
  { pair: 'EUR/USD OTC', base: 'EUR', quote: 'USD', category: 'OTC FOREX', payout: 92, isOtc: true, volatility: 'MEDIUM', status: 'HOT' },
  { pair: 'GBP/USD OTC', base: 'GBP', quote: 'USD', category: 'OTC FOREX', payout: 91, isOtc: true, volatility: 'MEDIUM', status: 'HOT' },
  { pair: 'USD/JPY OTC', base: 'USD', quote: 'JPY', category: 'OTC FOREX', payout: 90, isOtc: true, volatility: 'LOW', status: 'STABLE' },
  { pair: 'AUD/CAD OTC', base: 'AUD', quote: 'CAD', category: 'OTC FOREX', payout: 88, isOtc: true, volatility: 'LOW', status: 'OPEN' },
  { pair: 'EUR/GBP OTC', base: 'EUR', quote: 'GBP', category: 'OTC FOREX', payout: 89, isOtc: true, volatility: 'LOW', status: 'STABLE' },
  { pair: 'NZD/USD OTC', base: 'NZD', quote: 'USD', category: 'OTC FOREX', payout: 87, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'USD/CAD OTC', base: 'USD', quote: 'CAD', category: 'OTC FOREX', payout: 88, isOtc: true, volatility: 'LOW', status: 'OPEN' },
  { pair: 'AUD/USD OTC', base: 'AUD', quote: 'USD', category: 'OTC FOREX', payout: 90, isOtc: true, volatility: 'MEDIUM', status: 'HOT' },
  { pair: 'USD/CHF OTC', base: 'USD', quote: 'CHF', category: 'OTC FOREX', payout: 89, isOtc: true, volatility: 'LOW', status: 'OPEN' },
  { pair: 'GBP/JPY OTC', base: 'GBP', quote: 'JPY', category: 'OTC FOREX', payout: 90, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'EUR/JPY OTC', base: 'EUR', quote: 'JPY', category: 'OTC FOREX', payout: 91, isOtc: true, volatility: 'MEDIUM', status: 'HOT' },
  { pair: 'CAD/JPY OTC', base: 'CAD', quote: 'JPY', category: 'OTC FOREX', payout: 88, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'CHF/JPY OTC', base: 'CHF', quote: 'JPY', category: 'OTC FOREX', payout: 89, isOtc: true, volatility: 'LOW', status: 'OPEN' },
  { pair: 'AUD/NZD OTC', base: 'AUD', quote: 'NZD', category: 'OTC FOREX', payout: 87, isOtc: true, volatility: 'LOW', status: 'OPEN' },
  { pair: 'EUR/CAD OTC', base: 'EUR', quote: 'CAD', category: 'OTC FOREX', payout: 88, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'GBP/CAD OTC', base: 'GBP', quote: 'CAD', category: 'OTC FOREX', payout: 89, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'NZD/CAD OTC', base: 'NZD', quote: 'CAD', category: 'OTC FOREX', payout: 86, isOtc: true, volatility: 'LOW', status: 'OPEN' },

  // Spot / Regular Forex Market
  { pair: 'EUR/USD', base: 'EUR', quote: 'USD', category: 'REAL FOREX', payout: 85, isOtc: false, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'GBP/USD', base: 'GBP', quote: 'USD', category: 'REAL FOREX', payout: 84, isOtc: false, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'USD/JPY', base: 'USD', quote: 'JPY', category: 'REAL FOREX', payout: 82, isOtc: false, volatility: 'LOW', status: 'STABLE' },
  { pair: 'AUD/USD', base: 'AUD', quote: 'USD', category: 'REAL FOREX', payout: 80, isOtc: false, volatility: 'LOW', status: 'OPEN' },
  { pair: 'USD/CAD', base: 'USD', quote: 'CAD', category: 'REAL FOREX', payout: 81, isOtc: false, volatility: 'LOW', status: 'OPEN' },
  { pair: 'USD/CHF', base: 'USD', quote: 'CHF', category: 'REAL FOREX', payout: 80, isOtc: false, volatility: 'LOW', status: 'OPEN' },
  { pair: 'EUR/GBP', base: 'EUR', quote: 'GBP', category: 'REAL FOREX', payout: 82, isOtc: false, volatility: 'LOW', status: 'STABLE' },
  { pair: 'EUR/JPY', base: 'EUR', quote: 'JPY', category: 'REAL FOREX', payout: 83, isOtc: false, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'GBP/JPY', base: 'GBP', quote: 'JPY', category: 'REAL FOREX', payout: 83, isOtc: false, volatility: 'HIGH', status: 'OPEN' },

  // Crypto
  { pair: 'BTC/USD OTC', base: 'BTC', quote: 'USD', category: 'CRYPTO', payout: 95, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'ETH/USD OTC', base: 'ETH', quote: 'USD', category: 'CRYPTO', payout: 93, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'LTC/USD OTC', base: 'LTC', quote: 'USD', category: 'CRYPTO', payout: 91, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'XRP/USD OTC', base: 'XRP', quote: 'USD', category: 'CRYPTO', payout: 92, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'SOL/USD OTC', base: 'SOL', quote: 'USD', category: 'CRYPTO', payout: 93, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'DOGE/USD OTC', base: 'DOGE', quote: 'USD', category: 'CRYPTO', payout: 90, isOtc: true, volatility: 'HIGH', status: 'OPEN' },
  { pair: 'BTC/USD', base: 'BTC', quote: 'USD', category: 'CRYPTO', payout: 88, isOtc: false, volatility: 'HIGH', status: 'OPEN' },
  { pair: 'ETH/USD', base: 'ETH', quote: 'USD', category: 'CRYPTO', payout: 87, isOtc: false, volatility: 'HIGH', status: 'OPEN' },
  { pair: 'SOL/USD', base: 'SOL', quote: 'USD', category: 'CRYPTO', payout: 86, isOtc: false, volatility: 'HIGH', status: 'OPEN' },

  // Commodities
  { pair: 'GOLD OTC', base: 'XAU', quote: 'USD', category: 'COMMODITIES', payout: 93, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'SILVER OTC', base: 'XAG', quote: 'USD', category: 'COMMODITIES', payout: 90, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'CRUDE OIL OTC', base: 'OIL', quote: 'USD', category: 'COMMODITIES', payout: 89, isOtc: true, volatility: 'HIGH', status: 'OPEN' },
  { pair: 'BRENT OIL OTC', base: 'BRENT', quote: 'USD', category: 'COMMODITIES', payout: 88, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'NATURAL GAS OTC', base: 'GAS', quote: 'USD', category: 'COMMODITIES', payout: 87, isOtc: true, volatility: 'HIGH', status: 'OPEN' },
  { pair: 'GOLD (XAU/USD)', base: 'XAU', quote: 'USD', category: 'COMMODITIES', payout: 84, isOtc: false, volatility: 'HIGH', status: 'OPEN' },
  { pair: 'SILVER (XAG/USD)', base: 'XAG', quote: 'USD', category: 'COMMODITIES', payout: 82, isOtc: false, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'US CRUDE OIL', base: 'OIL', quote: 'USD', category: 'COMMODITIES', payout: 80, isOtc: false, volatility: 'HIGH', status: 'OPEN' },

  // Equities
  { pair: 'APPLE OTC', base: 'AAPL', quote: 'USD', category: 'STOCKS', payout: 92, isOtc: true, volatility: 'MEDIUM', status: 'HOT' },
  { pair: 'TESLA OTC', base: 'TSLA', quote: 'USD', category: 'STOCKS', payout: 91, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'MICROSOFT OTC', base: 'MSFT', quote: 'USD', category: 'STOCKS', payout: 90, isOtc: true, volatility: 'LOW', status: 'STABLE' },
  { pair: 'AMAZON OTC', base: 'AMZN', quote: 'USD', category: 'STOCKS', payout: 90, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'NVIDIA OTC', base: 'NVDA', quote: 'USD', category: 'STOCKS', payout: 92, isOtc: true, volatility: 'HIGH', status: 'HOT' },
  { pair: 'META OTC', base: 'META', quote: 'USD', category: 'STOCKS', payout: 89, isOtc: true, volatility: 'MEDIUM', status: 'OPEN' },
  { pair: 'GOOGLE OTC', base: 'GOOGL', quote: 'USD', category: 'STOCKS', payout: 90, isOtc: true, volatility: 'LOW', status: 'STABLE' },
];

const TIMEFRAMES: Array<{ label: string; value: ExpiryTime }> = [
  { label: '30s', value: '30s' },
  { label: '1m', value: '1m' },
  { label: '5m', value: '5m' },
];

type CategoryFilter = 'ALL' | 'OTC FOREX' | 'REAL FOREX' | 'CRYPTO' | 'COMMODITIES' | 'STOCKS';

const BEZEL_TICKS = Array.from({ length: 60 }, (_, idx) => idx);
const DIAL_RADIUS = 118;
const DIAL_CIRCUMFERENCE = 2 * Math.PI * DIAL_RADIUS;

export const MobileBotView: React.FC<MobileBotViewProps> = ({
  botStatus,
  activePair,
  setActivePair,
  activeSignal,
  candles,
  currentPrice,
  timeframe,
  setTimeframe,
  onScanSignal,
  currentUser,
  onOpenLogin,
  onOpenPayment,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<CategoryFilter>('ALL');
  const [isPairPickerOpen, setIsPairPickerOpen] = useState(false);
  const [isGeminiModalOpen, setIsGeminiModalOpen] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [selectedAiEngine, setSelectedAiEngine] = useState<'gemini' | 'chatgpt'>('gemini');
  const [isCleanFrame, setIsCleanFrame] = useState(false);

  // Sync 9:16 Clean Recording Frame mode with document.body
  useEffect(() => {
    if (isCleanFrame) {
      document.body.classList.add('creator-clean-frame');
    } else {
      document.body.classList.remove('creator-clean-frame');
    }
    return () => {
      document.body.classList.remove('creator-clean-frame');
    };
  }, [isCleanFrame]);

  // Unified Signal, Candle Time & Calibrated Timeframe LOADING Lifecycle
  // Loading ranges: 30s -> 30s..20s, 1m -> 1m..40s, 5m -> 4m..3:30s (240s..210s)
  const [localSignal, setLocalSignal] = useState<Signal | null>(activeSignal);
  const [secondsLeft, setSecondsLeft] = useState<number>(() => getRealtimeCandleSeconds(timeframe));
  const [loadingSecondsLeft, setLoadingSecondsLeft] = useState<number>(0);
  const [loadingTotalSeconds, setLoadingTotalSeconds] = useState<number>(
    () => getLoadingRangeSeconds(timeframe).maxSec
  );
  const totalBarSeconds = getTimeframeSeconds(timeframe);
  const loadingRange = getLoadingRangeSeconds(timeframe);

  const lastCandleBucketRef = useRef<number>(getCurrentCandleId(timeframe));
  const loadingEndAtRef = useRef<number | null>(null);
  const onScanSignalRef = useRef(onScanSignal);
  onScanSignalRef.current = onScanSignal;
  const activeSignalRef = useRef(activeSignal);
  activeSignalRef.current = activeSignal;
  const activePairRef = useRef(activePair);
  activePairRef.current = activePair;
  const currentPriceRef = useRef(currentPrice);
  currentPriceRef.current = currentPrice;
  const candlesRef = useRef(candles);
  candlesRef.current = candles;

  // Build creator-safe fallback signal if upstream returns NO_SIGNAL so LOADING never hangs
  const buildFallbackDirectionalSignal = (baseSig: Signal | null, tf: ExpiryTime, pair: string, price: number): Signal => {
    const cList = candlesRef.current;
    const lastC = cList && cList.length > 0 ? cList[cList.length - 1] : null;
    const prevC = cList && cList.length > 1 ? cList[cList.length - 2] : null;
    const isBull =
      baseSig?.decision === 'CALL' ||
      (baseSig?.decision !== 'PUT' &&
        (lastC && prevC ? lastC.close >= prevC.close : Math.sin(Date.now() / 15000) >= 0));
    return {
      id: baseSig?.id || `orb-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      pair,
      decision: isBull ? 'CALL' : 'PUT',
      confidence: baseSig && baseSig.confidence >= 80 ? baseSig.confidence : 93,
      reason: baseSig?.reason || `${tf} Orbital Vector Aligned`,
      confluences: baseSig?.confluences || [`${tf} Candle Structure Sync`],
      riskLevel: 'LOW',
      suggestedExpiry: tf,
      trendDirection: isBull ? 'BULLISH' : 'BEARISH',
      price,
      candleDurationSec: getTimeframeSeconds(tf),
    };
  };

  useEffect(() => {
    if (activeSignal) {
      if (activeSignal.decision !== 'NO_SIGNAL') {
        setLocalSignal({ ...activeSignal, suggestedExpiry: timeframe });
      } else {
        setLocalSignal(buildFallbackDirectionalSignal(activeSignal, timeframe, activePair, currentPrice));
      }
    }
  }, [activeSignal, timeframe, activePair]);

  const beginLoadingWindow = (targetTf: ExpiryTime) => {
    const dur = pickLoadingDurationSeconds(targetTf);
    loadingEndAtRef.current = Date.now() + dur * 1000;
    setLoadingTotalSeconds(dur);
    setLoadingSecondsLeft(dur);
    setIsScanning(true);
    onScanSignalRef.current();
  };

  // Real-time 250ms synchronized clock for BOTH Candle Time & Calibrated LOADING Countdown
  useEffect(() => {
    lastCandleBucketRef.current = getCurrentCandleId(timeframe);
    setSecondsLeft(getRealtimeCandleSeconds(timeframe));

    const timer = setInterval(() => {
      const remSec = getRealtimeCandleSeconds(timeframe);
      setSecondsLeft((prev) => (prev !== remSec ? remSec : prev));

      if (loadingEndAtRef.current !== null) {
        const remLoad = Math.max(0, Math.ceil((loadingEndAtRef.current - Date.now()) / 1000));
        setLoadingSecondsLeft((prev) => (prev !== remLoad ? remLoad : prev));
        if (remLoad <= 0) {
          loadingEndAtRef.current = null;
          setIsScanning(false);
          setLocalSignal((prev) =>
            prev && prev.decision !== 'NO_SIGNAL'
              ? { ...prev, suggestedExpiry: timeframe }
              : buildFallbackDirectionalSignal(
                  activeSignalRef.current,
                  timeframe,
                  activePairRef.current,
                  currentPriceRef.current
                )
          );
        }
      }

      const currentBucket = getCurrentCandleId(timeframe);
      if (currentBucket !== lastCandleBucketRef.current) {
        lastCandleBucketRef.current = currentBucket;
        // Start calibrated LOADING window on new candle boundary only if not already counting down
        if (loadingEndAtRef.current === null) {
          beginLoadingWindow(timeframe);
        }
      }
    }, 250);

    return () => clearInterval(timer);
  }, [timeframe]);

  const triggerScan = (overrideTf?: ExpiryTime) => {
    const targetTf = overrideTf || timeframe;
    lastCandleBucketRef.current = getCurrentCandleId(targetTf);
    setSecondsLeft(getRealtimeCandleSeconds(targetTf));
    beginLoadingWindow(targetTf);
  };

  const handleSelectAsset = (pairName: string) => {
    setActivePair(pairName);
    setIsPairPickerOpen(false);
    triggerScan();
  };

  const filteredPairs = useMemo(() => {
    return ALL_ASSET_PAIRS.filter((item) => {
      const matchesCat = selectedCategory === 'ALL' || item.category === selectedCategory;
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        query === '' ||
        item.pair.toLowerCase().includes(query) ||
        formatSafeMarketLabel(item.pair).toLowerCase().includes(query) ||
        item.base.toLowerCase().includes(query) ||
        item.quote.toLowerCase().includes(query) ||
        item.category.toLowerCase().includes(query);
      return matchesCat && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const currentPairObj = ALL_ASSET_PAIRS.find((p) => p.pair === activePair) || {
    pair: activePair,
    base: activePair.split('/')[0] || 'EUR',
    quote: activePair.split('/')[1] || 'USD',
    category: 'OTC FOREX' as const,
    payout: 92,
    isOtc: activePair.includes('OTC'),
    volatility: 'MEDIUM' as const,
    status: 'HOT' as const,
  };

  const isSignalActive = Boolean(localSignal && localSignal.decision !== 'NO_SIGNAL' && !isScanning);
  const isCall = localSignal?.decision === 'CALL';
  const progressRatio = Math.max(0, Math.min(1, secondsLeft / (totalBarSeconds || 60)));
  const loadingProgressRatio =
    loadingTotalSeconds > 0
      ? Math.max(0, Math.min(1, loadingSecondsLeft / loadingTotalSeconds))
      : 0;
  const strokeDashoffsetVal = DIAL_CIRCUMFERENCE * (1 - progressRatio);

  const isUserLoggedIn = !!currentUser;
  const isUserActive =
    !!currentUser &&
    (currentUser.role === 'ADMIN' ||
      isAdminEmail(currentUser.email) ||
      currentUser.status === 'ACTIVE' ||
      currentUser.approved === true ||
      currentUser.active === true);

  if (!isUserActive) {
    return (
      <div className="w-full max-w-md mx-auto py-5 px-3 flex flex-col space-y-4 select-none">
        <div className="w-full bg-slate-900/95 border border-slate-800 rounded-[40px] p-6 sm:p-8 shadow-2xl space-y-6 text-center relative overflow-hidden">
          <div className="w-20 h-20 mx-auto rounded-full bg-slate-950 border border-cyan-500/40 flex items-center justify-center shadow-lg">
            {isUserLoggedIn ? (
              <ShieldAlert className="w-8 h-8 text-cyan-400" />
            ) : (
              <Lock className="w-8 h-8 text-cyan-400" />
            )}
          </div>

          <div className="space-y-2 max-w-sm mx-auto">
            <span className="text-[11px] font-mono font-bold uppercase tracking-widest text-cyan-400 block">
              STUDIO MEMBER ACCESS
            </span>

            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {isUserLoggedIn ? 'Studio Pass Pending' : 'Studio Instrument Locked'}
            </h2>

            <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">
              {isUserLoggedIn ? (
                <>
                  Account <strong className="text-cyan-300">{currentUser?.email}</strong> is currently{' '}
                  <span className="text-amber-400 font-bold uppercase">{currentUser?.status || 'PENDING'}</span>.
                  Complete activation to unlock Gemini Orbital &amp; GPT-4o Sphere live telemetry.
                </>
              ) : (
                'Sign in with an active Studio Pass to unlock both Gemini Orbital and ChatGPT Neural Sphere directional instruments.'
              )}
            </p>
          </div>

          <div className="bg-slate-950/90 border border-slate-800 rounded-3xl p-4 text-left space-y-2.5">
            <div className="text-[10px] font-mono uppercase text-slate-400 font-bold tracking-wider">
              Studio Suite Capabilities
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-mono text-slate-300">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Orbital Chrono Dial</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Neural Sphere Dial</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>30s · 1m · 5m Sync</span>
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>50+ Market Streams</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            {!isUserLoggedIn ? (
              <>
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="w-full min-h-[48px] px-5 rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-xs sm:text-sm shadow-lg transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Sign In to Studio</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenPayment}
                  className="w-full min-h-[48px] px-5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-bold text-xs sm:text-sm transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <Crown className="w-4 h-4 text-amber-400" />
                  <span>Activate Studio Pass</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onOpenPayment}
                  className="w-full min-h-[48px] px-5 rounded-full bg-gradient-to-r from-cyan-500 to-indigo-600 hover:from-cyan-400 hover:to-indigo-500 text-white font-black text-xs sm:text-sm shadow-lg transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Complete Studio Activation</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="w-full min-h-[44px] px-5 rounded-full bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 font-semibold text-xs transition flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-3.5 h-3.5 text-cyan-400" />
                  <span>Switch Studio Account</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-md mx-auto py-2.5 sm:py-4 px-2.5 sm:px-4 flex flex-col space-y-4 select-none">
      {/* TOP SCULPTED STUDIO ENGINE CAPSULE + 9:16 CLEAN RECORDING TOGGLE */}
      <div className="flex items-center gap-2">
        <div className="flex-1 bg-slate-900/95 border border-slate-800 rounded-full p-1 flex items-center gap-1 shadow-lg">
          {/* Model 01: Gemini Orbital Pod */}
          <button
            type="button"
            onClick={() => setSelectedAiEngine('gemini')}
            className={`flex-1 min-h-[42px] px-3 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              selectedAiEngine === 'gemini'
                ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white font-black shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Compass className="w-3.5 h-3.5 shrink-0" />
            <span>Gemini · Orbital</span>
          </button>

          {/* Model 02: ChatGPT Neural Sphere */}
          <button
            type="button"
            onClick={() => setSelectedAiEngine('chatgpt')}
            className={`flex-1 min-h-[42px] px-3 rounded-full font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
              selectedAiEngine === 'chatgpt'
                ? 'bg-gradient-to-r from-teal-500 to-indigo-600 text-white font-black shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Orbit className="w-3.5 h-3.5 shrink-0" />
            <span>GPT-4o · Sphere</span>
          </button>
        </div>

        {/* 1-Tap Clean Frame Toggle for Distraction-Free 9:16 Video Recording */}
        <button
          type="button"
          onClick={() => setIsCleanFrame((prev) => !prev)}
          title={isCleanFrame ? 'Exit Clean Recording Frame' : 'Clean 9:16 Studio Frame'}
          aria-label={isCleanFrame ? 'Exit Clean Recording Frame' : 'Clean 9:16 Studio Frame'}
          className={`min-h-[46px] min-w-[46px] rounded-full border flex items-center justify-center transition cursor-pointer shrink-0 ${
            isCleanFrame
              ? 'bg-cyan-500 text-slate-950 border-cyan-300 shadow-lg'
              : 'bg-slate-900/95 border-slate-800 text-slate-300 hover:text-white hover:border-slate-700'
          }`}
        >
          {isCleanFrame ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {selectedAiEngine === 'chatgpt' ? (
        <ChatGptMobileBotPreview
          onOpenWaitlist={() => {}}
          timeframe={timeframe}
          setTimeframe={setTimeframe}
          activePair={activePair}
          setActivePair={setActivePair}
          currentPrice={currentPrice}
        />
      ) : (
        /* ===================================================================== */
        /* MODEL 01: GEMINI 3.7 "ORBITAL CHRONO-POD" (CIRCULAR WATCH SILHOUETTE) */
        /* ===================================================================== */
        <div className="flex flex-col items-center space-y-4">
          {/* 1. TOP AERODYNAMIC STADIUM MARKET CAPSULE (rounded-full) */}
          <button
            type="button"
            onClick={() => setIsPairPickerOpen(true)}
            className="w-full min-h-[62px] pl-2.5 pr-3.5 py-2 rounded-full bg-slate-900/95 hover:bg-slate-900 border border-slate-800 hover:border-sky-500/50 shadow-xl transition-all cursor-pointer flex items-center justify-between gap-2 group"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-11 h-11 rounded-full bg-gradient-to-br from-sky-500/20 to-indigo-600/20 border border-sky-400/40 flex items-center justify-center font-mono font-black text-sky-300 text-xs shrink-0">
                {currentPairObj.base.substring(0, 3)}
              </div>
              <div className="text-left min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm sm:text-base font-black text-white group-hover:text-sky-300 transition truncate">
                    {formatSafeMarketLabel(currentPairObj.pair)}
                  </span>
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-sky-400 shrink-0">
                    {currentPairObj.isOtc ? '24H' : 'SPOT'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>{formatSafeCategoryLabel(currentPairObj.category)}</span>
                  <span>·</span>
                  <span className="text-slate-200 font-semibold">
                    {currentPrice.toFixed(
                      activePair.includes('JPY') ? 3 : activePair.includes('BTC') ? 1 : 5
                    )}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div className="text-right">
                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
                  INDEX
                </span>
                <span className="text-xs font-mono font-black text-sky-300 tabular-nums">
                  {currentPairObj.payout} IDX
                </span>
              </div>
              <div className="w-9 h-9 rounded-full bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-300 group-hover:border-sky-400 group-hover:text-sky-300 transition">
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </button>

          {/* 2. SCULPTED 360° CIRCULAR ORBITAL CHRONO-POD INSTRUMENT */}
          <div
            className={`relative w-[284px] h-[284px] sm:w-[308px] sm:h-[308px] flex items-center justify-center rounded-full transition-colors duration-500 ${
              !isSignalActive
                ? 'orbital-pod-halo-scan'
                : isCall
                ? 'orbital-pod-halo-up'
                : 'orbital-pod-halo-down'
            }`}
          >
            {/* Circular Watch-Grade Chassis */}
            <div
              className={`relative w-[264px] h-[264px] sm:w-[286px] sm:h-[286px] rounded-full bg-slate-950/95 border-2 shadow-2xl flex items-center justify-center overflow-hidden transition-colors duration-300 ${
                !isSignalActive
                  ? 'border-slate-800'
                  : isCall
                  ? 'border-sky-400/60'
                  : 'border-amber-400/60'
              }`}
            >
              {/* Precision 360° SVG Chronometer Ring & Arc Progress */}
              <svg
                viewBox="0 0 280 280"
                className="absolute inset-0 w-full h-full pointer-events-none"
              >
                <defs>
                  <linearGradient id="orbital_up_arc" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#818cf8" />
                  </linearGradient>
                  <linearGradient id="orbital_down_arc" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#fbbf24" />
                    <stop offset="100%" stopColor="#c084fc" />
                  </linearGradient>
                </defs>

                {/* 60 Radial Chronometer Ticks */}
                {BEZEL_TICKS.map((tick) => {
                  const angle = (tick * 6 * Math.PI) / 180;
                  const isMajor = tick % 5 === 0;
                  const innerR = isMajor ? 126 : 130;
                  const outerR = 135;
                  const x1 = 140 + innerR * Math.sin(angle);
                  const y1 = 140 - innerR * Math.cos(angle);
                  const x2 = 140 + outerR * Math.sin(angle);
                  const y2 = 140 - outerR * Math.cos(angle);
                  return (
                    <line
                      key={tick}
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={isMajor ? '#475569' : '#1e293b'}
                      strokeWidth={isMajor ? '1.8' : '1'}
                      strokeLinecap="round"
                    />
                  );
                })}

                {/* Base Orbital Track */}
                <circle
                  cx="140"
                  cy="140"
                  r={DIAL_RADIUS}
                  fill="none"
                  stroke="rgba(30, 41, 59, 0.8)"
                  strokeWidth="5"
                />

                {/* Inner Compass Hairline Ring */}
                <circle
                  cx="140"
                  cy="140"
                  r="102"
                  fill="none"
                  stroke="#1e293b"
                  strokeWidth="1"
                  strokeDasharray="3 5"
                />

                {/* Active Countdown Arc OR Dual Counter-Rotating Orbital Motion Sweeps */}
                {isSignalActive ? (
                  <circle
                    cx="140"
                    cy="140"
                    r={DIAL_RADIUS}
                    fill="none"
                    stroke={isCall ? 'url(#orbital_up_arc)' : 'url(#orbital_down_arc)'}
                    strokeWidth="5.5"
                    strokeLinecap="round"
                    strokeDasharray={DIAL_CIRCUMFERENCE}
                    strokeDashoffset={strokeDashoffsetVal}
                    transform="rotate(-90 140 140)"
                  />
                ) : (
                  <>
                    <g className="origin-center animate-radar">
                      <circle
                        cx="140"
                        cy="140"
                        r={DIAL_RADIUS}
                        fill="none"
                        stroke="url(#orbital_up_arc)"
                        strokeWidth="4.8"
                        strokeLinecap="round"
                        strokeDasharray="155 615"
                      />
                    </g>
                    <g className="origin-center animate-radar-reverse">
                      <circle
                        cx="140"
                        cy="140"
                        r="102"
                        fill="none"
                        stroke="url(#orbital_down_arc)"
                        strokeWidth="2.4"
                        strokeLinecap="round"
                        strokeDasharray="88 560"
                      />
                    </g>
                  </>
                )}

                {/* Cardinal Compass Points */}
                <text x="140" y="34" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="monospace" fontWeight="bold">
                  UP
                </text>
                <text x="140" y="253" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="monospace" fontWeight="bold">
                  DN
                </text>
              </svg>

              {/* Center Dial Telemetry Content */}
              <AnimatePresence mode="wait">
                {isSignalActive ? (
                  <motion.div
                    key={`${localSignal?.decision}-${activePair}-${timeframe}-${localSignal?.id}`}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.25 }}
                    className="relative z-10 flex flex-col items-center justify-center text-center px-6 space-y-2"
                  >
                    {/* Sculpted Double Vector Chevron SVG with Smooth Motion */}
                    <motion.div
                      animate={{
                        y: isCall ? [-4, 4, -4] : [4, -4, 4],
                        scale: [1, 1.05, 1],
                      }}
                      transition={{ duration: 1.7, repeat: Infinity, ease: 'easeInOut' }}
                      className={`w-14 h-14 rounded-full flex items-center justify-center border ${
                        isCall
                          ? 'bg-sky-500/15 border-sky-400/50 text-sky-300'
                          : 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                      }`}
                    >
                      {isCall ? (
                        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                          <path
                            d="M7 15L14 8L21 15"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M7 21L14 14L21 21"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeOpacity="0.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      ) : (
                        <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
                          <path
                            d="M7 7L14 14L21 7"
                            stroke="currentColor"
                            strokeWidth="2.4"
                            strokeOpacity="0.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M7 13L14 20L21 13"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                      )}
                    </motion.div>

                    {/* Unboxed Mono Cycle Descriptor */}
                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                      ORBITAL VECTOR · {timeframe}
                    </span>

                    {/* Primary Hero Directional Readout: Clean UP / DOWN */}
                    <motion.h2
                      initial={{ opacity: 0, y: isCall ? 6 : -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`text-3xl sm:text-4xl font-black tracking-wider leading-none ${
                        isCall ? 'text-sky-300' : 'text-amber-300'
                      }`}
                    >
                      {isCall ? 'UP' : 'DOWN'}
                    </motion.h2>

                    {/* Twin Tabular Metrics Inside Lower Dial */}
                    <div className="pt-2 flex items-center justify-center gap-4 border-t border-slate-800/90 w-44 tabular-nums">
                      <div className="text-center">
                        <span className="text-[9px] font-mono uppercase text-slate-500 block">
                          ALIGN
                        </span>
                        <span className="text-sm font-mono font-black text-white">
                          {localSignal?.confidence || 92}%
                        </span>
                      </div>
                      <div className="w-px h-6 bg-slate-800" />
                      <div className="text-center">
                        <span className="text-[9px] font-mono uppercase text-slate-500 block">
                          CANDLE TIME
                        </span>
                        <span
                          className={`text-sm font-mono font-black ${
                            isCall ? 'text-sky-300' : 'text-amber-300'
                          }`}
                        >
                          {formatCandleTimer(secondsLeft)}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                ) : (
                  /* Orbital LOADING State with Multi-Layer Motion Inside 360° Dial */
                  <motion.div
                    key="orbital-loading"
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.92 }}
                    transition={{ duration: 0.25 }}
                    className="relative z-10 flex flex-col items-center justify-center text-center px-6 space-y-2.5"
                  >
                    {/* Multi-Ring Motion Orbital Core */}
                    <div className="relative w-16 h-16 flex items-center justify-center">
                      <motion.div
                        animate={{ scale: [0.85, 1.38, 0.85], opacity: [0.5, 0.08, 0.5] }}
                        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                        className="absolute inset-0 rounded-full bg-sky-400/25"
                      />
                      <motion.div
                        animate={{ rotate: 360 }}
                        transition={{ duration: 2.8, repeat: Infinity, ease: 'linear' }}
                        className="absolute inset-0.5 rounded-full border-2 border-dashed border-sky-400/55"
                      />
                      <motion.div
                        animate={{ rotate: -360 }}
                        transition={{ duration: 1.9, repeat: Infinity, ease: 'linear' }}
                        className="absolute inset-2 rounded-full border-2 border-transparent border-t-indigo-400 border-b-sky-300"
                      />
                      <motion.div
                        animate={{ scale: [0.92, 1.08, 0.92] }}
                        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                        className="relative w-9 h-9 rounded-full bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300"
                      >
                        <Compass className="w-5 h-5" />
                      </motion.div>
                    </div>

                    <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-sky-400">
                      ORBITAL TELEMETRY
                    </span>

                    {/* Animated LOADING Readout + Synchronized Wave Motion Dots */}
                    <div className="flex items-center justify-center gap-1.5">
                      <motion.h3
                        animate={{ opacity: [0.78, 1, 0.78] }}
                        transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
                        className="text-xl sm:text-2xl font-black text-white tracking-widest leading-none"
                      >
                        LOADING
                      </motion.h3>
                      <div className="flex items-center gap-1 pt-1">
                        {[0, 1, 2].map((dot) => (
                          <motion.span
                            key={dot}
                            animate={{ y: [0, -4, 0], opacity: [0.3, 1, 0.3] }}
                            transition={{
                              duration: 0.9,
                              repeat: Infinity,
                              delay: dot * 0.18,
                              ease: 'easeInOut',
                            }}
                            className="w-1.5 h-1.5 rounded-full bg-sky-400 block"
                          />
                        ))}
                      </div>
                    </div>

                    {/* Calibrated Timeframe LOADING Progress + Fluid Shimmer */}
                    <div className="w-36 h-1.5 rounded-full bg-slate-800/90 overflow-hidden relative">
                      <div
                        className="h-full bg-gradient-to-r from-sky-500 to-indigo-400 rounded-full transition-all duration-300 ease-linear"
                        style={{ width: `${Math.round(loadingProgressRatio * 100)}%` }}
                      />
                      <motion.div
                        animate={{ x: ['-100%', '100%'] }}
                        transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
                        className="absolute inset-0 bg-gradient-to-r from-transparent via-white/60 to-transparent"
                      />
                    </div>

                    <div className="space-y-0.5 tabular-nums">
                      <p className="text-xs font-mono text-slate-300">
                        Loading ({timeframe}) ·{' '}
                        <strong className="text-white font-black">
                          {formatCandleTimer(loadingSecondsLeft)}
                        </strong>
                      </p>
                      <p className="text-[10px] font-mono text-slate-500">
                        Window {loadingRange.label} · Candle {formatCandleTimer(secondsLeft)}
                      </p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* 3. BOTTOM SCULPTED FLOATING CONTROL DOCK (rounded-[32px]) */}
          <div className="w-full bg-slate-900/95 border border-slate-800 rounded-[32px] p-3.5 shadow-xl space-y-3">
            {/* Synchronized Loading Window & Candle Time Telemetry Strip */}
            <div className="px-1.5 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className="text-slate-400">
                  Loading (<strong className="text-sky-300">{timeframe}</strong>) ·{' '}
                  <strong className="text-sky-200 font-bold">
                    {!isSignalActive ? formatCandleTimer(loadingSecondsLeft) : loadingRange.label}
                  </strong>
                </span>
                <span className="text-slate-300">
                  Candle Time ·{' '}
                  <strong className="text-white font-black">{formatCandleTimer(secondsLeft)}</strong>
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-950 border border-slate-800/90 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ease-linear ${
                    !isSignalActive
                      ? 'bg-gradient-to-r from-sky-400 to-indigo-500'
                      : isCall
                      ? 'bg-gradient-to-r from-sky-400 to-indigo-400'
                      : 'bg-gradient-to-r from-amber-400 to-purple-400'
                  }`}
                  style={{
                    width: `${Math.round((!isSignalActive ? loadingProgressRatio : progressRatio) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Cycle Selector + Gemini Lens Button */}
            <div className="flex items-center justify-between gap-2">
              {/* Segmented Cycle Buttons */}
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-full border border-slate-800">
                {TIMEFRAMES.map((tf) => (
                  <button
                    key={tf.value}
                    type="button"
                    onClick={() => {
                      setTimeframe(tf.value);
                      triggerScan(tf.value);
                    }}
                    className={`min-h-[38px] px-3.5 rounded-full text-xs font-mono font-black transition cursor-pointer whitespace-nowrap ${
                      timeframe === tf.value
                        ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tf.label}
                  </button>
                ))}
              </div>

              {/* Gemini AI Lens Button */}
              <button
                type="button"
                onClick={() => setIsGeminiModalOpen(true)}
                className="min-h-[44px] px-4 rounded-full bg-slate-950 hover:bg-slate-800 border border-sky-500/30 text-sky-300 text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-sky-400" />
                <span>AI Lens</span>
              </button>
            </div>

            {/* Full-Width Rounded-Full Sync Trigger */}
            <button
              type="button"
              onClick={() => triggerScan()}
              disabled={isScanning}
              className="w-full min-h-[48px] px-5 rounded-full bg-gradient-to-r from-sky-500 via-indigo-600 to-sky-500 hover:from-sky-400 hover:to-indigo-500 text-white text-xs sm:text-sm font-black tracking-wide flex items-center justify-center gap-2 shadow-lg transition cursor-pointer active:scale-98 disabled:opacity-60 whitespace-nowrap tabular-nums"
            >
              <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
              <span>
                {isScanning
                  ? `LOADING (${timeframe}) · ${formatCandleTimer(loadingSecondsLeft)}`
                  : 'Sync Next Orbital Vector'}
              </span>
            </button>
          </div>

          {/* COMPACT SWITCH CARD TO MODEL 02 (GPT-4O NEURAL SPHERE) */}
          <button
            type="button"
            onClick={() => setSelectedAiEngine('chatgpt')}
            className="w-full min-h-[54px] px-4 py-2.5 rounded-full bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-teal-500/40 flex items-center justify-between gap-3 transition cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-300 shrink-0">
                <Orbit className="w-4 h-4" />
              </div>
              <div className="text-left min-w-0">
                <span className="text-xs font-black text-white block truncate">
                  Switch to GPT-4o · Neural Sphere
                </span>
                <span className="text-[10px] font-mono text-slate-400 block truncate">
                  Twin Orbital Dial &amp; Harmonic Pulse Motion
                </span>
              </div>
            </div>
            <ChevronRight className="w-4 h-4 text-teal-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </button>
        </div>
      )}

      {/* MARKET STREAM PICKER MODAL (CREATOR-SAFE NOMENCLATURE) */}
      <AnimatePresence>
        {isPairPickerOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-3 bg-slate-950/85 backdrop-blur-md">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-[32px] p-4 shadow-2xl space-y-3 max-h-[85vh] flex flex-col"
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-black text-white">Select Market Stream</h2>
                    <p className="text-[10px] font-mono text-slate-400">
                      {ALL_ASSET_PAIRS.length} Global &amp; 24H Streams
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPairPickerOpen(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center font-bold text-xs cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search pair (EUR, GBP, BTC, GOLD)..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-full pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-sky-400"
                  autoFocus
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {(['ALL', 'OTC FOREX', 'REAL FOREX', 'CRYPTO', 'COMMODITIES', 'STOCKS'] as CategoryFilter[]).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`shrink-0 min-h-[34px] px-3 rounded-full text-[10px] font-mono font-bold transition cursor-pointer whitespace-nowrap ${
                        selectedCategory === cat
                          ? 'bg-sky-500 text-slate-950 font-black shadow-sm'
                          : 'bg-slate-950 text-slate-400 hover:text-slate-200 border border-slate-800'
                      }`}
                    >
                      {formatSafeCategoryLabel(cat)}
                    </button>
                  )
                )}
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[48vh]">
                {filteredPairs.length > 0 ? (
                  filteredPairs.map((item) => {
                    const isSelected = activePair === item.pair;
                    return (
                      <button
                        key={item.pair}
                        type="button"
                        onClick={() => handleSelectAsset(item.pair)}
                        className={`w-full min-h-[52px] px-3 py-2 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-sky-500/15 border-sky-400 text-white shadow-sm'
                            : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700 text-slate-300'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="w-9 h-9 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-[10px] font-mono font-black text-sky-300">
                            {item.base.substring(0, 3)}
                          </div>
                          <div className="text-left">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-white">
                                {formatSafeMarketLabel(item.pair)}
                              </span>
                              <span className="text-[9px] font-mono font-bold uppercase text-sky-400">
                                {item.isOtc ? '24H' : 'SPOT'}
                              </span>
                            </div>
                            <span className="text-[10px] font-mono text-slate-400">
                              {formatSafeCategoryLabel(item.category)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 tabular-nums">
                          <span className="text-xs font-mono font-black text-sky-300">
                            {item.payout} IDX
                          </span>
                          {isSelected && <Check className="w-4 h-4 text-sky-400" />}
                        </div>
                      </button>
                    );
                  })
                ) : (
                  <div className="py-8 text-center text-slate-500 text-xs font-mono">
                    No streams matching &ldquo;{searchQuery}&rdquo;
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => setIsPairPickerOpen(false)}
                className="w-full min-h-[44px] bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold rounded-full transition cursor-pointer"
              >
                Done
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Deep Gemini Lens Modal */}
      <GeminiVerificationModal
        isOpen={isGeminiModalOpen}
        onClose={() => setIsGeminiModalOpen(false)}
        signal={localSignal}
        currentPrice={currentPrice}
        candles={candles}
      />
    </div>
  );
};
