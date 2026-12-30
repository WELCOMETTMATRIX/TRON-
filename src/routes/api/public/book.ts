import { createFileRoute } from "@tanstack/react-router";
import { fetchVenueBook, resolveBook, VENUES, type Venue } from "@/lib/exchange/book";

// Public market data only: fixed upstream venues, validated symbol, no user data.
const venueCache = new Map<string, { venue: Venue | null; at: number }>();

export const Route = createFileRoute("/api/public/book")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const symbol = (url.searchParams.get("symbol") ?? "").toLowerCase();
        const ref = Number(url.searchParams.get("ref")) || null;
        const asked = url.searchParams.get("venue") as Venue | null;
        if (!/^[a-z0-9]{1,20}$/.test(symbol)) return Response.json({ error: "invalid symbol" }, { status: 400 });
        const headers = { "Cache-Control": "no-store" };
        const key = `${symbol}:${ref ? Math.round(Math.log(ref) * 10) : "x"}`;
        const known = venueCache.get(key);
        let book = null;
        if (asked && VENUES.includes(asked)) book = await fetchVenueBook(asked, symbol);
        else if (known && Date.now() - known.at < 600_000) {
          if (!known.venue) return Response.json({ book: null }, { headers });
          book = await fetchVenueBook(known.venue, symbol);
        }
        if (!book) {
          book = await resolveBook(symbol, ref, known?.venue ?? undefined);
          venueCache.set(key, { venue: book?.venue ?? null, at: Date.now() });
        }
        return Response.json({ book }, { headers });
      },
    },
  },
});
