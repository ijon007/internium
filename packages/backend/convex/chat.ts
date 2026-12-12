import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { displayName, markKeyRead, notifyUsers } from "./notifications";
import { getAccount } from "./users";

type Context = QueryCtx | MutationCtx;

const MAX_CHAT_FILE_BYTES = 10 * 1024 * 1024;
const MAX_CHAT_FILES = 5;

const attachmentInput = v.object({
  storageId: v.id("_storage"),
  name: v.string(),
});

async function account(ctx: Context) {
  const { user } = await getAccount(ctx);
  return user?.role && user.status !== "inactive" ? user : null;
}

async function requireAccount(ctx: Context) {
  const user = await account(ctx);
  if (!user) throw new ConvexError("Chat access required");
  return user;
}

function profile(user: Doc<"users">) {
  return {
    id: user._id,
    name: user.name || user.email,
    avatar: user.imageUrl ?? "",
    role: user.role,
  };
}

async function peers(ctx: Context, user: Doc<"users">) {
  const users = await ctx.db.query("users").collect();
  const active = users.filter(
    (other) =>
      other._id !== user._id && other.role && other.status !== "inactive",
  );
  if (
    user.role === "admin" ||
    user.role === "teacher" ||
    user.role === "coordinator"
  )
    return active;
  if (user.role === "student") {
    const row = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_email", (q) => q.eq("email", user.email))
      .unique();
    const company = row?.companyId ? await ctx.db.get(row.companyId) : null;
    const mentor = company?.mentors.find(
      (mentor) => mentor.id === row?.mentorId,
    );
    return active.filter(
      (other) =>
        other.role === "coordinator" ||
        (other.role === "teacher" && other._id === row?.mentorTeacherId) ||
        (other.role === "business-mentor" &&
          Boolean(mentor?.email.trim()) &&
          other.email.trim().toLowerCase() ===
            mentor?.email.trim().toLowerCase()),
    );
  }
  const companies = await ctx.db.query("coordinatorCompanies").collect();
  const placed = await Promise.all(
    companies.flatMap((company) => {
      const ids = new Set(
        company.mentors
          .filter(
            (mentor) =>
              mentor.email.trim() &&
              mentor.email.trim().toLowerCase() ===
                user.email.trim().toLowerCase(),
          )
          .map((mentor) => mentor.id),
      );
      if (!ids.size) return [];
      return [
        ctx.db
          .query("coordinatorStudents")
          .withIndex("by_company", (q) => q.eq("companyId", company._id))
          .collect()
          .then((rows) =>
            rows.filter((row) => row.mentorId && ids.has(row.mentorId)),
          ),
      ];
    }),
  );
  const rows = placed.flat();
  const students = new Set(rows.map((row) => row.email));
  const teachers = new Set(rows.map((row) => row.mentorTeacherId));
  return active.filter(
    (other) =>
      (other.role === "student" && students.has(other.email)) ||
      (other.role === "teacher" && teachers.has(other._id)),
  );
}

async function member(
  ctx: Context,
  threadId: Id<"chatThreads">,
  userId: Id<"users">,
) {
  return ctx.db
    .query("chatMembers")
    .withIndex("by_thread_user", (q) =>
      q.eq("threadId", threadId).eq("userId", userId),
    )
    .unique();
}

async function access(ctx: Context, threadId: Id<"chatThreads">) {
  const user = await requireAccount(ctx);
  const membership = await member(ctx, threadId, user._id);
  const thread = membership && (await ctx.db.get(threadId));
  if (!membership || !thread) throw new ConvexError("Conversation unavailable");
  return { user, membership, thread };
}

export const contacts = query({
  args: {},
  handler: async (ctx) => {
    const user = await account(ctx);
    return user ? (await peers(ctx, user)).map(profile) : [];
  },
});

