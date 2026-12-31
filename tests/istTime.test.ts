import { describe, expect, it } from 'vitest';
import {
  formatCountdownToMidnightIst,
  formatIstClock,
  formatIstDateTime,
  getIstDateKey,
} from '../src/utils/istTime';

describe('istTime', () => {
  it('rolls over IST date cleanly at 18:30:00 UTC (00:00:00 IST)', () => {
    const oneSecBeforeMidnight = Date.parse('2027-01-08T18:29:59Z');
    const exactMidnightIst = Date.parse('2027-01-08T18:30:00Z');

    expect(getIstDateKey(oneSecBeforeMidnight)).toBe('2027-01-08');
    expect(formatIstClock(oneSecBeforeMidnight)).toBe('23:59:59');

    expect(getIstDateKey(exactMidnightIst)).toBe('2027-01-09');
    expect(formatIstClock(exactMidnightIst)).toBe('00:00:00');
  });

  it('computes countdown to next IST midnight accurately', () => {
    const oneSecBeforeMidnight = Date.parse('2027-01-08T18:29:59Z');
    const noonIst = Date.parse('2027-01-09T06:30:00Z');

    expect(formatCountdownToMidnightIst(oneSecBeforeMidnight)).toBe('00:00:01');
    expect(formatCountdownToMidnightIst(noonIst)).toBe('12:00:00');
  });

  it('formats timestamps strictly in UTC+05:30', () => {
    const formatted = formatIstDateTime('2027-01-08T07:00:00Z');
    expect(formatted).toContain('2027');
    expect(formatted).toMatch(/12:30:00/);
  });

  it('handles invalid timestamps gracefully', () => {
    expect(formatIstDateTime('not-a-date')).toBe('—');
    expect(formatIstClock(Number.NaN)).toBe('--:--:--');
  });
});
