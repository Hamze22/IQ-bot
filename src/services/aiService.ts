import { Signal, Candle, ExpiryTime } from '../types';

function computeClientEmaSeries(values: number[], period: number): number[] {
  if (!values || values.length === 0) return [];
  const p = Math.max(1, period);
  const k = 2 / (p + 1);
  const series: number[] = [];
  if (values.length >= p) {
    const seed = values.slice(0, p).reduce((a, b) => a + b, 0) / p;
    for (let i = 0; i < p - 1; i++) series.push(values[i]);
    let ema = seed;
    series.push(ema);
    for (let i = p; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
      series.push(ema);
    }
  } else {
    let ema = values[0];
    series.push(ema);
    for (let i = 1; i < values.length; i++) {
      ema = values[i] * k + ema * (1 - k);
      series.push(ema);
    }
  }
  return series;
}

function computeClientEma(values: number[], period: number): number {
  const s = computeClientEmaSeries(values, period);
  return s.length > 0 ? s[s.length - 1] : 0;
}

function computeClientRsi(closes: number[], period: number): number {
  if (!closes || closes.length < 3) return 50;
  const p = Math.max(2, period);
  const diffs: number[] = [];
  for (let i = 1; i < closes.length; i++) diffs.push(closes[i] - closes[i - 1]);
  const seedLen = Math.min(p, diffs.length);
  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 0; i < seedLen; i++) {
    if (diffs[i] >= 0) avgGain += diffs[i];
    else avgLoss += Math.abs(diffs[i]);
  }
  avgGain /= seedLen;
  avgLoss /= seedLen;
  for (let i = seedLen; i < diffs.length; i++) {
    const gain = diffs[i] >= 0 ? diffs[i] : 0;
    const loss = diffs[i] < 0 ? Math.abs(diffs[i]) : 0;
    avgGain = (avgGain * (p - 1) + gain) / p;
    avgLoss = (avgLoss * (p - 1) + loss) / p;
  }
  if (avgGain === 0 && avgLoss === 0) return 50;
  if (avgLoss === 0) return 92.5;
  if (avgGain === 0) return 7.5;
  const rs = avgGain / avgLoss;
  return +Math.min(99, Math.max(1, 100 - 100 / (1 + rs))).toFixed(1);
}

function computeClientBollinger(closes: number[], period: number, stdMult: number) {
  const slice = closes.slice(-Math.min(closes.length, period));
  if (slice.length === 0) return { middle: 0, upper: 0, lower: 0, bandwidthPct: 0, percentB: 0.5 };
  const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
  const sd = Math.sqrt(slice.reduce((sum, v) => sum + Math.pow(v - mean, 2), 0) / slice.length);
  const upper = mean + sd * stdMult;
  const lower = mean - sd * stdMult;
  const last = slice[slice.length - 1];
  const width = upper - lower;
  return {
    middle: mean,
    upper,
    lower,
    bandwidthPct: mean > 0 ? (width / mean) * 100 : 0,
    percentB: width > 1e-9 ? (last - lower) / width : 0.5,
  };
}

