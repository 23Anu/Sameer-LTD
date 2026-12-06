import { formatIstTimestamp, getIstDateString, toIstDateOnly } from './date.util';

describe('date.util (IST attendance date helpers)', () => {
  it('maps late-night UTC (18:30Z) to next IST day', () => {
    const utcInstant = new Date('2026-12-06T18:30:00.000Z');
    expect(getIstDateString(utcInstant)).toBe('2026-12-07');
    expect(toIstDateOnly(utcInstant).toISOString()).toBe('2026-12-07T00:00:00.000Z');
  });

  it('keeps early-UTC before 18:30Z on the same IST day', () => {
    const utcInstant = new Date('2026-12-06T18:29:59.000Z');
    expect(getIstDateString(utcInstant)).toBe('2026-12-06');
  });

  it('maps 00:00Z to 05:30 IST on the same day', () => {
    const utcInstant = new Date('2026-12-06T00:00:00.000Z');
    expect(formatIstTimestamp(utcInstant)).toBe('2026-12-06T05:30:00.000+05:30');
  });
});
