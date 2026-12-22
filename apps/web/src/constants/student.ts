export type StudentDocStatus =
  | "missing"
  | "generated"
  | "uploaded"
  | "approved"
  | "returned";

export const STUDENT_STATUS_LABELS: Record<StudentDocStatus, string> = {
  missing: "Missing",
  generated: "Generated",
  uploaded: "Uploaded",
  approved: "Approved",
  returned: "Returned",
};

export type DocVersion = {
  id: string;
  file: string;
  size: string;
  date: string;
  url?: string;
};

export type DocComment = {
  id: string;
  author: string;
  date: string;
  body: string;
};

export type DocEntry = {
  id: string;
  label: string;
  status: StudentDocStatus;
  updatedAt?: string;
  comment?: string;
  /** Every teacher comment, newest first. */
  comments: DocComment[];
  versions: DocVersion[];
  values?: Record<string, string | boolean>;
};

export type StudentDocument = {
  id:
    | "contract"
    | "monthly-notebook"
    | "yearly-program"
    | "weekly-report"
    | "mou";
  label: string;
  description: string;
  status: StudentDocStatus;
  updatedAt?: string;
  deadline?: string;
  hasGenerated: boolean;
  comment?: string;
  comments: DocComment[];
  versions: DocVersion[];
  values?: Record<string, string | boolean>;
  /** Repeating documents list one entry per week or month. */
  entries?: DocEntry[];
};

export type StudentAbsence = {
  id: string;
  date: string;
  hours: number;
  excused: boolean;
  reason: string;
};

/** Matches mentor weekly attendance; first Monday of the internship. */
export const INTERNSHIP_START = "2026-08-31";
/** Last day on the absences timeline. */
export const INTERNSHIP_END = "2027-04-30";

/**
 * Days the internship meets (Wednesdays and Fridays).
 * ponytail: meeting days are not stored yet; upgrade when school settings have them.
 */
export const INTERNSHIP_SESSIONS: string[] = (() => {
  const out: string[] = [];
  const end = new Date(`${INTERNSHIP_END}T12:00:00Z`);
  for (
    let d = new Date(`${INTERNSHIP_START}T12:00:00Z`);
    d <= end;
    d.setUTCDate(d.getUTCDate() + 1)
  ) {
    const day = d.getUTCDay();
    if (day === 3 || day === 5) out.push(d.toISOString().slice(0, 10));
  }
  return out;
})();

if (INTERNSHIP_SESSIONS[0] !== "2026-09-02") {
  throw new Error("INTERNSHIP_SESSIONS: first Wednesday after start");
}
if (!INTERNSHIP_SESSIONS.includes("2026-09-04")) {
  throw new Error("INTERNSHIP_SESSIONS: first Friday after start");
}

export const UPLOAD_HINT = "PDF or Word (.pdf, .doc, .docx), up to 10 MB";
