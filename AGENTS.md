<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->
- Exchange order books come from public venue APIs (Binance, OKX, KuCoin, Gate, MEXC) via `src/lib/exchange/book.ts`; the browser and the server matching engine read the same books, so execution matches what traders see.
- Balances, orders and fills change only through SECURITY DEFINER SQL functions (place_order/fill_order/cancel_order) called by server code; clients have read-only RLS access, so balances cannot be edited from the browser.
- Resting orders are matched by a per-minute scheduled route (`/api/public/engine/match`) plus in-app sync while open orders exist.
- The 3D chart engine (`src/components/Scene3D*`) is preserved from the original Vytron app; do not rebuild it. Market data goes through `src/lib/market.ts`.
- Content routes render client-only spatial screens in `src/components/spatial`; reuse the original bare CandlePanel so the chart engine and history calculations remain unchanged.
- Spatial controls use raycastable mesh geometry with screen-reader-only Button counterparts; all visible labels and controls belong to the WebGL world, not DOM panels.
- Development-only `window.__tron.controls` exposes projected control centers and disabled states and `window.__tron.labels` exposes rendered text for real pointer and result checks; wait for `[data-scene-ready]` before inspecting a screen.
- Shared spatial architecture is rendered by Chamber behind upright trading instruments; keep camera parallax desktop-only so phone targets stay fixed.
- Catalogue discovery has no application asset ceiling; progressively merge provider batches and only render the currently visible instruments to bound GPU work.
- Guest paper balances are a separate local account; use the shared evaluateOrder price result and reject stale books so practice fills reflect live depth without changing secured cloud balances.
- Professional chart annotations wrap the original bare CandlePanel; timed candles come from the selected venue's public APIs so price/time axes never imply fabricated history.
- Portrait screens use a scrollable, width-fitted canvas rather than shrinking the entire workspace to fit its height; this preserves readable labels and touch targets on short phones.
