import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { DEFAULT_PREFS } from "./settings";
import { getAccount } from "./users";

const LIST_LIMIT = 30;
const UNREAD_CAP = 99;
const MAX_TITLE = 120;
const MAX_BODY = 280;

export type NotificationCategory = Doc<"notifications">["category"];

export type NotificationInput = {
  category: NotificationCategory;
  title: string;
  body: string;
  href?: string;
  key?: string;
};

const DOCUMENT_LABELS: Record<Doc<"coordinatorDocuments">["type"], string> = {
  agreement: "internship agreement",
  plan: "training plan",
  diary: "diary",
  evaluation: "evaluation",
  certificate: "certificate",
};

export function documentLabel(
  type: Doc<"coordinatorDocuments">["type"],
  period?: string,
) {
  const label = DOCUMENT_LABELS[type];
  return period ? `${label} (${period})` : label;
}

export function displayName(user: Doc<"users">) {
  return user.name || user.email;
}

async function account(ctx: QueryCtx | MutationCtx) {
  const { user } = await getAccount(ctx);
  return user?.role && user.status !== "inactive" ? user : null;
}

function allows(user: Doc<"users">, category: NotificationCategory) {
  const prefs = { ...DEFAULT_PREFS, ...user.prefs };
  if (category === "documents") return prefs.inAppDocuments;
  if (category === "absences") return prefs.inAppAbsences;
  if (category === "chat") return prefs.inAppChat;
  return true;
}

function clip(text: string, max: number) {
  const value = text.trim().replace(/\s+/g, " ");
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
}

/**
 * Sends an in-app notification to each user, skipping inactive accounts and
 * anyone who turned that category off in Settings → Notifications. When a key
 * is given, an existing row with the same key is refreshed instead of adding
 * another one. Returns how many people were notified.
 */
export async function notifyUsers(
  ctx: MutationCtx,
  recipients: Iterable<Doc<"users"> | Id<"users"> | null | undefined>,
  input: NotificationInput,
  options: { except?: Id<"users"> } = {},
) {
  const seen = new Set<Id<"users">>();
  let sent = 0;
  for (const recipient of recipients) {
    if (!recipient) continue;
    const user =
      typeof recipient === "string" ? await ctx.db.get(recipient) : recipient;
    if (!user || seen.has(user._id) || user._id === options.except) continue;
    seen.add(user._id);
    if (
      !user.role ||
      user.status === "inactive" ||
      !allows(user, input.category)
    )
      continue;
    const fields = {
      category: input.category,
      title: clip(input.title, MAX_TITLE),
      body: clip(input.body, MAX_BODY),
      href: input.href,
      read: false,
      updatedAt: Date.now(),
    };
    const existing = input.key
      ? await ctx.db
          .query("notifications")
          .withIndex("by_user_key", (q) =>
            q.eq("userId", user._id).eq("key", input.key),
          )
          .unique()
      : null;
    if (existing) await ctx.db.patch(existing._id, fields);
    else
      await ctx.db.insert("notifications", {
        ...fields,
        userId: user._id,
        key: input.key,
      });
    sent++;
  }
  return sent;
}

export async function usersByEmail(
  ctx: QueryCtx | MutationCtx,
  emails: Iterable<string | undefined>,
) {
  const users: Doc<"users">[] = [];
  for (const raw of new Set(emails)) {
    const email = raw?.trim().toLowerCase();
    if (!email) continue;
    const matches = await ctx.db
      .query("users")
      .withIndex("by_email", (q) => q.eq("email", email))
      .collect();
    users.push(...matches);
  }
  return users;
}

/** Teacher accounts responsible for a student: the mentor teacher plus the class teachers. */
export async function teachersOfStudent(
  ctx: QueryCtx | MutationCtx,
  studentEmail: string,
) {
  const row = await ctx.db
    .query("coordinatorStudents")
    .withIndex("by_email", (q) => q.eq("email", studentEmail))
    .unique();
  if (!row) return [];
  const group = row.classId ? await ctx.db.get(row.classId) : null;
  const ids = new Set<Id<"users">>();
  for (const id of [row.mentorTeacherId, ...(group?.teacherIds ?? [])]) {
    const userId = id && ctx.db.normalizeId("users", id);
    if (userId) ids.add(userId);
  }
  const teachers: Doc<"users">[] = [];
  for (const id of ids) {
    const user = await ctx.db.get(id);
    if (user?.role === "teacher") teachers.push(user);
  }
  return teachers;
}

/** Marks the notification with this key as read, e.g. when a chat thread is opened. */
export async function markKeyRead(
  ctx: MutationCtx,
  userId: Id<"users">,
  key: string,
) {
  const row = await ctx.db
    .query("notifications")
    .withIndex("by_user_key", (q) => q.eq("userId", userId).eq("key", key))
    .unique();
  if (row && !row.read) await ctx.db.patch(row._id, { read: true });
}

export const list = query({
  args: {},
  handler: async (ctx) => {
    const user = await account(ctx);
    if (!user) return [];
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user", (q) => q.eq("userId", user._id))
      .order("desc")
      .take(LIST_LIMIT);
    return rows.map((row) => ({
      id: row._id,
      category: row.category,
      title: row.title,
      body: row.body,
      href: row.href,
      read: row.read,
      at: row.updatedAt,
    }));
  },
});

export const unreadCount = query({
  args: {},
  handler: async (ctx) => {
    const user = await account(ctx);
    if (!user) return 0;
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) =>
        q.eq("userId", user._id).eq("read", false),
      )
      .take(UNREAD_CAP + 1);
    return rows.length;
  },
});

export const markRead = mutation({
  args: { id: v.id("notifications") },
  handler: async (ctx, { id }) => {
    const user = await account(ctx);
    if (!user) return;
    const row = await ctx.db.get(id);
    if (row?.userId === user._id && !row.read)
      await ctx.db.patch(id, { read: true });
  },
});

export const markAllRead = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await account(ctx);
    if (!user) return;
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_user_read", (q) =>
        q.eq("userId", user._id).eq("read", false),
      )
      .collect();
    for (const row of rows) await ctx.db.patch(row._id, { read: true });
  },
});
