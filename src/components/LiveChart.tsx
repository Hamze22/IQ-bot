import React, { useState, useEffect, useRef, useId } from 'react';
import { Candle, ExpiryTime } from '../types';
import { Activity, Layers, Clock } from 'lucide-react';
import { getRealtimeCandleSeconds, formatCandleTimer, getTimeframeSeconds } from '../utils/candleTimer';

function buildCornerArmPath(
  vx: number,
  vy: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  lenA: number,
  lenB: number
): string {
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

  return `M ${p1x} ${p1y} L ${vxS} ${vyS} L ${p2x} ${p2y}`;
}

interface LiveChartProps {
  pair: string;
  candles: Candle[];
  currentPrice: number;
  timeframe: ExpiryTime;
  setTimeframe: (tf: ExpiryTime) => void;
  activeSignal: any;
  showScanningZone?: boolean;
  hideInternalLShape?: boolean;
}

export const LiveChart: React.FC<LiveChartProps> = ({
  pair,
  candles,
  currentPrice,
  timeframe,
  setTimeframe,
  activeSignal,
  showScanningZone = false,
  hideInternalLShape = false,
}) => {
  const [showIndicators, setShowIndicators] = useState(true);
  const [showZones, setShowZones] = useState(true);
  const [lShapeActive, setLShapeActive] = useState<boolean>(true);
  const [lShapeCandleCount, setLShapeCandleCount] = useState<number>(2);
  const [candleSec, setCandleSec] = useState<number>(() => getRealtimeCandleSeconds(timeframe));
  const rawUid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const laserLineRef = useRef<SVGPolylineElement | null>(null);
  const laserWaveRef = useRef<SVGPolygonElement | null>(null);
  const scannerGeomRef = useRef<{
    xL: number;
    xP: number;
    xR: number;
    topL: number;
    botL: number;
    topP: number;
    botP: number;
    topR: number;
    botR: number;
  } | null>(null);

  const isScannerVisible = Boolean(showScanningZone || (lShapeActive && !hideInternalLShape));

  const totalBarSec = getTimeframeSeconds(timeframe);

  useEffect(() => {
    setCandleSec(getRealtimeCandleSeconds(timeframe));
    const timer = setInterval(() => {
      setCandleSec(getRealtimeCandleSeconds(timeframe));
    }, 1000);
    return () => clearInterval(timer);
  }, [timeframe]);

  useEffect(() => {
    if (!isScannerVisible) return;
    let rafId = 0;
    const animateSweep = (nowTs: number) => {
      const g = scannerGeomRef.current;
      if (g) {
        const cycleRad = ((nowTs % 2800) / 2800) * Math.PI * 2;
        const sweepS = 0.04 + 0.92 * (0.5 - 0.5 * Math.cos(cycleRad));
        const goingDown = Math.sin(cycleRad) >= 0;
        const trailS = Math.max(0, Math.min(1, sweepS + (goingDown ? -0.15 : 0.15)));

        const ly = g.topL + (g.botL - g.topL) * sweepS;
        const py = g.topP + (g.botP - g.topP) * sweepS;
        const ry = g.topR + (g.botR - g.topR) * sweepS;

        if (laserLineRef.current) {
          laserLineRef.current.setAttribute(
            'points',
            `${g.xL.toFixed(1)},${ly.toFixed(1)} ${g.xP.toFixed(1)},${py.toFixed(1)} ${g.xR.toFixed(1)},${ry.toFixed(1)}`
          );
        }
        if (laserWaveRef.current) {
          const tlY = g.topL + (g.botL - g.topL) * trailS;
          const tpY = g.topP + (g.botP - g.topP) * trailS;
          const trY = g.topR + (g.botR - g.topR) * trailS;
          laserWaveRef.current.setAttribute(
            'points',
            `${g.xL.toFixed(1)},${ly.toFixed(1)} ${g.xP.toFixed(1)},${py.toFixed(1)} ${g.xR.toFixed(1)},${ry.toFixed(1)} ${g.xR.toFixed(1)},${trY.toFixed(1)} ${g.xP.toFixed(1)},${tpY.toFixed(1)} ${g.xL.toFixed(1)},${tlY.toFixed(1)}`
          );
        }
      }
      rafId = window.requestAnimationFrame(animateSweep);
    };
    rafId = window.requestAnimationFrame(animateSweep);
    return () => window.cancelAnimationFrame(rafId);
  }, [isScannerVisible]);

  if (!candles || candles.length === 0) {
    return <div className="p-8 text-center text-slate-500">Initializing chart feeds...</div>;
  }

  // Calculate High / Low range for SVG canvas scale
  const prices = candles.flatMap((c) => [c.high, c.low, c.ema50 || c.close, c.ema200 || c.close]);
  const minPrice = Math.min(...prices) - 0.0002;
  const maxPrice = Math.max(...prices) + 0.0002;
  const priceRange = maxPrice - minPrice || 0.001;

  const height = 360;
  const width = 800;
  const candleWidth = Math.max(6, Math.floor((width - 60) / candles.length) - 3);

  const getY = (price: number) => {
    return height - 40 - ((price - minPrice) / priceRange) * (height - 80);
  };

  // Generate EMA polyline points
  const ema50Points = candles
    .map((c, i) => {
      const x = 30 + i * (candleWidth + 3) + candleWidth / 2;
      const y = getY(c.ema50 || c.close);
      return `${x},${y}`;
    })
    .join(' ');

  const ema200Points = candles
    .map((c, i) => {
      const x = 30 + i * (candleWidth + 3) + candleWidth / 2;
      const y = getY(c.ema200 || c.close);
      return `${x},${y}`;
    })
    .join(' ');

  const lastCandle = candles[candles.length - 1];
  const priceDiff = lastCandle.close - candles[0].close;
  const priceDiffPercent = ((priceDiff / candles[0].close) * 100).toFixed(3);

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-xl backdrop-blur-md relative overflow-hidden">
      {/* Chart Top Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-base font-mono font-bold text-slate-100">{pair}</span>
            <span
              className={`text-xs font-mono font-bold px-2 py-0.5 rounded ${
                priceDiff >= 0
                  ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                  : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
              }`}
            >
              {priceDiff >= 0 ? '+' : ''}
              {priceDiffPercent}%
            </span>
          </div>

          <div className="text-xl font-mono font-bold text-slate-100 pl-3 border-l border-slate-800">
            {currentPrice.toFixed(5)}
          </div>

          {/* Real-time synchronized Candle & Next Bar Timer Badge */}
          <div className="flex items-center gap-2 px-3 py-1 bg-cyan-950/80 border border-cyan-500/40 rounded-lg text-xs font-mono font-bold text-cyan-300 shadow-inner">
            <Clock className="w-3.5 h-3.5 text-cyan-400 animate-spin" style={{ animationDuration: '4s' }} />
            <span className="tabular-nums">Candle ({timeframe}): {formatCandleTimer(candleSec)}</span>
            <div className="hidden sm:flex items-center gap-1.5 pl-1.5 border-l border-cyan-500/30">
              <span className="text-[10px] text-slate-300">Next Bar</span>
              <div className="w-14 h-1.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-1000 ease-linear"
                  style={{ width: `${Math.min(100, Math.max(0, (candleSec / totalBarSec) * 100))}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Timeframe & Toggles */}
        <div className="flex items-center gap-2">
          <div className="flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 text-xs font-mono">
            {(['30s', '1m', '5m'] as ExpiryTime[]).map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-md font-semibold transition ${
                  timeframe === tf ? 'bg-emerald-500 text-slate-950 shadow' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* L-Shape Candle Selector Button */}
          <div className="flex items-center gap-1 bg-slate-950 p-0.5 rounded-lg border border-slate-800">
            <button
              onClick={() => setLShapeActive(!lShapeActive)}
              className={`p-1.5 rounded-md text-xs flex items-center gap-1 font-mono font-bold transition cursor-pointer ${
                lShapeActive
                  ? 'bg-cyan-500/20 border border-cyan-500/50 text-cyan-300 shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Toggle L-Shape Pattern Candle Selector"
            >
              <span>📐 L-Shape: {lShapeActive ? `${lShapeCandleCount}C` : 'OFF'}</span>
            </button>
            {lShapeActive && (
              <button
                onClick={() => setLShapeCandleCount((prev) => (prev >= 4 ? 2 : prev + 1))}
                className="px-1.5 py-0.5 text-[10px] font-mono font-black bg-slate-900 hover:bg-slate-800 text-cyan-400 border border-cyan-500/30 rounded transition cursor-pointer"
                title="Change candle count (2 to 4 candles)"
              >
                +{lShapeCandleCount}C
              </button>
            )}
          </div>

          <button
            onClick={() => setShowZones(!showZones)}
            className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition ${
              showZones
                ? 'bg-indigo-500/20 border-indigo-500/40 text-indigo-300'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
            title="Toggle Order Blocks & Fair Value Gaps (FVG)"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">SMC Zones</span>
          </button>

          <button
            onClick={() => setShowIndicators(!showIndicators)}
            className={`p-1.5 rounded-lg border text-xs flex items-center gap-1 transition ${
              showIndicators
                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
            title="Toggle EMA 50 / 200 Indicators"
          >
            <Activity className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">EMA 50/200</span>
          </button>
        </div>
      </div>

      {/* SVG Candlestick Chart Area */}
      <div className="relative w-full h-[360px] overflow-hidden bg-slate-950/20 rounded-lg border border-slate-800/50">
        <svg 
          viewBox={`0 0 ${width} ${height}`} 
          preserveAspectRatio="none"
          className="w-full h-full select-none"
        >
          <defs>
            <linearGradient id="demandZone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="supplyZone" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id="fvgGradient" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.05" />
            </linearGradient>
          </defs>

          {/* Grid lines */}
          {[0.2, 0.4, 0.6, 0.8].map((ratio, idx) => {
            const y = height * ratio;
            const priceVal = maxPrice - ratio * priceRange;
            return (
              <g key={idx}>
                <line x1="30" y1={y} x2={width - 40} y2={y} stroke="#1e293b" strokeDasharray="3 3" />
                <text x={width - 35} y={y + 3} fill="#64748b" fontSize="10" fontFamily="monospace">
                  {priceVal.toFixed(5)}
                </text>
              </g>
            );
          })}

          {/* SMC Order Blocks (Demand & Supply) */}
          {showZones && (
            <>
              {/* Demand Zone */}
              <rect
                x="30"
                y={getY(minPrice + priceRange * 0.25)}
                width={width - 70}
                height={28}
                fill="url(#demandZone)"
                stroke="#10b981"
                strokeWidth="1"
                strokeDasharray="4 2"
                rx="4"
              />
              <text
                x="40"
                y={getY(minPrice + priceRange * 0.25) + 18}
                fill="#34d399"
                fontSize="10"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                {timeframe} Bullish Order Block (Demand Zone)
              </text>

              {/* Supply Zone */}
              <rect
                x="30"
                y={getY(maxPrice - priceRange * 0.25)}
                width={width - 70}
                height={28}
                fill="url(#supplyZone)"
                stroke="#f43f5e"
                strokeWidth="1"
                strokeDasharray="4 2"
                rx="4"
              />
              <text
                x="40"
                y={getY(maxPrice - priceRange * 0.25) + 18}
                fill="#fb7185"
                fontSize="10"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                {timeframe} Bearish Supply Zone
              </text>
            </>
          )}

          {/* EMAs */}
          {showIndicators && (
            <>
              <polyline points={ema200Points} fill="none" stroke="#a855f7" strokeWidth="1.5" strokeOpacity="0.8" />
              <polyline points={ema50Points} fill="none" stroke="#38bdf8" strokeWidth="2" />
            </>
          )}

          {/* Render Candlesticks */}
          {candles.map((c, i) => {
            const x = 30 + i * (candleWidth + 3);
            const isGreen = c.close >= c.open;
            const bodyTop = getY(Math.max(c.open, c.close));
            const bodyBottom = getY(Math.min(c.open, c.close));
            const bodyHeight = Math.max(2, bodyBottom - bodyTop);
            const highY = getY(c.high);
            const lowY = getY(c.low);
            const centerX = x + candleWidth / 2;

            return (
              <g 
                key={i} 
                onClick={() => setLShapeCandleCount(Math.max(2, Math.min(8, candles.length - i)))}
                className="cursor-pointer hover:opacity-80"
                title={`Candle #${i + 1}: Click to select with L-Shape (${candles.length - i} candles)`}
              >
                {/* Wick */}
                <line
                  x1={centerX}
                  y1={highY}
                  x2={centerX}
                  y2={lowY}
                  stroke={isGreen ? '#10b981' : '#f43f5e'}
                  strokeWidth="1.2"
                />
                {/* Body */}
                <rect
                  x={x}
                  y={bodyTop}
                  width={candleWidth}
                  height={bodyHeight}
                  fill={isGreen ? '#10b981' : '#f43f5e'}
                  rx="1"
                />

                {/* BOS / CHOCH Annotations */}
                {c.bos && (
                  <g>
                    <line
                      x1={centerX - 10}
                      y1={highY - 8}
                      x2={centerX + 10}
                      y2={highY - 8}
                      stroke="#38bdf8"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <text x={centerX - 12} y={highY - 12} fill="#38bdf8" fontSize="9" fontWeight="bold">
                      BOS
                    </text>
                  </g>
                )}

                {/* Volume bar at bottom */}
                <rect
                  x={x}
                  y={height - 20 - (c.volume / 100) * 15}
                  width={candleWidth}
                  height={(c.volume / 100) * 15}
                  fill={isGreen ? '#10b981' : '#f43f5e'}
                  opacity="0.3"
                />
              </g>
            );
          })}

          {/* 📐 DYNAMIC 10-CANDLE MORPHING L-SHAPE SCANNER (Adapts to Uptrend, Downtrend & L-Shape) */}
          {isScannerVisible && (() => {
            const trackCount = Math.min(10, candles.length);
            const startIdx = Math.max(0, candles.length - trackCount);
            const rawSlice = candles.slice(-trackCount);
            const padded10: Candle[] = Array.from({ length: 10 }).map((_, idx) => {
              const mappedIdx = Math.min(rawSlice.length - 1, Math.max(0, idx - (10 - rawSlice.length)));
              return rawSlice[mappedIdx];
            });

            const xL = Math.max(24, 30 + startIdx * (candleWidth + 3) - 10);
            const xR = Math.min(width - 42, 30 + (candles.length - 1) * (candleWidth + 3) + candleWidth + 12);

            const slots = padded10.map((c, idx) => {
              const hi = idx === 9 ? Math.max(c.high, currentPrice) : c.high;
              const lo = idx === 9 ? Math.min(c.low, currentPrice) : c.low;
              return {
                topY: getY(hi),
                botY: getY(lo),
              };
            });

            const midYs = slots.map((s) => (s.topY + s.botY) * 0.5);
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

            const pivotRatio = maxElbowDev > 7 ? Math.max(0.28, Math.min(0.72, bestElbowIdx / 9)) : 0.5;
            const xP = xL + (xR - xL) * pivotRatio;

            let topL = Math.min(slots[0].topY, slots[1].topY, slots[2].topY) - 15;
            let botL = Math.max(slots[0].botY, slots[1].botY, slots[2].botY) + 15;

            const pStart = Math.max(1, bestElbowIdx - 1);
            const pEnd = Math.min(8, bestElbowIdx + 1);
            let topP = Infinity;
            let botP = -Infinity;
            for (let i = pStart; i <= pEnd; i++) {
              if (slots[i].topY < topP) topP = slots[i].topY;
              if (slots[i].botY > botP) botP = slots[i].botY;
            }
            topP -= 15;
            botP += 15;

            let topR = Math.min(slots[7].topY, slots[8].topY, slots[9].topY) - 16;
            let botR = Math.max(slots[7].botY, slots[8].botY, slots[9].botY) + 16;

            const minBandH = 68;
            const maxBandH = 220;
            const normalizeBand = (tVal: number, bVal: number): [number, number] => {
              const m = (tVal + bVal) * 0.5;
              const h = Math.max(minBandH, Math.min(maxBandH, bVal - tVal));
              return [m - h * 0.5, m + h * 0.5];
            };

            [topL, botL] = normalizeBand(topL, botL);
            [topP, botP] = normalizeBand(topP, botP);
            [topR, botR] = normalizeBand(topR, botR);

            // Guarantee all 10 candles + wicks stay 100% inside the morphed L-Shape envelope
            for (let i = 0; i < 10; i++) {
              const t = i / 9;
              const reqTop = slots[i].topY - 10;
              const reqBot = slots[i].botY + 10;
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

            const clampStation = (tVal: number, bVal: number): [number, number] => {
              let t = tVal;
              let b = bVal;
              const minY = 8;
              const maxY = height - 22;
              const h = Math.min(maxY - minY, Math.max(minBandH, b - t));
              if (t < minY) {
                t = minY;
                b = t + h;
              }
              if (b > maxY) {
                b = maxY;
                t = Math.max(minY, b - h);
              }
              return [t, b];
            };

            [topL, botL] = clampStation(topL, botL);
            [topP, botP] = clampStation(topP, botP);
            [topR, botR] = clampStation(topR, botR);

            scannerGeomRef.current = { xL, xP, xR, topL, botL, topP, botP, topR, botR };

            const polyPoints = `${xL.toFixed(1)},${topL.toFixed(1)} ${xP.toFixed(1)},${topP.toFixed(1)} ${xR.toFixed(1)},${topR.toFixed(1)} ${xR.toFixed(1)},${botR.toFixed(1)} ${xP.toFixed(1)},${botP.toFixed(1)} ${xL.toFixed(1)},${botL.toFixed(1)}`;

            const cornersD = [
              buildCornerArmPath(xL, topL, xL, botL, xP, topP, 24, 28),
              buildCornerArmPath(xR, topR, xP, topP, xR, botR, 28, 24),
              buildCornerArmPath(xR, botR, xR, topR, xP, botP, 24, 28),
              buildCornerArmPath(xL, botL, xP, botP, xL, topL, 28, 24),
            ].join(' ');

            const elbowsD = [
              buildCornerArmPath(xP, topP, xL, topL, xR, topR, 13, 13),
              buildCornerArmPath(xP, botP, xL, botL, xR, botR, 13, 13),
            ].join(' ');

            const midL = (topL + botL) * 0.5;
            const midP = (topP + botP) * 0.5;
            const midR = (topR + botR) * 0.5;
            const labelX = xP;
            const labelY = midP * 0.65 + ((midL + midR) * 0.5) * 0.35;
            const rawSlopeDeg = (Math.atan2(midR - midL, Math.max(80, xR - xL)) * 180) / Math.PI;
            const labelDeg = Math.max(-14, Math.min(14, rawSlopeDeg * 0.55));

            const clipId = `po-live-clip-${rawUid}`;
            const glowId = `po-live-glow-${rawUid}`;
            const beamGradId = `po-live-beam-${rawUid}`;

            return (
              <g className="pointer-events-none select-none">
                <defs>
                  <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
                    <feDropShadow dx="0" dy="0" stdDeviation="3.5" floodColor="#22d3ee" floodOpacity="0.85" />
                  </filter>
                  <linearGradient id={beamGradId} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.08" />
                    <stop offset="20%" stopColor="#22d3ee" stopOpacity="0.95" />
                    <stop offset="50%" stopColor="#67e8f9" stopOpacity="1" />
                    <stop offset="80%" stopColor="#22d3ee" stopOpacity="0.95" />
                    <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.15" />
                  </linearGradient>
                  <clipPath id={clipId}>
                    <polygon points={polyPoints} />
                  </clipPath>
                </defs>

                {/* Subtle Dynamic 10-Candle Contour Guide */}
                <polygon
                  points={polyPoints}
                  fill="rgba(34, 211, 238, 0.02)"
                  stroke="rgba(34, 211, 238, 0.34)"
                  strokeWidth="1.25"
                  strokeDasharray="6 5"
                  strokeLinejoin="round"
                />

                {/* Shape-Morphing Up-and-Down Laser Beam & Wave */}
                <g clipPath={`url(#${clipId})`}>
                  <polygon
                    ref={laserWaveRef}
                    points={`${xL},${midL} ${xP},${midP} ${xR},${midR} ${xR},${midR - 14} ${xP},${midP - 14} ${xL},${midL - 14}`}
                    fill="rgba(34, 211, 238, 0.16)"
                  />
                  <polyline
                    ref={laserLineRef}
                    points={`${xL},${midL} ${xP},${midP} ${xR},${midR}`}
                    fill="none"
                    stroke={`url(#${beamGradId})`}
                    strokeWidth="2.2"
                    filter={`url(#${glowId})`}
                  />
                </g>

                {/* Dynamic Elbow Joint Brackets */}
                <path
                  d={elbowsD}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.85"
                  filter={`url(#${glowId})`}
                />

                {/* 4 Bold Dynamic Trend-Tilted L-Shape Corner Brackets */}
                <path
                  d={cornersD}
                  fill="none"
                  stroke="#22d3ee"
                  strokeWidth="3.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  filter={`url(#${glowId})`}
                />

                {/* Crisp Center Label */}
                <text
                  x={labelX.toFixed(1)}
                  y={labelY.toFixed(1)}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  transform={`rotate(${labelDeg.toFixed(1)} ${labelX.toFixed(1)} ${labelY.toFixed(1)})`}
                  fill="#67e8f9"
                  fontSize="11"
                  fontWeight="900"
                  fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
                  letterSpacing="0.06em"
                  stroke="rgba(2, 6, 23, 0.88)"
                  strokeWidth="3"
                  paintOrder="stroke"
                >
                  SCANNING 10/2 CANDLES
                </text>
              </g>
            );
          })()}

          {/* Current Live Price Horizontal Line */}
          <line
            x1="30"
            y1={getY(currentPrice)}
            x2={width - 40}
            y2={getY(currentPrice)}
            stroke="#10b981"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <rect
            x={width - 40}
            y={getY(currentPrice) - 10}
            width="38"
            height="20"
            fill="#10b981"
            rx="4"
          />
          <text
            x={width - 38}
            y={getY(currentPrice) + 4}
            fill="#022c22"
            fontSize="9"
            fontWeight="bold"
            fontFamily="monospace"
          >
            {currentPrice.toFixed(4)}
          </text>
        </svg>
      </div>

      {/* Legend & Active Indicators */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-2 border-t border-slate-800/80">
        <div className="flex items-center gap-4">
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-sky-400"></span>
            EMA 50: <strong className="text-sky-400 font-mono">{lastCandle.ema50?.toFixed(5)}</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-0.5 bg-purple-400"></span>
            EMA 200: <strong className="text-purple-400 font-mono">{lastCandle.ema200?.toFixed(5)}</strong>
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded bg-emerald-500/30 border border-emerald-500"></span>
            Order Block (Demand)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[11px] text-slate-500">Session:</span>
          <span className="px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-medium text-[11px]">
            London / New York Overlap (High Liquidity)
          </span>
        </div>
      </div>
    </div>
  );
};
