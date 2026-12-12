"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import { Calendar } from "@internium/ui/components/calendar";
import { Field, FieldLabel } from "@internium/ui/components/field";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@internium/ui/components/popover";
import { CalendarBlankIcon } from "@phosphor-icons/react";
import { useConvexAuth, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { ICON_WEIGHT } from "@/constants/navigation";
import { dateFormat } from "@/lib/date-format";
import { cn } from "@/lib/utils";
import { dashboardDestination } from "@/utils/signup-destination";

const FROM = new Date(1900, 0);
const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const display = dateFormat({
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function SignupBirthDate() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [birthDate, setBirthDate] = useState("");
  const [picking, setPicking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const initialize = useMutation(api.users.store);
  const store = useMutation(api.users.storeSignupBirthDate);
  const router = useRouter();
  const params = useSearchParams();
  const selected = birthDate ? new Date(`${birthDate}T00:00:00`) : undefined;
  const today = new Date();

  function finish() {
    router.replace(
      dashboardDestination(params.get("next"), window.location.origin),
    );
  }

  return (
    <form
      className="flex w-full max-w-sm flex-col gap-4 rounded-xl border bg-card p-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!birthDate) {
          finish();
          return;
        }
        if (!isAuthenticated || saving) return;
        setSaving(true);
        setError("");
        void initialize({})
          .then(() => store({ birthDate }))
          .then(finish, (error: unknown) => {
            setError(
              error instanceof ConvexError && typeof error.data === "string"
                ? error.data
                : "Could not save your date of birth. Please try again.",
            );
            setSaving(false);
          });
      }}
    >
      <h1 className="text-lg font-semibold">Finish setting up your account</h1>
      <Field>
        <FieldLabel htmlFor="signup-birth-date">
          Date of birth (optional)
        </FieldLabel>
        <Popover open={picking} onOpenChange={setPicking}>
          <PopoverTrigger
            render={
              <Button
                id="signup-birth-date"
                type="button"
                variant="outline"
                className={cn(
                  "h-8 w-full justify-start gap-1.5 font-normal tabular-nums",
                  !selected && "text-muted-foreground",
                )}
              />
            }
          >
            <CalendarBlankIcon
              weight={ICON_WEIGHT}
              className="text-muted-foreground"
            />
            {selected ? display.format(selected) : "Pick a date"}
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-0">
            <Calendar
              mode="single"
              captionLayout="dropdown"
              selected={selected}
              defaultMonth={selected ?? new Date(today.getFullYear() - 18, 0)}
              startMonth={FROM}
              endMonth={today}
              disabled={{ before: FROM, after: today }}
              onSelect={(d) => {
                if (!d) return;
                setBirthDate(ymd(d));
                setPicking(false);
              }}
            />
          </PopoverContent>
        </Popover>
      </Field>
      {!isLoading && !isAuthenticated && (
        <p role="status" className="text-sm text-muted-foreground">
          Profile storage is unavailable. You can continue without a date of
          birth.
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={saving}
          onClick={finish}
        >
          Skip
        </Button>
        <Button
          type="submit"
          disabled={saving || (Boolean(birthDate) && !isAuthenticated)}
        >
          Continue
        </Button>
      </div>
    </form>
  );
}
