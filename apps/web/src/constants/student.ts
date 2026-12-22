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

export const UPLOAD_HINT = "PDF or Word (.pdf, .doc, .docx), up to 10 MB";
