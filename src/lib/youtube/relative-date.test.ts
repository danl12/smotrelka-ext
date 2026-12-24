import { describe, expect, it } from 'vitest';
import { formatAge, parseRelativeDate } from './relative-date';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('parseRelativeDate', () => {
  it.each([
    ['5 минут назад', HOUR / 12],
    ['1 час назад', HOUR],
    ['3 ч. назад', 3 * HOUR],
    ['21 час назад', 21 * HOUR],
    ['6 дн. назад', 6 * DAY],
    ['6\u00a0дней назад', 6 * DAY],
    ['1 день назад', DAY],
    ['2 нед. назад', 14 * DAY],
    ['1 неделю назад', 7 * DAY],
    ['3 месяца назад', 3 * 30.44 * DAY],
    ['1 год назад', 365.25 * DAY],
    ['5 лет назад', 5 * 365.25 * DAY],
    ['Трансляция закончилась 2 часа назад', 2 * HOUR],
    ['3 hours ago', 3 * HOUR],
    ['3h ago', 3 * HOUR],
    ['1 month ago', 30.44 * DAY],
    ['5m ago', HOUR / 12],
    ['Streamed 11 days ago', 11 * DAY],
  ])('%s', (text, minAge) => {
    expect(parseRelativeDate(text)?.minAge).toBeCloseTo(minAge);
  });

  it('supports other interface languages', () => {
    expect(parseRelativeDate('vor 11 Stunden', 'de')?.minAge).toBe(11 * HOUR);
    expect(parseRelativeDate('3 години тому', 'uk')?.minAge).toBe(3 * HOUR);
  });

  it.each(['1,2 млн просмотров', 'HappyPC Питер', '10:30', 'Смотрят 120 человек', ''])(
    'ignores "%s"',
    (text) => expect(parseRelativeDate(text)).toBeNull(),
  );
});

describe('formatAge', () => {
  it.each([
    [3.9 * HOUR, 'ru', '3 часа назад'],
    [DAY, 'ru', '1 день назад'],
    [7 * DAY, 'ru', '7 дней назад'],
    [10 * DAY, 'ru', '10 дней назад'],
    [13.9 * DAY, 'ru', '13 дней назад'],
    [14 * DAY, 'ru', '2 недели назад'],
    [15 * DAY, 'en', '2 weeks ago'],
    [-HOUR, 'en', '0 seconds ago'],
  ])('%d in %s', (age, lang, expected) => {
    expect(formatAge(0, age, lang)).toBe(expected);
  });
});
