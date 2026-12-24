import type { AgeRange } from './relative-date';

/** A YouTube card whose publish time is only known as a range. */
export interface Anchor<T> extends AgeRange {
  ref: T;
  /** When the relative date appeared, Unix time in milliseconds. */
  seenAt: number;
}

export interface Placement<T, V> {
  video: V;
  /** Insert before this card; null means the end of the feed. */
  before: T | null;
}

interface Group<T> {
  anchors: Anchor<T>[];
  newest: number;
  oldest: number;
}

/**
 * Finds where each video belongs in the YouTube feed (newest first).
 *
 * YouTube only shows dates like "3 hours ago", so cards sharing a label are
 * assumed to be spread evenly over that hour. Videos that would land in the
 * last label while YouTube still has more cards to load are left out: the rest
 * of that label is unknown, and placing them now would make them jump later.
 */
export function planPlacement<T, V extends { publishedAt: number }>(
  anchors: Anchor<T>[],
  videos: V[],
  feedEnded: boolean,
): Placement<T, V>[] {
  const groups = getGroups(anchors, feedEnded);
  const last = groups.at(-1);
  if (!last) return [];

  const slots = groups.flatMap(({ anchors, newest, oldest }) =>
    anchors.map(({ ref }, index) => ({
      ref,
      time: newest - ((index + 0.5) / anchors.length) * (newest - oldest),
    })),
  );

  const placements: Placement<T, V>[] = [];
  let slot = 0;
  for (const video of videos.toSorted((a, b) => b.publishedAt - a.publishedAt)) {
    if (!feedEnded && video.publishedAt <= last.newest) break;
    while (slot < slots.length && slots[slot]!.time > video.publishedAt) slot++;
    placements.push({ video, before: slots[slot]?.ref ?? null });
  }
  return placements;
}

/** The oldest moment the loaded part of the YouTube feed may reach. */
export function feedHorizon<T>(anchors: Anchor<T>[], feedEnded: boolean): number {
  return getGroups(anchors, feedEnded).at(-1)?.oldest ?? Infinity;
}

/**
 * While YouTube has more cards to load, the last one is not trusted: until
 * something follows it, a very old card out of order looks like the feed itself
 * going that far back.
 */
function getGroups<T>(anchors: Anchor<T>[], feedEnded: boolean): Group<T>[] {
  const ordered = dropOutliers(anchors);
  return groupByLabel(feedEnded ? ordered : ordered.slice(0, -1));
}

function groupByLabel<T>(anchors: Anchor<T>[]): Group<T>[] {
  const groups: Group<T>[] = [];
  for (const anchor of anchors) {
    const current = groups.at(-1);
    if (current?.anchors[0]!.minAge === anchor.minAge) {
      current.anchors.push(anchor);
    } else {
      groups.push({
        anchors: [anchor],
        newest: anchor.seenAt - anchor.minAge,
        oldest: anchor.seenAt - anchor.maxAge,
      });
    }
  }
  // Labels of different units overlap ("4 weeks" and "1 month"): cut the tail.
  groups.forEach((group, index) => {
    const next = groups[index + 1];
    if (next && next.newest < group.newest) group.oldest = Math.max(group.oldest, next.newest);
  });
  return groups;
}

/**
 * Keeps the longest run of cards that goes from newer to older. A single
 * out-of-order card would otherwise pull all videos to the wrong place.
 */
function dropOutliers<T>(anchors: Anchor<T>[]): Anchor<T>[] {
  const tails: number[] = []; // tails[n]: index ending the best run of length n + 1
  const previous: number[] = [];

  anchors.forEach(({ minAge }, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (anchors[tails[middle]!]!.minAge <= minAge) low = middle + 1;
      else high = middle;
    }
    previous[index] = tails[low - 1] ?? -1;
    tails[low] = index;
  });

  const kept: Anchor<T>[] = [];
  for (let index = tails.at(-1) ?? -1; index >= 0; index = previous[index]!) {
    kept.push(anchors[index]!);
  }
  return kept.reverse();
}
