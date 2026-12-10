import { AttendanceDayStatus } from '@prisma/client';
import { getIstDateString } from '../../common/utils/date.util';

export const FOUR_HOURS_MS = 4 * 60 * 60 * 1000;

export interface CheckInStatusEvaluation {
  dayStatus: 'PRESENT' | 'LATE';
  flags: string[];
}

/**
 * Evaluates whether a server-UTC check-in is LATE based on the IST shift start + grace minutes.
 * Boundary: at exactly `graceMin` (e.g. 30 min after shift start), status is still PRESENT.
 * Any check-in strictly after `shiftStart + graceMin` is LATE.
 */
export function evaluateCheckInStatus(
  checkInUtc: Date,
  shiftStartTime: string,
  graceMin = 30,
): CheckInStatusEvaluation {
  const istDate = getIstDateString(checkInUtc);
  const [hoursStr, minutesStr] = shiftStartTime.split(':');
  const hh = String(Number(hoursStr)).padStart(2, '0');
  const mm = String(Number(minutesStr)).padStart(2, '0');

  const shiftStartUtc = new Date(`${istDate}T${hh}:${mm}:00.000+05:30`);
  const graceCutoffMs = shiftStartUtc.getTime() + graceMin * 60_000;

  if (checkInUtc.getTime() > graceCutoffMs) {
    return { dayStatus: 'LATE', flags: ['LATE'] };
  }

  return { dayStatus: 'PRESENT', flags: [] };
}

/**
 * Evaluates check-out day status based on worked duration.
 * Boundary: worked < 4h => HALF_DAY; worked >= 4h (including exactly 4h) keeps currentStatus.
 */
export function evaluateCheckOutDayStatus(
  checkInAt: Date,
  checkOutAt: Date,
  currentStatus: AttendanceDayStatus,
): AttendanceDayStatus {
  const workedMs = checkOutAt.getTime() - checkInAt.getTime();
  if (workedMs < FOUR_HOURS_MS) {
    return AttendanceDayStatus.HALF_DAY;
  }
  return currentStatus;
}
