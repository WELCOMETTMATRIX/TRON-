import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const LOCAL_FAVS_KEY = "tron:favorites:v1";

function readLocalFavs(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(LOCAL_FAVS_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

export function useFavorites(userId: string | undefined) {
  const qc = useQueryClient();
  const [localFavs, setLocalFavs] = useState<Set<string>>(() => readLocalFavs());
  useEffect(() => {
    if (!userId) setLocalFavs(readLocalFavs());
  }, [userId]);

  const q = useQuery({
    queryKey: ["favorites", userId],
    enabled: !!userId,
    queryFn: async () => new Set(((await supabase.from("favorites").select("asset_id")).data ?? []).map((r) => r.asset_id)),
  });
  const favs = userId ? (q.data ?? new Set<string>()) : localFavs;
  const toggle = async (assetId: string) => {
    if (!userId) {
      const next = new Set(localFavs);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      setLocalFavs(next);
      try { window.localStorage.setItem(LOCAL_FAVS_KEY, JSON.stringify([...next])); } catch { /* ignore */ }
      return;
    }
    if (favs.has(assetId)) await supabase.from("favorites").delete().eq("asset_id", assetId);
    else await supabase.from("favorites").insert({ user_id: userId, asset_id: assetId });
    await qc.invalidateQueries({ queryKey: ["favorites", userId] });
  };
  return { favs, toggle };
}
