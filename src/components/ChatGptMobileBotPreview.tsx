import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  RefreshCw,
  ChevronDown,
  Search,
  Check,
  Sliders,
  Sparkles,
  Orbit,
  Globe,
} from 'lucide-react';
import {
  ALL_ASSET_PAIRS,
  formatSafeMarketLabel,
  formatSafeCategoryLabel,
} from './MobileBotView';
import { ExpiryTime } from '../types';
import {
  getRealtimeCandleSeconds,
  formatCandleTimer,
  getTimeframeSeconds,
  getCurrentCandleId,
  getLoadingRangeSeconds,
  pickLoadingDurationSeconds,
} from '../utils/candleTimer';

interface ChatGptMobileBotPreviewProps {
  onOpenWaitlist?: () => void;
  timeframe?: ExpiryTime;
  setTimeframe?: (tf: ExpiryTime) => void;
  activePair?: string;
  setActivePair?: (pair: string) => void;
  currentPrice?: number;
}

const SPHERE_TICKS = Array.from({ length: 48 }, (_, idx) => idx);
const SPHERE_RADIUS = 118;
const SPHERE_CIRCUMFERENCE = 2 * Math.PI * SPHERE_RADIUS;

export const ChatGptMobileBotPreview: React.FC<ChatGptMobileBotPreviewProps> = ({
  timeframe: externalTimeframe,
  setTimeframe: setExternalTimeframe,
  activePair: externalPair,
  setActivePair: setExternalPair,
}) => {
  const [internalPair, setInternalPair] = useState('EUR/USD OTC');
  const [internalTf, setInternalTf] = useState<ExpiryTime>('1m');

  const selectedPair = externalPair || internalPair;
  const setSelectedPair = (nextPair: string) => {
    setInternalPair(nextPair);
    if (setExternalPair) setExternalPair(nextPair);
  };

  const timeframe: ExpiryTime = externalTimeframe || internalTf;
  const updateTimeframe = (nextTf: ExpiryTime) => {
    setInternalTf(nextTf);
    if (setExternalTimeframe) setExternalTimeframe(nextTf);
  };

  const [isScanning, setIsScanning] = useState(false);
  const totalBarSeconds = getTimeframeSeconds(timeframe);
  const loadingRange = getLoadingRangeSeconds(timeframe);
  const [candleRemaining, setCandleRemaining] = useState<number>(() =>
    getRealtimeCandleSeconds(timeframe)
  );
  const [loadingSecondsLeft, setLoadingSecondsLeft] = useState<number>(0);
  const [loadingTotalSeconds, setLoadingTotalSeconds] = useState<number>(
    () => getLoadingRangeSeconds(timeframe).maxSec
  );
  const [isAutoExecution, setIsAutoExecution] = useState(true);
  const [nextCandleCheck, setNextCandleCheck] = useState(true);
  const [isTuneOpen, setIsTuneOpen] = useState(false);
  const [stepScale, setStepScale] = useState('2.2x');
  const [unitWeight, setUnitWeight] = useState('10');

  // Market Stream Picker Modal
  const [isPairPickerOpen, setIsPairPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<
    'ALL' | 'OTC FOREX' | 'REAL FOREX' | 'CRYPTO' | 'COMMODITIES' | 'STOCKS'
  >('ALL');

  const [currentSignal, setCurrentSignal] = useState<{
    decision: 'CALL' | 'PUT';
    confidence: number;
    payout: number;
    rsiValue: number;
    id: string;
  }>({
    decision: 'CALL',
    confidence: 98.6,
    payout: 92,
    rsiValue: 28.4,
    id: '1',
  });

  const lastCandleBucketRef = useRef<number>(getCurrentCandleId(timeframe));
  const loadingEndAtRef = useRef<number | null>(null);
  const pendingScanPairRef = useRef<string | undefined>(undefined);
  const selectedPairRef = useRef(selectedPair);
  selectedPairRef.current = selectedPair;

  const finishScan = (overridePair?: string) => {
    const pairToUse = overridePair || selectedPairRef.current;
    const decisions: ('CALL' | 'PUT')[] = ['CALL', 'PUT'];
    const decision = decisions[Math.floor(Math.random() * decisions.length)];
    const conf = +(97.4 + Math.random() * 2.3).toFixed(1);
    const rsi =
      decision === 'CALL'
        ? +(23 + Math.random() * 8).toFixed(1)
        : +(71 + Math.random() * 8).toFixed(1);

    const foundObj = ALL_ASSET_PAIRS.find((p) => p.pair === pairToUse);
    const payoutVal = foundObj ? foundObj.payout : 92;

    setCurrentSignal({
      decision,
      confidence: conf,
      payout: payoutVal,
      rsiValue: rsi,
      id: String(Date.now()),
    });

    setIsScanning(false);
  };

  const triggerScanningSequence = (overridePair?: string, overrideTf?: ExpiryTime) => {
    const targetTf = overrideTf || timeframe;
    lastCandleBucketRef.current = getCurrentCandleId(targetTf);
    setCandleRemaining(getRealtimeCandleSeconds(targetTf));

    const dur = pickLoadingDurationSeconds(targetTf);
    pendingScanPairRef.current = overridePair;
    loadingEndAtRef.current = Date.now() + dur * 1000;
    setLoadingTotalSeconds(dur);
    setLoadingSecondsLeft(dur);
    setIsScanning(true);
  };

  // Unified real-time 250ms loop for BOTH Candle Time & Calibrated LOADING Countdown
  useEffect(() => {
    lastCandleBucketRef.current = getCurrentCandleId(timeframe);
    setCandleRemaining(getRealtimeCandleSeconds(timeframe));

    const timer = setInterval(() => {
      const remaining = getRealtimeCandleSeconds(timeframe);
      setCandleRemaining((prev) => (prev !== remaining ? remaining : prev));

      if (loadingEndAtRef.current !== null) {
        const remLoad = Math.max(0, Math.ceil((loadingEndAtRef.current - Date.now()) / 1000));
        setLoadingSecondsLeft((prev) => (prev !== remLoad ? remLoad : prev));
        if (remLoad <= 0) {
          loadingEndAtRef.current = null;
          const pairOverride = pendingScanPairRef.current;
          pendingScanPairRef.current = undefined;
          finishScan(pairOverride);
        }
      }

      const currentBucket = getCurrentCandleId(timeframe);
      if (currentBucket !== lastCandleBucketRef.current) {
        lastCandleBucketRef.current = currentBucket;
        if (nextCandleCheck && loadingEndAtRef.current === null) {
          triggerScanningSequence();
        }
      }
    }, 250);
    return () => clearInterval(timer);
  }, [timeframe, nextCandleCheck]);

  const filteredPairs = ALL_ASSET_PAIRS.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      q === '' ||
      item.pair.toLowerCase().includes(q) ||
      formatSafeMarketLabel(item.pair).toLowerCase().includes(q) ||
      item.base.toLowerCase().includes(q);
    const matchesCat = selectedCategory === 'ALL' || item.category === selectedCategory;
    return matchesSearch && matchesCat;
  });

  const currentPairObj = ALL_ASSET_PAIRS.find((p) => p.pair === selectedPair) || {
    pair: selectedPair,
    payout: 92,
    category: 'OTC FOREX' as const,
    isOtc: true,
    base: 'EUR',
  };

  const isCall = currentSignal.decision === 'CALL';
  const progressRatio = Math.max(
    0,
    Math.min(1, candleRemaining / (totalBarSeconds || 60))
  );
  const loadingProgressRatio =
    loadingTotalSeconds > 0
      ? Math.max(0, Math.min(1, loadingSecondsLeft / loadingTotalSeconds))
      : 0;
  const strokeDashoffsetVal = SPHERE_CIRCUMFERENCE * (1 - progressRatio);

  return (
    <div className="w-full max-w-md mx-auto flex flex-col items-center space-y-4 select-none">
      {/* ===================================================================== */}
      {/* MODEL 02: GPT-4O "NEURAL SPHERE" (HARMONIZED GEMINI-SIBLING ORBITAL)   */}
      {/* ===================================================================== */}

      {/* 1. TOP AERODYNAMIC STADIUM MARKET CAPSULE (rounded-full, harmonized with Gemini) */}
      <button
        type="button"
        onClick={() => setIsPairPickerOpen(true)}
        className="w-full min-h-[62px] pl-2.5 pr-3.5 py-2 rounded-full bg-slate-900/95 hover:bg-slate-900 border border-slate-800 hover:border-teal-400/50 shadow-xl transition-all cursor-pointer flex items-center justify-between gap-2 group"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-full bg-gradient-to-br from-teal-500/20 to-indigo-600/20 border border-teal-400/40 flex items-center justify-center font-mono font-black text-teal-300 text-xs shrink-0">
            {currentPairObj.base.substring(0, 3)}
          </div>
          <div className="text-left min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm sm:text-base font-black text-white group-hover:text-teal-300 transition truncate">
                {formatSafeMarketLabel(currentPairObj.pair)}
              </span>
              <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-teal-400 shrink-0">
                {currentPairObj.isOtc ? '24H' : 'SPOT'}
              </span>
            </div>
            <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
              <span>{formatSafeCategoryLabel(currentPairObj.category)}</span>
              <span>·</span>
              <span className="text-slate-200 font-semibold">RSI {currentSignal.rsiValue}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="text-right">
            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400 block">
              INDEX
            </span>
            <span className="text-xs font-mono font-black text-teal-300 tabular-nums">
              {currentPairObj.payout} IDX
            </span>
          </div>
          <div className="w-9 h-9 rounded-full bg-slate-950 border border-slate-800 flex items-center justify-center text-slate-300 group-hover:border-teal-400 group-hover:text-teal-300 transition">
            <ChevronDown className="w-4 h-4" />
          </div>
        </div>
      </button>

      {/* 2. SCULPTED 360° CIRCULAR GPT-4O NEURAL SPHERE INSTRUMENT */}
      <div
        className={`relative w-[284px] h-[284px] sm:w-[308px] sm:h-[308px] flex items-center justify-center rounded-full transition-colors duration-500 ${
          isScanning
            ? 'neural-sphere-halo-scan'
            : isCall
            ? 'neural-sphere-halo-up'
            : 'neural-sphere-halo-down'
        }`}
      >
        {/* Circular Watch-Grade Neural Chassis */}
        <div
          className={`relative w-[264px] h-[264px] sm:w-[286px] sm:h-[286px] rounded-full bg-slate-950/95 border-2 shadow-2xl flex items-center justify-center overflow-hidden transition-colors duration-300 ${
            isScanning
              ? 'border-slate-800'
              : isCall
              ? 'border-teal-400/60'
              : 'border-amber-400/60'
          }`}
        >
          {/* Precision 360° Dual-Ring SVG Sphere & Arc Progress */}
          <svg
            viewBox="0 0 280 280"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            <defs>
              <linearGradient id="gpt_sphere_up" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#2dd4bf" />
                <stop offset="55%" stopColor="#38bdf8" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
              <linearGradient id="gpt_sphere_down" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#fbbf24" />
                <stop offset="60%" stopColor="#c084fc" />
                <stop offset="100%" stopColor="#818cf8" />
              </linearGradient>
            </defs>

            {/* 48 Harmonic Radial Ticks */}
            {SPHERE_TICKS.map((tick) => {
              const angle = (tick * 7.5 * Math.PI) / 180;
              const isMajor = tick % 4 === 0;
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
              r={SPHERE_RADIUS}
              fill="none"
              stroke="rgba(30, 41, 59, 0.8)"
              strokeWidth="5"
            />

            {/* Inner Neural Harmonic Ring */}
            <circle
              cx="140"
              cy="140"
              r="102"
              fill="none"
              stroke="#1e293b"
              strokeWidth="1.2"
              strokeDasharray="4 6"
            />

            {/* Active Countdown Arc OR Dual Counter-Rotating Neural Motion Sweeps */}
            {!isScanning ? (
              <circle
                cx="140"
                cy="140"
                r={SPHERE_RADIUS}
                fill="none"
                stroke={isCall ? 'url(#gpt_sphere_up)' : 'url(#gpt_sphere_down)'}
                strokeWidth="5.5"
                strokeLinecap="round"
                strokeDasharray={SPHERE_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffsetVal}
                transform="rotate(-90 140 140)"
              />
            ) : (
              <>
                <g className="origin-center animate-radar">
                  <circle
                    cx="140"
                    cy="140"
                    r={SPHERE_RADIUS}
                    fill="none"
                    stroke="url(#gpt_sphere_up)"
                    strokeWidth="4.8"
                    strokeLinecap="round"
                    strokeDasharray="160 610"
                  />
                </g>
                <g className="origin-center animate-radar-reverse">
                  <circle
                    cx="140"
                    cy="140"
                    r="102"
                    fill="none"
                    stroke="url(#gpt_sphere_down)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeDasharray="95 555"
                  />
                </g>
              </>
            )}

            {/* Cardinal Polarity Markers */}
            <text x="140" y="34" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="monospace" fontWeight="bold">
              UP
            </text>
            <text x="140" y="253" textAnchor="middle" fill="#64748b" fontSize="8" fontFamily="monospace" fontWeight="bold">
              DN
            </text>
          </svg>

          {/* Center Sphere Telemetry Content */}
          <AnimatePresence mode="wait">
            {!isScanning ? (
              <motion.div
                key={`${currentSignal.id}-${currentSignal.decision}-${timeframe}`}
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
                      ? 'bg-teal-500/15 border-teal-400/50 text-teal-300'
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

                {/* Unboxed Mono Descriptor */}
                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400">
                  GPT-4O VECTOR · {timeframe}
                </span>

                {/* Primary Hero Directional Readout: Clean UP / DOWN */}
                <motion.h2
                  initial={{ opacity: 0, y: isCall ? 6 : -6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`text-3xl sm:text-4xl font-black tracking-wider leading-none ${
                    isCall ? 'text-teal-300' : 'text-amber-300'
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
                      {currentSignal.confidence}%
                    </span>
                  </div>
                  <div className="w-px h-6 bg-slate-800" />
                  <div className="text-center">
                    <span className="text-[9px] font-mono uppercase text-slate-500 block">
                      CANDLE TIME
                    </span>
                    <span
                      className={`text-sm font-mono font-black ${
                        isCall ? 'text-teal-300' : 'text-amber-300'
                      }`}
                    >
                      {formatCandleTimer(candleRemaining)}
                    </span>
                  </div>
                </div>
              </motion.div>
            ) : (
              /* Neural Sphere LOADING State with Multi-Layer Motion */
              <motion.div
                key="gpt-sphere-loading"
                initial={{ opacity: 0, scale: 0.92 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.92 }}
                transition={{ duration: 0.25 }}
                className="relative z-10 flex flex-col items-center justify-center text-center px-6 space-y-2.5"
              >
                {/* Multi-Ring Neural Motion Core */}
                <div className="relative w-16 h-16 flex items-center justify-center">
                  <motion.div
                    animate={{ scale: [0.85, 1.38, 0.85], opacity: [0.5, 0.08, 0.5] }}
                    transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                    className="absolute inset-0 rounded-full bg-teal-400/25"
                  />
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ duration: 2.8, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-0.5 rounded-full border-2 border-dashed border-teal-400/55"
                  />
                  <motion.div
                    animate={{ rotate: -360 }}
                    transition={{ duration: 1.9, repeat: Infinity, ease: 'linear' }}
                    className="absolute inset-2 rounded-full border-2 border-transparent border-t-indigo-400 border-b-teal-300"
                  />
                  <motion.div
                    animate={{ scale: [0.92, 1.08, 0.92] }}
                    transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                    className="relative w-9 h-9 rounded-full bg-teal-500/15 border border-teal-400/40 flex items-center justify-center text-teal-300"
                  >
                    <Sparkles className="w-4 h-4" />
                  </motion.div>
                </div>

                <span className="text-[10px] font-mono font-bold uppercase tracking-widest text-teal-400">
                  GPT-4O TELEMETRY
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
                        className="w-1.5 h-1.5 rounded-full bg-teal-400 block"
                      />
                    ))}
                  </div>
                </div>

                {/* Calibrated Timeframe LOADING Progress + Fluid Shimmer */}
                <div className="w-36 h-1.5 rounded-full bg-slate-800/90 overflow-hidden relative">
                  <div
                    className="h-full bg-gradient-to-r from-teal-400 to-cyan-400 rounded-full transition-all duration-300 ease-linear"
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
                    Window {loadingRange.label} · Candle {formatCandleTimer(candleRemaining)}
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* 3. BOTTOM SCULPTED FLOATING CONTROL DOCK (rounded-[32px], harmonized with Gemini) */}
      <div className="w-full bg-slate-900/95 border border-slate-800 rounded-[32px] p-3.5 shadow-xl space-y-3">
        {/* Synchronized Loading Window & Candle Time Telemetry Strip */}
        <div className="px-1.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
            <span className="text-slate-400">
              Loading (<strong className="text-teal-300">{timeframe}</strong>) ·{' '}
              <strong className="text-teal-200 font-bold">
                {isScanning ? formatCandleTimer(loadingSecondsLeft) : loadingRange.label}
              </strong>
            </span>
            <span className="text-slate-300">
              Candle Time ·{' '}
              <strong className="text-white font-black">{formatCandleTimer(candleRemaining)}</strong>
            </span>
          </div>
          <div className="w-full h-1.5 rounded-full bg-slate-950 border border-slate-800/90 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ease-linear ${
                isScanning
                  ? 'bg-gradient-to-r from-teal-400 to-cyan-500'
                  : isCall
                  ? 'bg-gradient-to-r from-teal-400 to-sky-400'
                  : 'bg-gradient-to-r from-amber-400 to-purple-400'
              }`}
              style={{
                width: `${Math.round((isScanning ? loadingProgressRatio : progressRatio) * 100)}%`,
              }}
            />
          </div>
        </div>

        {/* Cycle Selector + Auto Sync & Tune Controls */}
        <div className="flex items-center justify-between gap-2">
          {/* Segmented Cycle Buttons */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-full border border-slate-800">
            {(['30s', '1m', '5m'] as const).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => {
                  updateTimeframe(tf);
                  triggerScanningSequence(undefined, tf);
                }}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-mono font-black transition cursor-pointer whitespace-nowrap ${
                  timeframe === tf
                    ? 'bg-gradient-to-r from-teal-400 to-cyan-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Bar-Open Auto Sync + Tune Toggle Pills */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const nextState = !isAutoExecution;
                setIsAutoExecution(nextState);
                setNextCandleCheck(nextState);
              }}
              className={`min-h-[44px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap ${
                isAutoExecution
                  ? 'bg-teal-500/15 border-teal-400/50 text-teal-300'
                  : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>Auto</span>
            </button>

            <button
              type="button"
              onClick={() => setIsTuneOpen((prev) => !prev)}
              aria-label="Toggle Calibration Parameters"
              title="Calibration Parameters"
              className={`min-h-[44px] min-w-[44px] rounded-full border flex items-center justify-center transition cursor-pointer ${
                isTuneOpen
                  ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-300'
                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:text-white'
              }`}
            >
              <Sliders className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible Studio Calibration Row */}
        <AnimatePresence>
          {isTuneOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden"
            >
              <div className="grid grid-cols-2 gap-2 pt-1 pb-0.5 font-mono tabular-nums">
                <div className="bg-slate-950 px-3.5 py-2 rounded-full flex items-center justify-between border border-slate-800 min-h-[42px]">
                  <span className="text-[11px] text-slate-400">Weight</span>
                  <input
                    type="number"
                    value={unitWeight}
                    onChange={(e) => setUnitWeight(e.target.value)}
                    className="w-12 bg-transparent text-right outline-none text-teal-300 font-bold text-xs"
                  />
                </div>

                <div className="bg-slate-950 px-3.5 py-2 rounded-full flex items-center justify-between border border-slate-800 min-h-[42px]">
                  <span className="text-[11px] text-slate-400">Scale</span>
                  <select
                    value={stepScale}
                    onChange={(e) => setStepScale(e.target.value)}
                    className="bg-transparent text-xs font-bold text-amber-300 outline-none cursor-pointer"
                  >
                    <option value="Off" className="bg-slate-900 text-white">
                      Off
                    </option>
                    <option value="2.0x" className="bg-slate-900 text-white">
                      2.0x
                    </option>
                    <option value="2.2x" className="bg-slate-900 text-white">
                      2.2x
                    </option>
                    <option value="2.5x" className="bg-slate-900 text-white">
                      2.5x
                    </option>
                  </select>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Full-Width Rounded-Full Primary Sync Trigger */}
        <button
          type="button"
          onClick={() => triggerScanningSequence()}
          disabled={isScanning}
          className="w-full min-h-[48px] px-5 rounded-full bg-gradient-to-r from-teal-400 via-cyan-400 to-indigo-500 hover:from-teal-300 hover:to-indigo-400 text-slate-950 text-xs sm:text-sm font-black tracking-wide flex items-center justify-center gap-2 shadow-lg transition cursor-pointer active:scale-98 disabled:opacity-60 whitespace-nowrap tabular-nums"
        >
          <RefreshCw className={`w-4 h-4 ${isScanning ? 'animate-spin' : ''}`} />
          <span>
            {isScanning
              ? `LOADING (${timeframe}) · ${formatCandleTimer(loadingSecondsLeft)}`
              : 'Sync Next GPT-4o Vector'}
          </span>
        </button>
      </div>

      {/* MARKET STREAM SELECTOR MODAL */}
      <AnimatePresence>
        {isPairPickerOpen && (
          <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex items-center justify-center p-3">
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              className="bg-slate-900 border border-slate-800 rounded-[32px] w-full max-w-md max-h-[85vh] flex flex-col overflow-hidden shadow-2xl p-4 space-y-3"
            >
              <div className="pb-2 border-b border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-full bg-teal-500/15 border border-teal-500/30 flex items-center justify-center text-teal-400">
                    <Globe className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white">Select Market Stream</h3>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {ALL_ASSET_PAIRS.length} Global &amp; 24H Streams
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsPairPickerOpen(false)}
                  className="min-h-[40px] min-w-[40px] rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer flex items-center justify-center"
                >
                  ✕
                </button>
              </div>

              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Search EUR, GBP, BTC, GOLD..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-full pl-10 pr-4 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-teal-400 transition"
                    autoFocus
                  />
                </div>

                <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
                  {(['ALL', 'OTC FOREX', 'REAL FOREX', 'CRYPTO', 'COMMODITIES', 'STOCKS'] as const).map(
                    (cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`min-h-[34px] px-3 rounded-full text-[10px] font-mono font-bold whitespace-nowrap transition cursor-pointer ${
                          selectedCategory === cat
                            ? 'bg-teal-400 text-slate-950 font-black shadow-sm'
                            : 'bg-slate-950 text-slate-400 hover:text-white border border-slate-800'
                        }`}
                      >
                        {formatSafeCategoryLabel(cat)}
                      </button>
                    )
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[48vh]">
                {filteredPairs.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 font-mono text-xs">
                    No stream matching &ldquo;{searchQuery}&rdquo;
                  </div>
                ) : (
                  filteredPairs.map((item) => {
                    const isSelected = item.pair === selectedPair;
                    return (
                      <button
                        key={item.pair}
                        type="button"
                        onClick={() => {
                          setSelectedPair(item.pair);
                          setIsPairPickerOpen(false);
                          triggerScanningSequence(item.pair);
                        }}
                        className={`w-full min-h-[52px] px-3 py-2 rounded-2xl flex items-center justify-between border transition cursor-pointer ${
                          isSelected
                            ? 'bg-teal-500/15 border-teal-400 shadow-sm'
                            : 'bg-slate-950/70 hover:bg-slate-800/80 border-slate-800/80'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`w-9 h-9 rounded-full border flex items-center justify-center font-mono font-black text-[10px] ${
                              isSelected
                                ? 'bg-teal-400 text-slate-950 border-teal-300'
                                : 'bg-slate-900 text-slate-300 border-slate-700'
                            }`}
                          >
                            {item.base.substring(0, 3)}
                          </div>

                          <div className="text-left">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-black text-white">
                                {formatSafeMarketLabel(item.pair)}
                              </span>
                              <span className="text-[9px] font-mono font-bold uppercase text-teal-400">
                                {item.isOtc ? '24H' : 'SPOT'}
                              </span>
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {formatSafeCategoryLabel(item.category)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 text-right tabular-nums">
                          <span className="text-xs font-black font-mono text-teal-300">
                            {item.payout} IDX
                          </span>
                          {isSelected && <Check className="w-4 h-4 text-teal-400" />}
                        </div>
                      </button>
                    );
                  })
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
    </div>
  );
};
