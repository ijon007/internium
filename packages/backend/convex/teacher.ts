import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import {
  displayName,
  documentLabel,
  notifyUsers,
  usersByEmail,
} from "./notifications";
import { canSwitchDashboardRoles, getAccount } from "./users";

const DAY_HOURS = 8;
const DOCUMENT_TYPES = [
  "agreement",
  "diary",
  "plan",
  "evaluation",
  "certificate",
] as const;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

type Scope = {
  user: Doc<"users">;
  preview: boolean;
};

async function teacherUser(ctx: QueryCtx | MutationCtx) {
  const { user } = await getAccount(ctx);
  if (!user || user.status === "inactive") return null;
  if (user.role === "teacher" || canSwitchDashboardRoles(user.email))
    return user;
  return null;
}

async function teacherScope(
  ctx: QueryCtx | MutationCtx,
): Promise<Scope | null> {
  const user = await teacherUser(ctx);
  if (!user) return null;
  return { user, preview: canSwitchDashboardRoles(user.email) };
}

async function requireTeacher(ctx: MutationCtx) {
  const scope = await teacherScope(ctx);
  if (!scope) throw new ConvexError("Teacher access required");
  return scope;
}

function isClassTeacher(
  group: Doc<"coordinatorClasses"> | null | undefined,
  userId: Id<"users">,
) {
  return Boolean(group?.teacherIds.includes(userId));
}

function isMine(
  scope: Scope,
  row: Doc<"coordinatorStudents">,
  group: Doc<"coordinatorClasses"> | null | undefined,
) {
  if (scope.preview) return true;
  return (
    row.mentorTeacherId === scope.user._id ||
    isClassTeacher(group, scope.user._id)
  );
}

async function rosterById(ctx: QueryCtx | MutationCtx, id: string) {
  const rosterId = ctx.db.normalizeId("coordinatorStudents", id);
  if (rosterId) {
    const row = await ctx.db.get(rosterId);
    if (row) return row;
  }
  const userId = ctx.db.normalizeId("users", id);
  const account = userId ? await ctx.db.get(userId) : null;
  if (!account?.email) return null;
  return await ctx.db
    .query("coordinatorStudents")
    .withIndex("by_email", (q) => q.eq("email", account.email))
    .unique();
}

function kb(bytes: number) {
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes <= 0) return "";
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function versionView(
  ctx: QueryCtx,
  versions: NonNullable<Doc<"coordinatorDocuments">["versions"]> | undefined,
) {
  if (!versions?.length) return [];
  return await Promise.all(
    versions.map(async (item) => {
      const url = await ctx.storage.getUrl(item.storageId);
      return {
        id: item.storageId,
        file: item.name,
        size: kb(item.bytes ?? 0),
        date: new Date(item.createdAt).toISOString().slice(0, 10),
        url: url ?? "",
      };
    }),
  );
}

export function ymd(ms: number) {
  return new Date(ms).toISOString().slice(0, 10);
}

function todayUtc() {
  return ymd(Date.now());
}

