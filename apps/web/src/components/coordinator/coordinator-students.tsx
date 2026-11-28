"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import { Checkbox } from "@internium/ui/components/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@internium/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@internium/ui/components/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@internium/ui/components/field";
import { Input } from "@internium/ui/components/input";
import { Progress } from "@internium/ui/components/progress";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@internium/ui/components/sheet";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@internium/ui/components/tabs";
import {
  BuildingsIcon,
  DotsThreeIcon,
  ExportIcon,
  FileArrowUpIcon,
  FilePlusIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  TrashIcon,
  UploadSimpleIcon,
  UserIcon,
  UserPlusIcon,
} from "@phosphor-icons/react";
import { useConvex, useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AdminDropdown,
  AdminPage,
  AdminTable,
  AdminTableEmpty,
  CELL,
  formatDate,
  PRESS,
} from "@/components/admin/admin-table";
import { DocumentStatusBadge } from "@/components/coordinator/document-status";
import { GenerateDocumentDialog } from "@/components/coordinator/generate-document-dialog";
import { DocumentViewer } from "@/components/documents/document-viewer";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetBody,
  SheetSection,
  SheetStats,
} from "@/components/sheet-section";
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_TYPES,
  docProgress,
} from "@/constants/coordinator";
import { ICON_WEIGHT } from "@/constants/navigation";
import { useCoordinatorWorkspace } from "@/hooks/use-coordinator-workspace";
import { useRetained } from "@/hooks/use-retained";
import {
  coordinatorError,
  exportCoordinatorReport,
  openCoordinatorDocument,
} from "@/lib/coordinator-files";
import { parseStudentCsv } from "@/lib/coordinator-import";
import type { ViewerFile } from "@/lib/document-files";
import { cn } from "@/lib/utils";

type Placement = "all" | "assigned" | "unassigned";

