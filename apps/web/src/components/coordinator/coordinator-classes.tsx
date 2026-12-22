"use client";

import { api } from "@internium/backend/convex/_generated/api";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@internium/ui/components/alert-dialog";
import { Badge } from "@internium/ui/components/badge";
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
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@internium/ui/components/dropdown-menu";
import { Field, FieldGroup, FieldLabel } from "@internium/ui/components/field";
import { Input } from "@internium/ui/components/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@internium/ui/components/sheet";
import { Tabs, TabsList, TabsTrigger } from "@internium/ui/components/tabs";
import {
  ArrowFatLineUpIcon,
  CaretDownIcon,
  CheckIcon,
  ExportIcon,
  GraduationCapIcon,
  MagnifyingGlassIcon,
  PlusIcon,
} from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
  AdminDropdown,
  AdminPage,
  AdminTable,
  AdminTableEmpty,
  CELL,
  PRESS,
} from "@/components/admin/admin-table";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetBody,
  SheetSection,
} from "@/components/sheet-section";
import type { ClassGroup } from "@/constants/coordinator";
import { ICON_WEIGHT } from "@/constants/navigation";
import { useCoordinatorWorkspace } from "@/hooks/use-coordinator-workspace";
import { useRetained } from "@/hooks/use-retained";
import {
  coordinatorError,
  exportCoordinatorReport,
} from "@/lib/coordinator-files";
import { cn } from "@/lib/utils";

function nextYear(year: string) {
  const [a, b] = year.split("/").map(Number);
  return `${(a ?? 0) + 1}/${String((b ?? 0) + 1).padStart(2, "0")}`;
}

/** 13th grade is the senior year; promoting it graduates the class. */
const FINAL_GRADE = 13;
const gradeOf = (name: string) => Number(/^\d+/.exec(name)?.[0] ?? 0);
const isFinal = (c: ClassGroup) => gradeOf(c.name) >= FINAL_GRADE;
const nextName = (name: string) =>
  name.replace(/^\d+/, (n) => String(Math.min(Number(n) + 1, FINAL_GRADE)));

export function CoordinatorClasses() {
  const { classes, students, teachers } = useCoordinatorWorkspace();
  const save = useMutation(api.coordinator.saveClass);
  const move = useMutation(api.coordinator.moveStudents);
  const promote = useMutation(api.coordinator.promote);
  const teacherName = (id: string) =>
    teachers.find((teacher) => teacher.id === id)?.name ?? "—";
  const [tab, setTab] = useState<"active" | "archived">("active");
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const visible = classes.filter((c) => c.archived === (tab === "archived"));
  const open = classes.find((c) => c.id === openId) ?? null;
  const shown = useRetained(open);

  return (
    <AdminPage
      title="Classes"
      description="Classes, mentor teachers, and yearly promotion."
      actions={
        <Button className={PRESS} onClick={() => setAdding(true)}>
          <PlusIcon weight="bold" />
          Add class
        </Button>
      }
    >
      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <TabsList>
          <TabsTrigger value="active">Active</TabsTrigger>
          <TabsTrigger value="archived">Archived</TabsTrigger>
        </TabsList>
      </Tabs>

      <AdminTable
        head={[
          { label: "Name" },
          { label: "Year" },
          { label: "Mentor teachers" },
          { label: "Students", className: "text-right" },
        ]}
        empty={
          visible.length === 0 ? (
            <AdminTableEmpty>No classes here yet.</AdminTableEmpty>
          ) : undefined
        }
      >
        {visible.map((c) => (
          <tr
            key={c.id}
            tabIndex={0}
            onClick={() => setOpenId(c.id)}
            onKeyDown={(e) => {
              if (e.key === "Enter") setOpenId(c.id);
            }}
            className={cn(
              "cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none",
              c.archived && "text-muted-foreground",
            )}
          >
            <td className={cn(CELL, "font-medium")}>{c.name}</td>
            <td className={cn(CELL, "tabular-nums")}>{c.year}</td>
            <td className={CELL}>
              {c.teacherIds.map(teacherName).join(", ") || "—"}
            </td>
            <td className={cn(CELL, "text-right tabular-nums")}>
              {students.filter((s) => s.classId === c.id).length}
            </td>
          </tr>
        ))}
      </AdminTable>

      {adding && (
        <AddClassDialog
          teachers={teachers}
          onClose={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            setTab("active");
          }}
        />
      )}
      {shown ? (
        <ClassSheet
          open={open !== null}
          group={shown}
          students={students}
          onClose={() => setOpenId(null)}
          onSave={(patch) => {
            const group = { ...shown, ...patch };
            const teacherIds = teachers
              .filter((teacher) => group.teacherIds.includes(teacher.id))
              .map((teacher) => teacher.id);
            void save({
              id: shown.id,
              name: group.name,
              year: group.year,
              teacherIds,
            }).then(() => toast.success("Class saved"), coordinatorError);
          }}
          onAddStudents={(ids) => move({ id: shown.id, students: ids })}
          onPromote={() => {
            void promote({ id: shown.id }).then(() => {
              setOpenId(null);
              toast.success(
                isFinal(shown)
                  ? `${shown.name} graduated`
                  : `${shown.name} promoted`,
              );
            }, coordinatorError);
          }}
        />
      ) : null}
    </AdminPage>
  );
}

