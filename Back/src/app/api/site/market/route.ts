import { NextResponse } from "next/server";

// 홈 하단 증시 바용 공개 시세 (Yahoo Finance 차트 API, 5분 캐시)
const SYMBOLS = [
  { symbol: "^KS11", label: "KOSPI", digits: 2 },
  { symbol: "^KQ11", label: "KOSDAQ", digits: 2 },
  { symbol: "^GSPC", label: "S&P 500", digits: 2 },
  { symbol: "^IXIC", label: "NASDAQ", digits: 2 },
  { symbol: "^DJI", label: "DOW", digits: 2 },
  { symbol: "KRW=X", label: "USD/KRW", digits: 2 },
  { symbol: "^TNX", label: "US 10Y", digits: 3 },
  { symbol: "CL=F", label: "WTI", digits: 2 },
  { symbol: "GC=F", label: "GOLD", digits: 2 },
  { symbol: "BTC-USD", label: "BTC", digits: 0 },
] as const;

const TTL_MS = 5 * 60 * 1000;

type Quote = { label: string; price: number; change: number; changePct: number; digits: number; time: number };

let cache: { at: number; quotes: Quote[] } | null = null;

async function fetchQuote(item: (typeof SYMBOLS)[number]): Promise<Quote | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(item.symbol)}?range=1d&interval=1d`;
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(5000), cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json();
    const meta = data?.chart?.result?.[0]?.meta;
    const price = Number(meta?.regularMarketPrice);
    const prev = Number(meta?.chartPreviousClose ?? meta?.previousClose);
    if (!Number.isFinite(price) || !Number.isFinite(prev) || prev === 0) return null;
    const change = price - prev;
    return { label: item.label, price, change, changePct: (change / prev) * 100, digits: item.digits, time: Number(meta?.regularMarketTime) || 0 };
  } catch {
    return null;
  }
}

export async function GET() {
  if (!cache || Date.now() - cache.at > TTL_MS) {
    const quotes = (await Promise.all(SYMBOLS.map(fetchQuote))).filter((q): q is Quote => q !== null);
    if (quotes.length) cache = { at: Date.now(), quotes };
  }
  if (!cache) return NextResponse.json({ ok: false, quotes: [] }, { status: 502 });
  return NextResponse.json(
    { ok: true, updatedAt: new Date(cache.at).toISOString(), quotes: cache.quotes },
    { headers: { "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600" } },
  );
}
