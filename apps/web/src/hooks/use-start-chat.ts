"use client";

import { api } from "@internium/backend/convex/_generated/api";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { CHAT_PATH, CONVERSATION_PARAM } from "@/constants/chat";
import type { Role } from "@/constants/roles";
import { chatError } from "@/hooks/use-chat";
import { getRoleHref } from "@/utils/navigation";

export function useStartChat(role: Role) {
  const start = useMutation(api.chat.start);
  const router = useRouter();
  return (email: string) => {
    void start({ email }).then((id) => {
      router.push(
        `${getRoleHref(role, CHAT_PATH)}?${CONVERSATION_PARAM}=${id}`,
      );
    }, chatError);
  };
}
