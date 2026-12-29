import React, { useState, useRef, useEffect } from 'react';
import { BotStatus, ExecutionMode, Signal, Candle, ExpiryTime, UserAccount, ADMIN_EMAIL, isAdminEmail } from '../types';
import { authService } from '../services/authService';
import { LiveChart } from './LiveChart';
import { ConfidenceCircleGauge } from './ConfidenceCircleGauge';
import { RsiGauge } from './RsiGauge';
import { IQBotLogo } from './IQBotLogo';
import { GeminiVerificationModal } from './GeminiVerificationModal';
import { getRealtimeCandleSeconds, formatCandleTimer, getTimeframeSeconds, getLoadingRangeSeconds, pickLoadingDurationSeconds } from '../utils/candleTimer';
import { showSafeToast } from '../utils/safeAlert';
import {
  GripHorizontal,
  Play,
  Square,
  Pause,
  Zap,
  RotateCcw,
  Sparkles,
  Maximize2,
  Minimize2,
  X,
  Volume2,
  Settings as SettingsIcon,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  Lock,
  Clock,
  User,
  CreditCard,
  LogOut,
  Key,
  ShieldAlert,
  ExternalLink,
} from 'lucide-react';
import { playSoundAlert } from '../utils/audioAlert';

interface PocketOptionWebSimulatorProps {
  botStatus: BotStatus;
  setBotStatus: (s: BotStatus) => void;
  mode: ExecutionMode;
  setMode: (m: ExecutionMode) => void;
  balance: number;
  profitToday: number;
  winRate: number;
  totalWins?: number;
  totalLosses?: number;
  totalTrades?: number;
  activePair: string;
  setActivePair: (pair: string) => void;
  activeSignal: Signal | null;
  candles: Candle[];
  currentPrice: number;
  timeframe: ExpiryTime;
  setTimeframe: (tf: ExpiryTime) => void;
  onManualTrade: (type: 'CALL' | 'PUT') => void;
  onDownloadZip?: () => void;
  onScanSignal?: () => void;
  currentUser?: UserAccount | null;
  onOpenLogin?: () => void;
  onOpenPayment?: () => void;
  onLogout?: () => void;
  onOpenDashboard?: () => void;
  showScanningZone?: boolean;
  maxTradesLimit?: number;
  sessionTradesCount?: number;
  onChangeMaxTradesLimit?: (limit: number) => void;
  onResetSessionTrades?: () => void;
}