export const start = mutation({
  args: {
    recipientId: v.optional(v.id("users")),
    email: v.optional(v.string()),
  },
  handler: async (ctx, { recipientId: inputId, email }) => {
    const user = await requireAccount(ctx);
    let recipientId = inputId;
    if (!recipientId && email?.trim()) {
      const matches = (await ctx.db.query("users").collect()).filter(
        (person) =>
          person.email.toLowerCase() === email.trim().toLowerCase() &&
          person.role &&
          person.status !== "inactive",
      );
      if (matches.length === 1) recipientId = matches[0]._id;
    }
    if (!recipientId || recipientId === user._id)
      throw new ConvexError("No active chat account found for this person");
    const key = [user._id, recipientId].sort().join(":");
    const existing = await ctx.db
      .query("chatThreads")
      .withIndex("by_key", (q) => q.eq("key", key))
      .unique();
    if (existing?.lastMessageId) return existing._id;
    if (
      !(await peers(ctx, user)).some((contact) => contact._id === recipientId)
    ) {
      throw new ConvexError("You cannot start a conversation with this person");
    }
    if (existing) {
      const membership = await member(ctx, existing._id, user._id);
      if (membership && !membership.opened)
        await ctx.db.patch(membership._id, { opened: true });
      return existing._id;
    }
    const id = await ctx.db.insert("chatThreads", {
      key,
      starter: user._id,
      recipient: recipientId,
      updatedAt: Date.now(),
    });
    for (const userId of [user._id, recipientId]) {
      await ctx.db.insert("chatMembers", {
        threadId: id,
        userId,
        pinned: false,
        unreadCount: 0,
        opened: userId === user._id,
      });
    }
    return id;
  },
});

async function summary(ctx: Context, membership: Doc<"chatMembers">) {
  const thread = await ctx.db.get(membership.threadId);
  if (!thread) return null;
  const peer = await ctx.db.get(
    thread.starter === membership.userId ? thread.recipient : thread.starter,
  );
  if (
    !peer ||
    (!thread.lastMessageId &&
      !membership.opened &&
      membership.userId !== thread.starter)
  )
    return null;
  const last = thread.lastMessageId
    ? await ctx.db.get(thread.lastMessageId)
    : null;
  return {
    id: thread._id,
    peer: profile(peer),
    pinned: membership.pinned,
    unreadCount: membership.unreadCount,
    firstUnreadMessageId: membership.firstUnreadMessageId,
    lastMessageId: thread.lastMessageId,
    lastMessage: last?.deletedAt
      ? "Message deleted"
      : last?.body || last?.attachments?.[0]?.name || "",
    updatedAt: thread.updatedAt,
  };
}

export const unread = query({
  args: {},
  handler: async (ctx) => {
    const user = await account(ctx);
    if (!user) return { messages: 0, conversations: 0 };
    const memberships = await ctx.db
      .query("chatMembers")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    return {
      messages: memberships.reduce(
        (count, item) => count + item.unreadCount,
        0,
      ),
      conversations: memberships.filter((item) => item.unreadCount > 0).length,
    };
  },
});

export const inbox = query({
  args: {},
  handler: async (ctx) => {
    const user = await account(ctx);
    if (!user) return { viewer: null, threads: [] };
    const memberships = await ctx.db
      .query("chatMembers")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .collect();
    const threads = await Promise.all(
      memberships.map((item) => summary(ctx, item)),
    );
    return {
      viewer: profile(user),
      threads: threads
        .filter((item) => item !== null)
        .sort((a, b) => b.updatedAt - a.updatedAt),
    };
  },
});

export const messages = query({
  args: {
    threadId: v.id("chatThreads"),
    paginationOpts: paginationOptsValidator,
  },
  handler: async (ctx, { threadId, paginationOpts }) => {
    const user = await account(ctx);
    const membership = user && (await member(ctx, threadId, user._id));
    if (!membership) return { page: [], isDone: true, continueCursor: "" };
    const rows = await ctx.db
      .query("chatMessages")
      .withIndex("by_thread", (q) => q.eq("threadId", threadId))
      .order("desc")
      .paginate(paginationOpts);
    const page = await Promise.all(
      rows.page.map(async (row) => {
        const [author, reply] = await Promise.all([
          ctx.db.get(row.authorId),
          row.replyId ? ctx.db.get(row.replyId) : null,
        ]);
        const replyAuthor = reply ? await ctx.db.get(reply.authorId) : null;
        return {
          ...row,
          author: author ? profile(author) : null,
          attachments: await Promise.all(
            (row.attachments ?? []).map(async (file) => ({
              ...file,
              url: await ctx.storage.getUrl(file.storageId),
            })),
          ),
          reply: reply
            ? {
                id: reply._id,
                author: replyAuthor
                  ? profile(replyAuthor).name
                  : "Unknown user",
                body: reply.deletedAt
                  ? "Message deleted"
                  : reply.body || reply.attachments?.[0]?.name || "Attachment",
              }
            : undefined,
          reactions: await Promise.all(
            (row.reactions ?? []).map(async (reaction) => ({
              emoji: reaction.emoji,
              authors: (
                await Promise.all(reaction.userIds.map((id) => ctx.db.get(id)))
              ).map((person) =>
                person ? profile(person).name : "Unknown user",
              ),
              mine: reaction.userIds.includes(membership.userId),
            })),
          ),
        };
      }),
    );
    return { ...rows, page };
  },
});

