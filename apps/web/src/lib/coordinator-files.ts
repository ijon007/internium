import { api } from "@internium/backend/convex/_generated/api";
import type { ConvexReactClient } from "convex/react";
import type { FunctionArgs } from "convex/server";
import { ConvexError } from "convex/values";
import { toast } from "sonner";
import type { ViewerFile } from "@/lib/document-files";

export function coordinatorError(error: unknown) {
  toast.error(
    error instanceof ConvexError && typeof error.data === "string"
      ? error.data
      : "Could not complete the Coordinator action.",
  );
}

export async function openCoordinatorDocument(
  client: ConvexReactClient,
  id: string | undefined,
  meta: string,
  show: (file: ViewerFile) => void,
) {
  try {
    if (!id) throw new ConvexError("No file is available for this document.");
    const file = await client.query(api.coordinator.document, {
      id: id as FunctionArgs<typeof api.coordinator.document>["id"],
    });
    if (!file) throw new ConvexError("No file is available for this document.");
    show({ ...file, meta });
  } catch (error) {
    coordinatorError(error);
  }
}

export function exportCoordinatorReport(name: string, rows: string[][]) {
  const csv = rows
    .map((row) =>
      row
        .map((value) => {
          const safe = /^[\s]*[=+@-]/.test(value) ? "'" + value : value;
          return '"' + safe.replaceAll('"', '""') + '"';
        })
        .join(","),
    )
    .join("\r\n");
  downloadBlob(
    new Blob([csv], { type: "text/csv;charset=utf-8" }),
    name.replace(/[^\p{L}\p{N} -]/gu, "-") + ".csv",
  );
}

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
