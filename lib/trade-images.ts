export const MAX_TRADE_IMAGES = 6;

export function parseChartImages(value: string | null | undefined): string[] {
  if (!value) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed) as unknown;
      if (Array.isArray(parsed)) {
        return parsed.filter((item): item is string => typeof item === "string" && item.length > 0);
      }
    } catch {
      return [trimmed];
    }
  }
  return [trimmed];
}

export function serializeChartImages(paths: string[]): string | null {
  if (paths.length === 0) return null;
  if (paths.length === 1) return paths[0];
  return JSON.stringify(paths);
}

export function isStoredImage(path: string) {
  return !/^https?:\/\//i.test(path) && !path.startsWith("data:");
}
