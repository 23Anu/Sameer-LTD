const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/**
 * Returns the YYYY-MM-DD calendar date in IST (Asia/Kolkata, UTC+05:30)
 * for a given UTC instant.
 */
export function getIstDateString(date: Date = new Date()): string {
  const istShifted = new Date(date.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = String(istShifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istShifted.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Returns a Date representing 00:00:00.000Z of the IST calendar date,
 * suitable for storing into PostgreSQL DATE (`@db.Date`) columns via Prisma.
 */
export function toIstDateOnly(date: Date = new Date()): Date {
  const istDateStr = getIstDateString(date);
  return new Date(`${istDateStr}T00:00:00.000Z`);
}

/**
 * Formats a UTC instant into an ISO-like IST string with +05:30 offset.
 */
export function formatIstTimestamp(date: Date = new Date()): string {
  const istShifted = new Date(date.getTime() + IST_OFFSET_MS);
  return istShifted.toISOString().replace('Z', '+05:30');
}