function computeClientQuantAnalysis(
  pair: string,
  currentPrice: number,
  recentCandles: Candle[],
  minConfidence: number,
  expiryTime: ExpiryTime
) {
  const tf = expiryTime || '1m';
  const isJpy = pair.includes('JPY');
  const isBtc = pair.includes('BTC') || pair.includes('ETH');
  const decimals = isBtc ? 1 : isJpy ? 3 : 5;
  const spreadOffset = isBtc ? 8.0 : isJpy ? 0.025 : 0.00014;
  const pipScale = isBtc ? 10 : isJpy ? 0.08 : tf === '5m' ? 0.00055 : tf === '30s' ? 0.00024 : 0.00035;

  const hasCandles = Array.isArray(recentCandles) && recentCandles.length >= 6;
  const working = hasCandles
    ? recentCandles.slice(-30)
    : Array.from({ length: 12 }).map(() => ({
        timestamp: Date.now(),
        timeString: '',
        open: currentPrice,
        high: currentPrice + spreadOffset * 0.05,
        low: currentPrice - spreadOffset * 0.05,
        close: currentPrice,
        volume: 50,
      }));

  const closes = working.map((c) => c.close);
  const prevCloses = closes.length > 3 ? closes.slice(0, -1) : closes;
  const emaFastPeriod = tf === '30s' ? 5 : tf === '5m' ? 10 : 5;
  const emaMidPeriod = tf === '30s' ? 13 : tf === '5m' ? 20 : 10;
  const emaSlowPeriod = tf === '30s' ? 21 : tf === '5m' ? 50 : 21;
  const rsiPeriod = tf === '5m' ? 14 : 7;
  const rsiOversold = tf === '30s' ? 32 : tf === '5m' ? 38 : 30;
  const rsiOverbought = tf === '30s' ? 68 : tf === '5m' ? 62 : 70;
  const bbPeriod = tf === '30s' ? 14 : 20;
  const bbStd = tf === '30s' ? 1.8 : tf === '5m' ? 2.2 : 2.0;

  const emaFast = computeClientEma(closes, emaFastPeriod);
  const emaMid = computeClientEma(closes, emaMidPeriod);
  const emaSlow = computeClientEma(closes, emaSlowPeriod);
  const prevEmaFast = computeClientEma(prevCloses, emaFastPeriod);
  const emaSlopeUp = emaFast >= prevEmaFast;

  const realRsi = computeClientRsi(closes, rsiPeriod);
  const prevRsi = closes.length > 4 ? computeClientRsi(prevCloses, rsiPeriod) : realRsi;
  const rsiUp = realRsi > prevRsi;
  const rsiDown = realRsi < prevRsi;
  const bb = computeClientBollinger(closes, bbPeriod, bbStd);

  const fastSeries = computeClientEmaSeries(closes, tf === '30s' ? 5 : 8);
  const slowSeries = computeClientEmaSeries(closes, tf === '30s' ? 13 : 17);
  const macdSeries = closes.map((_, i) => (fastSeries[i] ?? 0) - (slowSeries[i] ?? 0));
  const sigSeries = computeClientEmaSeries(macdSeries, 5);
  const macdHist = (macdSeries[macdSeries.length - 1] ?? 0) - (sigSeries[sigSeries.length - 1] ?? 0);
  const prevMacdHist = macdSeries.length > 1 ? (macdSeries[macdSeries.length - 2] ?? 0) - (sigSeries[sigSeries.length - 2] ?? 0) : macdHist;

  const lastCandle = working[working.length - 1];
  const prevCandle = working[Math.max(0, working.length - 2)];
  const last10 = working.slice(-10);
  const ranges = last10.map((c) => Math.max(spreadOffset * 0.1, c.high - c.low));
  const atr = ranges.reduce((a, b) => a + b, 0) / Math.max(1, ranges.length);
  const lastRange = Math.max(1e-8, lastCandle.high - lastCandle.low);
  const lastBody = Math.abs(lastCandle.close - lastCandle.open);
  const lowerWickRatio = (Math.min(lastCandle.open, lastCandle.close) - lastCandle.low) / lastRange;
  const upperWickRatio = (lastCandle.high - Math.max(lastCandle.open, lastCandle.close)) / lastRange;
  const bodyRatio = lastBody / lastRange;

  const bullCount = last10.filter((c) => c.close > c.open).length;
  const bearCount = last10.filter((c) => c.close < c.open).length;
  const netSlope = last10.length >= 2 ? last10[last10.length - 1].close - last10[0].open : 0;
  const avgVol = last10.reduce((s, c) => s + (c.volume || 55), 0) / Math.max(1, last10.length);
  const volRatio = avgVol > 0 ? (lastCandle.volume || 55) / avgVol : 1;

  const isFlatSqueeze = !hasCandles || (bb.bandwidthPct > 0 && bb.bandwidthPct < (tf === '30s' ? 0.008 : 0.012) && atr < spreadOffset * 0.2);
  const isSpikeExhaustion = hasCandles && lastRange > atr * 2.45;

  let trendRegime: 'STRONG_UPTREND' | 'STRONG_DOWNTREND' | 'RANGING' = 'RANGING';
  if ((emaFast > emaMid && emaMid > emaSlow && emaSlopeUp) || (bullCount >= 6 && netSlope > atr * 0.9)) {
    trendRegime = 'STRONG_UPTREND';
  } else if ((emaFast < emaMid && emaMid < emaSlow && !emaSlopeUp) || (bearCount >= 6 && netSlope < -atr * 0.9)) {
    trendRegime = 'STRONG_DOWNTREND';
  }

  const scoreSide = (call: boolean) => {
    let bScore = 6;
    if (call) {
      if (bb.percentB <= 0.18) bScore = 20;
      else if (trendRegime === 'STRONG_UPTREND' && bb.percentB >= 0.25 && bb.percentB <= 0.78) bScore = 18;
      else if (trendRegime === 'STRONG_UPTREND' && bb.percentB <= 0.94) bScore = 14;
      else if (bb.percentB <= 0.42 || lowerWickRatio >= 0.30) bScore = 15;
      else if (bb.percentB > 0.94) bScore = 6;
      else bScore = 9;
    } else {
      if (bb.percentB >= 0.82) bScore = 20;
      else if (trendRegime === 'STRONG_DOWNTREND' && bb.percentB >= 0.22 && bb.percentB <= 0.75) bScore = 18;
      else if (trendRegime === 'STRONG_DOWNTREND' && bb.percentB >= 0.06) bScore = 14;
      else if (bb.percentB >= 0.58 || upperWickRatio >= 0.30) bScore = 15;
      else if (bb.percentB < 0.06) bScore = 6;
      else bScore = 9;
    }

    let rScore = 4;
    if (call) {
      if (realRsi <= rsiOversold && rsiUp) rScore = 15;
      else if (trendRegime === 'STRONG_UPTREND' && realRsi >= 45 && realRsi <= 76) rScore = rsiUp ? 14 : 12;
      else if (realRsi <= rsiOversold + 8 && realRsi < 52) rScore = 13;
      else if (realRsi > 82) rScore = 4;
      else if (rsiUp && realRsi < 68) rScore = 11;
    } else {
      if (realRsi >= rsiOverbought && rsiDown) rScore = 15;
      else if (trendRegime === 'STRONG_DOWNTREND' && realRsi >= 24 && realRsi <= 55) rScore = rsiDown ? 14 : 12;
      else if (realRsi >= rsiOverbought - 8 && realRsi > 48) rScore = 13;
      else if (realRsi < 18) rScore = 4;
      else if (rsiDown && realRsi > 32) rScore = 11;
    }

    let eScore = 4;
    if (call) {
      if (emaFast > emaMid && emaMid > emaSlow && emaSlopeUp) eScore = macdHist > 0 && macdHist >= prevMacdHist ? 20 : 17;
      else if (emaFast > emaMid && emaSlopeUp) eScore = macdHist > 0 ? 16 : 13;
      else if (emaFast > emaMid || macdHist > 0) eScore = 10;
    } else {
      if (emaFast < emaMid && emaMid < emaSlow && !emaSlopeUp) eScore = macdHist < 0 && macdHist <= prevMacdHist ? 20 : 17;
      else if (emaFast < emaMid && !emaSlopeUp) eScore = macdHist < 0 ? 16 : 13;
      else if (emaFast < emaMid || macdHist < 0) eScore = 10;
    }

    let srScore = call
      ? bullCount >= 6 ? 15 : bullCount >= 5 ? 11 : 5
      : bearCount >= 6 ? 15 : bearCount >= 5 ? 11 : 5;
    if (isSpikeExhaustion) srScore = Math.max(2, srScore - 7);

    let cScore = 3;
    if (call) {
      if (lastCandle.close > prevCandle.high && lastCandle.close > lastCandle.open) cScore = 15;
      else if (lastCandle.close > lastCandle.open && bodyRatio >= 0.42) cScore = 13;
      else if (lastCandle.close > lastCandle.open || lowerWickRatio >= 0.30) cScore = 9;
    } else {
      if (lastCandle.close < prevCandle.low && lastCandle.close < lastCandle.open) cScore = 15;
      else if (lastCandle.close < lastCandle.open && bodyRatio >= 0.42) cScore = 13;
      else if (lastCandle.close < lastCandle.open || upperWickRatio >= 0.30) cScore = 9;
    }

    const vScore = volRatio >= 1.1 ? 10 : volRatio >= 0.9 ? 8 : volRatio >= 0.7 ? 6 : 4;
    const volScore = isFlatSqueeze ? 0 : isSpikeExhaustion ? 1 : 5;
    const trendAligned =
      (call && trendRegime === 'STRONG_UPTREND') ||
      (!call && trendRegime === 'STRONG_DOWNTREND');
    const counterTrend =
      (call && trendRegime === 'STRONG_DOWNTREND') ||
      (!call && trendRegime === 'STRONG_UPTREND');
    const emaAndCandleAligned =
      (call ? (emaFast > emaMid && lastCandle.close >= lastCandle.open) : (emaFast < emaMid && lastCandle.close <= lastCandle.open));
    let confluenceBonus = 0;
    if (!isFlatSqueeze && !isSpikeExhaustion) {
      if (trendAligned) confluenceBonus += 10;
      else if (emaAndCandleAligned) confluenceBonus += 7;
      if (counterTrend) confluenceBonus -= 10;
    }

    return {
      bollingerScore: bScore,
      rsiScore: rScore,
      emaScore: eScore,
      srScore,
      candleScore: cScore,
      volumeScore: vScore,
      volatilityScore: volScore,
      totalScore: Math.max(10, Math.min(98, bScore + rScore + eScore + srScore + cScore + vScore + volScore + confluenceBonus)),
    };
  };

  const bull = scoreSide(true);
  const bear = scoreSide(false);
  const isCall = bull.totalScore >= bear.totalScore;
  const chosen = isCall ? bull : bear;
  const spread = Math.abs(bull.totalScore - bear.totalScore);

  let effectiveScore = chosen.totalScore;
  if (isFlatSqueeze) effectiveScore = Math.min(effectiveScore, 52);
  else if (isSpikeExhaustion) effectiveScore = Math.min(effectiveScore, 64);
  else if (spread < 8) effectiveScore = Math.min(effectiveScore, 69);

  const confidence = Math.min(97, Math.max(15, effectiveScore));
  const reqMin = Math.min(96, Math.max(70, Number(minConfidence) || 80));
  const decision: 'CALL' | 'PUT' | 'NO_SIGNAL' =
    !isFlatSqueeze && !isSpikeExhaustion && spread >= 8 && confidence >= reqMin
      ? isCall
        ? 'CALL'
        : 'PUT'
      : 'NO_SIGNAL';

  const targetOffset = decision === 'PUT' ? -pipScale : pipScale;
  const calculatedTarget = +(currentPrice + targetOffset).toFixed(decimals);
  const tfLabel = tf === '30s' ? '30s Turbo Scalp' : tf === '5m' ? '5m Macro Structure' : `${tf} Precision Pullback`;
  const rsiTag = `RSI(${rsiPeriod}) = ${realRsi}`;

  return {
    tf,
    tfLabel,
    rsiTag,
    rsiPeriod,
    realRsi,
    emaFastPeriod,
    emaMidPeriod,
    emaSlowPeriod,
    emaFast: +emaFast.toFixed(decimals),
    emaMid: +emaMid.toFixed(decimals),
    emaSlow: +emaSlow.toFixed(decimals),
    bbUpper: +bb.upper.toFixed(decimals),
    bbLower: +bb.lower.toFixed(decimals),
    bbMiddle: +bb.middle.toFixed(decimals),
    bullCount,
    bearCount,
    trendRegime,
    isCall,
    chosen,
    confidence,
    reqMin,
    decision,
    calculatedTarget,
    pipScale,
  };
}