async function storedAttachments(
  ctx: MutationCtx,
  files: { storageId: Id<"_storage">; name: string }[],
) {
  if (files.length > MAX_CHAT_FILES)
    throw new ConvexError(`You can attach up to ${MAX_CHAT_FILES} files`);
  const seen = new Set<string>();
  return Promise.all(
    files.map(async (file) => {
      const name = file.name.trim();
      if (!name || name.length > 200)
        throw new ConvexError("Enter a file name of up to 200 characters");
      if (seen.has(file.storageId))
        throw new ConvexError("Duplicate attachment");
      seen.add(file.storageId);
      const blob = await ctx.db.system.get(file.storageId);
      if (!blob) throw new ConvexError("Upload failed");
      if (blob.size > MAX_CHAT_FILE_BYTES)
        throw new ConvexError("That file is larger than 10 MB");
      return {
        storageId: file.storageId,
        name,
        contentType: blob.contentType ?? "",
        bytes: blob.size,
      };
    }),
  );
}

function preview(body: string, attachments: { name: string }[]) {
  return (
    body ||
    (attachments.length === 1
      ? attachments[0].name
      : attachments.length
        ? `${attachments.length} files`
        : "")
  );
}

async function addMessage(
  ctx: MutationCtx,
  thread: Doc<"chatThreads">,
  user: Doc<"users">,
  body: string,
  extra: {
    replyId?: Id<"chatMessages">;
    forwardedFrom?: string;
    attachments?: { storageId: Id<"_storage">; name: string }[];
  } = {},
) {
  const text = body.trim();
  const attachments = extra.attachments?.length
    ? await storedAttachments(ctx, extra.attachments)
    : undefined;
  if (text.length > 8000)
    throw new ConvexError("Enter a message of up to 8,000 characters");
  if (!text && !attachments?.length)
    throw new ConvexError("Send a message or attach a file");
  const recipientId =
    thread.starter === user._id ? thread.recipient : thread.starter;
  if (
    !thread.lastMessageId &&
    !(await peers(ctx, user)).some((person) => person._id === recipientId)
  ) {
    throw new ConvexError("You cannot start a conversation with this person");
  }
  const recipient = await member(ctx, thread._id, recipientId);
  if (!recipient) throw new ConvexError("Conversation unavailable");
  const id = await ctx.db.insert("chatMessages", {
    threadId: thread._id,
    authorId: user._id,
    body: text,
    replyId: extra.replyId,
    forwardedFrom: extra.forwardedFrom,
    attachments,
  });
  await ctx.db.patch(thread._id, { lastMessageId: id, updatedAt: Date.now() });
  await ctx.db.patch(recipient._id, {
    unreadCount: recipient.unreadCount + 1,
    firstUnreadMessageId: recipient.firstUnreadMessageId ?? id,
  });
  const recipientUser = await ctx.db.get(recipientId);
  if (recipientUser?.role) {
    const snippet = preview(text, attachments ?? []);
    await notifyUsers(ctx, [recipientUser], {
      category: "chat",
      title: displayName(user),
      body: extra.forwardedFrom ? `Forwarded: ${snippet}` : snippet,
      href: `/dashboard/${recipientUser.role}/chat?c=${thread._id}`,
      key: `chat:${thread._id}`,
    });
  }
  return id;
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireAccount(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const send = mutation({
  args: {
    threadId: v.id("chatThreads"),
    body: v.string(),
    replyId: v.optional(v.id("chatMessages")),
    attachments: v.optional(v.array(attachmentInput)),
  },
  handler: async (ctx, { threadId, body, replyId, attachments }) => {
    const { user, thread } = await access(ctx, threadId);
    if (replyId && (await ctx.db.get(replyId))?.threadId !== threadId)
      throw new ConvexError("Reply unavailable");
    return addMessage(ctx, thread, user, body, { replyId, attachments });
  },
});

export const markRead = mutation({
  args: { threadId: v.id("chatThreads"), through: v.id("chatMessages") },
  handler: async (ctx, { threadId, through }) => {
    const { membership, thread } = await access(ctx, threadId);
    if (membership.unreadCount && through === thread.lastMessageId) {
      await ctx.db.patch(membership._id, {
        unreadCount: 0,
        firstUnreadMessageId: undefined,
      });
    }
    if (through === thread.lastMessageId) {
      await markKeyRead(ctx, membership.userId, `chat:${threadId}`);
    }
  },
});

export const pin = mutation({
  args: { threadId: v.id("chatThreads") },
  handler: async (ctx, { threadId }) => {
    const { membership, thread } = await access(ctx, threadId);
    if (thread.lastMessageId)
      await ctx.db.patch(membership._id, { pinned: !membership.pinned });
  },
});

export const changeMessage = mutation({
  args: {
    threadId: v.id("chatThreads"),
    id: v.id("chatMessages"),
    change: v.union(
      v.object({ kind: v.literal("edit"), body: v.string() }),
      v.object({ kind: v.literal("delete") }),
      v.object({ kind: v.literal("pin") }),
      v.object({ kind: v.literal("reaction"), emoji: v.string() }),
    ),
  },
  handler: async (ctx, { threadId, id, change }) => {
    const { user } = await access(ctx, threadId);
    const row = await ctx.db.get(id);
    if (!row || row.threadId !== threadId || row.deletedAt)
      throw new ConvexError("Message unavailable");
    if (change.kind === "edit" || change.kind === "delete") {
      if (row.authorId !== user._id)
        throw new ConvexError("Only the sender can change this message");
      if (change.kind === "delete") {
        await ctx.db.patch(id, {
          deletedAt: Date.now(),
          body: "",
          pinned: false,
          reactions: undefined,
          replyId: undefined,
          attachments: undefined,
        });
      } else {
        const body = change.body.trim();
        if (!body || body.length > 8000)
          throw new ConvexError("Enter a message of up to 8,000 characters");
        await ctx.db.patch(id, { body, editedAt: Date.now() });
      }
    } else if (change.kind === "pin") {
      await ctx.db.patch(id, { pinned: !row.pinned });
    } else {
      if (!change.emoji.trim() || change.emoji.length > 32)
        throw new ConvexError("Invalid reaction");
      const reactions = row.reactions ?? [];
      const old = reactions.find((reaction) => reaction.emoji === change.emoji);
      const ids = old?.userIds ?? [];
      const userIds = ids.includes(user._id)
        ? ids.filter((id) => id !== user._id)
        : [...ids, user._id];
      const next = reactions.filter(
        (reaction) => reaction.emoji !== change.emoji,
      );
      if (userIds.length) next.push({ emoji: change.emoji, userIds });
      if (next.length > 30) throw new ConvexError("Too many reactions");
      await ctx.db.patch(id, { reactions: next });
    }
  },
});

export const forward = mutation({
  args: {
    from: v.id("chatThreads"),
    to: v.id("chatThreads"),
    id: v.id("chatMessages"),
  },
  handler: async (ctx, { from, to, id }) => {
    await access(ctx, from);
    const { user, thread } = await access(ctx, to);
    const row = await ctx.db.get(id);
    if (!row || row.threadId !== from || row.deletedAt)
      throw new ConvexError("Message unavailable");
    const author = await ctx.db.get(row.authorId);
    return addMessage(ctx, thread, user, row.body, {
      forwardedFrom: author ? profile(author).name : "Unknown user",
      attachments: row.attachments?.map((file) => ({
        storageId: file.storageId,
        name: file.name,
      })),
    });
  },
});
