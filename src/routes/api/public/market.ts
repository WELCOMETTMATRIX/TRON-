import { createFileRoute } from "@tanstack/react-router";

// Public market data only. Fixed upstream and bounded paths prevent an open proxy.
const cache = new Map<string, { at: number; body: string }>();
const pending = new Map<string, Promise<Response>>();

export const Route = createFileRoute("/api/public/market")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const path = new URL(request.url).searchParams.get("path") ?? "";
        const valid = path === "/global" || path === "/search/trending" || path === "/coins/categories?order=market_cap_desc" || /^\/coins\/markets\?vs_currency=usd&order=market_cap_desc&per_page=(?:[1-9]\d?|1\d\d|2[0-4]\d|250)&page=[1-9]\d{0,5}&sparkline=true&price_change_percentage=1h,24h,7d(?:&category=[a-z0-9-]{1,80})?$/.test(path) || /^\/coins\/[a-z0-9-]{1,100}\/ohlc\?vs_currency=usd&days=7$/.test(path);
        if (!valid) return Response.json({ error: "Unsupported market query" }, { status: 400 });
        const saved = cache.get(path);
        const headers = { "Content-Type": "application/json", "Cache-Control": "public, max-age=120, stale-while-revalidate=300" };
        if (saved && Date.now() - saved.at < 300_000) return new Response(saved.body, { headers });
        const existing = pending.get(path);
        if (existing) return (await existing).clone();
        const task = (async () => {
          try {
            let upstream = await fetch(`https://api.coingecko.com/api/v3${path}`, { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } });
            // Free tier rate-limits bursts: one short, bounded retry.
            if (upstream.status === 429 || upstream.status >= 500) {
              await new Promise((r) => setTimeout(r, 500));
              upstream = await fetch(`https://api.coingecko.com/api/v3${path}`, { signal: AbortSignal.timeout(4000), headers: { Accept: "application/json" } });
            }
            if (!upstream.ok) throw new Error("Market provider unavailable");
            const body = await upstream.text();
            JSON.parse(body);
            cache.set(path, { at: Date.now(), body });
            return new Response(body, { headers });
          } catch {
            if (saved && Date.now() - saved.at < 86_400_000) return new Response(saved.body, { headers: { ...headers, "X-Market-Stale": "true" } });
            if (path === "/global") {
              try {
                const response = await fetch("https://api.coinpaprika.com/v1/global", { signal: AbortSignal.timeout(3000) });
                const stats = await response.json() as { market_cap_usd: number; volume_24h_usd: number; bitcoin_dominance_percentage: number; market_cap_change_24h: number; cryptocurrencies_number: number };
                if (!response.ok || ![stats.market_cap_usd, stats.volume_24h_usd, stats.bitcoin_dominance_percentage, stats.market_cap_change_24h].every(Number.isFinite)) throw new Error("Invalid global market stats");
                const body = JSON.stringify({ data: { total_market_cap: { usd: stats.market_cap_usd }, total_volume: { usd: stats.volume_24h_usd }, market_cap_change_percentage_24h_usd: stats.market_cap_change_24h, market_cap_percentage: { btc: stats.bitcoin_dominance_percentage, eth: null }, active_cryptocurrencies: stats.cryptocurrencies_number }, source: "CoinPaprika" });
                cache.set(path, { at: Date.now(), body });
                return new Response(body, { headers });
              } catch { /* both public providers unavailable */ }
              return Response.json({ data: null, unavailable: true }, { headers: { "Cache-Control": "no-store", "X-Market-Unavailable": "true" } });
            }
            // List endpoints degrade to an empty page: the catalogue stops paging and keeps what it already loaded.
            if (path.startsWith("/coins/markets") || path.includes("/ohlc") || path.startsWith("/coins/categories")) {
              return new Response("[]", { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Market-Unavailable": "true" } });
            }
            return Response.json({ error: "Market provider temporarily unavailable" }, { status: 503 });
          }
        })();
        pending.set(path, task);
        try { return (await task).clone(); } finally { pending.delete(path); }
      },
    },
  },
});