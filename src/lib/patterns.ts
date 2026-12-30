/**
 * Deterministic chart-pattern engine. Runs over every token's real 7-day
 * history and compares each chart against BTC and an equal-weight market index.
 * The "swarm" is a set of specialist agents, each owning one pattern family.
 */
import type { MarketCoin } from "./market";

export type Bias = "bear" | "bull" | "neutral";
export type PatternHit = { name: string; bias: Bias };
export type CoinRead = {
  id: string; symbol: string; name: string;
  ret7: number; ret24: number; vol: number; corrBtc: number; beta: number; rangePos: number;
  patterns: PatternHit[]; risk: number; upside: number;
};
export type AgentReport = { agent: string; role: string; findings: string[]; count: number };
export type MarketRead = {
  analysed: number; breadthUp: number; indexRet7: number; indexRet24: number; btcRet24: number;
  reads: CoinRead[]; atRisk: CoinRead[]; upside: CoinRead[]; agents: AgentReport[];
  patternCounts: Record<string, number>;
};

export const PATTERN_LIBRARY: { name: string; bias: Bias; rule: string }[] = [
  { name: "Double top", bias: "bear", rule: "two peaks within 3%, trough ≥4% below, price back under trough" },
  { name: "Double bottom", bias: "bull", rule: "two lows within 3%, peak ≥4% above, price back over peak" },
  { name: "Breakdown", bias: "bear", rule: "close below the low of the first 85% of the window" },
  { name: "Breakout", bias: "bull", rule: "close above the high of the first 85% of the window" },
  { name: "Lower highs", bias: "bear", rule: "three consecutive segment highs declining" },
  { name: "Higher lows", bias: "bull", rule: "three consecutive segment lows rising" },
  { name: "Blow-off reversal", bias: "bear", rule: "≥15% run to a mid-window peak, then ≥8% off the peak" },
  { name: "Capitulation", bias: "bear", rule: "last ~24 samples down more than 10%" },
  { name: "Volatility squeeze", bias: "neutral", rule: "recent volatility under half of earlier volatility" },
  { name: "High beta to BTC", bias: "bear", rule: "correlation > 0.7 and beta > 1.3 while BTC weakens" },
  { name: "Bullish divergence", bias: "bull", rule: "rising while the market index falls" },
  { name: "Bearish divergence", bias: "bear", rule: "falling while the market index rises" },
];

const N = 48;
function resample(s: number[]): number[] {
  if (s.length < 2) return [];
  return Array.from({ length: N }, (_, i) => s[Math.round((i / (N - 1)) * (s.length - 1))]!);
}
const rets = (s: number[]) => s.slice(1).map((v, i) => Math.log(v / (s[i]! || v)) || 0);
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const std = (a: number[]) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
function corrBeta(a: number[], b: number[]) {
  const ma = mean(a), mb = mean(b);
  let cov = 0, va = 0, vb = 0;
  for (let i = 0; i < a.length; i++) { cov += (a[i]! - ma) * (b[i]! - mb); va += (a[i]! - ma) ** 2; vb += (b[i]! - mb) ** 2; }
  return { corr: cov / Math.sqrt(va * vb || 1), beta: cov / (vb || 1) };
}

export function seriesOf(c: MarketCoin): number[] {
  const s = c.ohlc_7d?.length ? c.ohlc_7d.map((k) => k.c) : c.sparkline_in_7d?.price ?? [];
  return s.filter((v) => Number.isFinite(v) && v > 0);
}

