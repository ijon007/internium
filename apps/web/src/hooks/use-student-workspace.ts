"use client";

import { useAuth } from "@clerk/nextjs";
import { api } from "@internium/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { buildStudentDocuments } from "@/lib/student-documents";

export type StudentWorkspace = NonNullable<
  FunctionReturnType<typeof api.student.workspace>
>;

export function useStudentWorkspace() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  const data = useQuery(
    api.student.workspace,
    isSignedIn && isAuthenticated ? {} : "skip",
  );
  return {
    ready: data !== undefined,
    data,
    documents: buildStudentDocuments(data?.files ?? []),
    absences: data?.absences ?? [],
    me: data?.me,
    mentors: data?.mentors ?? [],
    company: data?.company ?? null,
  };
}
