export function TokenIcon({ src, symbol, size = 32 }: { src?: string | undefined; symbol: string; size?: number }) {
  return src ? (
    <img src={src} alt="" width={size} height={size} loading="lazy" className="shrink-0 rounded-full bg-muted" style={{ width: size, height: size }} />
  ) : (
    <span className="grid shrink-0 place-items-center rounded-full bg-muted text-[10px] font-bold text-primary" style={{ width: size, height: size }}>{symbol.slice(0, 3).toUpperCase()}</span>
  );
}