export const PocketOptionWebSimulator: React.FC<PocketOptionWebSimulatorProps> = ({
  botStatus,
  setBotStatus,
  mode,
  setMode,
  balance,
  profitToday,
  winRate,
  totalWins = 58,
  totalLosses = 22,
  totalTrades = 80,
  activePair,
  setActivePair,
  activeSignal,
  candles,
  currentPrice,
  timeframe,
  setTimeframe,
  onManualTrade,
  onDownloadZip,
  onScanSignal,
  currentUser,
  onOpenLogin,
  onOpenPayment,
  onLogout,
  onOpenDashboard,
  showScanningZone = false,
  maxTradesLimit,
  sessionTradesCount,
  onChangeMaxTradesLimit,
  onResetSessionTrades,
}) => {
  const activeUser = authService.getCurrentUser() || currentUser;
  const isAdmin = isAdminEmail(activeUser?.email);
  const [candleSec, setCandleSec] = useState<number>(() => getRealtimeCandleSeconds(timeframe));
  const [loadingSecondsLeft, setLoadingSecondsLeft] = useState<number>(0);
  const [loadingTotalSec, setLoadingTotalSec] = useState<number>(() => getLoadingRangeSeconds(timeframe).maxSec);
  const loadingEndAtRef = useRef<number | null>(null);
  const [isVerifyModalOpen, setIsVerifyModalOpen] = useState<boolean>(false);

  // One-Time First-Install Overlay License Activation Gate
  const [isOverlayLicensed, setIsOverlayLicensed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('po_overlay_license_activated_v1') === 'true';
    } catch {
      return false;
    }
  });
  const [licenseInput, setLicenseInput] = useState<string>('');
  const [licenseError, setLicenseError] = useState<string>('');
  const [isVerifyingLicense, setIsVerifyingLicense] = useState<boolean>(false);

  // Local fallback state for max trades if caller doesn't pass props
  const [localMaxTrades, setLocalMaxTrades] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('po_overlay_max_trades_v1') || '', 10);
      return !isNaN(saved) && saved >= 0 ? saved : 10;
    } catch {
      return 10;
    }
  });
  const [localSessionTrades, setLocalSessionTrades] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem('po_overlay_session_trades_v1') || '', 10);
      return !isNaN(saved) && saved >= 0 ? saved : 0;
    } catch {
      return 0;
    }
  });

  const effectiveMaxTrades = typeof maxTradesLimit === 'number' ? maxTradesLimit : localMaxTrades;
  const effectiveSessionTrades = typeof sessionTradesCount === 'number' ? sessionTradesCount : localSessionTrades;
  const isMaxTradesReached = effectiveMaxTrades > 0 && effectiveSessionTrades >= effectiveMaxTrades;
  const [copiedHudLicense, setCopiedHudLicense] = useState(false);

  const handleSetMaxTrades = (nextMax: number) => {
    const safe = Number.isFinite(nextMax) ? Math.max(0, Math.round(nextMax)) : 0;
    if (onChangeMaxTradesLimit) {
      onChangeMaxTradesLimit(safe);
    } else {
      setLocalMaxTrades(safe);
      try {
        localStorage.setItem('po_overlay_max_trades_v1', String(safe));
      } catch {}
      if (safe > 0 && effectiveSessionTrades >= safe && botStatus === 'RUNNING') {
        setBotStatus('STOPPED');
      }
    }
  };

  const handleResetMaxTrades = () => {
    if (onResetSessionTrades) {
      onResetSessionTrades();
    } else {
      setLocalSessionTrades(0);
      try {
        localStorage.setItem('po_overlay_session_trades_v1', '0');
      } catch {}
    }
  };

  const handleGuardedManualTrade = (type: 'CALL' | 'PUT') => {
    if (!isOverlayLicensed) return;
    if (isMaxTradesReached) {
      if (botStatus === 'RUNNING') setBotStatus('STOPPED');
      showSafeToast(`🛑 Max Trades limit (${effectiveSessionTrades}/${effectiveMaxTrades}) reached! Click ↺ to reset.`, 'error');
      return;
    }
    if (!onResetSessionTrades) {
      const next = localSessionTrades + 1;
      setLocalSessionTrades(next);
      try {
        localStorage.setItem('po_overlay_session_trades_v1', String(next));
      } catch {}
      if (effectiveMaxTrades > 0 && next >= effectiveMaxTrades && botStatus === 'RUNNING') {
        setBotStatus('STOPPED');
      }
    }
    onManualTrade(type);
  };

  const handleToggleBotWithLimit = () => {
    if (!isOverlayLicensed) return;
    if (botStatus === 'RUNNING') {
      setBotStatus('STOPPED');
      try { playSoundAlert('stop'); } catch {}
    } else {
      if (activeUser && activeUser.status === 'REJECTED') {
        showSafeToast('🔒 ACCESS DENIED: Account has been rejected by Admin.', 'error');
        return;
      }
      if (isMaxTradesReached) {
        showSafeToast(`🛑 Max Trades (${effectiveSessionTrades}/${effectiveMaxTrades}) reached. Reset counter (↺) or increase limit first.`, 'error');
        return;
      }
      setBotStatus('RUNNING');
      try { playSoundAlert('start'); } catch {}
    }
  };

  const handleActivateOverlayLicense = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = licenseInput
      .replace(/[\u200B-\u200D\uFEFF\u00A0]/g, '')
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (clean.replace(/[^A-Z0-9]/g, '').length < 6) {
      setLicenseError('Enter a valid License Number (e.g. PO-VIP1-2026-8899)');
      return;
    }
    setIsVerifyingLicense(true);
    setLicenseError('');
    try {
      const res = await authService.verifyLicenseKey(clean);
      if (res.valid) {
        const finalKey = res.license?.licenseKey || clean;
        try {
          localStorage.setItem('po_overlay_license_activated_v1', 'true');
          localStorage.setItem('po_overlay_license_key_v1', finalKey);
        } catch {}
        setIsOverlayLicensed(true);
        setLicenseInput('');
      } else {
        setLicenseError(res.error || 'Invalid or revoked License Number.');
      }
    } catch {
      setLicenseError('Could not verify license key right now.');
    } finally {
      setIsVerifyingLicense(false);
    }
  };

  const totalBarSec = getTimeframeSeconds(timeframe);
  const loadingRange = getLoadingRangeSeconds(timeframe);
  const isOverlayLoading = loadingSecondsLeft > 0;

  const triggerOverlayLoading = (targetTf: ExpiryTime = timeframe) => {
    const dur = pickLoadingDurationSeconds(targetTf);
    loadingEndAtRef.current = Date.now() + dur * 1000;
    setLoadingTotalSec(dur);
    setLoadingSecondsLeft(dur);
    if (onScanSignal) onScanSignal();
  };

  useEffect(() => {
    setCandleSec(getRealtimeCandleSeconds(timeframe));
    const timer = setInterval(() => {
      setCandleSec(getRealtimeCandleSeconds(timeframe));
      if (loadingEndAtRef.current !== null) {
        const remLoad = Math.max(0, Math.ceil((loadingEndAtRef.current - Date.now()) / 1000));
        setLoadingSecondsLeft(remLoad);
        if (remLoad <= 0) {
          loadingEndAtRef.current = null;
        }
      }
    }, 250);
    return () => clearInterval(timer);
  }, [timeframe]);
  // 24H Auto-Reset Trade Stats Logic
  const [lastResetTime, setLastResetTime] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('po_24h_last_reset_time');
      return saved ? parseInt(saved, 10) : Date.now();
    } catch (e) {
      return Date.now();
    }
  });

  const [resetCountdown, setResetCountdown] = useState<string>('24:00:00');
  const [winsOffset, setWinsOffset] = useState<number>(0);
  const [lossesOffset, setLossesOffset] = useState<number>(0);
  const totalWinsRef = useRef(totalWins);
  totalWinsRef.current = totalWins;
  const totalLossesRef = useRef(totalLosses);
  totalLossesRef.current = totalLosses;

  // Auto-reset check every second & countdown calculation
  useEffect(() => {
    const update24hTimer = () => {
      const now = Date.now();
      const ONE_DAY_MS = 24 * 60 * 60 * 1000;
      const timeElapsed = now - lastResetTime;

      // Check if 24 hours elapsed or a new day started
      if (timeElapsed >= ONE_DAY_MS || new Date(now).toDateString() !== new Date(lastResetTime).toDateString()) {
        const freshTime = now;
        setLastResetTime(freshTime);
        try {
          localStorage.setItem('po_24h_last_reset_time', freshTime.toString());
        } catch (e) {}
        setWinsOffset(totalWinsRef.current);
        setLossesOffset(totalLossesRef.current);
      }

      // Calculate remaining time until next 24h reset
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
  }, [lastResetTime]);

  const handleManual24hReset = () => {
    const now = Date.now();
    setLastResetTime(now);
    try {
      localStorage.setItem('po_24h_last_reset_time', now.toString());
    } catch (e) {}
    setWinsOffset(totalWins);
    setLossesOffset(totalLosses);
  };

  const effectiveWins = Math.max(0, totalWins - winsOffset);
  const effectiveLosses = Math.max(0, totalLosses - lossesOffset);
  const effectiveTotal = effectiveWins + effectiveLosses;
  const effectiveWinRate = effectiveTotal > 0 ? Math.round((effectiveWins / effectiveTotal) * 100) : winRate || 88;

  // Draggable overlay coordinates state (relative translate offset so it moves freely to any side on PC & Mobile)
  const [position, setPosition] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    posX: number;
    posY: number;
    minDx: number;
    maxDx: number;
    minDy: number;
    maxDy: number;
  }>({
    startX: 0,
    startY: 0,
    posX: 0,
    posY: 0,
    minDx: -400,
    maxDx: 400,
    minDy: -300,
    maxDy: 300,
  });

  const [isMinimized, setIsMinimized] = useState(false);
  const [isCompactOverlay, setIsCompactOverlay] = useState<boolean>(true);
  const [overlayDeviceMode, setOverlayDeviceMode] = useState<'pc' | 'mobile'>('pc');
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  // 📐 Pocket Option Chart L-Shape Candlestick Scanner State
  const [showChartLShapeScanner, setShowChartLShapeScanner] = useState<boolean>(true);
  const [lShapeCandleCount, setLShapeCandleCount] = useState<number>(2);

  // Available Pocket Option assets for live testing auto-sync
  const poAssets = [
    { name: 'EUR/USD OTC', payout: '92%' },
    { name: 'GBP/USD OTC', payout: '89%' },
    { name: 'USD/JPY OTC', payout: '88%' },
    { name: 'AUD/CAD OTC', payout: '91%' },
    { name: 'BTC/USD', payout: '85%' },
    { name: 'EUR/GBP', payout: '87%' },
  ];

  // Unified Mouse & Touch drag start so overlay can move to any side on Mobile and PC
  const beginDrag = (clientX: number, clientY: number, target: EventTarget | null) => {
    const el = target as HTMLElement | null;
    if (
      el &&
      (el.tagName === 'BUTTON' ||
        el.tagName === 'INPUT' ||
        el.tagName === 'TEXTAREA' ||
        el.tagName === 'SELECT' ||
        el.tagName === 'LABEL' ||
        el.closest('button, input, textarea, select, label'))
    ) {
      return false;
    }
    let minDx = -500;
    let maxDx = 500;
    let minDy = -350;
    let maxDy = 350;
    if (stageRef.current && overlayRef.current) {
      const sRect = stageRef.current.getBoundingClientRect();
      const oRect = overlayRef.current.getBoundingClientRect();
      minDx = sRect.left - oRect.left + 6;
      maxDx = sRect.right - oRect.right - 6;
      minDy = sRect.top - oRect.top + 6;
      maxDy = sRect.bottom - oRect.bottom - 6;
    }
    setIsDragging(true);
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      posX: position.x,
      posY: position.y,
      minDx,
      maxDx,
      minDy,
      maxDy,
    };
    return true;
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    beginDrag(e.clientX, e.clientY, e.target);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!e.touches || e.touches.length === 0) return;
    beginDrag(e.touches[0].clientX, e.touches[0].clientY, e.target);
  };

  useEffect(() => {
    const applyDragMove = (clientX: number, clientY: number) => {
      const dx = Math.min(dragRef.current.maxDx, Math.max(dragRef.current.minDx, clientX - dragRef.current.startX));
      const dy = Math.min(dragRef.current.maxDy, Math.max(dragRef.current.minDy, clientY - dragRef.current.startY));
      setPosition({
        x: dragRef.current.posX + dx,
        y: dragRef.current.posY + dy,
      });
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging) return;
      applyDragMove(e.clientX, e.clientY);
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (!isDragging || !e.touches || e.touches.length === 0) return;
      if (e.cancelable) e.preventDefault();
      applyDragMove(e.touches[0].clientX, e.touches[0].clientY);
    };

    const handleDragEnd = () => {
      if (isDragging) setIsDragging(false);
    };

    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleDragEnd);
      window.addEventListener('touchmove', handleTouchMove, { passive: false });
      window.addEventListener('touchend', handleDragEnd);
      window.addEventListener('touchcancel', handleDragEnd);
    }

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleDragEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleDragEnd);
      window.removeEventListener('touchcancel', handleDragEnd);
    };
  }, [isDragging]);

  const confidence = activeSignal ? activeSignal.confidence : 0;
  const decision = activeSignal ? activeSignal.decision : 'NO_SIGNAL';

  const dynamicRsi = React.useMemo(() => {
    if (activeSignal && typeof activeSignal.rsi7 === 'number') {
      return activeSignal.rsi7;
    }
    const period = timeframe === '5m' ? 14 : 7;
    if (candles && candles.length >= period + 2) {
      const closes = candles.map((c) => c.close);
      let avgGain = 0;
      let avgLoss = 0;
      for (let i = 1; i <= period; i++) {
        const diff = closes[i] - closes[i - 1];
        if (diff >= 0) avgGain += diff;
        else avgLoss += Math.abs(diff);
      }
      avgGain /= period;
      avgLoss /= period;
      for (let i = period + 1; i < closes.length; i++) {
        const diff = closes[i] - closes[i - 1];
        avgGain = (avgGain * (period - 1) + (diff >= 0 ? diff : 0)) / period;
        avgLoss = (avgLoss * (period - 1) + (diff < 0 ? Math.abs(diff) : 0)) / period;
      }
      if (avgLoss === 0 && avgGain === 0) return 50.0;
      if (avgLoss === 0) return 99.0;
      const rs = avgGain / avgLoss;
      return +Math.min(99, Math.max(1, 100 - 100 / (1 + rs))).toFixed(1);
    }
    return 50.0;
  }, [activeSignal, candles, timeframe]);

  return (
    <div
      ref={containerRef}
      className="relative w-full max-w-full bg-[#0b101d] border-2 border-slate-800 rounded-2xl overflow-hidden shadow-2xl min-h-[720px] select-none flex flex-col font-sans text-slate-100"
    >
      {/* 1. Pocket Option Top Platform Bar */}
      <div className="bg-[#0f172a] border-b border-slate-800 px-2.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 shrink-0 max-w-full">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 max-w-full flex-1">
          {/* Logo */}
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-600 font-black text-white text-xs flex items-center justify-center shadow-md shadow-blue-500/30">
              PO
            </div>
            <span className="font-black text-sm tracking-wide text-slate-100 hidden sm:inline">
              PocketOption <span className="text-blue-400 font-mono text-xs font-normal">Web Platform</span>
            </span>
          </div>

          {/* Asset Selector Tabs (Clicking any tab auto-syncs the active pair for the bot!) */}
          <div className="flex items-center gap-1 bg-[#020617] p-1 rounded-xl border border-slate-800 overflow-x-auto max-w-full">
            {poAssets.map((asset) => {
              const isActive = activePair === asset.name;
              return (
                <button
                  key={asset.name}
                  onClick={() => setActivePair(asset.name)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition flex items-center gap-1.5 shrink-0 ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 border border-blue-400/40'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
                  }`}
                  title="Click to switch active chart pair (Bot Auto-Syncs)"
                >
                  <span>{asset.name}</span>
                  <span className={isActive ? 'text-emerald-300 font-black' : 'text-emerald-400 font-semibold'}>
                    {asset.payout}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right platform stats */}
        <div className="flex items-center gap-2 text-xs font-mono flex-wrap">
          <div className="flex items-center gap-1.5 bg-slate-900 px-3 py-1 rounded-xl border border-emerald-500/30">
            <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300">
              BALANCE
            </span>
            <span className="font-black text-white">
              ${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </span>
          </div>
          <div className="flex items-center gap-1.5 bg-slate-900 px-3 py-1 rounded-xl border border-slate-800">
            <span className="text-slate-400 text-[10px]">PROFIT TODAY:</span>
            <span className={`font-black ${profitToday >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {profitToday >= 0 ? '+' : ''}${profitToday.toFixed(2)}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded font-bold border bg-emerald-500/20 text-emerald-400 border-emerald-500/40 flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>ACTIVE</span>
            </span>
          </div>
        </div>
      </div>

      {/* 2. PO AI Overlay Live Widget Stage */}
      <div
        ref={stageRef}
        className="flex-1 relative min-h-[540px] min-[1050px]:min-h-[580px] px-2.5 py-4 min-[1050px]:px-6 bg-[#070b14] flex flex-col items-center min-[1050px]:items-end justify-center overflow-hidden"
      >
        {/* Real-time Chart background with dynamic latest-candle L-Shape scanner */}
        <div
          className={`absolute inset-0 z-0 transition-all duration-700 ${
            showScanningZone || showChartLShapeScanner ? 'opacity-95' : 'opacity-45'
          }`}
        >
          <LiveChart
            pair={activePair}
            candles={candles}
            currentPrice={currentPrice}
            timeframe={timeframe}
            setTimeframe={setTimeframe}
            activeSignal={activeSignal}
            showScanningZone={showChartLShapeScanner}
            hideInternalLShape={true}
          />
        </div>

        {/* Subtle grid background pattern overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-20 pointer-events-none z-1" />

        {/* Active Asset & Live Tick Header Bar */}
        <div className="w-full max-w-lg min-[1050px]:max-w-[420px] flex flex-wrap items-center justify-between gap-2 mb-4 bg-[#0d1424]/90 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-slate-800 shadow-lg relative z-10">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono font-bold text-slate-400">PAIR:</span>
            <span className="text-xs font-mono font-black text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-lg border border-emerald-500/30">
              {activePair}
            </span>
            <span className="text-[10px] text-slate-300 flex items-center gap-1 font-mono">
              <RefreshCw className="w-3 h-3 text-emerald-400 animate-spin" />
              Auto-Sync
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-[11px] font-mono text-slate-400">
            <span>
              BAL: <strong className="text-cyan-300 font-black">${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
            </span>
            <span>
              PRICE: <span className="text-emerald-400 font-bold">{currentPrice.toFixed(5)}</span>
            </span>
          </div>
        </div>

        {/* Floating AI Overlay Badge Widget */}
        <div
          ref={overlayRef}
          style={{
            transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
          }}
          className={`w-full z-50 ${
            overlayDeviceMode === 'mobile'
              ? 'max-w-[186px] p-1.5 space-y-1.5 rounded-xl border'
              : isCompactOverlay
              ? 'max-w-[275px] p-2.5 space-y-2 rounded-2xl border-2'
              : 'max-w-[360px] p-4 space-y-3 rounded-2xl border-2'
          } bg-slate-950/95 border-emerald-500 shadow-[0_0_35px_rgba(16,185,129,0.35)] backdrop-blur-xl outline-none relative ${
            isDragging ? 'opacity-90 scale-[1.02] shadow-[0_0_45px_rgba(16,185,129,0.7)] cursor-grabbing' : 'transition-shadow'
          }`}
        >
          {/* DRAG HANDLE & OVERLAY HEADER (Mouse & Touch Draggable to any side) */}
          <div
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            style={{ touchAction: 'none' }}
            className={`flex items-center justify-between border-b border-slate-800/80 cursor-grab active:cursor-grabbing hover:bg-slate-900/60 rounded-lg transition select-none gap-1 ${
              overlayDeviceMode === 'mobile' ? 'pb-1 px-0.5' : 'pb-1.5 p-1'
            }`}
            title="Drag anywhere on screen (PC & Mobile)"
          >
            <div className="flex items-center gap-1 min-w-0">
              <GripHorizontal className={`${overlayDeviceMode === 'mobile' ? 'w-3 h-3' : 'w-3.5 h-3.5'} text-emerald-400 animate-pulse shrink-0`} />
              <span className={`font-mono font-black text-white truncate ${overlayDeviceMode === 'mobile' ? 'text-[9.5px] max-w-[66px]' : 'text-xs max-w-[105px]'}`}>
                {activePair}
              </span>
              {overlayDeviceMode === 'pc' && (
                <span
                  className={`flex items-center gap-1 px-1.5 py-0.2 rounded text-[7.5px] font-mono font-black border shrink-0 ${
                    !isOverlayLicensed
                      ? 'border-amber-500/40 bg-amber-500/20 text-amber-300'
                      : isMaxTradesReached && botStatus !== 'RUNNING'
                      ? 'border-rose-500/40 bg-rose-500/20 text-rose-400'
                      : 'border-emerald-500/40 bg-emerald-500/20 text-emerald-400'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      !isOverlayLicensed
                        ? 'bg-amber-400'
                        : botStatus === 'RUNNING'
                        ? 'bg-emerald-400 animate-ping'
                        : 'bg-rose-500'
                    }`}
                  />
                  {!isOverlayLicensed
                    ? 'LOCKED'
                    : isMaxTradesReached && botStatus !== 'RUNNING'
                    ? 'MAX'
                    : botStatus === 'RUNNING'
                    ? 'LIVE'
                    : 'OFF'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* PC | Mobile Compact Switcher */}
              <div className="inline-flex items-center bg-slate-900 border border-slate-700/80 rounded p-0.5 gap-0.5" title="Switch Overlay PC / Mobile">
                <button
                  type="button"
                  onClick={() => {
                    setOverlayDeviceMode('pc');
                    setPosition({ x: 0, y: 0 });
                  }}
                  className={`px-1 py-0.2 text-[7px] font-mono font-black rounded transition cursor-pointer ${
                    overlayDeviceMode === 'pc'
                      ? 'bg-cyan-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  PC
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOverlayDeviceMode('mobile');
                    setPosition({ x: 0, y: 0 });
                  }}
                  className={`px-1 py-0.2 text-[7px] font-mono font-black rounded transition cursor-pointer ${
                    overlayDeviceMode === 'mobile'
                      ? 'bg-emerald-500 text-slate-950'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  MOB
                </button>
              </div>

              {overlayDeviceMode === 'pc' && (
                <button
                  onClick={() => setShowChartLShapeScanner(!showChartLShapeScanner)}
                  className={`px-1.5 py-0.5 text-[7.5px] font-mono font-black rounded transition flex items-center gap-0.5 cursor-pointer ${
                    showChartLShapeScanner
                      ? 'bg-cyan-500 text-slate-950 shadow-sm font-black'
                      : 'bg-slate-900 text-slate-400 hover:text-cyan-300 border border-cyan-500/30'
                  }`}
                  title="Toggle L-Shape Scanner on Pocket Option Chart"
                >
                  📐 {showChartLShapeScanner ? 'L-SHAPE' : 'SCANNER'}
                </button>
              )}
              {onScanSignal && (
                <button
                  onClick={() => triggerOverlayLoading(timeframe)}
                  disabled={isOverlayLoading}
                  className="px-1.5 py-0.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-70 text-white font-black text-[7.5px] rounded transition shadow flex items-center gap-0.5 active:scale-95 cursor-pointer tabular-nums"
                  title="Scan Signal Now"
                >
                  {isOverlayLoading ? `⏳ ${formatCandleTimer(loadingSecondsLeft)}` : overlayDeviceMode === 'mobile' ? '⚡' : '⚡ SCAN'}
                </button>
              )}
              {overlayDeviceMode === 'pc' && (
                <button
                  onClick={() => setIsCompactOverlay(!isCompactOverlay)}
                  className="px-1.5 py-0.5 text-[7.5px] font-mono font-black bg-slate-900 hover:bg-slate-800 text-cyan-300 border border-cyan-500/30 rounded transition cursor-pointer"
                  title={isCompactOverlay ? 'Expand Full View' : 'Minimize to Compact HUD'}
                >
                  {isCompactOverlay ? 'FULL' : 'MINI'}
                </button>
              )}
              <button
                onClick={() => setIsMinimized(!isMinimized)}
                className="p-0.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800 transition cursor-pointer"
                title={isMinimized ? 'Expand Popup' : 'Minimize Popup'}
              >
                {isMinimized ? <Maximize2 className="w-3 h-3" /> : <Minimize2 className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Content (Hidden if Minimized) */}
          {!isMinimized && (
            <>
              {!isOverlayLicensed ? (
                /* 🔑 ONE-TIME FIRST-INSTALL LICENSE ACTIVATION GATE */
                <form
                  onSubmit={handleActivateOverlayLicense}
                  className="bg-slate-900/95 border border-amber-500/50 rounded-xl p-2.5 space-y-2 text-center"
                >
                  <div className="flex items-center justify-center gap-1.5 text-[10px] font-mono font-black text-amber-300">
                    <Key className="w-3.5 h-3.5 text-amber-400" />
                    <span>LICENSE ACTIVATION</span>
                  </div>
                  <p className="text-[8.5px] text-slate-300 leading-snug">
                    First-time install: enter your License Number once to unlock the overlay.
                  </p>
                  <input
                    type="text"
                    value={licenseInput}
                    onChange={(e) => setLicenseInput(e.target.value.toUpperCase())}
                    placeholder="PO-XXXX-XXXX-XXXX"
                    autoComplete="off"
                    className="w-full px-2 py-1.5 bg-slate-950 border border-cyan-500/40 rounded-lg text-[10px] font-mono font-black text-center text-white uppercase tracking-wider outline-none focus:border-amber-400 select-text"
                  />
                  {licenseError && (
                    <div className="text-[8px] font-mono font-bold text-rose-400">
                      ❌ {licenseError}
                    </div>
                  )}
                  <button
                    type="submit"
                    disabled={isVerifyingLicense}
                    className="w-full py-1.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 disabled:opacity-60 text-slate-950 font-black text-[10px] rounded-lg transition cursor-pointer"
                  >
                    {isVerifyingLicense ? '⏳ VERIFYING...' : '🔓 ACTIVATE OVERLAY'}
                  </button>
                </form>
              ) : (
                <>
              {/* Live Screen Balance Auto-Sync Bar (PC & Mobile, also draggable) */}
              <div
                onMouseDown={handleMouseDown}
                onTouchStart={handleTouchStart}
                style={{ touchAction: 'none' }}
                className={`flex items-center justify-between bg-slate-900/95 border border-emerald-500/30 font-mono cursor-grab active:cursor-grabbing select-none ${
                  overlayDeviceMode === 'mobile' ? 'px-1.5 py-1 rounded-lg' : 'px-2.5 py-1.5 rounded-xl'
                }`}
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    className={`font-black px-1 py-0.2 rounded border uppercase shrink-0 bg-cyan-500/15 text-cyan-300 border-cyan-500/40 ${
                      overlayDeviceMode === 'mobile' ? 'text-[6.5px]' : 'text-[7.5px]'
                    }`}
                  >
                    BALANCE
                  </span>
                  {overlayDeviceMode === 'pc' && (
                    <span className="text-[7.5px] text-slate-400 font-bold">AUTO-SYNC:</span>
                  )}
                </div>
                <span className={`font-black text-emerald-400 tabular-nums ${overlayDeviceMode === 'mobile' ? 'text-[9.5px]' : 'text-[11px]'}`}>
                  ${balance.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>

              {overlayDeviceMode === 'mobile' ? (
              /* 📱 ULTRA-COMPACT MOBILE EXTENSION OVERLAY (Cabir Yar & Options Yar) */
              <div className="space-y-1.5">
                {/* Compact Signal Pill */}
                <div
                  className={`px-2 py-1.5 rounded-lg border text-center font-mono ${
                    isMaxTradesReached && botStatus !== 'RUNNING'
                      ? 'bg-rose-950/85 border-rose-500/80 text-rose-300'
                      : isOverlayLoading
                      ? 'bg-cyan-950/60 border-cyan-500/60 text-cyan-300'
                      : decision === 'CALL'
                      ? 'bg-emerald-950/80 border-emerald-500/70 text-emerald-300'
                      : decision === 'PUT'
                      ? 'bg-rose-950/80 border-rose-500/70 text-rose-300'
                      : 'bg-slate-900 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-xs font-black tracking-wide tabular-nums">
                    {isMaxTradesReached && botStatus !== 'RUNNING'
                      ? `🛑 MAX ${effectiveSessionTrades}/${effectiveMaxTrades}`
                      : isOverlayLoading
                      ? `⏳ ${formatCandleTimer(loadingSecondsLeft)}`
                      : decision === 'CALL'
                      ? `▲ UP (${confidence || 94}%)`
                      : decision === 'PUT'
                      ? `▼ DOWN (${confidence || 94}%)`
                      : '⏳ SCAN...'}
                  </div>
                </div>

                {/* Compact Timeframe + Candle Timer */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-lg p-1.5 space-y-1">
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-0.5 bg-slate-950 p-0.5 rounded border border-slate-800">
                      {(['30s', '1m', '5m'] as ExpiryTime[]).map((tf) => (
                        <button
                          key={tf}
                          type="button"
                          onClick={() => {
                            setTimeframe(tf);
                            triggerOverlayLoading(tf);
                          }}
                          className={`px-1 py-0.2 rounded text-[7px] font-mono font-black transition cursor-pointer ${
                            timeframe === tf
                              ? 'bg-cyan-500 text-slate-950'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {tf}
                        </button>
                      ))}
                    </div>
                    <span className="font-mono font-black text-cyan-300 text-[10px] tabular-nums">
                      {formatCandleTimer(candleSec)}
                    </span>
                  </div>
                  <div className="w-full bg-slate-950 h-1 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300 ease-linear"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            isOverlayLoading && loadingTotalSec > 0
                              ? (loadingSecondsLeft / loadingTotalSec) * 100
                              : (candleSec / totalBarSec) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Essential UP / DOWN + Max Trades + Start/Stop */}
                <div className="grid grid-cols-2 gap-1">
                  <button
                    onClick={() => handleGuardedManualTrade('CALL')}
                    className="py-1.5 px-1.5 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-[10px] rounded-lg transition cursor-pointer font-mono"
                  >
                    ▲ UP
                  </button>
                  <button
                    onClick={() => handleGuardedManualTrade('PUT')}
                    className="py-1.5 px-1.5 bg-rose-500 hover:bg-rose-400 active:scale-95 text-white font-black text-[10px] rounded-lg transition cursor-pointer font-mono"
                  >
                    ▼ DOWN
                  </button>
                </div>

                {/* Compact Max Trades Bar (Mobile) */}
                <div
                  className={`flex items-center justify-between px-1.5 py-1 rounded-lg border font-mono text-[8px] ${
                    isMaxTradesReached
                      ? 'bg-rose-950/60 border-rose-500/60'
                      : 'bg-slate-900/90 border-amber-500/30'
                  }`}
                >
                  <span className={`font-black ${isMaxTradesReached ? 'text-rose-300' : 'text-amber-300'}`}>
                    MAX:
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => handleSetMaxTrades(effectiveMaxTrades - 1)}
                      className="w-4 h-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded text-[9px] leading-none cursor-pointer"
                    >
                      -
                    </button>
                    <div
                      className={`flex items-center gap-0.5 px-1 py-0.2 rounded bg-slate-950 font-black border tabular-nums ${
                        isMaxTradesReached ? 'border-rose-500/60 text-rose-400' : 'border-amber-500/30 text-amber-200'
                      }`}
                    >
                      <span>{effectiveSessionTrades}/</span>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={effectiveMaxTrades}
                        onMouseDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const parsed = raw === '' ? 0 : parseInt(raw, 10);
                          handleSetMaxTrades(isNaN(parsed) ? 0 : parsed);
                        }}
                        title="Max Trades (0 = Unlimited)"
                        className="w-8 bg-transparent text-center font-mono font-black outline-none text-[8.5px]"
                      />
                      {effectiveMaxTrades === 0 && <span className="text-emerald-400 text-[9px]">∞</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSetMaxTrades(effectiveMaxTrades + 1)}
                      className="w-4 h-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded text-[9px] leading-none cursor-pointer"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={handleResetMaxTrades}
                      title="Reset Trade Counter"
                      className="px-1 h-4 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-black rounded text-[8px] leading-none cursor-pointer"
                    >
                      ↺
                    </button>
                  </div>
                </div>

                <button
                  onClick={handleToggleBotWithLimit}
                  className={`w-full py-1 rounded-md font-black text-[9px] transition cursor-pointer ${
                    botStatus === 'RUNNING'
                      ? 'bg-rose-600/90 hover:bg-rose-500 text-white'
                      : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  }`}
                >
                  {botStatus === 'RUNNING' ? '⏹ STOP' : '▶ START'}
                </button>
              </div>
            ) : isCompactOverlay ? (
              /* 🎯 ULTRA-COMPACT HUD: ONLY ESSENTIAL SIGNAL, TIMER, MARTINGALE & CONTROLS */
              <div className="space-y-2">
                {/* 1. Essential AI Signal Card */}
                <div
                  className={`p-2 rounded-xl border text-center transition-all shadow-md relative overflow-hidden ${
                    decision === 'CALL'
                      ? 'bg-gradient-to-r from-emerald-950/90 via-emerald-900/60 to-slate-950 border-emerald-500/80 text-emerald-300'
                      : decision === 'PUT'
                      ? 'bg-gradient-to-r from-rose-950/90 via-rose-900/60 to-slate-950 border-rose-500/80 text-rose-300'
                      : 'bg-slate-900/90 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between text-[7.5px] font-mono font-bold border-b border-white/10 pb-1 mb-1">
                    <span className="flex items-center gap-1 text-cyan-300">
                      <Sparkles className="w-2.5 h-2.5 text-cyan-400 animate-pulse" />
                      AI SMC SIGNAL
                    </span>
                    <span className="bg-black/50 px-1.5 py-0.2 rounded text-cyan-300 border border-cyan-500/30">
                      {confidence || 96}% ACCURACY
                    </span>
                  </div>

                  <div className="text-sm font-black tracking-wider flex items-center justify-center gap-1 py-0.5 font-mono tabular-nums">
                    {isMaxTradesReached && botStatus !== 'RUNNING' ? (
                      <span className="text-rose-300 text-[11px]">
                        🛑 MAX TRADES ({effectiveSessionTrades}/{effectiveMaxTrades}) STOPPED
                      </span>
                    ) : isOverlayLoading ? (
                      <span className="text-cyan-300 text-xs">
                        ⏳ LOADING ({timeframe}) · {formatCandleTimer(loadingSecondsLeft)}
                      </span>
                    ) : decision === 'CALL' ? (
                      <span className="text-emerald-400 drop-shadow-[0_0_8px_#10b981]">
                        ▲ HIGHER / CALL
                      </span>
                    ) : decision === 'PUT' ? (
                      <span className="text-rose-400 drop-shadow-[0_0_8px_#f43f5e]">
                        ▼ LOWER / PUT
                      </span>
                    ) : (
                      <span className="text-slate-400 text-xs">⏳ SCANNING...</span>
                    )}
                  </div>

                  <div className="flex items-center justify-between text-[7.5px] font-mono text-slate-400 pt-1 border-t border-white/5">
                    <span>Price: {currentPrice.toFixed(activePair.includes('JPY') ? 3 : 5)}</span>
                    <span className="text-cyan-300 font-bold">📐 L-Shape Sync</span>
                  </div>
                </div>

                {/* 2. Essential Candle Timer & Calibrated Loading Pacing Card */}
                <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[8px] font-mono font-bold text-cyan-400">
                    <div className="flex items-center gap-1">
                      <Clock className="w-3 h-3 text-cyan-400 animate-pulse" />
                      <span>CANDLE ({timeframe}):</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <div className="flex items-center gap-0.5 bg-slate-950 p-0.5 rounded border border-slate-800">
                        {(['30s', '1m', '5m'] as ExpiryTime[]).map((tf) => (
                          <button
                            key={tf}
                            type="button"
                            onClick={() => {
                              setTimeframe(tf);
                              triggerOverlayLoading(tf);
                            }}
                            className={`px-1 py-0.2 rounded text-[7px] font-mono font-black transition cursor-pointer ${
                              timeframe === tf
                                ? 'bg-cyan-500 text-slate-950'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {tf}
                          </button>
                        ))}
                      </div>
                      <span className="font-black text-cyan-300 text-xs tabular-nums">{formatCandleTimer(candleSec)}</span>
                    </div>
                  </div>
                  <div className="w-full bg-slate-950 h-1.5 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300 ease-linear"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            isOverlayLoading && loadingTotalSec > 0
                              ? (loadingSecondsLeft / loadingTotalSec) * 100
                              : (candleSec / totalBarSec) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[7px] font-mono text-slate-400 pt-0.5 tabular-nums">
                    <span className="text-emerald-400 font-bold">
                      Loading ({timeframe}):{' '}
                      {isOverlayLoading ? formatCandleTimer(loadingSecondsLeft) : loadingRange.label}
                    </span>
                    <span>Expiry: {timeframe.toUpperCase()}</span>
                  </div>
                </div>

                {/* 3. PO Broker Chart L-Shape Scanner Quick Toggle */}
                <div className="flex items-center justify-between bg-slate-900/80 border border-cyan-500/30 rounded-xl p-1.5 px-2 text-[7.5px] font-mono">
                  <span className="text-cyan-400 font-bold flex items-center gap-1">
                    <span>📐 PO CHART SCAN:</span>
                    <strong className={showChartLShapeScanner ? 'text-emerald-400' : 'text-slate-500'}>
                      {showChartLShapeScanner ? 'ON (10C)' : 'OFF'}
                    </strong>
                  </span>
                  <button
                    onClick={() => setShowChartLShapeScanner(!showChartLShapeScanner)}
                    className="px-2 py-0.5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 rounded text-[7px] font-black cursor-pointer"
                  >
                    {showChartLShapeScanner ? 'Hide' : 'Show Reticle'}
                  </button>
                </div>

                {/* 3.5 Max Trading Limit Control Bar */}
                <div
                  className={`flex items-center justify-between rounded-xl px-2 py-1.5 border font-mono text-[8px] ${
                    isMaxTradesReached
                      ? 'bg-rose-950/60 border-rose-500/60'
                      : 'bg-slate-900/90 border-amber-500/30'
                  }`}
                >
                  <span className={`font-black ${isMaxTradesReached ? 'text-rose-300' : 'text-amber-300'}`}>
                    MAX TRADES:
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleSetMaxTrades(effectiveMaxTrades - 1)}
                      className="w-4 h-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded text-[10px] leading-none cursor-pointer"
                    >
                      -
                    </button>
                    <div
                      className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-950 font-black border tabular-nums ${
                        isMaxTradesReached ? 'border-rose-500/60 text-rose-400' : 'border-amber-500/35 text-amber-200'
                      }`}
                    >
                      <span>{effectiveSessionTrades} /</span>
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={effectiveMaxTrades}
                        onMouseDown={(e) => e.stopPropagation()}
                        onTouchStart={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const raw = e.target.value;
                          const parsed = raw === '' ? 0 : parseInt(raw, 10);
                          handleSetMaxTrades(isNaN(parsed) ? 0 : parsed);
                        }}
                        title="Max Trades (0 = Unlimited)"
                        className="w-10 bg-transparent text-center font-mono font-black outline-none text-[8.5px]"
                      />
                      {effectiveMaxTrades === 0 && <span className="text-emerald-400 text-[9px]">∞</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleSetMaxTrades(effectiveMaxTrades + 1)}
                      className="w-4 h-4 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded text-[10px] leading-none cursor-pointer"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      onClick={handleResetMaxTrades}
                      title="Reset Trade Counter"
                      className="px-1.5 h-4 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-black rounded text-[9px] leading-none cursor-pointer"
                    >
                      ↺
                    </button>
                  </div>
                </div>

                {/* 4. Essential Action Buttons */}
                <div className="space-y-1.5 pt-0.5">
                  <button
                    onClick={handleToggleBotWithLimit}
                    className={`w-full py-1.5 rounded-lg font-black text-[11px] transition shadow cursor-pointer flex items-center justify-center gap-1.5 ${
                      botStatus === 'RUNNING'
                        ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/30'
                    }`}
                  >
                    {botStatus === 'RUNNING' ? '⏹ STOP AUTO BOT' : '▶ START AUTO BOT'}
                  </button>

                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => handleGuardedManualTrade('CALL')}
                      className="py-1.5 px-2 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-[10px] rounded-lg shadow transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                    >
                      ▲ HIGHER (CALL)
                    </button>
                    <button
                      onClick={() => handleGuardedManualTrade('PUT')}
                      className="py-1.5 px-2 bg-rose-500 hover:bg-rose-400 active:scale-95 text-white font-black text-[10px] rounded-lg shadow transition flex items-center justify-center gap-1 cursor-pointer font-mono"
                    >
                      ▼ LOWER (PUT)
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              /* DETAILED VIEW (Toggled via "FULL" button) */
              <>
                {/* User Account & Status Box inside PO AI Overlay (Login only in overlay; Payment & Reg in main Extension) */}
                <div className="bg-slate-900/95 border border-slate-800 rounded-xl p-2.5 space-y-1.5 shadow-md">
                <div className="flex items-center justify-between text-[9px] font-black tracking-wider uppercase border-b border-slate-800/80 pb-1.5">
                  <div className="flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="text-slate-300">PO AI ACCOUNT</span>
                  </div>
                  {activeUser ? (
                    <span
                      className={`px-1.5 py-0.5 text-[8px] font-extrabold rounded-md uppercase tracking-wider flex items-center gap-1 ${
                        activeUser.status === 'ACTIVE'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/40'
                          : activeUser.status === 'PENDING'
                          ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40 animate-pulse'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/40'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        activeUser.status === 'ACTIVE' ? 'bg-emerald-400' : activeUser.status === 'PENDING' ? 'bg-amber-400' : 'bg-rose-400'
                      }`} />
                      {activeUser.status === 'ACTIVE' ? 'ACTIVE' : activeUser.status === 'PENDING' ? 'PENDING APPROVAL' : 'INACTIVE'}
                    </span>
                  ) : (
                    <span className="px-1.5 py-0.5 text-[8px] font-extrabold rounded-md uppercase bg-slate-800 text-slate-400 border border-slate-700">
                      NOT LOGGED IN
                    </span>
                  )}
                </div>

                {/* Status Message / Info */}
                {activeUser ? (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="text-slate-300 font-semibold truncate max-w-[190px]" title={activeUser.email}>
                        📧 {activeUser.email}
                      </span>
                      <span className="text-slate-400 font-bold text-[9px]">
                        {activeUser.status === 'ACTIVE' ? 'LIFETIME PRO' : 'PENDING'}
                      </span>
                    </div>

                    {activeUser.status === 'PENDING' && (
                      <div className="bg-amber-950/60 border border-amber-500/40 rounded-lg p-1.5 text-[9px] text-amber-200/90 leading-tight">
                        <div className="font-bold text-amber-400 flex items-center gap-1 mb-0.5">
                          <ShieldAlert className="w-3 h-3 text-amber-400 shrink-0" />
                          <span>Payment Received ($50 USDT)</span>
                        </div>
                        Awaiting Admin approval in Super Admin Dashboard. Auto-signals will unlock automatically once approved.
                      </div>
                    )}

                    {activeUser.status === 'ACTIVE' && (
                      <div className="space-y-1">
                        <div className="bg-emerald-950/40 border border-emerald-500/30 rounded-lg p-1.5 text-[9px] text-emerald-200/90 flex items-center justify-between">
                          <span className="flex items-center gap-1 font-semibold">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>Auto-Trading Unlocked & Active</span>
                          </span>
                          <span className="text-[8px] text-emerald-400 font-mono font-bold">LIFETIME</span>
                        </div>
                        {(() => {
                          const hudLicKey =
                            activeUser.licenseKey ||
                            (activeUser.email ? authService.getLicenseForUser(activeUser.email)?.licenseKey : '') ||
                            '';
                          if (!hudLicKey) return null;
                          return (
                            <div className="bg-amber-500/10 border border-amber-500/30 rounded-lg px-2 py-1 flex items-center justify-between gap-1.5 text-[8.5px] font-mono">
                              <span className="text-amber-300 font-black truncate">🔑 {hudLicKey}</span>
                              <button
                                type="button"
                                onClick={() => {
                                  navigator.clipboard.writeText(hudLicKey);
                                  setCopiedHudLicense(true);
                                  setTimeout(() => setCopiedHudLicense(false), 1800);
                                }}
                                className="px-1.5 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 font-bold cursor-pointer shrink-0"
                              >
                                {copiedHudLicense ? '✓' : 'Copy'}
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    )}

                    {isAdmin && (
                      <button
                        type="button"
                        onClick={onOpenDashboard}
                        className="w-full py-1.5 px-2 bg-gradient-to-r from-blue-600 via-indigo-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-black text-[10px] rounded-lg shadow-md border border-cyan-400/40 flex items-center justify-between cursor-pointer transition my-1"
                      >
                        <div className="flex items-center gap-1.5">
                          <ShieldCheck className="w-3.5 h-3.5 text-cyan-300" />
                          <span>👑 OPEN ADMIN DASHBOARD</span>
                        </div>
                        <ExternalLink className="w-3 h-3 text-white/90" />
                      </button>
                    )}

                    {/* Action button: Logout only */}
                    <div className="flex items-center justify-between gap-1.5 pt-1">
                      <span className="text-[8px] text-slate-400 italic">
                        Manage plans in standard extension popup
                      </span>
                      {onLogout && (
                        <button
                          onClick={onLogout}
                          className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[9px] rounded-lg transition flex items-center gap-1 cursor-pointer"
                          title="Logout"
                        >
                          <LogOut className="w-3 h-3" />
                          <span>LOGOUT</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5 pt-0.5">
                    <p className="text-[9px] text-slate-300 leading-tight">
                      Log in to your approved account below to run the AI Trading Bot on Pocket Option.
                    </p>
                    <button
                      onClick={onOpenLogin}
                      className="w-full py-1.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-extrabold text-[10px] rounded-lg shadow transition flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Key className="w-3.5 h-3.5" />
                      <span>LOG IN ACCOUNT</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Bot Status Bar */}
              <div className="bg-slate-900/90 border border-slate-800/90 rounded-xl p-2 flex items-center justify-between shadow-inner">
                <div>
                  <span className="text-[8px] uppercase font-bold text-slate-400 tracking-wider block">
                    BOT STATUS
                  </span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        botStatus === 'RUNNING'
                          ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                          : 'bg-rose-500 shadow-[0_0_8px_#f43f5e]'
                      }`}
                    />
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider ${
                        botStatus === 'RUNNING' ? 'text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {botStatus}
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleToggleBotWithLimit}
                    className={`px-3.5 py-1.5 rounded-lg font-black text-xs transition shadow-md cursor-pointer flex items-center gap-1.5 ${
                      botStatus === 'RUNNING'
                        ? 'bg-rose-600 hover:bg-rose-500 text-white shadow-rose-600/30'
                        : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-emerald-500/30'
                    }`}
                  >
                    <span>
                      {botStatus === 'RUNNING' ? '⏹ STOP BOT' : '▶ START BOT'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Max Trading Limit Bar (Full HUD View) */}
              <div
                className={`flex items-center justify-between rounded-xl px-2.5 py-1.5 border font-mono text-[9px] ${
                  isMaxTradesReached
                    ? 'bg-rose-950/60 border-rose-500/60'
                    : 'bg-slate-900/90 border-amber-500/30'
                }`}
              >
                <span className={`font-black ${isMaxTradesReached ? 'text-rose-300' : 'text-amber-300'}`}>
                  🛑 MAX TRADES LIMIT:
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleSetMaxTrades(effectiveMaxTrades - 1)}
                    className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded text-xs leading-none cursor-pointer"
                  >
                    -
                  </button>
                  <div
                    className={`flex items-center gap-0.5 px-2 py-0.5 rounded bg-slate-950 font-black border tabular-nums ${
                      isMaxTradesReached ? 'border-rose-500/60 text-rose-400' : 'border-amber-500/35 text-amber-200'
                    }`}
                  >
                    <span>{effectiveSessionTrades} /</span>
                    <input
                      type="number"
                      min={0}
                      step={1}
                      value={effectiveMaxTrades}
                      onMouseDown={(e) => e.stopPropagation()}
                      onTouchStart={(e) => e.stopPropagation()}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = raw === '' ? 0 : parseInt(raw, 10);
                        handleSetMaxTrades(isNaN(parsed) ? 0 : parsed);
                      }}
                      title="Max Trades (0 = Unlimited)"
                      className="w-11 bg-transparent text-center font-mono font-black outline-none text-[9.5px]"
                    />
                    {effectiveMaxTrades === 0 && <span className="text-emerald-400 text-[10px]">∞</span>}
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSetMaxTrades(effectiveMaxTrades + 1)}
                    className="w-5 h-5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-black rounded text-xs leading-none cursor-pointer"
                  >
                    +
                  </button>
                  <button
                    type="button"
                    onClick={handleResetMaxTrades}
                    title="Reset Trade Counter"
                    className="px-1.5 h-5 bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 font-black rounded text-[10px] leading-none cursor-pointer"
                  >
                    ↺
                  </button>
                </div>
              </div>

              {/* Trade Performance Live Stats Box (24H Auto-Reset Enabled) */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-2 font-mono">
                <div className="flex items-center justify-between text-[8px] font-bold text-slate-400 uppercase mb-1">
                  <div className="flex items-center gap-1">
                    <span>📊 TRADE PERFORMANCE</span>
                    <span className="text-[7px] text-emerald-400 font-mono bg-emerald-500/15 px-1 py-0.2 rounded border border-emerald-500/30 flex items-center gap-0.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      24H RESET
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-cyan-400 font-black text-[8px]" title="Time remaining until next 24h automatic stats reset">
                      ⌛ {resetCountdown}
                    </span>
                    <button
                      onClick={handleManual24hReset}
                      className="p-0.5 text-slate-400 hover:text-emerald-400 transition cursor-pointer"
                      title="Reset 24H Stats Now"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-4 gap-1 text-center">
                  <div className="bg-slate-950 p-1 rounded-lg border border-emerald-500/30">
                    <span className="text-[7px] font-bold text-emerald-400 block font-sans">WINS</span>
                    <span className="font-black text-emerald-400 text-xs">{effectiveWins}</span>
                  </div>
                  <div className="bg-slate-950 p-1 rounded-lg border border-rose-500/30">
                    <span className="text-[7px] font-bold text-rose-400 block font-sans">LOSSES</span>
                    <span className="font-black text-rose-400 text-xs">{effectiveLosses}</span>
                  </div>
                  <div className="bg-slate-950 p-1 rounded-lg border border-slate-800">
                    <span className="text-[7px] font-bold text-slate-400 block font-sans">TRADES</span>
                    <span className="font-black text-slate-100 text-xs">{effectiveTotal}</span>
                  </div>
                  <div className="bg-slate-950 p-1 rounded-lg border border-cyan-500/30">
                    <span className="text-[7px] font-bold text-cyan-400 block font-sans">WIN %</span>
                    <span className="font-black text-cyan-400 text-xs">{effectiveWinRate}%</span>
                  </div>
                </div>
              </div>

              {/* Auto-Synced Pair Bar */}
              <div className="bg-emerald-950/30 border border-emerald-500/30 rounded-xl p-1.5 px-2 flex items-center justify-between text-xs font-mono">
                <div>
                  <span className="text-[7px] text-slate-400 font-bold uppercase block">
                    AUTO-SYNCED PAIR
                  </span>
                  <span className="font-black text-emerald-400 text-xs">{activePair}</span>
                </div>
                <span className="text-[7px] bg-emerald-500/20 text-emerald-400 font-bold px-1.5 py-0.5 rounded border border-emerald-500/30">
                  LIVE SYNC
                </span>
              </div>

              {/* AI Signal Engine Box */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between text-[8px] font-bold text-slate-400">
                  <span className="flex items-center gap-1 font-bold">
                    ⚡ AI SIGNAL ENGINE
                  </span>
                  <span className="bg-cyan-500/20 text-cyan-400 font-mono text-[7px] px-1.5 py-0.5 rounded border border-cyan-500/30">
                    {timeframe} Candle Sync
                  </span>
                </div>

                {/* 🤖 GEMINI AI SETUP AUDIT & ACCURACY STRIP */}
                <div
                  onClick={() => setIsVerifyModalOpen(true)}
                  className="bg-slate-950/90 border border-cyan-500/40 hover:border-cyan-400 transition p-2 rounded-xl flex items-center justify-between cursor-pointer group shadow-sm"
                  title="Click to view Gemini AI Setup Audit & Accuracy Breakdown"
                >
                  <div className="flex items-center gap-2">
                    <div className="p-1 rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 shrink-0">
                      <Sparkles className="w-3.5 h-3.5 animate-pulse" />
                    </div>
                    <div className="text-left">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-black text-cyan-300">GEMINI AI VERIFIER</span>
                        <span className={`text-[7.5px] font-mono px-1.5 py-0.2 rounded border font-bold ${
                          decision === 'NO_SIGNAL'
                            ? 'bg-slate-800 text-slate-300 border-slate-700'
                            : confidence >= 85
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                        }`}>
                          {decision === 'NO_SIGNAL'
                            ? `⚪ ${confidence}% WAIT`
                            : confidence >= 85
                              ? `🟢 ${confidence}% SAFE`
                              : `🟡 ${confidence}% VALID`}
                        </span>
                      </div>
                      <p className="text-[8.5px] text-slate-400 line-clamp-1 group-hover:text-slate-200">
                        {decision === 'CALL'
                          ? `${timeframe.toUpperCase()} Bullish: BB %B + ${timeframe === '5m' ? 'RSI 14' : 'RSI 7'} (${dynamicRsi}) + EMA cross`
                          : decision === 'PUT'
                          ? `${timeframe.toUpperCase()} Bearish: BB %B + ${timeframe === '5m' ? 'RSI 14' : 'RSI 7'} (${dynamicRsi}) + EMA cross`
                          : activeSignal?.reason || 'Confluence filter active. Waiting for clean setup.'}
                      </p>
                    </div>
                  </div>
                  <span className="text-[8px] font-bold text-cyan-400 group-hover:underline shrink-0 ml-1">
                    Audit →
                  </span>
                </div>

                {/* Dynamic Timeframe Candle & Calibrated Loading Timer */}
                <div className="bg-slate-950 border border-cyan-500/30 p-1.5 rounded-lg space-y-1">
                  <div className="flex items-center justify-between text-[8px] font-bold text-cyan-400 font-mono">
                    <span className="flex items-center gap-1">
                      ⏰ {timeframe} CANDLE · LOAD {isOverlayLoading ? formatCandleTimer(loadingSecondsLeft) : loadingRange.label}
                    </span>
                    <div className="flex items-center gap-1">
                      <div className="flex items-center gap-0.5 bg-slate-900 p-0.5 rounded border border-slate-800">
                        {(['30s', '1m', '5m'] as ExpiryTime[]).map((tf) => (
                          <button
                            key={tf}
                            type="button"
                            onClick={() => {
                              setTimeframe(tf);
                              triggerOverlayLoading(tf);
                            }}
                            className={`px-1 py-0.2 rounded text-[7px] font-mono font-black transition cursor-pointer ${
                              timeframe === tf
                                ? 'bg-cyan-500 text-slate-950'
                                : 'text-slate-400 hover:text-slate-200'
                            }`}
                          >
                            {tf}
                          </button>
                        ))}
                      </div>
                      <span className="font-black text-cyan-300 text-[11px] tabular-nums">{formatCandleTimer(candleSec)}</span>
                    </div>
                  </div>
                  <div className="w-full bg-slate-900 h-1 rounded-full overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300 ease-linear"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.max(
                            0,
                            isOverlayLoading && loadingTotalSec > 0
                              ? (loadingSecondsLeft / loadingTotalSec) * 100
                              : (candleSec / totalBarSec) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>

                {/* Circular Donut Confidence Gauge & RSI Gauge */}
                <div className="flex items-center justify-around gap-2 bg-slate-950 p-1.5 rounded-xl border border-slate-800">
                  <ConfidenceCircleGauge confidence={confidence} minConfidence={90} size={50} strokeWidth={4} />
                  <div className="flex-1">
                    <RsiGauge rsiValue={dynamicRsi} />
                  </div>
                </div>

                {/* Signal Banner */}
                <div
                  className={`p-2.5 rounded-xl text-center border font-mono transition-colors shadow-lg ${
                    isOverlayLoading
                      ? 'bg-slate-950 border-cyan-500/60 text-cyan-300'
                      : decision === 'CALL'
                      ? 'bg-emerald-950/90 border-emerald-500/80 text-emerald-400 shadow-emerald-500/20'
                      : decision === 'PUT'
                      ? 'bg-rose-950/90 border-rose-500/80 text-rose-400 shadow-rose-500/20'
                      : 'bg-slate-950 border-slate-800 text-slate-400'
                  }`}
                >
                  <div className="text-sm font-black tracking-wider flex items-center justify-center gap-1 tabular-nums">
                    {isOverlayLoading
                      ? `⏳ LOADING (${timeframe}) · ${formatCandleTimer(loadingSecondsLeft)}`
                      : decision === 'CALL'
                      ? '▲ CALL SIGNAL (ACTIVE 1-2 CANDLES)'
                      : decision === 'PUT'
                      ? '▼ PUT SIGNAL (ACTIVE 1-2 CANDLES)'
                      : '⏳ SCANNING MARKET...'}
                  </div>
                </div>

                {/* Gemini Setup Quick Audit Button */}
                <button
                  type="button"
                  onClick={() => setIsVerifyModalOpen(true)}
                  className="w-full py-1.5 bg-gradient-to-r from-cyan-600/80 to-blue-600/80 hover:from-cyan-500 hover:to-blue-500 text-white font-black text-[9px] rounded-lg shadow-sm border border-cyan-400/40 flex items-center justify-center gap-1.5 cursor-pointer transition active:scale-95"
                >
                  <Sparkles className="w-3 h-3 text-cyan-200" />
                  <span>DEEP GEMINI AI STRATEGY AUDIT</span>
                </button>

                <div className="text-[7px] text-slate-400 font-mono text-center">
                  ⚡ Signal Active for 1-2 Candles | {activeSignal?.timestamp || '11:24:00 AM'}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <button
                  onClick={() => handleGuardedManualTrade('CALL')}
                  className="py-2 px-3 bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-xs rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  ▲ HIGHER (CALL)
                </button>
                <button
                  onClick={() => handleGuardedManualTrade('PUT')}
                  className="py-2 px-3 bg-rose-500 hover:bg-rose-400 active:scale-95 text-white font-black text-xs rounded-xl shadow-lg shadow-rose-500/20 transition flex items-center justify-center gap-1 cursor-pointer"
                >
                  ▼ LOWER (PUT)
                </button>
              </div>
            </>
            )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {/* Gemini AI Verification Modal */}
      <GeminiVerificationModal
        isOpen={isVerifyModalOpen}
        onClose={() => setIsVerifyModalOpen(false)}
        signal={activeSignal}
        candles={candles}
        strategyFlags={{
          bollingerExtreme: true,
          rsiReversal: true,
          emaAlignment: true,
          supportResistance: true,
          candleConfirmation: true,
          volumeFilter: true,
          volatilityFilter: true,
        }}
        onExecuteTrade={onManualTrade}
      />
    </div>
  );
};
