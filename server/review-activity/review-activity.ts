const ACTIVITY_KINDS = ["pr-select", "pr-leave", "right-tab", "chat", "scroll", "focus", "blur"] as const;

export type ActivityKind = (typeof ACTIVITY_KINDS)[number];

export type Activity = { at: string; kind: ActivityKind; detail?: string };

export function isActivityKind(value: unknown): value is ActivityKind {
  return typeof value === "string" && (ACTIVITY_KINDS as readonly string[]).includes(value);
}

export function parseActivities(raw: string | undefined): Activity[] {
  if (!raw) {
    return [];
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as Activity[]) : [];
  } catch {
    return [];
  }
}

export function appendActivity(raw: string | undefined, activity: Activity): string {
  return JSON.stringify([...parseActivities(raw), activity]);
}

export function activityKey(repo: string, number: number): string {
  return `${repo}:${number}`;
}