export function CoordinatorStudents() {
  const {
    classes: CLASSES,
    companies: COMPANIES,
    students,
  } = useCoordinatorWorkspace();
  const assign = useMutation(api.coordinator.assign);
  const saveStudents = useMutation(api.coordinator.saveStudents);
  const className_ = (id: string) =>
    CLASSES.find((c) => c.id === id)?.name ?? "—";
  const company = (id?: string) => COMPANIES.find((c) => c.id === id);
  const mentor = (companyId?: string, mentorId?: string) =>
    company(companyId)?.mentors.find((m) => m.id === mentorId);
  const [query, setQuery] = useState("");
  const [classId, setClassId] = useState("all");
  const [companyId, setCompanyId] = useState("all");
  const [placement, setPlacement] = useState<Placement>("all");
  const [selected, setSelected] = useState<string[]>([]);
  const [assignIds, setAssignIds] = useState<string[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("filter") === "unassigned") setPlacement("unassigned");
  }, []);

  const visible = students.filter(
    (s) =>
      s.name.toLowerCase().includes(query.trim().toLowerCase()) &&
      (classId === "all" || s.classId === classId) &&
      (companyId === "all" || s.companyId === companyId) &&
      (placement === "all" ||
        (placement === "unassigned" ? !s.companyId : Boolean(s.companyId))),
  );
  const allChecked =
    visible.length > 0 && visible.every((s) => selected.includes(s.id));
  const open = students.find((s) => s.id === openId) ?? null;
  const shown = useRetained(open);
  const shownAssign = useRetained(assignIds);

  return (
    <AdminPage
      title="Students"
      description="Placements, documents, and absences for every student."
      actions={
        <>
          <Button
            variant="outline"
            className={PRESS}
            onClick={() => setImporting(true)}
          >
            <FileArrowUpIcon weight={ICON_WEIGHT} />
            Import
          </Button>
          <Button className={PRESS} onClick={() => setAdding(true)}>
            <PlusIcon weight="bold" />
            <UserPlusIcon weight={ICON_WEIGHT} />
            Add student
          </Button>
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <MagnifyingGlassIcon
            weight={ICON_WEIGHT}
            className="-translate-y-1/2 absolute top-1/2 left-2.5 size-3.5 text-muted-foreground"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search students"
            className="pl-8"
          />
        </div>
        <AdminDropdown
          label="Class"
          value={classId}
          onChange={setClassId}
          items={[
            { value: "all", label: "All classes" },
            ...CLASSES.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <AdminDropdown
          label="Company"
          value={companyId}
          onChange={setCompanyId}
          items={[
            { value: "all", label: "All companies" },
            ...COMPANIES.map((c) => ({ value: c.id, label: c.name })),
          ]}
        />
        <AdminDropdown<Placement>
          label="Placement"
          value={placement}
          onChange={setPlacement}
          items={[
            { value: "all", label: "Any placement" },
            { value: "assigned", label: "Assigned" },
            { value: "unassigned", label: "Unassigned" },
          ]}
        />
      </div>

      {selected.length > 0 ? (
        <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-1.5 text-xs">
          <span className="font-medium tabular-nums">
            {selected.length} selected
          </span>
          <Button
            size="sm"
            variant="ghost"
            className={cn("ml-auto", PRESS)}
            onClick={() => setSelected([])}
          >
            Clear
          </Button>
          <Button
            size="sm"
            className={PRESS}
            onClick={() => setAssignIds(selected)}
          >
            <BuildingsIcon weight={ICON_WEIGHT} />
            Assign
          </Button>
        </div>
      ) : null}

      <AdminTable
        head={[
          {
            label: (
              <Checkbox
                aria-label="Select all"
                checked={allChecked}
                onCheckedChange={(checked) =>
                  setSelected(checked ? visible.map((s) => s.id) : [])
                }
              />
            ),
            className: "w-8",
          },
          { label: "Name" },
          { label: "Class" },
          { label: "Company" },
          { label: "Business mentor" },
          { label: "Documents" },
          { label: "", className: "w-8" },
        ]}
        empty={
          visible.length === 0 ? (
            <AdminTableEmpty>No students match these filters.</AdminTableEmpty>
          ) : undefined
        }
      >
        {visible.map((s) => {
          const done = docProgress(s);
          return (
            <tr
              key={s.id}
              onClick={() => setOpenId(s.id)}
              className="cursor-pointer transition-colors hover:bg-muted/40"
            >
              <td
                className={CELL}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <Checkbox
                  aria-label={`Select ${s.name}`}
                  checked={selected.includes(s.id)}
                  onCheckedChange={(checked) =>
                    setSelected((cur) =>
                      checked
                        ? [...cur, s.id]
                        : cur.filter((id) => id !== s.id),
                    )
                  }
                />
              </td>
              <td className={cn(CELL, "font-medium")}>{s.name}</td>
              <td className={CELL}>{className_(s.classId)}</td>
              <td className={cn(CELL, !s.companyId && "text-muted-foreground")}>
                {company(s.companyId)?.name ?? "Unassigned"}
              </td>
              <td className={CELL}>
                {mentor(s.companyId, s.mentorId)?.name ?? "—"}
              </td>
              <td className={CELL}>
                <div className="flex items-center gap-2">
                  <span className="w-6 text-muted-foreground tabular-nums">
                    {done}/{DOCUMENT_TYPES.length}
                  </span>
                  <Progress
                    value={(done / DOCUMENT_TYPES.length) * 100}
                    className="w-16"
                  />
                </div>
              </td>
              <td
                className={CELL}
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => e.stopPropagation()}
              >
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Actions"
                      >
                        <DotsThreeIcon weight="bold" />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end" className="w-44">
                    <DropdownMenuItem onClick={() => setOpenId(s.id)}>
                      <UserIcon weight={ICON_WEIGHT} />
                      Open profile
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setAssignIds([s.id])}>
                      <BuildingsIcon weight={ICON_WEIGHT} />
                      Assign
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() =>
                        exportCoordinatorReport(s.name, [
                          ["Name", "Email", "Class", "Company"],
                          [
                            s.name,
                            s.email,
                            className_(s.classId),
                            company(s.companyId)?.name ?? "",
                          ],
                        ])
                      }
                    >
                      <ExportIcon weight={ICON_WEIGHT} />
                      Export report
                    </DropdownMenuItem>
                    {s.companyId ? (
                      <>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          variant="destructive"
                          onClick={() => {
                            void assign({ students: [s.id] }).then(
                              () => toast.success(`${s.name} unassigned`),
                              coordinatorError,
                            );
                          }}
                        >
                          <TrashIcon weight={ICON_WEIGHT} />
                          Unassign
                        </DropdownMenuItem>
                      </>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              </td>
            </tr>
          );
        })}
      </AdminTable>

      <AssignDialog
        open={assignIds !== null}
        count={shownAssign?.length ?? 0}
        onClose={() => setAssignIds(null)}
        onAssign={(co, m) => {
          if (!assignIds) return;
          const selectedCompany = company(co);
          if (!selectedCompany) return;
          void assign({
            students: assignIds,
            companyId: selectedCompany.id,
            mentorId: m,
          }).then(() => {
            toast.success(`Assigned to ${selectedCompany.name}`);
            setAssignIds(null);
            setSelected([]);
          }, coordinatorError);
        }}
      />

      {shown ? (
        <StudentSheet
          open={open !== null}
          student={shown}
          onClose={() => setOpenId(null)}
          onAssign={() => setAssignIds([shown.id])}
        />
      ) : null}

      <AddStudentDialog
        open={adding}
        onOpenChange={setAdding}
        onAdd={(row) =>
          saveStudents({ rows: [row] }).then(() =>
            toast.success(`${row.name} added`),
          )
        }
      />
      <ImportDialog
        open={importing}
        onOpenChange={setImporting}
        onImport={(rows) => saveStudents({ rows })}
      />
    </AdminPage>
  );
}

function AssignDialog({
  open,
  count,
  onClose,
  onAssign,
}: {
  open: boolean;
  count: number;
  onClose: () => void;
  onAssign: (companyId: string, mentorId: string) => void;
}) {
  const { companies: COMPANIES } = useCoordinatorWorkspace();
  const company = (id?: string) => COMPANIES.find((c) => c.id === id);
  const [co, setCo] = useState(COMPANIES[0]?.id ?? "");
  const mentors = company(co)?.mentors ?? [];
  const [m, setM] = useState(mentors[0]?.id ?? "");

  const firstCompanyId = COMPANIES[0]?.id ?? "";
  const firstMentorId = COMPANIES[0]?.mentors[0]?.id ?? "";
  useEffect(() => {
    if (!open) return;
    setCo(firstCompanyId);
    setM(firstMentorId);
  }, [open, firstCompanyId, firstMentorId]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Assign to company</DialogTitle>
          <DialogDescription>
            {count === 1 ? "One student" : `${count} students`} will be placed
            here.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel>Company</FieldLabel>
            <AdminDropdown
              label="Company"
              value={co}
              className="w-full justify-between"
              onChange={(v) => {
                setCo(v);
                setM(company(v)?.mentors[0]?.id ?? "");
              }}
              items={COMPANIES.map((c) => ({ value: c.id, label: c.name }))}
            />
          </Field>
          <Field>
            <FieldLabel>Business mentor</FieldLabel>
            <AdminDropdown
              label="Mentor"
              value={m}
              className="w-full justify-between"
              onChange={setM}
              items={mentors.map((x) => ({ value: x.id, label: x.name }))}
            />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button variant="ghost" className={PRESS} onClick={onClose}>
            Cancel
          </Button>
          <Button
            className={PRESS}
            disabled={!co || !m}
            onClick={() => onAssign(co, m)}
          >
            <BuildingsIcon weight={ICON_WEIGHT} />
            Assign
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddStudentDialog({
  open,
  onOpenChange,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAdd: (row: {
    name: string;
    email: string;
    className: string;
  }) => Promise<unknown>;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const { classes } = useCoordinatorWorkspace();
  const ACTIVE_CLASSES = classes.filter((c) => !c.archived);
  const [classId, setClassId] = useState("");
  const [saving, setSaving] = useState(false);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Add student</DialogTitle>
          <DialogDescription>
            Add a student to the Coordinator roster.
          </DialogDescription>
        </DialogHeader>
        <FieldGroup className="gap-3">
          <Field>
            <FieldLabel htmlFor="student-name">Full name</FieldLabel>
            <Input
              id="student-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="student-email">Email</FieldLabel>
            <Input
              id="student-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <Field>
            <FieldLabel>Class</FieldLabel>
            <AdminDropdown
              label="Class"
              value={classId}
              className="w-full justify-between"
              onChange={setClassId}
              items={ACTIVE_CLASSES.map((c) => ({
                value: c.id,
                label: c.name,
              }))}
            />
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button
            variant="ghost"
            className={PRESS}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            className={PRESS}
            disabled={saving || !name.trim() || !email.includes("@")}
            onClick={() => {
              setSaving(true);
              void onAdd({
                name,
                email,
                className:
                  ACTIVE_CLASSES.find((c) => c.id === classId)?.name ?? "",
              })
                .then(() => {
                  setName("");
                  setEmail("");
                  setClassId("");
                  onOpenChange(false);
                }, coordinatorError)
                .finally(() => setSaving(false));
            }}
          >
            <UserPlusIcon weight={ICON_WEIGHT} />
            Add student
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ImportDialog({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (rows: ReturnType<typeof parseStudentCsv>) => Promise<unknown>;
}) {
  const [file, setFile] = useState<string | null>(null);
  const [rows, setRows] = useState<ReturnType<typeof parseStudentCsv>>([]);
  const [busy, setBusy] = useState(false);

  async function read(file?: File) {
    if (!file) return;
    setBusy(true);
    try {
      if (
        !file.name.toLowerCase().endsWith(".csv") ||
        file.size > 5 * 1024 * 1024
      ) {
        toast.error("Choose a CSV file up to 5 MB.");
        return;
      }
      const rows = parseStudentCsv(await file.text());
      setRows(rows);
      setFile(file.name);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not read this CSV.",
      );
    } finally {
      setBusy(false);
    }
  }

  const [dragging, setDragging] = useState(false);

  function close(next: boolean) {
    onOpenChange(next);
    if (!next) {
      setFile(null);
      setRows([]);
    }
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Import students</DialogTitle>
          <DialogDescription>
            CSV with name, email, and class columns.
          </DialogDescription>
        </DialogHeader>
        {file ? (
          <div className="flex flex-col gap-2 text-xs">
            <p className="text-muted-foreground">
              <span className="font-medium text-foreground">{file}</span> ·{" "}
              {rows.length} rows
            </p>
            <table className="w-full overflow-hidden rounded-lg bg-muted/40">
              <thead className="text-muted-foreground">
                <tr>
                  <th className="px-2.5 py-1.5 text-left font-medium">Name</th>
                  <th className="px-2.5 py-1.5 text-left font-medium">Email</th>
                  <th className="px-2.5 py-1.5 text-left font-medium">Class</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(({ name: n, email: e, className: c }) => (
                  <tr key={e}>
                    <td className="px-2.5 py-1.5">{n}</td>
                    <td className="px-2.5 py-1.5 text-muted-foreground">{e}</td>
                    <td className="px-2.5 py-1.5">{c}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              void read(e.dataTransfer.files[0]);
            }}
            className={cn(
              "flex cursor-pointer flex-col items-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center text-xs transition-colors",
              dragging ? "border-primary bg-primary/5" : "hover:bg-muted/50",
            )}
          >
            <FileArrowUpIcon
              weight={ICON_WEIGHT}
              className="size-5 text-muted-foreground"
            />
            <span className="font-medium">Drop a file or click to browse</span>
            <span className="text-muted-foreground">.csv up to 5 MB</span>
            <input
              type="file"
              accept=".csv"
              className="sr-only"
              onChange={(e) => void read(e.target.files?.[0])}
            />
          </label>
        )}
        <DialogFooter>
          <Button
            variant="ghost"
            className={PRESS}
            onClick={() => close(false)}
          >
            Cancel
          </Button>
          <Button
            className={PRESS}
            disabled={!file || busy}
            onClick={() => {
              setBusy(true);
              void onImport(rows)
                .then(() => {
                  toast.success(`${rows.length} students imported`);
                  close(false);
                }, coordinatorError)
                .finally(() => setBusy(false));
            }}
          >
            <UploadSimpleIcon weight={ICON_WEIGHT} />
            Import {file ? rows.length : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate text-right font-medium">{value || "—"}</span>
    </div>
  );
}

function StudentSheet({
  open,
  student,
  onClose,
  onAssign,
}: {
  open: boolean;
  student: ReturnType<typeof useCoordinatorWorkspace>["students"][number];
  onClose: () => void;
  onAssign: () => void;
}) {
  const [generating, setGenerating] = useState(false);
  const [viewing, setViewing] = useState<ViewerFile | null>(null);
  const {
    classes: CLASSES,
    companies: COMPANIES,
    teachers,
  } = useCoordinatorWorkspace();
  const client = useConvex();
  const company = (id?: string) => COMPANIES.find((c) => c.id === id);
  const mentor = (companyId?: string, mentorId?: string) =>
    company(companyId)?.mentors.find((m) => m.id === mentorId);
  const assignTeacher = useMutation(api.coordinator.assignMentorTeacher);
  const group = CLASSES.find((c) => c.id === student.classId);
  const teacherOptions = teachers.filter((teacher) =>
    group?.teacherIds.includes(teacher.id),
  );
  const assignedTeacher = teacherOptions.find(
    (teacher) => teacher.id === student.mentorTeacherId,
  );
  const placement = company(student.companyId);
  const hours = student.absences.reduce((sum, a) => sum + a.hours, 0);
  const excused = student.absences
    .filter((a) => a.excused)
    .reduce((sum, a) => sum + a.hours, 0);

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>{student.name}</SheetTitle>
            <SheetDescription>
              {group?.name ?? "—"} · {placement?.name ?? "Unassigned"}
            </SheetDescription>
          </SheetHeader>

          <Tabs
            defaultValue="info"
            className="flex min-h-0 flex-1 flex-col gap-0"
          >
            <TabsList className="mx-5 mb-2 self-start">
              <TabsTrigger value="info">Info</TabsTrigger>
              <TabsTrigger value="documents">Documents</TabsTrigger>
              <TabsTrigger value="absences">Absences</TabsTrigger>
            </TabsList>

            <TabsContent value="info" className="min-h-0 flex-1">
              <SheetBody>
                <SheetSection title="Contact">
                  <div className={SHEET_LIST}>
                    <InfoRow label="Email" value={student.email} />
                    <InfoRow label="Phone" value={student.phone} />
                    <InfoRow
                      label="Birth date"
                      value={
                        student.birthDate ? formatDate(student.birthDate) : ""
                      }
                    />
                  </div>
                </SheetSection>
                <SheetSection
                  title="Placement"
                  action={
                    <Button
                      variant="ghost"
                      size="sm"
                      className={PRESS}
                      onClick={onAssign}
                    >
                      <BuildingsIcon weight={ICON_WEIGHT} />
                      {placement ? "Change" : "Assign company"}
                    </Button>
                  }
                >
                  <div className={SHEET_LIST}>
                    <InfoRow
                      label="Class"
                      value={group ? `${group.name} · ${group.year}` : ""}
                    />
                    {group && !group.archived && teacherOptions.length > 0 ? (
                      <div className="flex items-center justify-between gap-3 px-3 py-2">
                        <span className="text-muted-foreground">
                          Mentor teacher
                        </span>
                        <AdminDropdown
                          label="Mentor teacher"
                          value={assignedTeacher?.id ?? ""}
                          items={[
                            { value: "", label: "Unassigned" },
                            ...teacherOptions.map((teacher) => ({
                              value: teacher.id,
                              label: teacher.name,
                            })),
                          ]}
                          onChange={(value) => {
                            const teacher = teacherOptions.find(
                              (teacher) => teacher.id === value,
                            );
                            void assignTeacher({
                              studentId: student.id,
                              teacherId: teacher?.id,
                            }).then(
                              () =>
                                toast.success(
                                  teacher
                                    ? "Mentor teacher assigned"
                                    : "Mentor teacher cleared",
                                ),
                              coordinatorError,
                            );
                          }}
                        />
                      </div>
                    ) : (
                      <InfoRow
                        label="Mentor teacher"
                        value={assignedTeacher?.name ?? ""}
                      />
                    )}
                    <InfoRow label="Company" value={placement?.name ?? ""} />
                    <InfoRow
                      label="Business mentor"
                      value={
                        mentor(student.companyId, student.mentorId)?.name ?? ""
                      }
                    />
                  </div>
                </SheetSection>
              </SheetBody>
            </TabsContent>

            <TabsContent value="documents" className="min-h-0 flex-1">
              <SheetBody>
                <SheetSection
                  title="Documents"
                  action={
                    <Button
                      variant="ghost"
                      size="sm"
                      className={PRESS}
                      onClick={() => setGenerating(true)}
                    >
                      <FilePlusIcon weight={ICON_WEIGHT} />
                      Generate
                    </Button>
                  }
                >
                  <ul className={SHEET_LIST}>
                    {DOCUMENT_TYPES.map((d) => (
                      <li key={d.id}>
                        <button
                          type="button"
                          disabled={student.documents[d.id] === "missing"}
                          onClick={() =>
                            void openCoordinatorDocument(
                              client,
                              student.files[d.id],
                              DOCUMENT_STATUS_LABELS[student.documents[d.id]],
                              setViewing,
                            )
                          }
                          className={cn(
                            SHEET_ROW,
                            "w-full justify-between text-left enabled:cursor-pointer",
                          )}
                        >
                          <span className="font-medium">{d.label}</span>
                          <DocumentStatusBadge
                            status={student.documents[d.id]}
                          />
                        </button>
                      </li>
                    ))}
                  </ul>
                </SheetSection>
              </SheetBody>
            </TabsContent>

            <TabsContent value="absences" className="min-h-0 flex-1">
              <SheetBody>
                <SheetStats
                  items={[
                    ["Total", `${hours}h`],
                    ["Excused", `${excused}h`],
                    ["Unexcused", `${hours - excused}h`],
                  ]}
                />
                <SheetSection title="History" count={student.absences.length}>
                  {student.absences.length === 0 ? (
                    <p className="text-muted-foreground">
                      No absences recorded.
                    </p>
                  ) : (
                    <ul className={SHEET_LIST}>
                      {student.absences.map((a) => (
                        <li key={a.id} className={SHEET_ROW}>
                          <span className="w-20 tabular-nums">
                            {formatDate(a.date)}
                          </span>
                          <span className="flex-1 truncate text-muted-foreground">
                            {a.reason}
                          </span>
                          <span className="tabular-nums">{a.hours}h</span>
                          <span
                            className={cn(
                              "w-16 text-right",
                              a.excused ? "text-emerald-600" : "text-amber-600",
                            )}
                          >
                            {a.excused ? "Excused" : "Unexcused"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </SheetSection>
              </SheetBody>
            </TabsContent>
          </Tabs>

          <SheetFooter>
            <Button
              variant="ghost"
              className={PRESS}
              onClick={() =>
                exportCoordinatorReport(student.name, [
                  ["Name", "Email", "Class", "Company"],
                  [
                    student.name,
                    student.email,
                    group?.name ?? "",
                    placement?.name ?? "",
                  ],
                ])
              }
            >
              <ExportIcon weight={ICON_WEIGHT} />
              Export report
            </Button>
          </SheetFooter>
        </SheetContent>
        <DocumentViewer file={viewing} onClose={() => setViewing(null)} />
      </Sheet>
      <GenerateDocumentDialog
        open={generating}
        onOpenChange={setGenerating}
        students={[student]}
        initialStudentIds={[student.id]}
      />
    </>
  );
}
