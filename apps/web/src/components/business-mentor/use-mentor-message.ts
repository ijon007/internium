"use client";

import { useStartChat } from "@/hooks/use-start-chat";

export function useMentorMessage() {
  return useStartChat("business-mentor");
}
