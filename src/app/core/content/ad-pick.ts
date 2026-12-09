import { AdFormat, LiveCampaign } from '../models/settings';

/** Times each campaign was seen today, kept in the reader's browser for frequency caps. */
export interface SeenToday {
  day: string;
  counts: Record<string, number>;
}

/** Campaigns that may fill this slot: booked for the placement, targeting this page, under their cap. */
export function eligible(
  campaigns: readonly LiveCampaign[],
  format: AdFormat,
  category: string | null,
  seen: Record<string, number>,
): LiveCampaign[] {
  return campaigns.filter(
    (c) =>
      c.placements.includes(format) &&
      (!c.categories.length || (category !== null && c.categories.includes(category))) &&
      (!c.freqCap || (seen[c.id] ?? 0) < c.freqCap),
  );
}

/**
 * Weighted random choice. Campaigns already on this page are only used when nothing else is left,
 * so two slots don't show the same ad when there's a choice.
 */
export function pickCampaign(
  candidates: readonly LiveCampaign[],
  onPage: ReadonlySet<string>,
  random: () => number = Math.random,
): LiveCampaign | null {
  const fresh = candidates.filter((c) => !onPage.has(c.id));
  const pool = fresh.length ? fresh : candidates;
  const total = pool.reduce((n, c) => n + Math.max(1, c.weight), 0);
  let r = random() * total;
  for (const c of pool) {
    r -= Math.max(1, c.weight);
    if (r < 0) return c;
  }
  return pool.at(-1) ?? null;
}

/** Today's counts; yesterday's (or unreadable) counts start over. */
export function seenFor(stored: unknown, day: string): SeenToday {
  const s = stored as Partial<SeenToday> | null;
  return s && s.day === day && typeof s.counts === 'object' && s.counts ? { day, counts: { ...s.counts } } : { day, counts: {} };
}
