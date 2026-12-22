"use client";

import { useSignIn } from "@clerk/nextjs";
import { isClerkAPIResponseError } from "@clerk/nextjs/errors";
import { Button } from "@internium/ui/components/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@internium/ui/components/field";
import { Input } from "@internium/ui/components/input";
import { SpinnerGapIcon } from "@phosphor-icons/react";
import { useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, useState } from "react";
import { dashboardDestination } from "@/utils/signup-destination";

type PasswordSignInFormProps = {
  /** Hands over to Clerk's UI for steps this form does not cover. */
  onContinueInClerk: (email: string, step?: string) => void;
};

export function PasswordSignInForm({
  onContinueInClerk,
}: PasswordSignInFormProps) {
  const { signIn } = useSignIn();
  const router = useRouter();
  const next = useSearchParams().get("redirect_url");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    const emailAddress = email.trim();
    const { error } = await signIn.password({ emailAddress, password });
    if (error) {
      const detail = isClerkAPIResponseError(error)
        ? error.errors[0]
        : undefined;
      // Temporary and leaked passwords must be replaced before signing in.
      if (
        detail?.code === "form_password_compromised" ||
        detail?.code === "form_password_pwned"
      ) {
        onContinueInClerk(emailAddress);
        return;
      }
      setError(detail?.longMessage || error.message || "Please try again.");
      return;
    }

    switch (signIn.status) {
      case "complete": {
        const { error } = await signIn.finalize({
          navigate: ({ session, decorateUrl }) => {
            if (session?.currentTask) {
              onContinueInClerk(
                emailAddress,
                `tasks/${session.currentTask.key}`,
              );
              return;
            }
            const url = decorateUrl(
              dashboardDestination(next, window.location.origin),
            );
            if (url.startsWith("http")) window.location.href = url;
            else router.replace(url);
          },
        });
        if (error) setError(error.message || "Please try again.");
        return;
      }
      case "needs_second_factor":
        onContinueInClerk(emailAddress, "factor-two");
        return;
      case "needs_client_trust":
        onContinueInClerk(emailAddress, "client-trust");
        return;
      case "needs_new_password":
        onContinueInClerk(emailAddress, "reset-password");
        return;
      case "needs_identifier":
      case "needs_first_factor":
      case "needs_protect_check":
        onContinueInClerk(emailAddress);
        return;
      default: {
        const unhandled: never = signIn.status;
        throw new Error(`Unhandled sign-in status: ${unhandled}`);
      }
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    setPending(true);
    setError("");
    await submit().catch(() =>
      setError("Could not sign you in. Please try again."),
    );
    setPending(false);
  }

  return (
    <form onSubmit={handleSubmit}>
      <FieldGroup className="gap-3">
        <Field className="gap-1">
          <FieldLabel htmlFor="sign-in-email">Email</FieldLabel>
          <Input
            id="sign-in-email"
            type="email"
            autoComplete="username"
            required
            className="h-10 px-3 md:text-sm"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field className="gap-1">
          <div className="flex items-center justify-between">
            <FieldLabel htmlFor="sign-in-password">Password</FieldLabel>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-muted-foreground"
              onClick={() => onContinueInClerk(email.trim())}
            >
              Forgot password?
            </Button>
          </div>
          <Input
            id="sign-in-password"
            type="password"
            autoComplete="current-password"
            required
            className="h-10 px-3 md:text-sm"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {error && <FieldError>{error}</FieldError>}
        <Button
          type="submit"
          className="h-10 w-full text-sm active:scale-[0.98] motion-reduce:active:scale-100"
          disabled={pending}
        >
          {pending && <SpinnerGapIcon className="size-4 animate-spin" />}
          Sign in
        </Button>
      </FieldGroup>
    </form>
  );
}
