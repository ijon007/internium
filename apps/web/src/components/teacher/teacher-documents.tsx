"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { CheckCircleIcon } from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AdminDropdown,
  AdminPage,
  AdminTable,
  AdminTableEmpty,
  CELL,
  formatDate,
} from "@/components/admin/admin-table";
import { StatusBadge } from "@/components/status-badge";
import { DocTypeTile } from "@/components/student/student-documents";
import { ReviewSheet } from "@/components/teacher/review-sheet";
import { ICON_WEIGHT } from "@/constants/navigation";
import { allDocuments, TEACHER_DOC_TYPES } from "@/constants/teacher";
import { useRetained } from "@/hooks/use-retained";
import { useTeacherWorkspace } from "@/hooks/use-teacher-workspace";
import { teacherError } from "@/lib/teacher-error";
import { cn } from "@/lib/utils";

type StatusFilter = "uploaded" | "returned" | "approved" | "all";

const STATUS_ITEMS: { value: StatusFilter; label: string }[] = [
  { value: "uploaded", label: "Waiting review" },
  { value: "returned", label: "Returned" },
  { value: "approved", label: "Approved" },
  { value: "all", label: "All submitted" },
];

export function TeacherDocuments() {
  const { students, classes } = useTeacherWorkspace();
  const reviewDoc = useMutation(api.teacher.review);
  const [status, setStatus] = useState<StatusFilter>("uploaded");
  const [type, setType] = useState("all");
  const [classId, setClassId] = useState("all");
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("review");
    if (key) setOpenKey(key);
  }, []);

  const visible = allDocuments(students)
    .filter(
      (i) =>
        i.file.uploadedAt &&
        (status === "all" || i.file.status === status) &&
        (type === "all" || i.file.type === type) &&
        (classId === "all" || i.student.classId === classId),
    )
    .sort((a, b) =>
      (a.file.uploadedAt ?? "").localeCompare(b.file.uploadedAt ?? ""),
    );

  const all = allDocuments(students);
  const openItem = all.find((i) => i.key === openKey) ?? null;
  const shown = useRetained(openItem);
  const keys = visible.map((i) => i.key);
  const index = shown ? keys.indexOf(shown.key) : -1;
  const prevKey = index > 0 ? keys[index - 1] : undefined;
  const nextKey = index >= 0 ? keys[index + 1] : keys[0];

  function review(action: "approved" | "returned", comment: string) {
    if (!shown) return;
    const name = shown.student.name;
    const label = shown.file.label;
    const leaves = status !== "all" && status !== action;
    const after = nextKey ?? (leaves ? prevKey : undefined);
    reviewDoc({
      id: shown.file.id as FunctionArgs<typeof api.teacher.review>["id"],
      action,
      comment,
    }).then(() => {
      toast.success(action === "approved" ? "Approved" : "Returned", {
        description: `${label} · ${name}${action === "returned" ? " — sent back with your comment" : ""}`,
      });
      setOpenKey(after ?? (leaves ? null : shown.key));
    }, teacherError);
  }

  return (
    <AdminPage
      title="Documents"
      description="Review submitted documents, oldest first."
    >
      <div className="flex flex-wrap items-center gap-2">
        <AdminDropdown<StatusFilter>
          label="Status"
          value={status}
          onChange={setStatus}
          items={STATUS_ITEMS}
        />
        <AdminDropdown
          label="Type"
          value={type}
          onChange={setType}
          items={[
            { value: "all", label: "All types" },
            ...TEACHER_DOC_TYPES.map((t) => ({ value: t.id, label: t.label })),
          ]}
        />
        <AdminDropdown
          label="Class"
          value={classId}
          onChange={setClassId}
          items={[
            { value: "all", label: "All classes" },
            ...classes
              .filter((c) => !c.archived)
              .map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        {status === "uploaded" ? (
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">
            {visible.length} waiting
          </span>
        ) : null}
      </div>

      <AdminTable
        head={[
          { label: "Student" },
          { label: "Class" },
          { label: "Type" },
          { label: "Uploaded" },
          { label: "Status" },
        ]}
        empty={
          visible.length === 0 ? (
            status === "uploaded" ? (
              <div className="flex flex-col items-center gap-1.5 px-3 py-10 text-center text-xs">
                <CheckCircleIcon
                  weight={ICON_WEIGHT}
                  className="size-5 text-muted-foreground"
                />
                <span className="font-medium">Nothing waiting for review.</span>
                <span className="text-muted-foreground">
                  New uploads from your students show up here.
                </span>
              </div>
            ) : (
              <AdminTableEmpty>
                No documents match these filters.
              </AdminTableEmpty>
            )
          ) : undefined
        }
      >
        {visible.map((i) => (
          <tr
            key={i.key}
            onClick={() => setOpenKey(i.key)}
            className="cursor-pointer transition-colors hover:bg-muted/40"
          >
            <td className={cn(CELL, "font-medium")}>{i.student.name}</td>
            <td className={CELL}>{i.student.className || "—"}</td>
            <td className={CELL}>
              <span className="flex items-center gap-2">
                <span className="[&>span]:size-6 [&>span]:rounded-[7px] [&_svg]:size-3.5">
                  <DocTypeTile id={i.file.type} />
                </span>
                {i.file.label}
              </span>
            </td>
            <td className={cn(CELL, "text-muted-foreground tabular-nums")}>
              {formatDate(i.file.uploadedAt ?? "")}
            </td>
            <td className={CELL}>
              <StatusBadge status={i.file.status} />
            </td>
          </tr>
        ))}
      </AdminTable>

      {shown ? (
        <ReviewSheet
          open={openItem !== null}
          item={shown}
          index={Math.max(index, 0)}
          total={Math.max(keys.length, 1)}
          onPrev={prevKey ? () => setOpenKey(prevKey) : undefined}
          onNext={
            nextKey && nextKey !== shown.key
              ? () => setOpenKey(nextKey)
              : undefined
          }
          onClose={() => setOpenKey(null)}
          onReview={review}
        />
      ) : null}
    </AdminPage>
  );
}
