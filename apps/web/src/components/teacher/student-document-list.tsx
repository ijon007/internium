"use client";

import { Accordion } from "@internium/ui/components/accordion";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetAccordionSection,
} from "@/components/sheet-section";
import { StatusBadge } from "@/components/status-badge";
import { DocTypeTile } from "@/components/student/student-documents";
import {
  TEACHER_DOC_TYPES,
  type TeacherDocType,
  type TeacherFile,
  type TeacherStudent,
} from "@/constants/teacher";
import { catalogItem, periodLabel } from "@/lib/student-documents";
import { cn } from "@/lib/utils";

const TYPES = TEACHER_DOC_TYPES.map((t) => ({
  ...t,
  repeating: catalogItem(t.id).repeating,
}));
const SECTIONS = [
  "documents",
  ...TYPES.filter((t) => t.repeating).map((t) => t.id),
];

function DocumentRow({
  type,
  label,
  file,
  active,
  compact,
  onOpen,
}: {
  type: TeacherDocType;
  label: string;
  file: TeacherFile | undefined;
  active: boolean;
  compact?: boolean;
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
          compact ? "gap-2" : "gap-3",
          active && "bg-muted [@media(hover:hover)]:hover:bg-muted",
        )}
      >
        <span
          className={cn(
            "flex shrink-0",
            compact &&
              "[&>span]:size-6 [&>span]:rounded-[7px] [&_svg]:size-3.5",
          )}
        >
          <DocTypeTile id={type} />
        </span>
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
  compact,
  onOpen,
}: {
  student: Pick<TeacherStudent, "files">;
  activeId?: string;
  /** Smaller tiles for narrow columns. */
  compact?: boolean;
  onOpen: (file: TeacherFile) => void;
}) {
  return (
    <Accordion multiple defaultValue={SECTIONS} className="gap-4">
      <SheetAccordionSection value="documents" title="Documents">
        <ul className={SHEET_LIST}>
          {TYPES.filter((t) => !t.repeating).map((t) => {
            const file = student.files.find((f) => f.type === t.id);
            return (
              <DocumentRow
                key={t.id}
                type={t.id}
                label={t.label}
                file={file}
                active={file !== undefined && file.id === activeId}
                compact={compact}
                onOpen={onOpen}
              />
            );
          })}
        </ul>
      </SheetAccordionSection>
      {TYPES.map(({ id, label, repeating }) => {
        if (!repeating) return null;
        const files = student.files
          .filter((f) => f.type === id)
          .toSorted((a, b) => (b.period ?? "").localeCompare(a.period ?? ""));
        return (
          <SheetAccordionSection
            key={id}
            value={id}
            title={`${label}s`}
            count={files.length}
          >
            {files.length === 0 ? (
              <p className="text-muted-foreground">None yet.</p>
            ) : (
              <ul className={SHEET_LIST}>
                {files.map((file) => (
                  <DocumentRow
                    key={file.id}
                    type={id}
                    label={
                      file.period
                        ? periodLabel(repeating, file.period)
                        : file.label
                    }
                    file={file}
                    active={file.id === activeId}
                    compact={compact}
                    onOpen={onOpen}
                  />
                ))}
              </ul>
            )}
          </SheetAccordionSection>
        );
      })}
    </Accordion>
  );
}
