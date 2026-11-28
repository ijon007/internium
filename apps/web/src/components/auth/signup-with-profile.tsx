"use client";

import { SignUp } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { dashboardDestination } from "@/utils/signup-destination";

export function SignupWithProfile() {
  const next = useSearchParams().get("redirect_url");
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const params = new URLSearchParams({
    next: dashboardDestination(next, origin),
  });
  return <SignUp forceRedirectUrl={`/sign-up/complete?${params}`} />;
}
