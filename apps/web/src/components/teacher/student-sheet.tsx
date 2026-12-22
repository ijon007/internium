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
import { AbsencePanel } from "@/components/absence-panel";
import { PRESS } from "@/components/admin/admin-table";
import {
  SHEET_LIST,
  SheetBody,
  SheetSection,
} from "@/components/sheet-section";
import { StudentDocumentList } from "@/components/teacher/student-document-list";
import { ICON_WEIGHT } from "@/constants/navigation";
import type { TeacherFile, TeacherStudent } from "@/constants/teacher";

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
              <AbsencePanel
                absences={student.absences}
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
              />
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
