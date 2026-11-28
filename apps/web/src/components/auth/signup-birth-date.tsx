"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import { Field, FieldLabel } from "@internium/ui/components/field";
import { Input } from "@internium/ui/components/input";
import { useConvexAuth, useMutation } from "convex/react";
import { ConvexError } from "convex/values";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { dashboardDestination } from "@/utils/signup-destination";

export function SignupBirthDate() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const [birthDate, setBirthDate] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const initialize = useMutation(api.users.store);
  const store = useMutation(api.users.storeSignupBirthDate);
  const router = useRouter();
  const params = useSearchParams();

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
        <Input
          id="signup-birth-date"
          type="date"
          autoComplete="bday"
          min="1900-01-01"
          value={birthDate}
          onChange={(event) => setBirthDate(event.target.value)}
        />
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
