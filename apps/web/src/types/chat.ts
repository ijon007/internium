export type ChatAttachment = {
  id: string;
  name: string;
  kind: "pdf" | "sheet" | "image" | "file";
  sizeLabel: string;
  url?: string;
};

export type ChatReaction = {
  emoji: string;
  authors: string[];
  mine?: boolean;
};

export type ChatReplyRef = {
  id: string;
  author: string;
  body: string;
};

export type ChatMessage = {
  id: string;
  author: string;
  avatar: string;
  body: string;
  sentAt: string;
  isOwn?: boolean;
  day: string;
  replyTo?: ChatReplyRef;
  reactions?: ChatReaction[];
  editedAt?: string;
  deletedAt?: string;
  pinned?: boolean;
  attachments?: ChatAttachment[];
  forwardedFrom?: string;
};

export type PeerPresence = "online" | "away" | "offline";

export type Conversation = {
  id: string;
  name: string;
  avatar: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadCount: number;
  /** Index into messages where unread starts; null if none. */
  firstUnreadMessageId: string | null;
  pinned: boolean;
  presence: PeerPresence;
  lastSeenAt: string;
  messages: ChatMessage[];
};
