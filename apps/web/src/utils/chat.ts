import type { ChatAttachment, Conversation } from "@/types/chat";

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function filterConversations(
  conversations: Conversation[],
  query: string,
): Conversation[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return conversations;
  return conversations.filter(
    ({ name, lastMessage }) =>
      name.toLowerCase().includes(normalized) ||
      lastMessage.toLowerCase().includes(normalized),
  );
}

export function sortConversations(
  conversations: Conversation[],
): Conversation[] {
  return [...conversations].sort((a, b) => Number(b.pinned) - Number(a.pinned));
}

export function attachmentKind(
  name: string,
  contentType = "",
): ChatAttachment["kind"] {
  const type = contentType.toLowerCase();
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (
    type.startsWith("image/") ||
    ["png", "jpg", "jpeg", "gif", "webp", "svg"].includes(ext)
  )
    return "image";
  if (type === "application/pdf" || ext === "pdf") return "pdf";
  if (
    type.includes("spreadsheet") ||
    type.includes("excel") ||
    ["xls", "xlsx", "csv"].includes(ext)
  )
    return "sheet";
  return "file";
}

export function fileSizeLabel(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
