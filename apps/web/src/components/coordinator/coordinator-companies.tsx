"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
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
import {
  BuildingsIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import {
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
import type { Company, Mentor } from "@/constants/coordinator";
import { ICON_WEIGHT } from "@/constants/navigation";
import { useCoordinatorWorkspace } from "@/hooks/use-coordinator-workspace";
import { useRetained } from "@/hooks/use-retained";
import { coordinatorError } from "@/lib/coordinator-files";
import { cn } from "@/lib/utils";

const EMPTY_COMPANY: Company = {
  id: "new",
  name: "",
  contact: "",
  email: "",
  phone: "",
  address: "",
  mentors: [],
};

export function CoordinatorCompanies() {
  const { companies, students: STUDENTS } = useCoordinatorWorkspace();
  const saveCompany = useMutation(api.coordinator.saveCompany);
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const visible = companies.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const open =
    openId === "new"
      ? EMPTY_COMPANY
      : (companies.find((c) => c.id === openId) ?? null);
  const shown = useRetained(open);

  return (
    <AdminPage
      title="Companies"
      description="Host companies, their contacts, and business mentors."
      actions={
        <Button className={PRESS} onClick={() => setOpenId("new")}>
          <PlusIcon weight="bold" />
          Add company
        </Button>
      }
    >
      <div className="relative max-w-xs">
        <MagnifyingGlassIcon
          weight={ICON_WEIGHT}
          className="-translate-y-1/2 absolute top-1/2 left-2.5 size-3.5 text-muted-foreground"
        />
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search companies"
          className="pl-8"
        />
      </div>

      <AdminTable
        head={[
          { label: "Name" },
          { label: "Contact" },
          { label: "Business mentors" },
          { label: "Students", className: "text-right" },
        ]}
        empty={
          visible.length === 0 ? (
            <AdminTableEmpty>No companies match.</AdminTableEmpty>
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
            className="cursor-pointer transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
          >
            <td className={cn(CELL, "font-medium")}>{c.name}</td>
            <td className={CELL}>
              {c.contact}
              <span className="ml-1.5 text-muted-foreground">{c.email}</span>
            </td>
            <td className={CELL}>
              {c.mentors.map((m) => m.name).join(", ") || "—"}
            </td>
            <td className={cn(CELL, "text-right tabular-nums")}>
              {STUDENTS.filter((s) => s.companyId === c.id).length}
            </td>
          </tr>
        ))}
      </AdminTable>

      {shown ? (
        <CompanySheet
          open={open !== null}
          company={shown}
          onClose={() => setOpenId(null)}
          onSave={(next) => {
            const { id, ...company } = next;
            const existing = companies.find((item) => item.id === id);
            void saveCompany({ ...company, id: existing?.id }).then(() => {
              toast.success(`${next.name} saved`);
              setOpenId(null);
            }, coordinatorError);
          }}
        />
      ) : null}
    </AdminPage>
  );
}

function CompanySheet({
  open,
  company,
  onClose,
  onSave,
}: {
  open: boolean;
  company: Company;
  onClose: () => void;
  onSave: (company: Company) => void;
}) {
  const { classes: CLASSES, students: STUDENTS } = useCoordinatorWorkspace();
  const [draft, setDraft] = useState(company);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(company);
    setEditing(null);
  }, [open, company]);
  const placed = STUDENTS.filter((s) => s.companyId === company.id);
  const isNew = company.id === "new";

  function set<K extends keyof Company>(key: K, value: Company[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }
  function setMentor(id: string, patch: Partial<Mentor>) {
    set(
      "mentors",
      draft.mentors.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    );
  }

  const fields = [
    ["name", "Name"],
    ["contact", "Contact person"],
    ["email", "Email"],
    ["phone", "Phone"],
    ["address", "Address"],
  ] as const;

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{isNew ? "New company" : company.name}</SheetTitle>
          <SheetDescription>
            {isNew ? "Add a host company." : `${placed.length} students placed`}
          </SheetDescription>
        </SheetHeader>

        <SheetBody>
          <SheetSection title="Details">
            <FieldGroup className="grid grid-cols-2 gap-3">
              {fields.map(([key, label]) => (
                <Field
                  key={key}
                  className={cn(key === "address" && "col-span-2")}
                >
                  <FieldLabel htmlFor={`company-${key}`}>{label}</FieldLabel>
                  <Input
                    id={`company-${key}`}
                    value={draft[key]}
                    onChange={(e) => set(key, e.target.value)}
                  />
                </Field>
              ))}
            </FieldGroup>
          </SheetSection>

          <SheetSection
            title="Business mentors"
            count={draft.mentors.length}
            action={
              <Button
                variant="ghost"
                size="sm"
                className={PRESS}
                onClick={() => {
                  const id = `m-${Date.now()}`;
                  set("mentors", [
                    ...draft.mentors,
                    { id, name: "", email: "", phone: "" },
                  ]);
                  setEditing(id);
                }}
              >
                <PlusIcon weight="bold" />
                Add mentor
              </Button>
            }
          >
            {draft.mentors.length === 0 ? (
              <p className="text-muted-foreground">No mentors yet.</p>
            ) : (
              <ul className={SHEET_LIST}>
                {draft.mentors.map((m) =>
                  editing === m.id ? (
                    <li key={m.id} className="flex items-center gap-1.5 py-1">
                      <Input
                        autoFocus
                        placeholder="Name"
                        value={m.name}
                        onChange={(e) =>
                          setMentor(m.id, { name: e.target.value })
                        }
                      />
                      <Input
                        placeholder="Email"
                        value={m.email}
                        onChange={(e) =>
                          setMentor(m.id, { email: e.target.value })
                        }
                      />
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label="Done"
                        disabled={!m.name.trim()}
                        onClick={() => setEditing(null)}
                      >
                        <CheckIcon weight={ICON_WEIGHT} />
                      </Button>
                    </li>
                  ) : (
                    <li key={m.id} className={cn(SHEET_ROW, "group py-1")}>
                      <span className="font-medium">{m.name}</span>
                      <span className="truncate text-muted-foreground">
                        {m.email}
                      </span>
                      <span className="ml-auto flex opacity-100 transition-opacity duration-150 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-within:opacity-100">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Edit ${m.name}`}
                          onClick={() => setEditing(m.id)}
                        >
                          <PencilSimpleIcon weight={ICON_WEIGHT} />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${m.name}`}
                          onClick={() =>
                            set(
                              "mentors",
                              draft.mentors.filter((x) => x.id !== m.id),
                            )
                          }
                        >
                          <TrashIcon weight={ICON_WEIGHT} />
                        </Button>
                      </span>
                    </li>
                  ),
                )}
              </ul>
            )}
          </SheetSection>

          {!isNew ? (
            <SheetSection title="Placed students" count={placed.length}>
              {placed.length === 0 ? (
                <p className="text-muted-foreground">Nobody placed here yet.</p>
              ) : (
                <ul className={SHEET_LIST}>
                  {placed.map((s) => (
                    <li key={s.id} className={cn(SHEET_ROW, "justify-between")}>
                      <span className="font-medium">{s.name}</span>
                      <span className="text-muted-foreground">
                        {CLASSES.find((c) => c.id === s.classId)?.name} ·{" "}
                        {draft.mentors.find((m) => m.id === s.mentorId)?.name ??
                          "No mentor"}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </SheetSection>
          ) : null}
        </SheetBody>

        <SheetFooter>
          <Button variant="ghost" className={PRESS} onClick={onClose}>
            Cancel
          </Button>
          <Button
            className={PRESS}
            disabled={!draft.name.trim()}
            onClick={() =>
              onSave({
                ...draft,
                mentors: draft.mentors.filter((m) => m.name.trim()),
              })
            }
          >
            {isNew ? (
              <BuildingsIcon weight={ICON_WEIGHT} />
            ) : (
              <CheckIcon weight={ICON_WEIGHT} />
            )}
            {isNew ? "Add company" : "Save"}
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
