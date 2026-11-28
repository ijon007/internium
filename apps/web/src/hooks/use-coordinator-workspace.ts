"use client";

import { useAuth } from "@clerk/nextjs";
import { api } from "@internium/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";

type Workspace = NonNullable<
  FunctionReturnType<typeof api.coordinator.workspace>
>;
const empty: Workspace = {
  classes: [],
  companies: [],
  students: [],
  teachers: [],
};

export function useCoordinatorWorkspace() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  return (
    useQuery(
      api.coordinator.workspace,
      isSignedIn && isAuthenticated ? {} : "skip",
    ) ?? empty
  );
}