function detect(s: number[], idx: number[], btcR: number[], btcRet24: number, r: number[]): PatternHit[] {
  const hits: PatternHit[] = [];
  const last = s[s.length - 1]!;
  const head = s.slice(0, Math.floor(s.length * 0.85));
  if (last < Math.min(...head)) hits.push({ name: "Breakdown", bias: "bear" });
  if (last > Math.max(...head)) hits.push({ name: "Breakout", bias: "bull" });
  const seg = [0, 1, 2].map((k) => s.slice(Math.floor((k * s.length) / 3), Math.floor(((k + 1) * s.length) / 3)));
  const hi = seg.map((x) => Math.max(...x)), lo = seg.map((x) => Math.min(...x));
  if (hi[0]! > hi[1]! && hi[1]! > hi[2]!) hits.push({ name: "Lower highs", bias: "bear" });
  if (lo[0]! < lo[1]! && lo[1]! < lo[2]!) hits.push({ name: "Higher lows", bias: "bull" });
  // Peaks/troughs on the resampled series.
  const peaks: number[] = [], troughs: number[] = [];
  for (let i = 2; i < s.length - 2; i++) {
    if (s[i]! >= Math.max(s[i - 1]!, s[i - 2]!, s[i + 1]!, s[i + 2]!)) peaks.push(i);
    if (s[i]! <= Math.min(s[i - 1]!, s[i - 2]!, s[i + 1]!, s[i + 2]!)) troughs.push(i);
  }
  const top = [...peaks].sort((a, b) => s[b]! - s[a]!).slice(0, 2).sort((a, b) => a - b);
  if (top.length === 2 && top[1]! - top[0]! > 5) {
    const [p1, p2] = [s[top[0]!]!, s[top[1]!]!];
    const trough = Math.min(...s.slice(top[0]!, top[1]!));
    if (Math.abs(p1 / p2 - 1) < 0.03 && trough < Math.min(p1, p2) * 0.96 && last < trough) hits.push({ name: "Double top", bias: "bear" });
  }
  const bot = [...troughs].sort((a, b) => s[a]! - s[b]!).slice(0, 2).sort((a, b) => a - b);
  if (bot.length === 2 && bot[1]! - bot[0]! > 5) {
    const [t1, t2] = [s[bot[0]!]!, s[bot[1]!]!];
    const peak = Math.max(...s.slice(bot[0]!, bot[1]!));
    if (Math.abs(t1 / t2 - 1) < 0.03 && peak > Math.max(t1, t2) * 1.04 && last > peak) hits.push({ name: "Double bottom", bias: "bull" });
  }
  const maxI = s.indexOf(Math.max(...s));
  if (maxI > s.length * 0.25 && maxI < s.length * 0.85 && s[maxI]! / Math.min(...s.slice(0, maxI + 1)) > 1.15 && last < s[maxI]! * 0.92) hits.push({ name: "Blow-off reversal", bias: "bear" });
  const tail = s.slice(-Math.max(3, Math.round(s.length / 7)));
  if (last / tail[0]! - 1 < -0.1) hits.push({ name: "Capitulation", bias: "bear" });
  const early = std(r.slice(0, Math.floor(r.length * 0.66))), late = std(r.slice(Math.floor(r.length * 0.66)));
  if (early > 0 && late < early * 0.5) hits.push({ name: "Volatility squeeze", bias: "neutral" });
  if (btcR.length === r.length) {
    const { corr, beta } = corrBeta(r, btcR);
    if (corr > 0.7 && beta > 1.3 && btcRet24 < 0) hits.push({ name: "High beta to BTC", bias: "bear" });
  }
  const idxRet = idx.length ? idx[idx.length - 1]! / idx[0]! - 1 : 0;
  const ret = last / s[0]! - 1;
  if (ret > 0.03 && idxRet < -0.02) hits.push({ name: "Bullish divergence", bias: "bull" });
  if (ret < -0.03 && idxRet > 0.02) hits.push({ name: "Bearish divergence", bias: "bear" });
  return hits;
}

