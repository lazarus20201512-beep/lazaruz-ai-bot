/** Caps applied to each user. */
export interface Limits {
  daily: number;
  perMinute: number;
}

/** Parses a comma separated list of user IDs. */
export function parseIds(value: string | undefined): Set<number> {
  return new Set(
    (value ?? "")
      .split(",")
      .map((part) => Number(part.trim()))
      .filter((id) => Number.isSafeInteger(id) && id > 0),
  );
}

/** Tells whether a user may use the bot; an empty allowlist means everyone may. */
export function isAllowed(userId: number, allowed: Set<number>, admins: Set<number>): boolean {
  return allowed.size === 0 || allowed.has(userId) || admins.has(userId);
}

/** Reads the caps from the environment, falling back to safe defaults. */
export function readLimits(daily: string | undefined, perMinute: string | undefined): Limits {
  const positive = (value: string | undefined, fallback: number): number => {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
  };
  return { daily: positive(daily, 30), perMinute: positive(perMinute, 5) };
}

/** Returns the UTC day key of a timestamp. */
export function dayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

/** Returns the next 00:00 UTC after a timestamp. */
export function nextReset(now: number): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
}
