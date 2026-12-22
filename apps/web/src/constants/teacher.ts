import type { StatusKey } from "@/components/status-badge";

/** Students with more absences than this are flagged on the dashboard and in filters. */
export const ABSENCE_THRESHOLD = 3;

export type TeacherDocType =
  | "contract"
  | "monthly-notebook"
  | "yearly-program"
  | "weekly-report"
  | "mou";

export const TEACHER_DOC_TYPES: { id: TeacherDocType; label: string }[] = [
  { id: "contract", label: "Contract" },
  { id: "monthly-notebook", label: "Monthly Notebook" },
  { id: "yearly-program", label: "Yearly Program" },
  { id: "weekly-report", label: "Weekly Report" },
  { id: "mou", label: "MoU" },
];

export const docTypeLabel = (id: TeacherDocType) =>
  TEACHER_DOC_TYPES.find((t) => t.id === id)?.label ?? id;

export type TeacherClass = { id: string; name: string; year: string };

export type TeacherAbsence = {
  id: string;
  date: string;
  hours: number;
  excused: boolean;
  reason: string;
  recordedBy: "Teacher" | "Business mentor";
  recorder: string;
};

export type ReviewVersion = {
  id: string;
  file: string;
  size: string;
  date: string;
  url: string;
};

export type ReviewComment = {
  id: string;
  author: string;
  date: string;
  body: string;
  action: "returned" | "approved" | "commented";
};

export type TeacherFile = {
  id: string;
  type: TeacherDocType;
  period?: string;
  label: string;
  status: StatusKey;
  uploadedAt?: string;
  versions: ReviewVersion[];
  comments: ReviewComment[];
};

export type TeacherMentor = { name: string; email: string; phone: string };

export type TeacherStudent = {
  id: string;
  name: string;
  email: string;
  phone: string;
  classId: string;
  className: string;
  classYear: string;
  companyId: string;
  companyName: string;
  companyAddress: string;
  mentor: TeacherMentor | null;
  followed: boolean;
  files: TeacherFile[];
  absences: TeacherAbsence[];
};

export type ReviewItem = {
  key: string;
  student: TeacherStudent;
  file: TeacherFile;
};

export const docsApproved = (s: TeacherStudent) =>
  TEACHER_DOC_TYPES.filter((t) => typeStatus(s, t.id) === "approved").length;

export function typeStatus(
  student: TeacherStudent,
  type: TeacherDocType,
): StatusKey {
  const rows = student.files.filter((file) => file.type === type);
  if (rows.some((file) => file.status === "returned")) return "returned";
  if (rows.some((file) => file.status === "uploaded")) return "uploaded";
  if (rows.some((file) => file.status === "generated")) return "generated";
  if (rows.length > 0 && rows.every((file) => file.status === "approved"))
    return "approved";
  return "missing";
}

/** True when a document type has no file yet, or a started month or week was never submitted. */
export const hasMissingDocs = (s: TeacherStudent) =>
  s.files.some((file) => file.status === "generated") ||
  TEACHER_DOC_TYPES.some((t) => !s.files.some((file) => file.type === t.id));

export function allDocuments(students: TeacherStudent[]): ReviewItem[] {
  return students.flatMap((student) =>
    student.files.map((file) => ({
      key: file.id,
      student,
      file,
    })),
  );
}

/** Uploaded documents waiting for review, oldest upload first. */
export const reviewQueue = (students: TeacherStudent[]) =>
  allDocuments(students)
    .filter((i) => i.file.status === "uploaded")
    .sort((a, b) =>
      (a.file.uploadedAt ?? "").localeCompare(b.file.uploadedAt ?? ""),
    );
