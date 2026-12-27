export const DEVICE_FINGERPRINT_STORAGE_KEY = "herald_device_fingerprint";
export const TRACKING_EXCLUSION_STORAGE_KEY = "herald_tracking_exclusion_list";

export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

export interface TrackingExclusionConfig {
  ips: string[];
  fingerprints: string[];
}

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function parseExclusionList(raw: string | string[]): string[] {
  const parts = Array.isArray(raw) ? raw : raw.split(/[\n,;]+/);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of parts) {
    const normalized = String(part).trim().toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

export function formatExclusionList(entries: string[]): string {
  return parseExclusionList(entries).join("\n");
}

export function isDeviceExcluded(list: string[], fingerprint: string): boolean {
  const normalized = fingerprint.trim().toLowerCase();
  if (!normalized) return false;
  return parseExclusionList(list).includes(normalized);
}

export function toggleDeviceExclusion(
  list: string[],
  fingerprint: string
): { excluded: boolean; list: string[] } {
  const current = parseExclusionList(list);
  const normalized = fingerprint.trim().toLowerCase();
  if (!normalized) {
    return { excluded: false, list: current };
  }
  if (current.includes(normalized)) {
    return {
      excluded: false,
      list: current.filter((item) => item !== normalized),
    };
  }
  return {
    excluded: true,
    list: [...current, normalized],
  };
}

function generateFingerprint(): string {
  const randomId =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().replace(/-/g, "")
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`;
  return `dev_${randomId.slice(0, 16)}`;
}

export function getOrCreateDeviceFingerprint(storage?: StorageLike): string {
  const target = storage ?? defaultStorage();
  if (target) {
    const existing = target.getItem(DEVICE_FINGERPRINT_STORAGE_KEY)?.trim().toLowerCase();
    if (existing) return existing;
    const created = generateFingerprint();
    target.setItem(DEVICE_FINGERPRINT_STORAGE_KEY, created);
    return created;
  }
  return generateFingerprint();
}

export function loadTrackingExclusions(storage?: StorageLike): TrackingExclusionConfig {
  const target = storage ?? defaultStorage();
  if (!target) return { ips: [], fingerprints: [] };
  const raw = target.getItem(TRACKING_EXCLUSION_STORAGE_KEY);
  if (!raw) return { ips: [], fingerprints: [] };
  try {
    const parsed = JSON.parse(raw) as Partial<TrackingExclusionConfig>;
    return {
      ips: parseExclusionList(Array.isArray(parsed.ips) ? parsed.ips : []),
      fingerprints: parseExclusionList(Array.isArray(parsed.fingerprints) ? parsed.fingerprints : []),
    };
  } catch {
    return { ips: [], fingerprints: [] };
  }
}

export function saveTrackingExclusions(
  config: TrackingExclusionConfig,
  storage?: StorageLike
): void {
  const target = storage ?? defaultStorage();
  if (!target) return;
  const payload: TrackingExclusionConfig = {
    ips: parseExclusionList(config.ips),
    fingerprints: parseExclusionList(config.fingerprints),
  };
  target.setItem(TRACKING_EXCLUSION_STORAGE_KEY, JSON.stringify(payload));
}
