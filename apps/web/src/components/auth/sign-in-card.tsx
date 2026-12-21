"use client";

import { SignIn } from "@clerk/nextjs";
import { Button } from "@internium/ui/components/button";
import { Card } from "@internium/ui/components/card";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { GoogleSignInButton } from "@/components/auth/google-sign-in-button";
import { SignInShowcase } from "@/components/auth/sign-in-showcase";
import { dashboardDestination } from "@/utils/signup-destination";

export function SignInCard() {
  const params = useSearchParams();
  const [emailLogin, setEmailLogin] = useState(false);
  if (emailLogin) {
    return (
      <div className="flex flex-col items-center gap-3">
        <SignIn
          routing="hash"
          forceRedirectUrl={dashboardDestination(
            params.get("redirect_url"),
            window.location.origin,
          )}
        />
        <Button
          variant="link"
          onClick={() => {
            window.history.replaceState(
              window.history.state,
              "",
              window.location.pathname + window.location.search,
            );
            setEmailLogin(false);
          }}
        >
          Back to Google sign-in
        </Button>
      </div>
    );
  }
  return (
    <Card className="grid w-full max-w-4xl gap-0 rounded-2xl p-2 py-2 shadow-xl shadow-black/5 md:min-h-[540px] md:grid-cols-2 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-[0.98] motion-safe:duration-300">
      <div className="flex flex-col justify-between gap-12 p-6 md:p-10">
        <Image
          src="/logo.png"
          alt="Internium"
          width={32}
          height={32}
          className="size-8"
        />
        <div className="flex flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h1 className="font-semibold text-3xl tracking-tight">
              Sign in to Internium
            </h1>
            <p className="text-muted-foreground text-sm leading-relaxed">
              The internship management platform for your school. Sign in with
              your school Google account.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <GoogleSignInButton />
            <Button variant="outline" onClick={() => setEmailLogin(true)}>
              Sign in with email and password
            </Button>
          </div>
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          New here? Continuing with Google creates your account.
        </p>
      </div>
      <SignInShowcase />
    </Card>
  );
}
