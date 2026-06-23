const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const formatAngle = (deg: number): string => {
  const sign = deg < 0 ? "-" : "+";
  return `${sign}${Math.abs(deg).toFixed(1)}°`;
};

export const parseAngle = (raw: string): number | null => {
  const cleaned = raw.replace(/[°\s]/g, "");
  if (cleaned === "" || cleaned === "+" || cleaned === "-") return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return clamp(n, -360, 360);
};
