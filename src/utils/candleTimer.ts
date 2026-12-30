import { ExpiryTime } from '../types';

/**
 * Returns the exact total duration in seconds for a given timeframe.
 * - '30s' -> 30
 * - '1m'  -> 60
 * - '5m'  -> 300
 */
export function getTimeframeSeconds(expiryTime: ExpiryTime | string = '1m'): number {
  const tf = String(expiryTime || '1m').trim().toLowerCase();
  if (tf === '5s' || tf === 's5') return 5;
  if (tf === '10s' || tf === 's10') return 10;
  if (tf === '15s' || tf === 's15') return 15;
  if (tf === '30s' || tf === 's30') return 30;
  if (tf === '1m' || tf === 'm1' || tf === '60s') return 60;
  if (tf === '2m' || tf === 'm2') return 120;
  if (tf === '3m' || tf === 'm3') return 180;
  if (tf === '5m' || tf === 'm5') return 300;
  if (tf === '15m' || tf === 'm15') return 900;
  return 60;
}

/**
 * Calculates exact real-time seconds remaining in the current wall-clock candle interval.
 * - 30s: 30 down to 1
 * - 1m:  60 down to 1
 * - 5m:  300 down to 1
 */
export function getRealtimeCandleSeconds(expiryTime: ExpiryTime | string = '1m'): number {
  const durationSec = getTimeframeSeconds(expiryTime);
  const epochSec = Math.floor(Date.now() / 1000);
  const rem = durationSec - (epochSec % durationSec);
  return rem <= 0 || rem > durationSec ? durationSec : rem;
}

/**
 * Formats seconds into MM:SS string e.g. 00:30, 01:00, 05:00
 */
export function formatCandleTimer(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  const mStr = m < 10 ? `0${m}` : `${m}`;
  const sStr = s < 10 ? `0${s}` : `${s}`;
  return `${mStr}:${sStr}`;
}

/**
 * Gets unique candle timestamp identifier (ms) for current wall-clock candle.
 * - 30s -> 30,000ms bucket
 * - 1m  -> 60,000ms bucket
 * - 5m  -> 300,000ms bucket
 */
export function getCurrentCandleId(expiryTime: ExpiryTime | string = '1m'): number {
  const ms = Date.now();
  const intervalMs = getTimeframeSeconds(expiryTime) * 1000;
  return Math.floor(ms / intervalMs) * intervalMs;
}

export interface LoadingTimeRange {
  minSec: number;
  maxSec: number;
  label: string;
}

export function getLoadingRangeSeconds(expiryTime: ExpiryTime | string = '1m'): LoadingTimeRange {
  const tf = String(expiryTime || '1m').trim().toLowerCase();
  if (tf === '30s' || tf === 's30') {
    return { minSec: 3, maxSec: 5, label: '3–5s Sync' };
  }
  if (tf === '5m' || tf === 'm5') {
    return { minSec: 6, maxSec: 9, label: '6–9s Sync' };
  }
  if (tf === '2m' || tf === 'm2') {
    return { minSec: 4, maxSec: 7, label: '4–7s Sync' };
  }
  if (tf === '3m' || tf === 'm3') {
    return { minSec: 5, maxSec: 8, label: '5–8s Sync' };
  }
  return { minSec: 4, maxSec: 6, label: '4–6s Sync' };
}

/**
 * Picks a randomized integer duration (in seconds) within the timeframe's loading sync range.
 */
export function pickLoadingDurationSeconds(expiryTime: ExpiryTime | string = '1m'): number {
  const { minSec, maxSec } = getLoadingRangeSeconds(expiryTime);
  return Math.floor(Math.random() * (maxSec - minSec + 1)) + minSec;
}

export interface CandleCadenceGap {
  skipCandles: 2 | 3;
  candleSeconds: number;
  restSeconds: number;
  totalCycleSeconds: number;
}

/**
 * Computes inter-trade cadence across ALL timeframes (30s, 1m, 2m, 3m, 5m):
 * - ~72% of trades execute every 2 candles (1 candle active + 1 rest candle)
 * - ~28% of trades execute every 3 candles (1 candle active + 2 rest candles)
 */
export function pickCandleCadenceGap(expiryTime: ExpiryTime | string = '1m'): CandleCadenceGap {
  const candleSeconds = getTimeframeSeconds(expiryTime);
  const skipCandles: 2 | 3 = Math.random() < 0.72 ? 2 : 3;
  const restSeconds = (skipCandles - 1) * candleSeconds;
  const totalCycleSeconds = skipCandles * candleSeconds;
  return { skipCandles, candleSeconds, restSeconds, totalCycleSeconds };
}
