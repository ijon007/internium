import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const role = v.union(
  v.literal("admin"),
  v.literal("coordinator"),
  v.literal("teacher"),
  v.literal("student"),
  v.literal("business-mentor"),
);

export const messagePolicy = v.union(
  v.literal("school"),
  v.literal("placement"),
  v.literal("nobody"),
);

export const userPrefs = v.object({
  inAppDocuments: v.boolean(),
  inAppAbsences: v.boolean(),
  inAppChat: v.boolean(),
  emailDocuments: v.boolean(),
  emailAbsences: v.boolean(),
  emailChat: v.boolean(),
  chatSound: v.boolean(),
  enterToSend: v.boolean(),
  readReceipts: v.boolean(),
  messagePolicy,
});

export const notificationCategory = v.union(
  v.literal("documents"),
  v.literal("absences"),
  v.literal("chat"),
  v.literal("placement"),
  v.literal("account"),
);

export const mentorTeacherId = v.union(
  v.id("users"),
  v.id("coordinatorTeachers"),
);

export default defineSchema({
  users: defineTable({
    clerkId: v.string(),
    email: v.string(),
    name: v.optional(v.string()),
    imageUrl: v.optional(v.string()),
    phone: v.optional(v.string()),
    birthDate: v.optional(v.string()),
    createdAt: v.number(),
    role: v.optional(role),
    className: v.optional(v.string()),
    company: v.optional(v.string()),
    status: v.optional(v.union(v.literal("active"), v.literal("inactive"))),
    requestedAt: v.optional(v.number()),
    prefs: v.optional(userPrefs),
  })
    .index("by_clerk_id", ["clerkId"])
    .index("by_role", ["role"])
    .index("by_email", ["email"]),
  adminActivity: defineTable({
    actor: v.string(),
    actorId: v.id("users"),
    action: v.union(
      v.literal("created-user"),
      v.literal("changed-role"),
      v.literal("reset-password"),
      v.literal("deactivated-user"),
      v.literal("reactivated-user"),
      v.literal("updated-user"),
      v.literal("invited-user"),
      v.literal("approved-request"),
      v.literal("ran-backup"),
    ),
    target: v.string(),
  }),
  backups: defineTable({
    status: v.union(
      v.literal("running"),
      v.literal("complete"),
      v.literal("failed"),
    ),
    requestedBy: v.id("users"),
    storageId: v.optional(v.id("_storage")),
    bytes: v.optional(v.number()),
  }).index("by_status", ["status"]),

  coordinatorTeachers: defineTable({ name: v.string() }).index("by_name", [
    "name",
  ]),
  coordinatorClasses: defineTable({
    name: v.string(),
    year: v.string(),
    teacherIds: v.array(mentorTeacherId),
    archived: v.boolean(),
    graduated: v.optional(v.boolean()),
  }),
  coordinatorCompanies: defineTable({
    name: v.string(),
    contact: v.string(),
    email: v.string(),
    phone: v.string(),
    address: v.string(),
    mentors: v.array(
      v.object({
        id: v.string(),
        name: v.string(),
        email: v.string(),
        phone: v.string(),
      }),
    ),
  }),
  coordinatorStudents: defineTable({
    name: v.string(),
    email: v.string(),
    classId: v.optional(v.id("coordinatorClasses")),
    companyId: v.optional(v.id("coordinatorCompanies")),
    mentorId: v.optional(v.string()),
    mentorTeacherId: v.optional(mentorTeacherId),
  })
    .index("by_email", ["email"])
    .index("by_class", ["classId"])
    .index("by_company", ["companyId"]),
  coordinatorDocuments: defineTable({
    studentEmail: v.string(),
    type: v.union(
      v.literal("agreement"),
      v.literal("plan"),
      v.literal("diary"),
      v.literal("evaluation"),
      v.literal("certificate"),
    ),
    status: v.union(
      v.literal("generated"),
      v.literal("uploaded"),
      v.literal("approved"),
      v.literal("returned"),
    ),
    storageId: v.optional(v.id("_storage")),
    name: v.string(),
    comment: v.optional(v.string()),
    deadline: v.optional(v.string()),
    period: v.optional(v.string()),
    values: v.optional(v.record(v.string(), v.union(v.string(), v.boolean()))),
    versions: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          name: v.string(),
          createdAt: v.number(),
          bytes: v.optional(v.number()),
        }),
      ),
    ),
    reviews: v.optional(
      v.array(
        v.object({
          author: v.string(),
          createdAt: v.number(),
          body: v.string(),
          action: v.union(
            v.literal("returned"),
            v.literal("approved"),
            v.literal("commented"),
          ),
        }),
      ),
    ),
  })
    .index("by_student_email", ["studentEmail"])
    .index("by_student_type", ["studentEmail", "type"]),
  coordinatorAbsences: defineTable({
    studentEmail: v.string(),
    date: v.string(),
    hours: v.number(),
    excused: v.boolean(),
    reason: v.string(),
    source: v.optional(v.union(v.literal("teacher"), v.literal("mentor"))),
    recorder: v.optional(v.string()),
  }).index("by_student_email", ["studentEmail"]),
  mentorAttendance: defineTable({
    studentEmail: v.string(),
    week: v.string(),
    status: v.union(v.literal("present"), v.literal("absent")),
    reason: v.optional(v.string()),
    recordedBy: v.id("users"),
    absenceId: v.optional(v.id("coordinatorAbsences")),
  }).index("by_student_week", ["studentEmail", "week"]),
  chatThreads: defineTable({
    key: v.string(),
    starter: v.id("users"),
    recipient: v.id("users"),
    lastMessageId: v.optional(v.id("chatMessages")),
    updatedAt: v.number(),
  }).index("by_key", ["key"]),
  chatMembers: defineTable({
    threadId: v.id("chatThreads"),
    userId: v.id("users"),
    pinned: v.boolean(),
    unreadCount: v.number(),
    opened: v.optional(v.boolean()),
    firstUnreadMessageId: v.optional(v.id("chatMessages")),
  })
    .index("by_user", ["userId"])
    .index("by_thread_user", ["threadId", "userId"]),
  chatMessages: defineTable({
    threadId: v.id("chatThreads"),
    authorId: v.id("users"),
    body: v.string(),
    replyId: v.optional(v.id("chatMessages")),
    editedAt: v.optional(v.number()),
    deletedAt: v.optional(v.number()),
    pinned: v.optional(v.boolean()),
    forwardedFrom: v.optional(v.string()),
    reactions: v.optional(
      v.array(v.object({ emoji: v.string(), userIds: v.array(v.id("users")) })),
    ),
    attachments: v.optional(
      v.array(
        v.object({
          storageId: v.id("_storage"),
          name: v.string(),
          contentType: v.string(),
          bytes: v.number(),
        }),
      ),
    ),
  }).index("by_thread", ["threadId"]),
  schoolSettings: defineTable({
    name: v.string(),
    timezone: v.string(),
    year: v.string(),
    weeklyReports: v.boolean(),
    lockAbsences: v.boolean(),
  }),
  notifications: defineTable({
    userId: v.id("users"),
    category: notificationCategory,
    title: v.string(),
    body: v.string(),
    href: v.optional(v.string()),
    /** Collapses repeat events (e.g. one row per chat thread) into a single notification. */
    key: v.optional(v.string()),
    read: v.boolean(),
    updatedAt: v.number(),
  })
    .index("by_user", ["userId", "updatedAt"])
    .index("by_user_read", ["userId", "read"])
    .index("by_user_key", ["userId", "key"]),
  invitations: defineTable({
    email: v.string(),
    role,
    name: v.optional(v.string()),
    className: v.optional(v.string()),
    company: v.optional(v.string()),
  }).index("by_email", ["email"]),
});
