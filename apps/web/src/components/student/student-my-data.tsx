"use client";

import { ICON_WEIGHT } from "@/constants/navigation";
import { BuildingsIcon, EnvelopeSimpleIcon, PhoneIcon } from "@phosphor-icons/react";
import type { ReactNode } from "react";
import { SURFACE } from "@/components/admin/admin-table";
import { useStudentWorkspace } from "@/hooks/use-student-workspace";
import { cn } from "@/lib/utils";

const CARD = cn(SURFACE, "rounded-xl ring-1");
const LINK = "transition-colors duration-150 ease-out [@media(hover:hover)]:hover:text-foreground";

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2);
}

function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-muted font-medium text-foreground/70 ring-1 ring-foreground/5",
        className,
      )}
    >
      {initials(name || "?")}
    </span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="px-1 text-xs font-medium text-muted-foreground">{title}</h2>
      {children}
    </section>
  );
}

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-0.5", className)}>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate text-xs text-foreground">{children}</dd>
    </div>
  );
}

const tel = (phone: string) => `tel:${phone.replace(/\s/g, "")}`;

export function StudentMyData() {
  const { me, mentors, company } = useStudentWorkspace();
  const name = me?.name || "Student";
  const classLine = [me?.className && `Class ${me.className}`, me?.schoolYear]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 py-2">
      <header className="flex flex-col items-center gap-2.5 pt-2 text-center">
        <Avatar name={name} className="size-16 text-xl tracking-tight" />
        <div className="flex flex-col gap-0.5">
          <h1 className="text-lg leading-tight font-semibold tracking-tight text-foreground">{name}</h1>
          <p className="text-xs text-muted-foreground tabular-nums">{classLine || "Not assigned to a class yet"}</p>
        </div>
      </header>

      <Section title="Personal">
        <dl className={cn(CARD, "grid grid-cols-2 gap-x-6 gap-y-3 p-3")}>
          <Field label="Full name">{me?.name || "—"}</Field>
          <Field label="Email">
            {me?.email ? (
              <a href={`mailto:${me.email}`} className={LINK}>
                {me.email}
              </a>
            ) : (
              "—"
            )}
          </Field>
          <Field label="Class">{me?.className || "—"}</Field>
          <Field label="School year">
            <span className="tabular-nums">{me?.schoolYear || "—"}</span>
          </Field>
        </dl>
      </Section>

      <Section title="My mentors">
        {mentors.length === 0 ? (
          <div className={cn(CARD, "px-3 py-6 text-center text-xs text-muted-foreground")}>
            Your coordinator hasn't assigned mentors yet.
          </div>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {mentors.map((p) => (
              <article key={p.role} className={cn(CARD, "flex flex-col gap-3 p-3")}>
                <div className="flex items-center gap-2.5">
                  <Avatar name={p.name} className="size-9 text-xs" />
                  <div className="flex min-w-0 flex-col">
                    <span className="truncate text-sm leading-tight font-medium tracking-tight">{p.name}</span>
                    <span className="truncate text-[11px] text-muted-foreground">{p.role}</span>
                  </div>
                </div>
                <div className="flex flex-col gap-1 text-xs text-muted-foreground">
                  {p.email ? (
                    <a href={`mailto:${p.email}`} className={cn(LINK, "flex min-w-0 items-center gap-2")}>
                      <EnvelopeSimpleIcon weight={ICON_WEIGHT} className="size-3.5 shrink-0 opacity-70" />
                      <span className="truncate">{p.email}</span>
                    </a>
                  ) : null}
                  {p.phone ? (
                    <a href={tel(p.phone)} className={cn(LINK, "flex items-center gap-2 tabular-nums")}>
                      <PhoneIcon weight={ICON_WEIGHT} className="size-3.5 shrink-0 opacity-70" />
                      {p.phone}
                    </a>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        )}
      </Section>

      <Section title="Company">
        {company ? (
          <div className={cn(CARD, "flex flex-col gap-3 p-3")}>
            <div className="flex items-center gap-2.5">
              <BuildingsIcon weight={ICON_WEIGHT} className="size-5 shrink-0 text-muted-foreground" />
              <div className="flex min-w-0 flex-col">
                <span className="truncate text-sm leading-tight font-medium tracking-tight">{company.name}</span>
                <span className="truncate text-[11px] text-muted-foreground">{company.address}</span>
              </div>
            </div>
            <dl className="grid grid-cols-3 gap-x-6 gap-y-3 border-t border-border/60 pt-3">
              <Field label="Contact">{company.contact}</Field>
              <Field label="Email">
                <a href={`mailto:${company.email}`} className={LINK}>
                  {company.email}
                </a>
              </Field>
              <Field label="Phone">
                <a href={tel(company.phone)} className={cn(LINK, "tabular-nums")}>
                  {company.phone}
                </a>
              </Field>
            </dl>
          </div>
        ) : (
          <div className={cn(CARD, "flex flex-col items-center gap-2 px-3 py-6 text-center text-xs text-muted-foreground")}>
            <BuildingsIcon weight={ICON_WEIGHT} className="size-5 text-muted-foreground/70" />
            Your coordinator hasn't assigned your company yet.
          </div>
        )}
      </Section>
    </div>
  );
}
