import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/engine/match")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { matchOpenOrders } = await import("@/lib/exchange/engine.server");
        return Response.json(await matchOpenOrders());
      },
    },
  },
});
