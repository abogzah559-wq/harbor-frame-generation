export function isUnreleased(m: { releaseDate?: string; releaseInfo?: string }): boolean {
  if (m.releaseDate) {
    const t = Date.parse(m.releaseDate);
    if (!Number.isNaN(t)) return t > Date.now();
  }
  const yr = m.releaseInfo ? Number.parseInt(m.releaseInfo.slice(0, 4), 10) : NaN;
  if (!Number.isNaN(yr)) return yr > new Date().getFullYear();
  return false;
}