export const workspace = query({
  args: {},
  handler: async (ctx) => {
    const scope = await teacherScope(ctx);
    if (!scope) return null;

    const [classes, companies, roster, documents, absences, students] =
      await Promise.all([
        ctx.db.query("coordinatorClasses").collect(),
        ctx.db.query("coordinatorCompanies").collect(),
        ctx.db.query("coordinatorStudents").collect(),
        ctx.db.query("coordinatorDocuments").collect(),
        ctx.db.query("coordinatorAbsences").collect(),
        ctx.db
          .query("users")
          .withIndex("by_role", (q) => q.eq("role", "student"))
          .collect(),
      ]);

    const classById = new Map(classes.map((c) => [c._id, c]));
    const companyById = new Map(companies.map((c) => [c._id, c]));
    const accounts = new Map(
      students
        .filter((s) => s.status !== "inactive" && s.email)
        .map((s) => [s.email, s]),
    );

    const mine = roster.filter((row) =>
      isMine(scope, row, row.classId ? classById.get(row.classId) : null),
    );
    const emails = new Set(mine.map((row) => row.email));

    const files = await Promise.all(
      documents
        .filter((file) => emails.has(file.studentEmail))
        .map(async (file) => {
          const url = file.storageId
            ? await ctx.storage.getUrl(file.storageId)
            : null;
          return {
            id: file._id,
            studentEmail: file.studentEmail,
            type: file.type,
            period: file.period,
            status: file.status,
            name: file.name,
            comment: file.comment,
            updatedAt: ymd(file.versions?.[0]?.createdAt ?? file._creationTime),
            url: url ?? "",
            versions: await versionView(ctx, file.versions),
            reviews: (file.reviews ?? []).map((item) => ({
              id: String(item.createdAt),
              author: item.author,
              date: ymd(item.createdAt),
              body: item.body,
              action: item.action,
            })),
          };
        }),
    );

    return {
      me: {
        id: scope.user._id,
        name: scope.user.name || scope.user.email,
        email: scope.user.email,
      },
      classes: classes
        .filter(
          (group) => scope.preview || isClassTeacher(group, scope.user._id),
        )
        .map(({ _id, name, year, archived }) => ({
          id: _id,
          name,
          year,
          archived,
        })),
      students: mine.map((row) => {
        const account = accounts.get(row.email);
        const group = row.classId ? classById.get(row.classId) : undefined;
        const company = row.companyId
          ? companyById.get(row.companyId)
          : undefined;
        const mentor =
          company && row.mentorId
            ? (company.mentors.find((m) => m.id === row.mentorId) ?? null)
            : null;
        return {
          id: account?._id ?? row._id,
          email: row.email,
          name: row.name || account?.name || row.email,
          phone: account?.phone ?? "",
          classId: row.classId ?? "",
          className: group?.name ?? "",
          classYear: group?.year ?? "",
          companyId: row.companyId ?? "",
          companyName: company?.name ?? "",
          companyAddress: company?.address ?? "",
          mentor: mentor
            ? {
                name: mentor.name,
                email: mentor.email,
                phone: mentor.phone,
              }
            : null,
          followed: row.mentorTeacherId === scope.user._id,
        };
      }),
      files,
      absences: absences
        .filter((row) => emails.has(row.studentEmail))
        .map((row) => {
          const student = mine.find((s) => s.email === row.studentEmail);
          const company = student?.companyId
            ? companyById.get(student.companyId)
            : undefined;
          const mentor =
            company && student?.mentorId
              ? company.mentors.find((m) => m.id === student.mentorId)
              : undefined;
          const fromMentor = row.source !== "teacher";
          return {
            id: row._id,
            studentEmail: row.studentEmail,
            date: row.date,
            hours: row.hours,
            excused: row.excused,
            reason: row.reason,
            recordedBy: fromMentor
              ? ("Business mentor" as const)
              : ("Teacher" as const),
            recorder: fromMentor
              ? row.recorder || mentor?.name || "Business mentor"
              : row.recorder || "Teacher",
          };
        }),
    };
  },
});

export const document = query({
  args: { id: v.id("coordinatorDocuments") },
  handler: async (ctx, { id }) => {
    const scope = await teacherScope(ctx);
    if (!scope) return null;
    const file = await ctx.db.get(id);
    if (!file) return null;
    const row = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_email", (q) => q.eq("email", file.studentEmail))
      .unique();
    if (!row) return null;
    const group = row.classId ? await ctx.db.get(row.classId) : null;
    if (!isMine(scope, row, group)) return null;
    if (!file.storageId) return null;
    const url = await ctx.storage.getUrl(file.storageId);
    return url ? { name: file.name, url } : null;
  },
});

async function requireDocument(
  ctx: MutationCtx,
  scope: Scope,
  id: Id<"coordinatorDocuments">,
) {
  const file = await ctx.db.get(id);
  if (!file) throw new ConvexError("Document not found");
  const row = await ctx.db
    .query("coordinatorStudents")
    .withIndex("by_email", (q) => q.eq("email", file.studentEmail))
    .unique();
  if (!row) throw new ConvexError("Student not found");
  const group = row.classId ? await ctx.db.get(row.classId) : null;
  if (!isMine(scope, row, group)) throw new ConvexError("Student not found");
  return file;
}

/** Comments are allowed in every status and never change it. */
export const comment = mutation({
  args: { id: v.id("coordinatorDocuments"), comment: v.string() },
  handler: async (ctx, { id, comment }) => {
    const scope = await requireTeacher(ctx);
    const file = await requireDocument(ctx, scope, id);
    const body = comment.trim();
    if (!body) throw new ConvexError("Write a comment first");
    if (body.length > 2000) throw new ConvexError("Comment is too long");
    await ctx.db.patch(id, {
      reviews: [
        ...(file.reviews ?? []),
        {
          author: displayName(scope.user),
          createdAt: Date.now(),
          body,
          action: "commented",
        },
      ],
    });
    await notifyUsers(
      ctx,
      await usersByEmail(ctx, [file.studentEmail]),
      {
        category: "documents",
        title: "New comment",
        body: `${displayName(scope.user)} commented on your ${documentLabel(file.type, file.period)}: ${body}`,
        href: "/dashboard/student/documents",
      },
      { except: scope.user._id },
    );
  },
});

