/**
 * Static illustrative preview data for D6-deferred fee figures.
 * Replaced by real API queries when D6 (Students & Fees) is enabled.
 */
export const PREVIEW_PENDING_FEES_INR = 240000;

export const PREVIEW_SCHOOL_DUES_INR: Record<string, number> = {
  'Anuj School': 40000,
  'Silver Oak Academy': 35000,
  'Pune Central School': 28000,
  'Lotus Valley School': 22000,
  'Sunrise Public School': 18000,
  'Greenfield Academy': 26000,
  'Vidya Niketan': 24000,
  'Horizon International': 21000,
  'Sharda Vidya Mandir': 14000,
  'Little Steps School': 12000,
};

export function getPreviewSchoolDue(schoolName: string): number {
  return PREVIEW_SCHOOL_DUES_INR[schoolName] ?? 15000;
}