export function analyseMarket(coins: MarketCoin[]): MarketRead {
  const usable = coins.map((c) => ({ c, s: resample(seriesOf(c)) })).filter((x) => x.s.length === N);
  const btc = usable.find((x) => x.c.symbol === "btc");
  const btcR = btc ? rets(btc.s) : [];
  const btcRet24 = btc ? btc.s[N - 1]! / btc.s[N - 8]! - 1 : 0;
  // Equal-weight index of the top 300 by cap, each normalised to 1 at the start.
  const idx = Array.from({ length: N }, (_, i) => mean(usable.slice(0, 300).map((x) => x.s[i]! / x.s[0]!)));
  const idxR = rets(idx);
  const counts: Record<string, number> = {};
  const reads: CoinRead[] = usable.map(({ c, s }) => {
    const r = rets(s);
    const { corr, beta } = idxR.length ? corrBeta(r, btcR.length ? btcR : idxR) : { corr: 0, beta: 0 };
    const patterns = detect(s, idx, btcR, btcRet24, r);
    patterns.forEach((p) => (counts[p.name] = (counts[p.name] ?? 0) + 1));
    const min = Math.min(...s), max = Math.max(...s);
    const rangePos = (s[N - 1]! - min) / (max - min || 1);
    const bears = patterns.filter((p) => p.bias === "bear").length, bulls = patterns.filter((p) => p.bias === "bull").length;
    const ret24 = (c.price_change_percentage_24h_in_currency ?? 0) / 100;
    const vol = std(r);
    const risk = Math.max(0, Math.min(100, Math.round(bears * 18 - bulls * 10 + Math.max(0, beta - 1) * 12 * (btcRet24 < 0 ? 1.5 : 0.6) + (ret24 < 0 ? Math.min(20, -ret24 * 150) : 0) + vol * 400 + (rangePos < 0.2 ? 10 : 0))));
    const upside = Math.max(0, Math.min(100, Math.round(bulls * 20 - bears * 12 + (rangePos > 0.8 ? 10 : 0) + (ret24 > 0 ? Math.min(20, ret24 * 150) : 0))));
    return { id: c.id, symbol: c.symbol.toUpperCase(), name: c.name, ret7: s[N - 1]! / s[0]! - 1, ret24, vol, corrBtc: corr, beta, rangePos, patterns, risk, upside };
  });
  const atRisk = [...reads].filter((r) => r.patterns.some((p) => p.bias === "bear")).sort((a, b) => b.risk - a.risk).slice(0, 12);
  const upside = [...reads].filter((r) => r.patterns.some((p) => p.bias === "bull")).sort((a, b) => b.upside - a.upside).slice(0, 8);
  const by = (name: string) => reads.filter((r) => r.patterns.some((p) => p.name === name));
  const list = (rs: CoinRead[], n = 5) => rs.slice(0, n).map((r) => r.symbol).join(", ") || "none";
  const highBeta = [...reads].filter((r) => r.corrBtc > 0.6).sort((a, b) => b.beta - a.beta);
  const lowCorr = [...reads].filter((r) => Math.abs(r.corrBtc) < 0.2);
  const squeeze = by("Volatility squeeze");
  const agents: AgentReport[] = [
    { agent: "Trend Scout", role: "trend", count: by("Lower highs").length + by("Higher lows").length, findings: [`${by("Lower highs").length} charts printing lower highs (${list(by("Lower highs"))})`, `${by("Higher lows").length} charts building higher lows (${list(by("Higher lows"))})`] },
    { agent: "Reversal Hunter", role: "reversal", count: by("Double top").length + by("Blow-off reversal").length + by("Double bottom").length, findings: [`Double tops: ${list(by("Double top"))}`, `Blow-off reversals: ${list(by("Blow-off reversal"))}`, `Double bottoms: ${list(by("Double bottom"))}`] },
    { agent: "Breakout Sentinel", role: "levels", count: by("Breakout").length + by("Breakdown").length, findings: [`${by("Breakout").length} breakouts (${list(by("Breakout"))})`, `${by("Breakdown").length} breakdowns (${list(by("Breakdown"))})`] },
    { agent: "Correlation Mapper", role: "contagion", count: highBeta.length, findings: [`Highest beta to BTC: ${highBeta.slice(0, 5).map((r) => `${r.symbol} β${r.beta.toFixed(1)}`).join(", ") || "none"}`, `${lowCorr.length} charts decoupled from BTC (|ρ|<0.2)`] },
    { agent: "Volatility Watch", role: "volatility", count: squeeze.length + by("Capitulation").length, findings: [`${squeeze.length} volatility squeezes — breakout candidates (${list(squeeze)})`, `Capitulation: ${list(by("Capitulation"))}`] },
    { agent: "Divergence Desk", role: "relative", count: by("Bullish divergence").length + by("Bearish divergence").length, findings: [`Bullish divergence vs index: ${list(by("Bullish divergence"))}`, `Bearish divergence vs index: ${list(by("Bearish divergence"))}`] },
    { agent: "Risk Oracle", role: "prediction", count: atRisk.length, findings: atRisk.slice(0, 5).map((r) => `${r.symbol} risk ${r.risk}/100 — ${r.patterns.filter((p) => p.bias === "bear").map((p) => p.name).join(", ")}`) },
  ];
  return {
    analysed: reads.length,
    breadthUp: reads.filter((r) => r.ret24 >= 0).length / (reads.length || 1),
    indexRet7: idx.length ? idx[N - 1]! - 1 : 0,
    indexRet24: idx.length ? idx[N - 1]! / idx[N - 8]! - 1 : 0,
    btcRet24, reads, atRisk, upside, agents, patternCounts: counts,
  };
}

export function marketReadSummary(m: MarketRead): string {
  const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
  return `Analysed ${m.analysed} token charts (7d). Equal-weight index 7d ${pct(m.indexRet7)}, last-day ${pct(m.indexRet24)}. BTC last-day ${pct(m.btcRet24)}. Breadth: ${pct(m.breadthUp)} of charts green on 24h.
Pattern counts: ${Object.entries(m.patternCounts).map(([k, v]) => `${k} ${v}`).join("; ")}.
Agents:\n${m.agents.map((a) => `- ${a.agent}: ${a.findings.join(" | ")}`).join("\n")}
Highest risk: ${m.atRisk.map((r) => `${r.symbol} risk${r.risk} 7d ${pct(r.ret7)} β${r.beta.toFixed(2)} ρ${r.corrBtc.toFixed(2)} [${r.patterns.map((p) => p.name).join(",")}]`).join("; ")}.
Upside: ${m.upside.map((r) => `${r.symbol} up${r.upside} 7d ${pct(r.ret7)} [${r.patterns.map((p) => p.name).join(",")}]`).join("; ")}.`;
}