export const review = mutation({
  args: {
    id: v.id("coordinatorDocuments"),
    action: v.union(v.literal("approved"), v.literal("returned")),
    comment: v.string(),
  },
  handler: async (ctx, { id, action, comment }) => {
    const scope = await requireTeacher(ctx);
    const file = await requireDocument(ctx, scope, id);
    if (file.status !== "uploaded") {
      throw new ConvexError("This document is not waiting for review");
    }

    const body = comment.trim();
    if (action === "returned" && !body) {
      throw new ConvexError("Add a comment so the student knows what to fix");
    }
    if (body.length > 2000) throw new ConvexError("Comment is too long");

    const reviews = [
      ...(file.reviews ?? []),
      ...(body
        ? [
            {
              author: scope.user.name || scope.user.email,
              createdAt: Date.now(),
              body,
              action,
            },
          ]
        : []),
    ];
    await ctx.db.patch(id, {
      status: action,
      comment: action === "returned" ? body : undefined,
      reviews,
    });
    const label = documentLabel(file.type, file.period);
    const reviewer = displayName(scope.user);
    await notifyUsers(
      ctx,
      await usersByEmail(ctx, [file.studentEmail]),
      {
        category: "documents",
        title:
          action === "approved" ? "Document approved" : "Document returned",
        body:
          action === "approved"
            ? `${reviewer} approved your ${label}.`
            : `${reviewer} returned your ${label}: ${body}`,
        href: "/dashboard/student/documents",
      },
      { except: scope.user._id },
    );
  },
});

/** In-app reminder listing what each student has not submitted yet. Returns how many were notified. */
export const remindMissing = mutation({
  args: { studentIds: v.array(v.string()) },
  handler: async (ctx, { studentIds }) => {
    const scope = await requireTeacher(ctx);
    if (studentIds.length < 1 || studentIds.length > 250)
      throw new ConvexError("Choose 1 to 250 students");
    let sent = 0;
    for (const studentId of new Set(studentIds)) {
      const student = await rosterById(ctx, studentId);
      const group = student?.classId ? await ctx.db.get(student.classId) : null;
      if (!student || !isMine(scope, student, group))
        throw new ConvexError("Student not found");
      const files = await ctx.db
        .query("coordinatorDocuments")
        .withIndex("by_student_email", (q) =>
          q.eq("studentEmail", student.email),
        )
        .collect();
      const missing = DOCUMENT_TYPES.flatMap((type) => {
        const rows = files.filter((file) => file.type === type);
        if (rows.length === 0) return [documentLabel(type)];
        return rows
          .filter((file) => file.status === "generated")
          .map((file) => documentLabel(type, file.period));
      });
      if (missing.length === 0) continue;
      sent += await notifyUsers(ctx, await usersByEmail(ctx, [student.email]), {
        category: "documents",
        title: "Documents missing",
        body: `${displayName(scope.user)} reminded you to submit: ${missing.join(", ")}.`,
        href: "/dashboard/student/documents",
        key: "documents:reminder",
      });
    }
    return sent;
  },
});

export const addAbsence = mutation({
  args: {
    studentId: v.string(),
    date: v.string(),
    reason: v.string(),
  },
  handler: async (ctx, { studentId, date, reason }) => {
    const scope = await requireTeacher(ctx);
    const student = await rosterById(ctx, studentId);
    if (!student) throw new ConvexError("Student not found");
    const group = student.classId ? await ctx.db.get(student.classId) : null;
    if (!isMine(scope, student, group))
      throw new ConvexError("Student not found");

    if (!DATE.test(date) || date > todayUtc()) {
      throw new ConvexError("Pick a date that is not in the future");
    }
    const text = reason.trim();
    if (!text || text.length > 400) {
      throw new ConvexError("Enter a short absence reason");
    }
    await ctx.db.insert("coordinatorAbsences", {
      studentEmail: student.email,
      date,
      hours: DAY_HOURS,
      excused: text.toLowerCase() !== "unexcused",
      reason: text,
      source: "teacher",
      recorder: scope.user.name || scope.user.email,
    });
    await notifyUsers(
      ctx,
      await usersByEmail(ctx, [student.email]),
      {
        category: "absences",
        title: "Absence recorded",
        body: `Your absence for ${date} was added by ${displayName(scope.user)}.`,
        href: "/dashboard/student/absences",
      },
      { except: scope.user._id },
    );
  },
});
