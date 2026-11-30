"use client";

import { useAuth } from "@clerk/nextjs";
import { api } from "@internium/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";

export type MentorWorkspace = NonNullable<
  FunctionReturnType<typeof api.businessMentor.workspace>
>;
export type MentorStudent = MentorWorkspace["students"][number];

export function useMentorWorkspace() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  return useQuery(
    api.businessMentor.workspace,
    isSignedIn && isAuthenticated ? {} : "skip",
  );
}
