"use client";

import { Switch } from "@internium/ui/components/switch";
import { useEffect, useState } from "react";
import {
  AdminDropdown,
  AdminPage,
  AdminTable,
  AdminTableEmpty,
  CELL,
} from "@/components/admin/admin-table";
import { DOCUMENT_STATUS_STYLES } from "@/components/coordinator/document-status";
import { DocumentDialog } from "@/components/teacher/document-dialog";
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_TYPES,
  type DocumentStatus,
} from "@/constants/coordinator";
import { useCoordinatorWorkspace } from "@/hooks/use-coordinator-workspace";
import { toTeacherFile } from "@/lib/teacher-workspace";
import { cn } from "@/lib/utils";

const STATUSES = Object.keys(DOCUMENT_STATUS_LABELS) as DocumentStatus[];
const hasMissing = (
  s: ReturnType<typeof useCoordinatorWorkspace>["students"][number],
) => Object.values(s.documents).includes("missing");

export function CoordinatorDocuments() {
  const { classes: CLASSES, students: STUDENTS } = useCoordinatorWorkspace();
  const [classId, setClassId] = useState("all");
  const [status, setStatus] = useState<"all" | DocumentStatus>("all");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [viewing, setViewing] = useState<{
    studentId: string;
    fileId: string;
  } | null>(null);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("missing") === "1") {
      setOnlyMissing(true);
    }
  }, []);

  const visible = STUDENTS.filter(
    (s) =>
      (classId === "all" || s.classId === classId) &&
      (status === "all" || Object.values(s.documents).includes(status)) &&
      (!onlyMissing || hasMissing(s)),
  );

  const viewed = STUDENTS.find((s) => s.id === viewing?.studentId);
  const view = viewed && {
    name: viewed.name,
    className: CLASSES.find((c) => c.id === viewed.classId)?.name ?? "",
    files: viewed.docs.map(toTeacherFile),
  };
  const file = view?.files.find((f) => f.id === viewing?.fileId);
  const item = view && file ? { student: view, file } : null;

  return (
    <AdminPage
      title="Documents"
      description="Every required document, per student."
    >
      <div className="flex flex-wrap items-center gap-2">
        <AdminDropdown
          label="Class"
          value={classId}
          onChange={setClassId}
          items={[
            { value: "all", label: "All classes" },
            ...CLASSES.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <AdminDropdown<"all" | DocumentStatus>
          label="Status"
          value={status}
          onChange={setStatus}
          items={[
            { value: "all", label: "Any status" },
            ...STATUSES.map((s) => ({
              value: s,
              label: DOCUMENT_STATUS_LABELS[s],
            })),
          ]}
        />
        <label
          htmlFor="coordinator-docs-missing"
          className="flex cursor-pointer items-center gap-2 text-xs"
        >
          <Switch
            id="coordinator-docs-missing"
            checked={onlyMissing}
            onCheckedChange={setOnlyMissing}
          />
          Only missing
        </label>
        <ul className="ml-auto flex items-center gap-3 text-[11px] text-muted-foreground">
          {STATUSES.map((s) => (
            <li key={s} className="flex items-center gap-1.5">
              <span
                className={cn("size-2.5 rounded-sm", DOCUMENT_STATUS_STYLES[s])}
              />
              {DOCUMENT_STATUS_LABELS[s]}
            </li>
          ))}
        </ul>
      </div>

      <AdminTable
        head={[
          { label: "Student" },
          { label: "Class" },
          ...DOCUMENT_TYPES.map((d) => ({
            label: d.label,
            className: "text-center",
          })),
        ]}
        empty={
          visible.length === 0 ? (
            <AdminTableEmpty>Nothing matches these filters.</AdminTableEmpty>
          ) : undefined
        }
      >
        {visible.map((s) => (
          <tr key={s.id} className="transition-colors hover:bg-muted/40">
            <td className={cn(CELL, "font-medium")}>{s.name}</td>
            <td className={cn(CELL, "text-muted-foreground")}>
              {CLASSES.find((c) => c.id === s.classId)?.name}
            </td>
            {DOCUMENT_TYPES.map((d) => {
              const st = s.documents[d.id];
              return (
                <td key={d.id} className={cn(CELL, "text-center")}>
                  <button
                    type="button"
                    disabled={st === "missing"}
                    title={
                      st === "missing"
                        ? `${d.label}: Missing`
                        : `Open ${d.label}`
                    }
                    onClick={() => {
                      const fileId = s.files[d.id];
                      if (fileId) setViewing({ studentId: s.id, fileId });
                    }}
                    className={cn(
                      "inline-flex h-5 min-w-16 items-center justify-center rounded-md px-1.5 text-[10px] font-medium transition-[transform,filter] duration-100 ease-out enabled:cursor-pointer enabled:hover:brightness-95 enabled:active:scale-[0.96]",
                      DOCUMENT_STATUS_STYLES[st],
                      status !== "all" && st !== status && "opacity-30",
                    )}
                  >
                    {DOCUMENT_STATUS_LABELS[st]}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </AdminTable>

      <DocumentDialog
        readOnly
        item={item}
        onSelect={(fileId) =>
          setViewing((cur) => (cur ? { ...cur, fileId } : cur))
        }
        onClose={() => setViewing(null)}
      />
    </AdminPage>
  );
}
