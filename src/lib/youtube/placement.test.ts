import { describe, expect, it } from 'vitest';
import { feedHorizon, planPlacement, type Anchor } from './placement';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NOW = Date.UTC(2026, 11, 24, 12);

/** A card labelled e.g. "3 hours ago": label('a', 3, HOUR). */
const label = (ref: string, amount: number, unit: number, seenAt = NOW): Anchor<string> => ({
  ref,
  minAge: amount * unit,
  maxAge: (amount + 1) * unit,
  seenAt,
});

const videoAged = (age: number) => ({ publishedAt: NOW - age });

function place(anchors: Anchor<string>[], ages: number[], feedEnded = true) {
  return planPlacement(anchors, ages.map(videoAged), feedEnded).map(({ before }) => before);
}

describe('planPlacement', () => {
  const feed = [label('a', 1, HOUR), label('b', 3, HOUR), label('c', 5, HOUR), label('d', 1, DAY)];

  it('puts a video between its neighbours by date', () => {
    expect(place(feed, [0.1 * HOUR, 2.5 * HOUR, 4.5 * HOUR, 20 * HOUR])).toEqual(['a', 'b', 'c', 'd']);
  });

  it('puts the oldest videos at the end of a finished feed', () => {
    expect(place(feed, [30 * DAY])).toEqual([null]);
  });

  it('returns videos from newest to oldest', () => {
    const plan = planPlacement(feed, [videoAged(20 * HOUR), videoAged(2.5 * HOUR)], true);
    expect(plan.map(({ before }) => before)).toEqual(['b', 'd']);
  });

  it('spreads cards with the same label evenly', () => {
    const sameDay = ['a', 'b', 'c', 'd'].map((ref) => label(ref, 1, DAY)); // 24 to 48 hours
    expect(place(sameDay, [25 * HOUR, 35 * HOUR, 47 * HOUR])).toEqual(['a', 'c', null]);
  });

  it('waits for more cards before filling the last label', () => {
    const loaded = [...feed, label('e', 1, DAY)];
    expect(place(loaded, [2.5 * HOUR, 20 * HOUR, 30 * HOUR], false)).toEqual(['b', 'd']);
  });

  it('does not trust the last card until something follows it', () => {
    const endsWithOld = [...feed.slice(0, 3), label('old', 2, 365 * DAY)];
    expect(place(endsWithOld, [2.5 * HOUR, 20 * HOUR], false)).toEqual(['b']);
    expect(feedHorizon(endsWithOld, false)).toBe(NOW - 6 * HOUR);
    expect(place(endsWithOld, [2.5 * HOUR, 20 * HOUR], true)).toEqual(['b', 'old']);
  });

  it('is not misled by a card out of order', () => {
    const feedWithOldTop = [label('old', 2, 365 * DAY), ...feed];
    expect(place(feedWithOldTop, [2.5 * HOUR])).toEqual(['b']);
  });

  it('keeps cards of one label together when they were loaded at different times', () => {
    const later = NOW + 10 * 60_000;
    const loadedInTwoSteps = [label('a', 3, HOUR), label('b', 3, HOUR, later), label('c', 5, HOUR, later)];
    expect(place(loadedInTwoSteps, [4.5 * HOUR])).toEqual(['c']);
  });

  it('places nothing when no date could be read', () => {
    expect(place([], [HOUR])).toEqual([]);
    expect(feedHorizon([], true)).toBe(Infinity);
  });
});
