export const px = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  const d = a >= 1000 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 10;
  return n.toLocaleString("en-US", { minimumFractionDigits: a >= 1000 ? 2 : 0, maximumFractionDigits: d });
};
export const amt = (n: number | null | undefined) => {
  if (n == null || !Number.isFinite(n)) return "—";
  return new Intl.NumberFormat("en-US", { notation: n >= 1e6 ? "compact" : "standard", maximumFractionDigits: n >= 100 ? 2 : 6 }).format(n);
};
export const chg = (n: number | null | undefined) => (n == null ? "—" : `${n >= 0 ? "+" : ""}${n.toFixed(2)}%`);
