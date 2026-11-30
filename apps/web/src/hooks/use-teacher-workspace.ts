"use client";

import { useAuth } from "@clerk/nextjs";
import { api } from "@internium/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { toTeacherStudents } from "@/lib/teacher-workspace";

export function useTeacherWorkspace() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const data = useQuery(
    api.teacher.workspace,
    isSignedIn && isAuthenticated ? {} : "skip",
  );
  return {
    ready: data !== undefined,
    data,
    students: data ? toTeacherStudents(data) : [],
    classes: data?.classes ?? [],
  };
}
