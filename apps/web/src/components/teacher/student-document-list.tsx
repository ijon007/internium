"use client";

import {
  SHEET_LIST,
  SHEET_ROW,
  SheetSection,
} from "@/components/sheet-section";
import { StatusBadge } from "@/components/status-badge";
import {
  TEACHER_DOC_TYPES,
  type TeacherFile,
  type TeacherStudent,
} from "@/constants/teacher";
import { catalogItem, periodLabel } from "@/lib/student-documents";
import { cn } from "@/lib/utils";

const TYPES = TEACHER_DOC_TYPES.map((t) => ({
  ...t,
  repeating: catalogItem(t.id).repeating,
}));

function DocumentRow({
  label,
  file,
  active,
  onOpen,
}: {
  label: string;
  file: TeacherFile | undefined;
  active: boolean;
  onOpen: (file: TeacherFile) => void;
}) {
  return (
    <li>
      <button
        type="button"
        disabled={!file}
        aria-current={active || undefined}
        onClick={() => file && onOpen(file)}
        className={cn(
          SHEET_ROW,
          "w-full text-left enabled:cursor-pointer disabled:hover:bg-transparent",
          active && "bg-muted [@media(hover:hover)]:hover:bg-muted",
        )}
      >
        <span className="flex-1 truncate font-medium">{label}</span>
        <StatusBadge status={file?.status ?? "missing"} />
      </button>
    </li>
  );
}

/** Every document of one student, one click each: single documents first, then each month and week. */
export function StudentDocumentList({
  student,
  activeId,
  onOpen,
}: {
  student: TeacherStudent;
  activeId?: string;
  onOpen: (file: TeacherFile) => void;
}) {
  return (
    <>
      <SheetSection title="Documents">
        <ul className={SHEET_LIST}>
          {TYPES.filter((t) => !t.repeating).map((t) => {
            const file = student.files.find((f) => f.type === t.id);
            return (
              <DocumentRow
                key={t.id}
                label={t.label}
                file={file}
                active={file !== undefined && file.id === activeId}
                onOpen={onOpen}
              />
            );
          })}
        </ul>
      </SheetSection>
      {TYPES.map(({ id, label, repeating }) => {
        if (!repeating) return null;
        const files = student.files
          .filter((f) => f.type === id)
          .toSorted((a, b) => (b.period ?? "").localeCompare(a.period ?? ""));
        return (
          <SheetSection key={id} title={`${label}s`} count={files.length}>
            {files.length === 0 ? (
              <p className="text-muted-foreground">None yet.</p>
            ) : (
              <ul className={SHEET_LIST}>
                {files.map((file) => (
                  <DocumentRow
                    key={file.id}
                    label={
                      file.period
                        ? periodLabel(repeating, file.period)
                        : file.label
                    }
                    file={file}
                    active={file.id === activeId}
                    onOpen={onOpen}
                  />
                ))}
              </ul>
            )}
          </SheetSection>
        );
      })}
    </>
  );
}
