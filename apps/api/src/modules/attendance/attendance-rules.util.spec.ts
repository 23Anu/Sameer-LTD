import { AttendanceDayStatus } from '@prisma/client';
import { evaluateCheckInStatus, evaluateCheckOutDayStatus } from './attendance-rules.util';

describe('attendance-rules.util (boundary tests)', () => {
  describe('LATE rule (30 min grace boundary in IST)', () => {
    it('treats check-in at exactly 30 min after shift start (07:00:00 IST) as PRESENT', () => {
      const exactCutoff = new Date('2026-12-11T07:00:00.000+05:30');
      expect(evaluateCheckInStatus(exactCutoff, '06:30', 30)).toEqual({
        dayStatus: 'PRESENT',
        flags: [],
      });
    });

    it('treats check-in 1 second after 30 min grace (07:00:01 IST) as LATE', () => {
      const oneSecondLate = new Date('2026-12-11T07:00:01.000+05:30');
      expect(evaluateCheckInStatus(oneSecondLate, '06:30', 30)).toEqual({
        dayStatus: 'LATE',
        flags: ['LATE'],
      });
    });
  });

  describe('HALF_DAY rule (4h worked boundary)', () => {
    it('keeps PRESENT at exactly 4 hours worked', () => {
      const checkIn = new Date('2026-12-11T06:30:00.000+05:30');
      const checkOutExact4h = new Date('2026-12-11T10:30:00.000+05:30');
      expect(
        evaluateCheckOutDayStatus(checkIn, checkOutExact4h, AttendanceDayStatus.PRESENT),
      ).toBe(AttendanceDayStatus.PRESENT);
    });

    it('marks HALF_DAY when worked 3h 59m 59s (< 4h)', () => {
      const checkIn = new Date('2026-12-11T06:30:00.000+05:30');
      const checkOutShort = new Date('2026-12-11T10:29:59.000+05:30');
      expect(
        evaluateCheckOutDayStatus(checkIn, checkOutShort, AttendanceDayStatus.LATE),
      ).toBe(AttendanceDayStatus.HALF_DAY);
    });
  });
});
