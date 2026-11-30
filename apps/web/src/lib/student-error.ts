import { ConvexError } from "convex/values";
import { toast } from "sonner";

export function studentError(error: unknown) {
  toast.error(
    error instanceof ConvexError && typeof error.data === "string"
      ? error.data
      : "Could not complete that action.",
  );
}
