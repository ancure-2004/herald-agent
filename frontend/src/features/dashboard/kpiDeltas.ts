export type KpiDeltaDirection = "up" | "down" | "flat" | "new";

export interface KpiDelta {
  direction: KpiDeltaDirection;
  percentage: number | null;
  label: string;
}

export function computeKpiDelta(current: number, previous: number): KpiDelta {
  if (previous === 0) {
    if (current > 0) {
      return { direction: "new", percentage: null, label: "New" };
    }
    return { direction: "flat", percentage: 0, label: "—" };
  }

  const rawPct = ((current - previous) / previous) * 100;
  const percentage = Math.round(rawPct);

  if (percentage > 0) {
    return { direction: "up", percentage, label: `↑ ${percentage}%` };
  }
  if (percentage < 0) {
    return { direction: "down", percentage, label: `↓ ${Math.abs(percentage)}%` };
  }
  return { direction: "flat", percentage: 0, label: "0%" };
}
