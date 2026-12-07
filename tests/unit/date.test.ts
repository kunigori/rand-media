import { describe, expect, it } from 'vitest';
import {
  evaluateEventState,
  formatJstDate,
  formatJstDateTime,
  isWithinWindow,
  jstNextDayStart,
  parseIsoInstant,
} from '../../src/lib/date';

describe('src/lib/date', () => {
  it('parses ISO datetimes with timezone to UTC instants and formats in JST', () => {
    const dt = parseIsoInstant('2026-12-06T15:30:00Z');
    expect(formatJstDate(dt)).toBe('2026.12.07');
    expect(formatJstDateTime(dt)).toBe('2026.12.07 00:30 JST');
    expect(() => parseIsoInstant('2026-12-06T15:30:00')).toThrow();
  });

  it('evaluates inclusive start / exclusive end windows precisely at millisecond boundaries', () => {
    const start = '2026-12-01T00:00:00+09:00';
    const end = '2027-01-01T00:00:00+09:00';
    const startMs = Date.parse(start);
    const endMs = Date.parse(end);

    expect(isWithinWindow(new Date(startMs - 1), start, end)).toBe(false);
    expect(isWithinWindow(new Date(startMs), start, end)).toBe(true);
    expect(isWithinWindow(new Date(endMs - 1), start, end)).toBe(true);
    expect(isWithinWindow(new Date(endMs), start, end)).toBe(false);
  });

  it('handles date-only events (end_at: null) with next-day 00:00 JST boundary without fabricating 18:00', () => {
    const event = {
      start_date: '2027-03-20',
      end_date: '2027-03-21',
      start_at: null,
      end_at: null,
      status: 'scheduled' as const,
    };

    // Before start date -> upcoming & shown in active listing
    const before = evaluateEventState(event, new Date('2027-03-19T23:59:59+09:00'));
    expect(before.state).toBe('upcoming');
    expect(before.showInActiveListing).toBe(true);

    // Late evening on end_date (23:59:59 JST) -> still ongoing (NOT ended at 18:00!)
    const endEvening = evaluateEventState(event, new Date('2027-03-21T23:59:59+09:00'));
    expect(endEvening.state).toBe('ongoing');
    expect(endEvening.showInActiveListing).toBe(true);

    // Exactly next day 00:00:00 JST -> ended
    expect(jstNextDayStart('2027-03-21').toISOString()).toBe('2027-03-21T15:00:00.000Z');
    const nextMidnight = evaluateEventState(event, new Date('2027-03-22T00:00:00+09:00'));
    expect(nextMidnight.state).toBe('ended');
    expect(nextMidnight.showInActiveListing).toBe(false);
  });

  it('distinguishes cancelled, postponed, ongoing, and explicitly timed events', () => {
    const timed = {
      start_date: '2026-12-06',
      end_date: '2026-12-08',
      start_at: '2026-12-06T10:00:00+09:00',
      end_at: '2026-12-08T17:00:00+09:00',
      status: 'scheduled' as const,
    };

    expect(evaluateEventState(timed, new Date('2026-12-06T09:59:59+09:00')).state).toBe('upcoming');
    expect(evaluateEventState(timed, new Date('2026-12-06T10:00:00+09:00')).state).toBe('ongoing');
    expect(evaluateEventState(timed, new Date('2026-12-08T17:00:00+09:00')).state).toBe('ended');

    expect(
      evaluateEventState({ ...timed, status: 'cancelled' }, new Date('2026-12-07T12:00:00+09:00')),
    ).toMatchObject({ state: 'cancelled', showInActiveListing: false });

    expect(
      evaluateEventState({ ...timed, status: 'postponed' }, new Date('2026-12-07T12:00:00+09:00')),
    ).toMatchObject({ state: 'postponed', showInActiveListing: false });
  });
});
