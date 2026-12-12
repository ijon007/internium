"use client";

import { CheckIcon, FileTextIcon } from "@phosphor-icons/react";
import { ICON_WEIGHT } from "@/constants/navigation";
import { ROLE_ICONS } from "@/constants/role-icons";
import { ROLE_LABELS, ROLE_PICKER_ORDER } from "@/constants/roles";

const WEEK = ["M", "T", "W", "T", "F"];
const PRESENT_DAYS = 4;

const glass =
  "rounded-xl bg-white/12 p-4 text-white ring-1 ring-white/20 backdrop-blur-md";

export function SignInShowcase() {
  return (
    <div
      aria-hidden="true"
      className="relative hidden overflow-hidden rounded-xl bg-linear-to-br from-brand via-brand-secondary to-brand-accent md:flex md:flex-col md:justify-between md:p-8"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgb(255_255_255/0.18)_1px,transparent_1px)] bg-size-[18px_18px] mask-[radial-gradient(ellipse_at_top_right,black,transparent_75%)]" />
      <div className="absolute -top-24 -right-24 size-72 rounded-full bg-white/20 blur-3xl" />

      <div className="relative ml-auto flex w-72 flex-col gap-3">
        <div
          className={`${glass} flex items-center gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500`}
        >
          <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-white/15">
            <FileTextIcon weight={ICON_WEIGHT} className="size-4.5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium text-sm">Weekly report · Week 6</span>
            <span className="text-white/75 text-xs">Received by school</span>
          </div>
          <div className="flex size-6 items-center justify-center rounded-full bg-[var(--status-approved)]">
            <CheckIcon weight="bold" className="size-3.5" />
          </div>
        </div>

        <div
          className={`${glass} mr-8 flex flex-col gap-3 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:delay-100 motion-safe:fill-mode-both motion-safe:duration-500`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium">Attendance</span>
            <span className="text-white/75">
              {PRESENT_DAYS}/{WEEK.length} days
            </span>
          </div>
          <div className="flex justify-between">
            {WEEK.map((day, index) => (
              <div
                // biome-ignore lint/suspicious/noArrayIndexKey: weekday letters repeat
                key={index}
                className="flex flex-col items-center gap-1.5"
              >
                <span
                  className={`size-6 rounded-md ${index < PRESENT_DAYS ? "bg-white/80" : "bg-white/15"}`}
                />
                <span className="text-[0.625rem] text-white/70">{day}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="relative flex flex-col gap-5 text-white">
        <div className="flex -space-x-2">
          {ROLE_PICKER_ORDER.map((role) => {
            const Icon = ROLE_ICONS[role];
            return (
              <div
                key={role}
                title={ROLE_LABELS[role]}
                className="flex size-9 items-center justify-center rounded-full bg-white/15 ring-2 ring-brand-secondary backdrop-blur-md"
              >
                <Icon weight={ICON_WEIGHT} className="size-4" />
              </div>
            );
          })}
        </div>
        <div className="flex flex-col gap-1.5">
          <p className="font-semibold text-2xl leading-tight tracking-tight">
            Every internship,
            <br />
            managed in one place.
          </p>
          <p className="text-sm text-white/75 leading-relaxed">
            Contracts, weekly and monthly reports, attendance and final grades,
            tracked from the first day of the internship to the last.
          </p>
        </div>
      </div>
    </div>
  );
}
