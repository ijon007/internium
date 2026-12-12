"use client";

import { useSignIn } from "@clerk/nextjs";
import { Button } from "@internium/ui/components/button";
import { SpinnerGapIcon } from "@phosphor-icons/react";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { dashboardDestination } from "@/utils/signup-destination";

export function GoogleSignInButton() {
  const { signIn } = useSignIn();
  const next = useSearchParams().get("redirect_url");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");

  async function continueWithGoogle() {
    setPending(true);
    setError("");
    const { error } = await signIn.sso({
      strategy: "oauth_google",
      redirectUrl: dashboardDestination(next, window.location.origin),
      redirectCallbackUrl: "/sign-in/sso-callback",
    });
    if (error) {
      setError(error.message || "Could not reach Google. Please try again.");
      setPending(false);
    }
  }

  return (
    <div className="flex w-full flex-col gap-3">
      <Button
        variant="outline"
        className="h-10 w-full gap-2.5 text-sm active:scale-[0.98] motion-reduce:active:scale-100"
        disabled={pending}
        onClick={continueWithGoogle}
      >
        {pending ? (
          <SpinnerGapIcon className="size-4 animate-spin" />
        ) : (
          <GoogleIcon />
        )}
        Continue with Google
      </Button>
      {error && (
        <p role="alert" className="text-center text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="#4285F4"
        d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.5 5.5 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.2 3.5-8.8Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.3a12 12 0 0 0 0 10.8l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9Z"
      />
    </svg>
  );
}
