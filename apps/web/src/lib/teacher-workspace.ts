import type { api } from "@internium/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { TeacherFile, TeacherStudent } from "@/constants/teacher";
import {
  type ConvexDocType,
  catalogByType,
  periodLabel,
} from "@/lib/student-documents";

export type TeacherWorkspace = NonNullable<
  FunctionReturnType<typeof api.teacher.workspace>
>;

function fileLabel(
  type: ConvexDocType,
  period: string | undefined,
): Pick<TeacherFile, "type" | "label"> {
  const item = catalogByType(type);
  if (period && item.repeating) {
    return {
      type: item.id,
      label: `${item.label} · ${periodLabel(item.repeating, period)}`,
    };
  }
  return { type: item.id, label: item.label };
}

type FileRow = Pick<
  TeacherWorkspace["files"][number],
  "id" | "type" | "period" | "status" | "updatedAt" | "versions"
> &
  Partial<Pick<TeacherWorkspace["files"][number], "reviews" | "comment">>;

export function toTeacherFile(file: FileRow): TeacherFile {
  const meta = fileLabel(file.type, file.period);
  const comments = file.reviews?.length
    ? file.reviews
    : file.comment
      ? [
          {
            id: "comment",
            author: "Teacher",
            date: file.updatedAt,
            body: file.comment,
            action: "returned" as const,
          },
        ]
      : [];
  return {
    id: file.id,
    type: meta.type,
    period: file.period,
    label: meta.label,
    status: file.status,
    uploadedAt: file.status === "generated" ? undefined : file.updatedAt,
    versions: file.versions.filter((v) => v.url),
    comments,
  };
}

export function toTeacherStudents(data: TeacherWorkspace): TeacherStudent[] {
  const filesByEmail = Map.groupBy(data.files, (file) => file.studentEmail);
  const absencesByEmail = Map.groupBy(data.absences, (row) => row.studentEmail);

  return data.students.map((row) => ({
    ...row,
    files: (filesByEmail.get(row.email) ?? []).map(toTeacherFile),
    absences: (absencesByEmail.get(row.email) ?? [])
      .map((row) => ({
        id: row.id,
        date: row.date,
        hours: row.hours,
        excused: row.excused,
        reason: row.reason,
        recordedBy: row.recordedBy,
        recorder: row.recorder,
      }))
      .toSorted((a, b) => b.date.localeCompare(a.date)),
  }));
}
