"use client";

import { AdminPage, SURFACE } from "@/components/admin/admin-table";
import type { StudentAbsence } from "@/constants/student";
import { useStudentWorkspace } from "@/hooks/use-student-workspace";
import { dateFormat } from "@/lib/date-format";
import { cn } from "@/lib/utils";

const parse = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y as number, (m as number) - 1, d);
};

export function StudentAbsences() {
  const { absences } = useStudentWorkspace();
  const days = absences.length;
  const hours = absences.reduce((sum, a) => sum + a.hours, 0);
  const excused = absences.filter((a) => a.excused).length;

  return (
    <AdminPage title="My Absences" description="Absences recorded by your teacher or business mentor.">
      <section className={cn(SURFACE, "flex flex-col gap-5 rounded-xl px-5 py-4 ring-1")}>
        <dl className="grid grid-cols-3 gap-4">
          <Stat label="Absences" value={String(days)} unit={days === 1 ? "day" : "days"} />
          <Stat label="Hours" value={String(hours)} unit={hours === 1 ? "hour" : "hours"} />
          <Stat label="Excused" value={String(excused)} unit={excused === 1 ? "day" : "days"} />
        </dl>
      </section>

      <AbsenceList absences={absences} />
    </AdminPage>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-[11px] font-medium text-muted-foreground">{label}</dt>
      <dd className="font-heading text-xl leading-none font-semibold tracking-[-0.02em] tabular-nums">
        {value}
        <span className="ml-1 text-xs font-normal tracking-normal text-muted-foreground">{unit}</span>
      </dd>
    </div>
  );
}

function AbsenceList({ absences }: { absences: StudentAbsence[] }) {
  if (absences.length === 0) {
    return (
      <section className={cn(SURFACE, "rounded-xl px-5 py-10 text-center text-[13px] text-muted-foreground ring-1")}>
        No absences recorded.
      </section>
    );
  }

  const groups = new Map<string, StudentAbsence[]>();
  for (const a of absences) {
    const month = parse(a.date).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
    groups.set(month, [...(groups.get(month) ?? []), a]);
  }

  return (
    <section className="flex flex-col gap-5">
      {[...groups].map(([month, items]) => (
        <div key={month} className="flex flex-col gap-2">
          <h3 className="flex items-baseline gap-2 px-1 text-[11px] font-semibold tracking-[0.06em] text-muted-foreground uppercase">
            {month}
            <span className="font-normal tracking-normal normal-case tabular-nums">
              {items.length} {items.length === 1 ? "day" : "days"}
            </span>
          </h3>
          <ul className={cn(SURFACE, "divide-y divide-border/60 overflow-hidden rounded-xl ring-1")}>
            {items.map((a) => {
              const d = parse(a.date);
              return (
                <li key={a.id} className="flex items-center gap-4 px-4 py-3">
                  <span className="flex w-10 shrink-0 flex-col items-center rounded-md bg-muted/70 py-1 leading-none">
                    <span className="text-[9px] font-medium text-muted-foreground uppercase">
                      {d.toLocaleDateString("en-GB", { weekday: "short" })}
                    </span>
                    <span className="mt-0.5 text-[15px] font-semibold tabular-nums">{d.getDate()}</span>
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{a.reason || "Absence"}</span>
                  <span className="shrink-0 text-right text-[12px] text-muted-foreground">
                    {a.hours} {a.hours === 1 ? "hour" : "hours"}
                    <span className="block text-[11px] text-muted-foreground/70">
                      {a.excused ? "Excused" : "Unexcused"}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}
