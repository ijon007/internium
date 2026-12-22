"use client";

import { Button } from "@internium/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@internium/ui/components/popover";
import {
  CalendarBlankIcon,
  CaretDownIcon,
  CaretLeftIcon,
  CaretRightIcon,
} from "@phosphor-icons/react";
import { useState } from "react";
import { PRESS } from "@/components/admin/admin-table";
import { SHEET_ROW } from "@/components/sheet-section";
import {
  STATUS_LABELS,
  StatusBadge,
  statusVars,
} from "@/components/status-badge";
import { ICON_WEIGHT } from "@/constants/navigation";
import type { DocEntry } from "@/constants/student";
import { dateFormat } from "@/lib/date-format";
import { periodLabel, periodOf, weeksOfMonth } from "@/lib/student-documents";
import { cn } from "@/lib/utils";

const MONTHS = Array.from({ length: 12 }, (_, month) => month);
const shortMonth = dateFormat({ month: "short" });
const longMonth = dateFormat({ month: "long", year: "numeric" });
const dayMonth = dateFormat({ day: "numeric", month: "short" });

/** Picks the month or week a repeating document is for, showing what is already handed in. */
export function PeriodPicker({
  kind,
  value,
  entries,
  onChange,
}: {
  kind: "month" | "week";
  value: string | null;
  entries: DocEntry[];
  onChange: (period: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => new Date());
  const year = view.getFullYear();
  const month = view.getMonth();
  const current = periodOf(kind, new Date());
  const statuses = new Map(entries.map((e) => [e.id, e.status]));

  function step(direction: 1 | -1) {
    setView(
      kind === "month"
        ? new Date(year + direction, month, 1)
        : new Date(year, month + direction, 1),
    );
  }

  function pick(period: string) {
    onChange(period);
    setOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="lg"
            className="w-fit min-w-44 justify-start gap-1.5 self-start tabular-nums"
          />
        }
      >
        <CalendarBlankIcon
          weight={ICON_WEIGHT}
          className="text-muted-foreground"
        />
        {value ? periodLabel(kind, value) : `Select a ${kind}`}
        <CaretDownIcon
          weight="bold"
          className="ml-auto size-3 text-muted-foreground"
        />
      </PopoverTrigger>
      <PopoverContent align="start" className="gap-2"
        style={{ width: kind === "month" ? 240 : 288 }}>
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Previous ${kind === "month" ? "year" : "month"}`}
            className={PRESS}
            onClick={() => step(-1)}
          >
            <CaretLeftIcon weight="bold" />
          </Button>
          <span aria-live="polite" className="font-medium tabular-nums">
            {kind === "month" ? year : longMonth.format(view)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Next ${kind === "month" ? "year" : "month"}`}
            className={PRESS}
            onClick={() => step(1)}
          >
            <CaretRightIcon weight="bold" />
          </Button>
        </div>

        {kind === "month" ? (
          <div className="grid grid-cols-3 gap-1">
            {MONTHS.map((m) => {
              const date = new Date(year, m, 1);
              const period = periodOf("month", date);
              const status = statuses.get(period);
              const selected = period === value;
              return (
                <Button
                  key={period}
                  variant={selected ? "default" : "ghost"}
                  aria-pressed={selected}
                  aria-label={`${periodLabel("month", period)}${status ? `, ${STATUS_LABELS[status]}` : ""}`}
                  title={status ? STATUS_LABELS[status] : undefined}
                  className={cn(
                    PRESS,
                    "gap-1.5",
                    period === current && !selected && "bg-muted",
                  )}
                  onClick={() => pick(period)}
                >
                  {shortMonth.format(date)}
                  {status ? (
                    <span
                      aria-hidden
                      style={statusVars(status)}
                      className="size-1.5 rounded-full bg-(--status-color)"
                    />
                  ) : null}
                </Button>
              );
            })}
          </div>
        ) : (
          <ul className="flex flex-col gap-0.5">
            {weeksOfMonth(year, month).map(({ period, start, end }) => {
              const status = statuses.get(period);
              return (
                <li key={period}>
                  <button
                    type="button"
                    aria-pressed={period === value}
                    onClick={() => pick(period)}
                    className={cn(
                      SHEET_ROW,
                      "w-full cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
                      period === value &&
                        "bg-muted [@media(hover:hover)]:hover:bg-muted",
                    )}
                  >
                    <span className="font-medium tabular-nums">
                      Week {Number(period.slice(-2))}
                    </span>
                    <span className="flex-1 text-muted-foreground tabular-nums">
                      {dayMonth.format(start)} – {dayMonth.format(end)}
                      {period === current ? " · This week" : ""}
                    </span>
                    {status ? <StatusBadge status={status} /> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
