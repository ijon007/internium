"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { useState } from "react";
import type { UserPrefs } from "@/constants/settings";
import { useAccountProfile } from "@/hooks/use-account-profile";

export function useUserPrefs() {
  const profile = useAccountProfile();
  const save = useMutation(api.settings.updateOwnPrefs);
  const [draft, setDraft] = useState<Partial<UserPrefs>>();
  const prefs = { ...profile.prefs, ...draft };

  function patch(next: Partial<UserPrefs>) {
    if (!profile.ready) return;
    setDraft((current) => ({ ...current, ...next }));
    void save({ prefs: next });
  }

  return { prefs, ready: profile.ready, role: profile.role, patch };
}