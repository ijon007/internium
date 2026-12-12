"use client";

import { SignOutButton } from "@clerk/nextjs";
import { api } from "@internium/backend/convex/_generated/api";
import { Button } from "@internium/ui/components/button";
import { Card } from "@internium/ui/components/card";
import {
  type Icon,
  PaperPlaneTiltIcon,
  ShieldCheckIcon,
  SpinnerGapIcon,
  UserIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ICON_WEIGHT } from "@/constants/navigation";

const STEPS: { icon: Icon; label: string }[] = [
  { icon: UserIcon, label: "Account" },
  { icon: PaperPlaneTiltIcon, label: "Request" },
  { icon: ShieldCheckIcon, label: "Role" },
];

function AccessJourney({
  done,
  waiting,
  failed,
}: {
  done: number;
  waiting: boolean;
  failed: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="relative flex h-44 items-center justify-center overflow-hidden rounded-xl bg-linear-to-br from-brand via-brand-secondary to-brand-accent"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgb(255_255_255/0.18)_1px,transparent_1px)] bg-size-[18px_18px] mask-[radial-gradient(ellipse_at_top_right,black,transparent_75%)]" />
      <div className="absolute -top-24 -right-24 size-72 rounded-full bg-white/20 blur-3xl" />

      <div className="relative flex w-64 items-start justify-between text-white">
        <div className="absolute inset-x-6 top-5 h-px bg-white/30">
          {waiting && (
            <span className="absolute inset-0 motion-safe:animate-access-travel motion-reduce:hidden">
              <span className="absolute top-1/2 left-0 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_2px_rgb(255_255_255/0.7)]" />
            </span>
          )}
        </div>
        {STEPS.map(({ icon: StepIcon, label }, index) => {
          const reached = index < done;
          const StateIcon = failed && index === 0 ? WarningIcon : StepIcon;
          return (
            <div
              key={label}
              className="relative flex flex-col items-center gap-2 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1 motion-safe:fill-mode-both motion-safe:duration-500"
              style={{ animationDelay: `${index * 80}ms` }}
            >
              <div
                className={`flex size-10 items-center justify-center rounded-full ring-1 backdrop-blur-md transition-colors duration-300 ${
                  reached
                    ? "bg-white text-brand-secondary ring-white"
                    : "bg-white/12 text-white ring-white/25"
                }`}
              >
                <StateIcon weight={ICON_WEIGHT} className="size-4.5" />
              </div>
              <span
                className={`text-[0.6875rem] ${reached ? "text-white" : "text-white/70"}`}
              >
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function AccessRequest() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const user = useQuery(api.users.current, isAuthenticated ? {} : "skip");
  const store = useMutation(api.users.store);
  const requestAccess = useMutation(api.users.requestAccess);
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      void store().catch(() =>
        setError("Could not set up your account. Reload to try again."),
      );
    }
  }, [isAuthenticated, store]);

  const role = user?.role;
  useEffect(() => {
    if (!role) return;
    const destination = next?.startsWith(`/dashboard/${role}/`)
      ? next
      : `/dashboard/${role}`;
    router.replace(destination);
  }, [next, role, router]);

  async function submit() {
    setError("");
    setSubmitting(true);
    try {
      await requestAccess({});
    } catch {
      setError(
        "Could not send your request. Make sure your Clerk email is verified.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const checking =
    isLoading || (isAuthenticated && !user && !error) || Boolean(role);
  const failed = !checking && !isAuthenticated;
  const requested = !checking && Boolean(user?.requestedAt);
  const canRequest = !checking && !failed && !requested;

  const copy = checking
    ? {
        title: "Checking your account",
        body: "One moment while we confirm your access.",
      }
    : failed
      ? {
          title: "Session not verified",
          body: "We couldn't verify your session. Sign out and sign in again.",
        }
      : requested
        ? {
            title: "Request sent",
            body: "An administrator will assign your role. This page continues on its own once you're approved.",
          }
        : {
            title: "Request access",
            body: "Your account is ready. Send a request and an administrator will assign your role.",
          };

  return (
    <Card className="w-full max-w-md gap-0 rounded-2xl p-2 py-2 shadow-xl shadow-black/5 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-[0.98] motion-safe:duration-300">
      <AccessJourney
        done={requested ? 2 : canRequest ? 1 : 0}
        waiting={checking || requested}
        failed={failed}
      />
      <div className="flex flex-col gap-8 p-6 md:p-8">
        <div
          key={copy.title}
          role={failed ? "alert" : "status"}
          className="flex flex-col gap-2 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300"
        >
          <Image
            src="/logo.png"
            alt="Internium"
            width={24}
            height={24}
            className="mb-4 size-6"
          />
          <h1 className="font-semibold text-2xl tracking-tight">
            {copy.title}
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            {copy.body}
          </p>
          {error && (
            <p role="alert" className="text-destructive text-xs">
              {error}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2">
          {canRequest && (
            <Button
              className="h-10 w-full gap-2 text-sm active:scale-[0.98] motion-reduce:active:scale-100"
              onClick={submit}
              disabled={!user || submitting}
            >
              {submitting && <SpinnerGapIcon className="size-4 animate-spin" />}
              Request access
            </Button>
          )}
          <SignOutButton redirectUrl="/sign-in">
            <Button
              variant={canRequest ? "ghost" : "outline"}
              className="h-10 w-full text-sm text-muted-foreground active:scale-[0.98] motion-reduce:active:scale-100"
            >
              Sign out
            </Button>
          </SignOutButton>
        </div>
      </div>
    </Card>
  );
}