function AddClassDialog({
  teachers,
  onClose,
  onCreated,
}: {
  teachers: ReturnType<typeof useCoordinatorWorkspace>["teachers"];
  onClose: () => void;
  onCreated: () => void;
}) {
  const create = useMutation(api.coordinator.createClass);
  const [name, setName] = useState("");
  const [year, setYear] = useState("");
  const [first, setFirst] = useState("");
  const [second, setSecond] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = teachers.filter(
    (teacher) => teacher.id === first || teacher.id === second,
  );
  const valid =
    name.trim() && /^\d{4}\/\d{2}$/.test(year.trim()) && selected.length === 2;

  async function save() {
    if (!valid || saving) return;
    setSaving(true);
    try {
      await create({
        name,
        year,
        teacherIds: selected.map((teacher) => teacher.id),
      });
      toast.success("Class added");
      onCreated();
    } catch (error) {
      coordinatorError(error);
    } finally {
      setSaving(false);
    }
  }

  function teacherOptions(excluded: string) {
    return teachers
      .filter((teacher) => teacher.id !== excluded)
      .map((teacher) => ({ value: teacher.id, label: teacher.name }));
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <DialogHeader>
            <DialogTitle>Add class</DialogTitle>
            <DialogDescription>
              Set the school year and assign two mentor teachers.
            </DialogDescription>
          </DialogHeader>
          <FieldGroup className="gap-3">
            <Field>
              <FieldLabel htmlFor="new-class-name">Class name</FieldLabel>
              <Input
                id="new-class-name"
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="new-class-year">Year</FieldLabel>
              <Input
                id="new-class-year"
                value={year}
                maxLength={7}
                placeholder="2026/27"
                onChange={(event) => setYear(event.target.value)}
              />
            </Field>
            <Field>
              <FieldLabel>Mentor teacher 1</FieldLabel>
              <AdminDropdown
                label="Mentor teacher 1"
                value={first}
                onChange={setFirst}
                items={teacherOptions(second)}
                className="w-full justify-between"
              />
            </Field>
            <Field>
              <FieldLabel>Mentor teacher 2</FieldLabel>
              <AdminDropdown
                label="Mentor teacher 2"
                value={second}
                onChange={setSecond}
                items={teacherOptions(first)}
                className="w-full justify-between"
              />
            </Field>
          </FieldGroup>
          {teachers.length < 2 && (
            <p className="text-xs text-muted-foreground">
              Two mentor teachers are required.
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              className={PRESS}
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" className={PRESS} disabled={!valid || saving}>
              <PlusIcon weight="bold" />
              Add class
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ClassSheet({
  students,
  open,
  group,
  onClose,
  onSave,
  onAddStudents,
  onPromote,
}: {
  open: boolean;
  group: ClassGroup;
  students: ReturnType<typeof useCoordinatorWorkspace>["students"];
  onClose: () => void;
  onSave: (patch: Partial<ClassGroup>) => void;
  onAddStudents: (ids: string[]) => Promise<unknown>;
  onPromote: () => void;
}) {
  const readOnly = group.archived;
  const { teachers: TEACHERS, classes } = useCoordinatorWorkspace();
  const classNames = new Map<string, string>(
    classes.map((c) => [c.id, c.name]),
  );
  const teacherName = (id: string) =>
    TEACHERS.find((teacher) => teacher.id === id)?.name ?? "—";
  const [name, setName] = useState(group.name);
  const [year, setYear] = useState(group.year);
  const [teacherIds, setTeacherIds] = useState(group.teacherIds);
  const [promoting, setPromoting] = useState(false);
  const [addingStudents, setAddingStudents] = useState(false);
  const final = isFinal(group);

  useEffect(() => {
    if (!open) return;
    setName(group.name);
    setYear(group.year);
    setTeacherIds(group.teacherIds);
    setPromoting(false);
  }, [open, group]);
  const members = students.filter((s) => s.classId === group.id);
  const others = students.filter((s) => s.classId !== group.id);

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <SheetContent>
        <SheetHeader>
          <SheetTitle>
            {group.name}
            {readOnly ? (
              <Badge variant="outline" className="ml-2 align-middle">
                {group.graduated ? "Graduated" : "Archived"}
              </Badge>
            ) : null}
          </SheetTitle>
          <SheetDescription>
            {readOnly
              ? `${group.graduated ? "Graduated" : "Archived"} classes are read-only.`
              : group.year}
          </SheetDescription>
        </SheetHeader>
        <SheetBody>
          <SheetSection title="Details">
            <FieldGroup className="grid grid-cols-2 gap-3">
              <Field>
                <FieldLabel htmlFor="class-name">Name</FieldLabel>
                <Input
                  id="class-name"
                  value={name}
                  disabled={readOnly}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="class-year">Year</FieldLabel>
                <Input
                  id="class-year"
                  value={year}
                  disabled={readOnly}
                  onChange={(e) => setYear(e.target.value)}
                />
              </Field>
              <Field className="col-span-2">
                <FieldLabel>Mentor teachers</FieldLabel>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    disabled={readOnly}
                    render={
                      <Button
                        variant="outline"
                        className="w-full justify-between font-normal"
                      />
                    }
                  >
                    <span className="truncate">
                      {teacherIds.map(teacherName).join(", ") ||
                        "Pick teachers"}
                    </span>
                    <CaretDownIcon
                      weight={ICON_WEIGHT}
                      className="size-3 text-muted-foreground"
                    />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="min-w-56">
                    {TEACHERS.map((t) => (
                      <DropdownMenuCheckboxItem
                        key={t.id}
                        checked={teacherIds.includes(t.id)}
                        onCheckedChange={(checked) =>
                          setTeacherIds((cur) =>
                            checked
                              ? [...cur, t.id]
                              : cur.filter((id) => id !== t.id),
                          )
                        }
                      >
                        {t.name}
                      </DropdownMenuCheckboxItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              </Field>
            </FieldGroup>
          </SheetSection>

          <SheetSection
            title="Students"
            count={members.length}
            action={
              readOnly ? null : (
                <Button
                  variant="ghost"
                  size="sm"
                  className={PRESS}
                  onClick={() => setAddingStudents(true)}
                >
                  <PlusIcon weight="bold" />
                  Add students
                </Button>
              )
            }
          >
            <ul className={SHEET_LIST}>
              {members.map((s) => (
                <li key={s.id} className={SHEET_ROW}>
                  <span className="font-medium">{s.name}</span>
                  <span className="ml-auto truncate text-muted-foreground">
                    {s.email}
                  </span>
                </li>
              ))}
              {members.length === 0 ? (
                <li className="px-2 py-1.5 text-muted-foreground">
                  No students yet.
                </li>
              ) : null}
            </ul>
          </SheetSection>
        </SheetBody>
        <SheetFooter className="justify-start">
          <Button
            variant="ghost"
            className={PRESS}
            onClick={() =>
              exportCoordinatorReport(group.name, [
                ["Name", "Email"],
                ...students
                  .filter((s) => s.classId === group.id)
                  .map((s) => [s.name, s.email]),
              ])
            }
          >
            <ExportIcon weight={ICON_WEIGHT} />
            Export report
          </Button>
          {readOnly ? null : (
            <>
              <Button
                variant="ghost"
                className={PRESS}
                onClick={() => setPromoting(true)}
              >
                {final ? (
                  <GraduationCapIcon weight={ICON_WEIGHT} />
                ) : (
                  <ArrowFatLineUpIcon weight={ICON_WEIGHT} />
                )}
                {final ? "Graduate" : "Promote"}
              </Button>
              <Button
                className={cn("ml-auto", PRESS)}
                onClick={() => onSave({ name, year, teacherIds })}
              >
                <CheckIcon weight={ICON_WEIGHT} />
                Save
              </Button>
            </>
          )}
        </SheetFooter>
      </SheetContent>

      {addingStudents ? (
        <AddStudentsDialog
          group={group}
          others={others}
          classNameOf={(id) => classNames.get(id) ?? "No class"}
          onClose={() => setAddingStudents(false)}
          onAdd={onAddStudents}
        />
      ) : null}

      <AlertDialog open={promoting} onOpenChange={setPromoting}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {final ? "Graduate" : "Promote"} {group.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {final
                ? "Its students graduate and this class is archived as read-only."
                : `Its students move to ${nextName(group.name)} for ${nextYear(group.year)} and this class is archived as read-only.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              className={PRESS}
              onClick={() => {
                if (!promoting) return;
                setPromoting(false);
                onPromote();
              }}
            >
              {final ? (
                <GraduationCapIcon weight={ICON_WEIGHT} />
              ) : (
                <ArrowFatLineUpIcon weight={ICON_WEIGHT} />
              )}
              {final ? "Graduate" : "Promote"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Sheet>
  );
}

function AddStudentsDialog({
  group,
  others,
  classNameOf,
  onClose,
  onAdd,
}: {
  group: ClassGroup;
  others: ReturnType<typeof useCoordinatorWorkspace>["students"];
  classNameOf: (id: string) => string;
  onClose: () => void;
  onAdd: (ids: string[]) => Promise<unknown>;
}) {
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const q = query.trim().toLowerCase();
  const matches = others.filter(
    (s) =>
      s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q),
  );

  function save() {
    if (picked.length === 0 || saving) return;
    setSaving(true);
    void onAdd(picked)
      .then(() => {
        toast.success(
          picked.length === 1
            ? `Student added to ${group.name}`
            : `${picked.length} students added to ${group.name}`,
        );
        onClose();
      }, coordinatorError)
      .finally(() => setSaving(false));
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) onClose();
      }}
    >
      <DialogContent className="sm:max-w-sm">
        <div className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Add students to {group.name}</DialogTitle>
            <DialogDescription>
              Students in another class move here.
            </DialogDescription>
          </DialogHeader>
          <div className="relative">
            <MagnifyingGlassIcon
              weight={ICON_WEIGHT}
              className="-translate-y-1/2 absolute top-1/2 left-2.5 size-3.5 text-muted-foreground"
            />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && matches.length === 1 && matches[0]) {
                  const id = matches[0].id;
                  setPicked((cur) => (cur.includes(id) ? cur : [...cur, id]));
                }
              }}
              placeholder="Search by name or email"
              aria-label="Search students"
              className="pl-8"
            />
          </div>
          <ul className="-mx-1 max-h-64 overflow-y-auto px-1">
            {matches.length === 0 ? (
              <li className="px-2 py-3 text-center text-muted-foreground">
                {others.length === 0
                  ? "Everyone is already here."
                  : "No students match."}
              </li>
            ) : (
              matches.map((s) => {
                const checked = picked.includes(s.id);
                return (
                  <li key={s.id}>
                    <label
                      htmlFor={`add-student-${s.id}`}
                      className={cn(
                        SHEET_ROW,
                        "cursor-pointer gap-3",
                        checked && "bg-muted",
                      )}
                    >
                      <Checkbox
                        id={`add-student-${s.id}`}
                        checked={checked}
                        onCheckedChange={(on) =>
                          setPicked((cur) =>
                            on
                              ? [...cur, s.id]
                              : cur.filter((id) => id !== s.id),
                          )
                        }
                      />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate font-medium">{s.name}</span>
                        <span className="truncate text-muted-foreground">
                          {s.email}
                        </span>
                      </span>
                      <span className="shrink-0 text-muted-foreground">
                        {s.classId ? classNameOf(s.classId) : "No class"}
                      </span>
                    </label>
                  </li>
                );
              })
            )}
          </ul>
          <DialogFooter>
            <Button
              variant="ghost"
              className={PRESS}
              disabled={saving}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button
              className={PRESS}
              disabled={picked.length === 0 || saving}
              onClick={save}
            >
              <PlusIcon weight="bold" />
              {picked.length > 0 ? `Add ${picked.length}` : "Add"}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
