import type { ReactNode } from "react";
import { formatDate } from "@/components/admin/admin-table";
import {
  SHEET_LIST,
  SHEET_ROW,
  SheetSection,
  SheetStats,
} from "@/components/sheet-section";
import { cn } from "@/lib/utils";

/** Absence totals and history for one student, shared by coordinator and teacher. */
export function AbsencePanel({
  absences,
  action,
}: {
  absences: {
    id: string;
    date: string;
    hours: number;
    excused: boolean;
    reason: string;
  }[];
  action?: ReactNode;
}) {
  const hours = absences.reduce((sum, a) => sum + a.hours, 0);
  const excused = absences
    .filter((a) => a.excused)
    .reduce((sum, a) => sum + a.hours, 0);

  return (
    <>
      <SheetStats
        items={[
          ["Total", `${hours}h`],
          ["Excused", `${excused}h`],
          ["Unexcused", `${hours - excused}h`],
        ]}
      />
      <SheetSection title="History" count={absences.length} action={action}>
        {absences.length === 0 ? (
          <p className="text-muted-foreground">No absences recorded.</p>
        ) : (
          <ul className={SHEET_LIST}>
            {absences.map((a) => (
              <li key={a.id} className={SHEET_ROW}>
                <span className="w-20 tabular-nums">{formatDate(a.date)}</span>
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
    </>
  );
}
