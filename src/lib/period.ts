/** Calendar helpers shared by analysis (client-safe) and ECOS fetchers. */

export function shiftMonth(period: string, delta: number): string {
  const [y, m] = period.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 + delta, 1));
  const yy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${yy}-${mm}`;
}

export function shiftQuarter(period: string, delta: number): string {
  const match = period.match(/^(\d{4})-Q([1-4])$/);
  if (!match) return period;
  let y = Number(match[1]);
  let q = Number(match[2]) + delta;
  while (q < 1) {
    q += 4;
    y -= 1;
  }
  while (q > 4) {
    q -= 4;
    y += 1;
  }
  return `${y}-Q${q}`;
}
