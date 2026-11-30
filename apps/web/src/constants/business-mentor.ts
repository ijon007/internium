/** How many weeks the mentor may still change: the current week and the one before it. */
export const ATTENDANCE_EDIT_WEEKS = 2;

export type AttendanceStatus = "pending" | "present" | "absent";
export type AttendanceEntry = { status: AttendanceStatus; reason?: string };

const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, "0");
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

/** Monday of the week containing `day`. */
export function weekOf(day: string) {
  const d = utc(day);
  return iso(new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY));
}

export const addWeeks = (week: string, n: number) =>
  iso(new Date(utc(week).getTime() + n * 7 * DAY));
export const weekEnd = (week: string) =>
  iso(new Date(utc(week).getTime() + 4 * DAY));

/** Weeks the mentor can still edit; older weeks are read-only. */
export const isEditableWeek = (week: string, currentWeek: string) =>
  week <= currentWeek && week > addWeeks(currentWeek, -ATTENDANCE_EDIT_WEEKS);

export const entryFor = (
  book: Record<string, AttendanceEntry> | undefined,
  week: string,
): AttendanceEntry => book?.[week] ?? { status: "pending" };

/** Weeks present out of weeks so far (e.g. 8/9). */
export function attendanceSummary(
  weeks: string[],
  book: Record<string, AttendanceEntry> | undefined,
) {
  const present = weeks.filter(
    (w) => entryFor(book, w).status === "present",
  ).length;
  return { present, total: weeks.length };
}

export const ABSENCE_REASONS = [
  "Sick",
  "Doctor appointment",
  "Family matter",
  "Unexcused",
];

if (weekOf("2026-10-30") !== "2026-10-26")
  throw new Error("weekOf: expected Friday to land on that Monday");
if (weekEnd("2026-10-26") !== "2026-10-30")
  throw new Error("weekEnd: expected Friday");
if (
  !isEditableWeek("2026-10-26", "2026-10-26") ||
  isEditableWeek("2026-10-12", "2026-10-26")
) {
  throw new Error("isEditableWeek: current and previous week only");
}
