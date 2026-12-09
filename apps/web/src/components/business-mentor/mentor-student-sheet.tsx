"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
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
  CaretRightIcon,
  ChatCircleIcon,
  DownloadSimpleIcon,
} from "@phosphor-icons/react";
import { useConvex } from "convex/react";
import type { FunctionArgs } from "convex/server";
import type { ReactNode } from "react";
import { toast } from "sonner";
import { PRESS } from "@/components/admin/admin-table";
import { weekLabel } from "@/components/business-mentor/attendance-controls";
import { DocumentStatusBadge } from "@/components/coordinator/document-status";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetBody,
  SheetSection,
  SheetStats,
} from "@/components/sheet-section";
import { StatusBadge } from "@/components/status-badge";
import { entryFor } from "@/constants/business-mentor";
import {
  DOCUMENT_STATUS_LABELS,
  DOCUMENT_TYPES,
} from "@/constants/coordinator";
import { ICON_WEIGHT } from "@/constants/navigation";
import type { MentorStudent } from "@/hooks/use-mentor-workspace";
import type { ViewerFile } from "@/lib/document-files";
import { cn } from "@/lib/utils";

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-2 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate text-right font-medium">{value || "—"}</span>
    </div>
  );
}

const mail = (email: string) =>
  email ? (
    <a href={`mailto:${email}`} className="hover:underline">
      {email}
    </a>
  ) : (
    "—"
  );

export function MentorStudentSheet({
  open,
  student,
  weeks,
  tab,
  onTabChange,
  onClose,
  onView,
  onMessage,
}: {
  open: boolean;
  student: MentorStudent;
  weeks: string[];
  tab: string;
  onTabChange: (tab: string) => void;
  onClose: () => void;
  onView: (file: ViewerFile) => void;
  onMessage: (name: string) => void;
}) {
  const client = useConvex();
  const history = [...weeks]
    .reverse()
    .map((week) => ({ week, entry: entryFor(student.attendance, week) }));
  const count = (s: string) =>
    history.filter((h) => h.entry.status === s).length;
  const teacher = student.teacher;

  async function fileFor(type: (typeof DOCUMENT_TYPES)[number]["id"]) {
    const id = student.files[type];
    if (!id) return null;
    const file = await client.query(api.businessMentor.document, {
      id: id as FunctionArgs<typeof api.businessMentor.document>["id"],
    });
    return file;
  }

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{student.name}</SheetTitle>
          <SheetDescription>
            {student.className || "—"} · {student.classYear}
          </SheetDescription>
        </SheetHeader>

        <Tabs
          value={tab}
          onValueChange={(v) => onTabChange(String(v))}
          className="flex min-h-0 flex-1 flex-col gap-0"
        >
          <TabsList className="mx-5 mb-2 self-start">
            <TabsTrigger value="info">Info</TabsTrigger>
            <TabsTrigger value="documents">Documents</TabsTrigger>
            <TabsTrigger value="attendance">Attendance</TabsTrigger>
          </TabsList>

          <TabsContent value="info" className="flex min-h-0 flex-1 flex-col">
            <SheetBody>
              <SheetSection title="Student">
                <div className={SHEET_LIST}>
                  <InfoRow label="Class" value={student.className} />
                  <InfoRow label="School year" value={student.classYear} />
                  <InfoRow label="Email" value={mail(student.email)} />
                  <InfoRow label="Phone" value={student.phone} />
                </div>
              </SheetSection>
              <SheetSection
                title="School mentor teacher"
                action={
                  teacher?.name ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={PRESS}
                      onClick={() => onMessage(teacher.email)}
                    >
                      <ChatCircleIcon weight={ICON_WEIGHT} />
                      Message
                    </Button>
                  ) : undefined
                }
              >
                <div className={SHEET_LIST}>
                  <InfoRow label="Name" value={teacher?.name} />
                  <InfoRow
                    label="Email"
                    value={teacher?.email ? mail(teacher.email) : "—"}
                  />
                  <InfoRow label="Phone" value={teacher?.phone} />
                </div>
              </SheetSection>
            </SheetBody>
          </TabsContent>

          <TabsContent
            value="documents"
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody>
              <SheetSection title="Documents" count={DOCUMENT_TYPES.length}>
                <ul className={SHEET_LIST}>
                  {DOCUMENT_TYPES.map((t) => {
                    const status = student.documents[t.id];
                    const hasFile = Boolean(student.files[t.id]);
                    return (
                      <li key={t.id} className="flex items-center">
                        <button
                          type="button"
                          disabled={!hasFile}
                          onClick={() => {
                            void fileFor(t.id)
                              .then((file) => {
                                if (!file) throw new Error("missing");
                                onView({
                                  ...file,
                                  meta: DOCUMENT_STATUS_LABELS[status],
                                });
                              })
                              .catch(() => {
                                toast.error(
                                  "No file is available for this document.",
                                );
                              });
                          }}
                          className={cn(
                            SHEET_ROW,
                            "group min-w-0 flex-1 text-left enabled:cursor-pointer disabled:hover:bg-transparent",
                          )}
                        >
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate font-medium">
                              {t.label}
                            </span>
                            <span className="truncate text-muted-foreground">
                              {status === "missing"
                                ? "No upload yet"
                                : DOCUMENT_STATUS_LABELS[status]}
                            </span>
                          </span>
                          <DocumentStatusBadge status={status} />
                          <CaretRightIcon
                            weight={ICON_WEIGHT}
                            className={cn(
                              "size-3 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5",
                              !hasFile && "invisible",
                            )}
                          />
                        </button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Download ${t.label}`}
                          className={cn(PRESS, !hasFile && "invisible")}
                          onClick={() => {
                            void fileFor(t.id)
                              .then((file) => {
                                if (!file) throw new Error("missing");
                                const link = document.createElement("a");
                                link.href = file.url;
                                link.download = file.name;
                                link.click();
                              })
                              .catch(() => {
                                toast.error(
                                  "No file is available for this document.",
                                );
                              });
                          }}
                        >
                          <DownloadSimpleIcon weight={ICON_WEIGHT} />
                        </Button>
                      </li>
                    );
                  })}
                </ul>
              </SheetSection>
              <p className="text-[11px] text-muted-foreground">
                The school mentor teacher reviews and approves documents.
              </p>
            </SheetBody>
          </TabsContent>

          <TabsContent
            value="attendance"
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody>
              <SheetStats
                items={[
                  ["Present", count("present")],
                  ["Absent", count("absent")],
                  ["Pending", count("pending")],
                ]}
              />
              <SheetSection title="Week by week" count={history.length}>
                <ul className={SHEET_LIST}>
                  {history.map(({ week, entry }) => (
                    <li key={week} className={SHEET_ROW}>
                      <span className="w-36 shrink-0 tabular-nums">
                        {weekLabel(week)}
                      </span>
                      <span className="flex-1 truncate text-muted-foreground">
                        {entry.reason ?? ""}
                      </span>
                      <StatusBadge status={entry.status} />
                    </li>
                  ))}
                </ul>
              </SheetSection>
            </SheetBody>
          </TabsContent>
        </Tabs>

        <SheetFooter>
          <Button variant="ghost" className={PRESS} onClick={onClose}>
            Close
          </Button>
          <Button className={PRESS} onClick={() => onMessage(student.email)}>
            <ChatCircleIcon weight={ICON_WEIGHT} />
            Message student
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