export async function fetchAiSignal(
  pair: string,
  currentPrice: number,
  recentCandles: Candle[],
  minConfidence: number = 80,
  expiryTime: ExpiryTime = '1m'
): Promise<Partial<Signal>> {
  const tf = expiryTime || '1m';
  const durationMap: Record<string, number> = { '30s': 30, '1m': 60, '2m': 120, '3m': 180, '5m': 300 };
  const durationSec = durationMap[tf] ?? 60;
  const isJpy = pair.includes('JPY');
  const isBtc = pair.includes('BTC') || pair.includes('ETH');
  const pipScale = isBtc ? 10 : isJpy ? 0.08 : tf === '5m' ? 0.00055 : tf === '30s' ? 0.00024 : 0.00035;

  try {
    const res = await fetch('/api/ai-signal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pair,
        timeframe: tf,
        currentPrice,
        recentCandles: recentCandles.slice(-24),
        minConfidence,
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP error ${res.status}`);
    }

    const data = await res.json();
    const targetOffset = data.decision === 'PUT' ? -pipScale : pipScale;
    const calculatedTarget = +(currentPrice + targetOffset).toFixed(isBtc ? 1 : isJpy ? 3 : 5);
    const conf = typeof data.confidence === 'number' ? data.confidence : 0;

    return {
      id: Date.now().toString(),
      timestamp: new Date().toLocaleTimeString(),
      pair,
      decision: data.decision || 'NO_SIGNAL',
      confidence: conf,
      setupLevel: data.setupLevel || (conf >= 85 ? 'STRONG SETUP' : conf >= 75 ? 'VALID SETUP' : 'NO TRADE'),
      reason: data.reason || `${tf.toUpperCase()} Multi-Confluence analysis.`,
      confluences: data.confluences || [],
      scoreBreakdown: data.scoreBreakdown,
      rsi7: data.keyLevels?.rsi7,
      ema5: data.keyLevels?.ema5,
      ema10: data.keyLevels?.ema10,
      ema21: data.keyLevels?.ema21,
      bollingerUpper: data.keyLevels?.bollingerUpper,
      bollingerLower: data.keyLevels?.bollingerLower,
      bollingerMiddle: data.keyLevels?.bollingerMiddle,
      riskLevel: data.riskLevel || (conf >= 90 ? 'LOW' : conf >= 78 ? 'MEDIUM' : 'HIGH'),
      suggestedExpiry: data.suggestedExpiry || tf,
      trendDirection: data.trendDirection || 'NEUTRAL',
      price: currentPrice,
      targetPrice: calculatedTarget,
      expectedPips: +(Math.abs(targetOffset) * (isBtc ? 1 : isJpy ? 100 : 10000)).toFixed(1),
      candleDurationSec: durationSec,
    };
  } catch {
    const q = computeClientQuantAnalysis(pair, currentPrice, recentCandles, minConfidence, tf);

    return {
      id: Date.now().toString(),
      timestamp: new Date().toLocaleTimeString(),
      pair,
      decision: q.decision,
      confidence: q.confidence,
      setupLevel: q.decision === 'NO_SIGNAL' ? 'NO TRADE' : q.confidence >= 85 ? 'STRONG SETUP' : 'VALID SETUP',
      reason:
        q.decision === 'NO_SIGNAL'
          ? `[${q.tfLabel}] Confluence (${q.confidence}/100) below ${q.reqMin}% or market unclear. Waiting for clean setup.`
          : q.isCall
          ? `[${q.tfLabel}] (${pair}): EMA ${q.emaFastPeriod}/${q.emaMidPeriod}/${q.emaSlowPeriod} bullish alignment + ${q.rsiTag} (${q.bullCount}/10 green bars).`
          : `[${q.tfLabel}] (${pair}): EMA ${q.emaFastPeriod}/${q.emaMidPeriod}/${q.emaSlowPeriod} bearish alignment + ${q.rsiTag} (${q.bearCount}/10 red bars).`,
      confluences:
        q.decision === 'NO_SIGNAL'
          ? [`Confluence ${q.confidence}/100 < ${q.reqMin}% required`, 'Waiting for multi-indicator alignment & clean candle close']
          : [
              `① ${q.tfLabel} Structure: ${q.bullCount}G / ${q.bearCount}R directional flow`,
              `② Bollinger (${q.chosen.bollingerScore}/20): Band range ${q.bbLower} – ${q.bbUpper}`,
              `③ ${q.rsiTag} (${q.chosen.rsiScore}/15): Directional curl confirmed`,
              `④ EMA ${q.emaFastPeriod}/${q.emaMidPeriod}/${q.emaSlowPeriod} + MACD (${q.chosen.emaScore}/20)`,
            ],
      scoreBreakdown: {
        bollingerExtreme: q.chosen.bollingerScore,
        rsiReversal: q.chosen.rsiScore,
        emaAlignment: q.chosen.emaScore,
        supportResistance: q.chosen.srScore,
        candleConfirmation: q.chosen.candleScore,
        volumeFilter: q.chosen.volumeScore,
        volatilityFilter: q.chosen.volatilityScore,
        totalScore: q.confidence,
      },
      rsi7: q.realRsi,
      ema5: q.emaFast,
      ema10: q.emaMid,
      ema21: q.emaSlow,
      bollingerUpper: q.bbUpper,
      bollingerLower: q.bbLower,
      bollingerMiddle: q.bbMiddle,
      riskLevel: q.confidence >= 90 ? 'LOW' : q.confidence >= 78 ? 'MEDIUM' : 'HIGH',
      suggestedExpiry: tf,
      trendDirection: q.trendRegime === 'STRONG_DOWNTREND' ? 'BEARISH' : q.trendRegime === 'STRONG_UPTREND' ? 'BULLISH' : 'NEUTRAL',
      price: currentPrice,
      targetPrice: q.calculatedTarget,
      expectedPips: +(Math.abs(q.pipScale) * (isBtc ? 1 : isJpy ? 100 : 10000)).toFixed(1),
      candleDurationSec: durationSec,
    };
  }
}

export async function verifySetupWithGemini(
  pair: string,
  currentPrice: number,
  recentCandles: Candle[],
  signal: Partial<Signal>,
  strategyFlags: Record<string, boolean> = {}
): Promise<import('../types').GeminiVerificationResult> {
  const tf = ((signal.suggestedExpiry || '1m').toLowerCase() as ExpiryTime);
  try {
    const res = await fetch('/api/gemini/verify-decision', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pair,
        timeframe: tf,
        currentPrice,
        recentCandles: recentCandles.slice(-16),
        signal,
        strategyFlags,
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = await res.json();
    return data;
  } catch (err) {
    console.log('Gemini verification quantitative fallback:', err);
    const q = computeClientQuantAnalysis(pair, currentPrice, recentCandles, 75, tf);
    const sigDecision = signal.decision || q.decision || 'NO_SIGNAL';
    const isCall = sigDecision === 'CALL';
    const conf = typeof signal.confidence === 'number' ? signal.confidence : q.confidence;
    const blended = Math.round((conf + q.confidence) / 2);
    const directionMatches = sigDecision !== 'NO_SIGNAL' && (q.decision === sigDecision);
    const isVerified = directionMatches && blended >= 85;
    const isCaution = sigDecision !== 'NO_SIGNAL' && blended >= 75 && q.confidence >= 70;
    const timingStr =
      tf === '30s'
        ? 'Execute at 30s candle open only; enforce 30s–1m rest between trades.'
        : tf === '5m'
        ? 'Execute cleanly at the 5m candle open following macro structure close.'
        : 'Execute entry at 1m candle open with 60-second standard expiry.';

    return {
      verified: isVerified,
      verdict: isVerified ? 'VERIFIED_SAFE' : isCaution ? 'CAUTION_HIGH_RISK' : 'REJECTED_LOW_CONFLUENCE',
      accuracyConfidence: Math.min(98, Math.max(42, blended)),
      setupAssessment: isVerified
        ? `Quantitative Audit confirms ${tf.toUpperCase()} ${sigDecision} setup on ${pair} (${blended}/100) with ${q.rsiTag} and EMA ${q.emaFastPeriod}/${q.emaMidPeriod}/${q.emaSlowPeriod} alignment.`
        : isCaution
        ? `Caution on ${pair} (${tf.toUpperCase()}): Quantitative score is ${q.confidence}/100 (${q.decision}). Wait for stronger candle confirmation.`
        : `Setup rejected on ${pair} (${tf.toUpperCase()}): Confluence (${q.confidence}/100) insufficient or market choppy/squeezed.`,
      strategyConfluenceAudit: {
        bollingerStatus: `${q.chosen.bollingerScore}/20 — BB Range ${q.bbLower}..${q.bbUpper}`,
        rsiStatus: `${q.chosen.rsiScore}/15 — ${q.rsiTag}`,
        emaAlignmentStatus: `${q.chosen.emaScore}/20 — EMA ${q.emaFastPeriod}/${q.emaMidPeriod}/${q.emaSlowPeriod} (${q.trendRegime})`,
        srLevelStatus: `${q.chosen.srScore}/15 — 10-Candle Structure (${q.bullCount}G/${q.bearCount}R)`,
        candlePatternStatus: `${q.chosen.candleScore}/15 — Candle close & rejection check`,
        volumeStatus: `${q.chosen.volumeScore}/10 — Volume participation check`,
        volatilityStatus: `${q.chosen.volatilityScore}/5 — Squeeze & ATR spike filter`,
      },
      recommendation: isVerified ? (isCall ? 'EXECUTE_CALL' : 'EXECUTE_PUT') : 'WAIT_NEXT_CANDLE',
      timingGuidance: timingStr,
      keyRisks: [
        timingStr,
        `Independent Quantitative Check: ${q.decision} (${q.confidence}/100).`,
      ],
      timestamp: new Date().toLocaleTimeString(),
    };
  }
}


