"use client";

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
import { ChatCircleIcon, PlusIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { formatDate, PRESS } from "@/components/admin/admin-table";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetBody,
  SheetSection,
  SheetStats,
} from "@/components/sheet-section";
import { StudentDocumentList } from "@/components/teacher/student-document-list";
import { ICON_WEIGHT } from "@/constants/navigation";
import {
  ABSENCE_THRESHOLD,
  type TeacherFile,
  type TeacherStudent,
} from "@/constants/teacher";

function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 px-2 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="truncate text-right font-medium">{value || "—"}</span>
    </div>
  );
}

export function StudentSheet({
  open,
  student,
  tab,
  onTabChange,
  onClose,
  onOpenDocument,
  onAddAbsence,
  onMessage,
}: {
  open: boolean;
  student: TeacherStudent;
  tab: string;
  onTabChange: (tab: string) => void;
  onClose: () => void;
  onOpenDocument: (file: TeacherFile) => void;
  onAddAbsence: () => void;
  onMessage: (name: string) => void;
  children?: ReactNode;
}) {
  const byTeacher = student.absences.filter(
    (a) => a.recordedBy === "Teacher",
  ).length;
  const classLabel = student.className
    ? `${student.className}${student.classYear ? ` · ${student.classYear}` : ""}`
    : "";

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()}>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>{student.name}</SheetTitle>
          <SheetDescription>
            {student.className || "—"} · {student.companyName || "No company"}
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
            <TabsTrigger value="absences">Absences</TabsTrigger>
          </TabsList>

          <TabsContent value="info" className="flex min-h-0 flex-1 flex-col">
            <SheetBody>
              <SheetSection title="Student">
                <div className={SHEET_LIST}>
                  <InfoRow label="Class" value={classLabel} />
                  <InfoRow label="Email" value={student.email} />
                  <InfoRow label="Phone" value={student.phone} />
                </div>
              </SheetSection>
              <SheetSection title="Company">
                <div className={SHEET_LIST}>
                  <InfoRow label="Name" value={student.companyName} />
                  <InfoRow label="Address" value={student.companyAddress} />
                </div>
              </SheetSection>
              <SheetSection
                title="Business mentor"
                action={
                  student.mentor ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      className={PRESS}
                      onClick={() => {
                        const mentor = student.mentor;
                        if (mentor) onMessage(mentor.email);
                      }}
                    >
                      <ChatCircleIcon weight={ICON_WEIGHT} />
                      Message
                    </Button>
                  ) : null
                }
              >
                <div className={SHEET_LIST}>
                  <InfoRow label="Name" value={student.mentor?.name} />
                  <InfoRow
                    label="Email"
                    value={
                      student.mentor ? (
                        <a
                          href={`mailto:${student.mentor.email}`}
                          className="hover:underline"
                        >
                          {student.mentor.email}
                        </a>
                      ) : (
                        ""
                      )
                    }
                  />
                  <InfoRow label="Phone" value={student.mentor?.phone} />
                </div>
              </SheetSection>
            </SheetBody>
          </TabsContent>

          <TabsContent
            value="documents"
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody>
              <StudentDocumentList student={student} onOpen={onOpenDocument} />
            </SheetBody>
          </TabsContent>

          <TabsContent
            value="absences"
            className="flex min-h-0 flex-1 flex-col"
          >
            <SheetBody>
              <SheetStats
                items={[
                  ["Total", student.absences.length],
                  ["By you", byTeacher],
                  ["By mentor", student.absences.length - byTeacher],
                ]}
              />
              <SheetSection
                title="History"
                count={student.absences.length}
                action={
                  <Button
                    variant="ghost"
                    size="sm"
                    className={PRESS}
                    onClick={onAddAbsence}
                  >
                    <PlusIcon weight="bold" />
                    Add absence
                  </Button>
                }
              >
                {student.absences.length > ABSENCE_THRESHOLD ? (
                  <p className="rounded-lg bg-muted/50 px-3 py-2 text-muted-foreground">
                    Above the threshold of {ABSENCE_THRESHOLD} absences.
                  </p>
                ) : null}
                {student.absences.length === 0 ? (
                  <p className="text-muted-foreground">No absences recorded.</p>
                ) : (
                  <ul className={SHEET_LIST}>
                    {student.absences.map((a) => (
                      <li key={a.id} className={SHEET_ROW}>
                        <span className="w-20 shrink-0 tabular-nums">
                          {formatDate(a.date)}
                        </span>
                        <span className="flex-1 truncate text-muted-foreground">
                          {a.reason}
                        </span>
                        <span className="shrink-0 text-muted-foreground">
                          {a.recordedBy === "Teacher"
                            ? "Teacher"
                            : `Mentor · ${a.recorder}`}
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
