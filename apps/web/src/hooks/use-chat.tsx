"use client";

import { useAuth } from "@clerk/nextjs";
import { api } from "@internium/backend/convex/_generated/api";
import {
  useConvexAuth,
  useMutation,
  usePaginatedQuery,
  useQuery,
} from "convex/react";
import type { FunctionArgs } from "convex/server";
import { ConvexError } from "convex/values";
import { createContext, type ReactNode, use, useState } from "react";
import { toast } from "sonner";
import type { ChatMessage, ChatReplyRef, Conversation } from "@/types/chat";
import { attachmentKind, fileSizeLabel } from "@/utils/chat";

type ThreadId = FunctionArgs<typeof api.chat.messages>["threadId"];
type MessageId = FunctionArgs<typeof api.chat.changeMessage>["id"];
type Change = FunctionArgs<typeof api.chat.changeMessage>["change"];
type SendPayload = { body: string; replyTo?: ChatReplyRef; files?: File[] };
type StorageId = NonNullable<
  FunctionArgs<typeof api.chat.send>["attachments"]
>[number]["storageId"];
const ChatContext = createContext<ReturnType<typeof useChatState> | null>(null);
const time = new Intl.DateTimeFormat(undefined, {
  hour: "2-digit",
  minute: "2-digit",
});
const day = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" });

export function chatError(error: unknown) {
  toast.error(
    error instanceof ConvexError && typeof error.data === "string"
      ? error.data
      : "Could not complete the chat action. Try again.",
  );
}

function useChatReady() {
  const { isSignedIn } = useAuth();
  const { isAuthenticated } = useConvexAuth();
  return isSignedIn && isAuthenticated;
}

export function useChatUnread() {
  const ready = useChatReady();
  return useQuery(api.chat.unread, ready ? {} : "skip");
}
function useChatState(initialActiveId: string | null) {
  const ready = useChatReady();
  const inbox = useQuery(api.chat.inbox, ready ? {} : "skip");
  const [activeId, setThread] = useState(initialActiveId);
  const [replyTarget, setReplyTarget] = useState<ChatReplyRef | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [forwardMessageId, setForwardMessageId] = useState<string | null>(null);
  const thread = inbox?.threads.find((item) => item.id === activeId);
  const history = usePaginatedQuery(
    api.chat.messages,
    ready && thread ? { threadId: thread.id } : "skip",
    { initialNumItems: 50 },
  );
  const send = useMutation(api.chat.send);
  const generateUploadUrl = useMutation(api.chat.generateUploadUrl);
  const edit = useMutation(api.chat.changeMessage);
  const pin = useMutation(api.chat.pin);
  const read = useMutation(api.chat.markRead);
  const forward = useMutation(api.chat.forward);
  const messages: ChatMessage[] = [...history.results].reverse().map((row) => ({
    id: row._id,
    author: row.author?.name ?? "Unknown user",
    avatar: row.author?.avatar ?? "",
    body: row.body,
    sentAt: time.format(row._creationTime),
    day: day.format(row._creationTime),
    isOwn: row.authorId === inbox?.viewer?.id,
    replyTo: row.reply,
    pinned: row.pinned,
    editedAt: row.editedAt ? time.format(row.editedAt) : undefined,
    deletedAt: row.deletedAt ? time.format(row.deletedAt) : undefined,
    reactions: row.reactions,
    forwardedFrom: row.forwardedFrom,
    attachments: row.attachments?.map((file) => ({
      id: file.storageId,
      name: file.name,
      kind: attachmentKind(file.name, file.contentType),
      sizeLabel: fileSizeLabel(file.bytes),
      url: file.url ?? undefined,
    })),
  }));
  const conversations: Conversation[] = (inbox?.threads ?? []).map((item) => ({
    id: item.id,
    name: item.peer.name,
    avatar: item.peer.avatar,
    lastMessage: item.lastMessage,
    lastMessageAt: item.lastMessageId ? time.format(item.updatedAt) : "",
    unreadCount: item.unreadCount,
    firstUnreadMessageId: item.firstUnreadMessageId ?? null,
    pinned: item.pinned,
    presence: "offline",
    lastSeenAt: "",
    messages: item.id === activeId ? messages : [],
  }));

  function setActiveId(id: string | null) {
    if (id === activeId) return;
    setThread(id);
    setReplyTarget(null);
    setEditingMessageId(null);
    setForwardMessageId(null);
  }

  function change(conversationId: string, id: string, change: Change) {
    return edit({
      threadId: conversationId as ThreadId,
      id: id as MessageId,
      change,
    });
  }

  return {
    conversations,
    activeId,
    activeConversation: conversations.find((item) => item.id === activeId),
    activeLastMessageId: thread?.lastMessageId,
    loadOlder:
      history.status === "CanLoadMore" ? () => history.loadMore(50) : undefined,
    replyTarget,
    editingMessageId,
    forwardMessageId,
    setActiveId,
    setReplyTarget,
    setEditingMessageId,
    setForwardMessageId,
    togglePin: (id: string) =>
      void pin({ threadId: id as ThreadId }).catch(chatError),
    markAsRead: (id: string, through?: string) => {
      const last =
        through ?? inbox?.threads.find((item) => item.id === id)?.lastMessageId;
      if (last)
        void read({
          threadId: id as ThreadId,
          through: last as MessageId,
        }).catch(chatError);
    },
    sendMessage: async (id: string, payload: SendPayload) => {
      try {
        const attachments = payload.files?.length
          ? await Promise.all(
              payload.files.map(async (file) => {
                const postUrl = await generateUploadUrl();
                const result = await fetch(postUrl, {
                  method: "POST",
                  headers: {
                    "Content-Type": file.type || "application/octet-stream",
                  },
                  body: file,
                });
                if (!result.ok) throw new Error("Upload failed");
                const { storageId } = (await result.json()) as {
                  storageId: string;
                };
                return { storageId: storageId as StorageId, name: file.name };
              }),
            )
          : undefined;
        await send({
          threadId: id as ThreadId,
          body: payload.body,
          replyId: payload.replyTo?.id as MessageId | undefined,
          attachments,
        });
        setReplyTarget(null);
        return true;
      } catch (error) {
        chatError(error);
        return false;
      }
    },
    editMessage: (thread: string, id: string, body: string) =>
      void change(thread, id, { kind: "edit", body }).then(
        () => setEditingMessageId(null),
        chatError,
      ),
    softDeleteMessage: (thread: string, id: string) =>
      void change(thread, id, { kind: "delete" }).catch(chatError),
    toggleReaction: (thread: string, id: string, emoji: string) =>
      void change(thread, id, { kind: "reaction", emoji }).catch(chatError),
    togglePinMessage: (thread: string, id: string) =>
      void change(thread, id, { kind: "pin" }).catch(chatError),
    forwardMessage: (from: string, id: string, to: string) =>
      void forward({
        from: from as ThreadId,
        to: to as ThreadId,
        id: id as MessageId,
      }).then(() => setForwardMessageId(null), chatError),
    findMessage: (thread: string, id: string) =>
      thread === activeId
        ? messages.find((message) => message.id === id)
        : undefined,
  };
}

export function ChatProvider({
  children,
  initialActiveId = null,
}: {
  children: ReactNode;
  initialActiveId?: string | null;
}) {
  const value = useChatState(initialActiveId);
  return <ChatContext value={value}>{children}</ChatContext>;
}

export function useChat() {
  const value = use(ChatContext);
  if (!value) throw new Error("useChat must be used within ChatProvider");
  return value;
}
