import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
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
  teachersOfStudent,
} from "./notifications";
import { canSwitchDashboardRoles, getAccount } from "./users";

const documentType = v.union(
  v.literal("agreement"),
  v.literal("plan"),
  v.literal("diary"),
  v.literal("evaluation"),
  v.literal("certificate"),
);

const fieldValues = v.record(v.string(), v.union(v.string(), v.boolean()));

const MAX_BYTES = 10 * 1024 * 1024;
const WORD =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const REPEATING = new Set<Doc<"coordinatorDocuments">["type"]>([
  "diary",
  "evaluation",
]);

async function studentUser(ctx: QueryCtx | MutationCtx) {
  const { user } = await getAccount(ctx);
  if (!user || user.status === "inactive") return null;
  if (user.role === "student" || canSwitchDashboardRoles(user.email))
    return user;
  return null;
}

async function requireStudent(ctx: MutationCtx) {
  const user = await studentUser(ctx);
  if (!user) throw new ConvexError("Student access required");
  return user;
}

function periodOf(row: { period?: string }) {
  return row.period ?? "";
}

function validatePeriod(
  type: Doc<"coordinatorDocuments">["type"],
  period: string | undefined,
) {
  if (REPEATING.has(type)) {
    if (!period) throw new ConvexError("Choose a month or week");
    if (type === "diary" && !/^\d{4}-\d{2}$/.test(period)) {
      throw new ConvexError("Use YYYY-MM for the notebook month");
    }
    if (type === "evaluation" && !/^\d{4}-W\d{2}$/.test(period)) {
      throw new ConvexError("Use YYYY-Www for the report week");
    }
    return period;
  }
  if (period) throw new ConvexError("This document does not use periods");
  return undefined;
}

async function findDoc(
  ctx: QueryCtx | MutationCtx,
  email: string,
  type: Doc<"coordinatorDocuments">["type"],
  period: string | undefined,
) {
  const rows = await ctx.db
    .query("coordinatorDocuments")
    .withIndex("by_student_type", (q) =>
      q.eq("studentEmail", email).eq("type", type),
    )
    .collect();
  const key = period ?? "";
  return rows.find((row) => periodOf(row) === key) ?? null;
}

async function versionView(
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

function kb(bytes: number) {
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  if (bytes <= 0) return "";
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

async function notifySubmitted(
  ctx: MutationCtx,
  user: Doc<"users">,
  type: Doc<"coordinatorDocuments">["type"],
  period: string | undefined,
) {
  await notifyUsers(
    ctx,
    await teachersOfStudent(ctx, user.email),
    {
      category: "documents",
      title: "Document submitted",
      body: `${displayName(user)} submitted their ${documentLabel(type, period)} for review.`,
      href: "/dashboard/teacher/documents",
    },
    { except: user._id },
  );
}

export const workspace = query({
  args: {},
  handler: async (ctx) => {
    const user = await studentUser(ctx);
    if (!user) return null;

    const email = user.email;
    const roster = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();

    const groupPromise = roster?.classId
      ? ctx.db.get(roster.classId)
      : Promise.resolve(null);
    const companyPromise = roster?.companyId
      ? ctx.db.get(roster.companyId)
      : Promise.resolve(null);
    const teacherPromise = roster?.mentorTeacherId
      ? ctx.db.get(roster.mentorTeacherId)
      : Promise.resolve(null);
    const [group, company, teacher, files, absences] = await Promise.all([
      groupPromise,
      companyPromise,
      teacherPromise,
      ctx.db
        .query("coordinatorDocuments")
        .withIndex("by_student_email", (q) => q.eq("studentEmail", email))
        .collect(),
      ctx.db
        .query("coordinatorAbsences")
        .withIndex("by_student_email", (q) => q.eq("studentEmail", email))
        .collect(),
    ]);

    const mentorTeacher = teacher
      ? "clerkId" in teacher
        ? {
            role: "Mentor teacher" as const,
            name: teacher.name || teacher.email,
            email: teacher.email,
            phone: teacher.phone ?? "",
          }
        : {
            role: "Mentor teacher" as const,
            name: teacher.name,
            email: "",
            phone: "",
          }
      : null;

    const businessMentor =
      company && roster?.mentorId
        ? (company.mentors.find((m) => m.id === roster.mentorId) ?? null)
        : null;

    const mentors = [
      ...(mentorTeacher ? [mentorTeacher] : []),
      ...(businessMentor
        ? [
            {
              role: "Business mentor" as const,
              name: businessMentor.name,
              email: businessMentor.email,
              phone: businessMentor.phone,
            },
          ]
        : []),
    ];

    const fileViews = await Promise.all(
      files.map(async (file) => {
        const url = file.storageId
          ? await ctx.storage.getUrl(file.storageId)
          : null;
        return {
          id: file._id,
          type: file.type,
          period: file.period,
          status: file.status,
          name: file.name,
          comment: file.comment,
          deadline: file.deadline,
          updatedAt: new Date(
            file.versions?.[0]?.createdAt ?? file._creationTime,
          )
            .toISOString()
            .slice(0, 10),
          values: file.values,
          url: url ?? "",
          versions: await versionView(ctx, file.versions),
        };
      }),
    );

    return {
      me: {
        name: roster?.name || user.name || email,
        email,
        phone: user.phone ?? "",
        birthDate: user.birthDate ?? "",
        className: group?.name ?? user.className ?? "",
        schoolYear: group?.year ?? "",
      },
      mentors,
      company: company
        ? {
            name: company.name,
            address: company.address,
            contact: company.contact,
            email: company.email,
            phone: company.phone,
          }
        : null,
      files: fileViews,
      absences: absences
        .map((row) => ({
          id: row._id,
          date: row.date,
          hours: row.hours,
          excused: row.excused,
          reason: row.reason,
        }))
        .toSorted((a, b) => b.date.localeCompare(a.date)),
    };
  },
});

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireStudent(ctx);
    return await ctx.storage.generateUploadUrl();
  },
});

export const saveDocument = mutation({
  args: {
    type: documentType,
    period: v.optional(v.string()),
    storageId: v.id("_storage"),
    name: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireStudent(ctx);
    const period = validatePeriod(args.type, args.period);
    const name = args.name.trim();
    if (!name || name.length > 200) throw new ConvexError("Enter a file name");
    if (!/\.(pdf|docx?)$/i.test(name)) {
      throw new ConvexError("Only PDF or Word files can be uploaded");
    }
    const blob = await ctx.db.system.get(args.storageId);
    if (!blob) throw new ConvexError("Upload failed");
    if (blob.size > MAX_BYTES) {
      throw new ConvexError("That file is larger than 10 MB");
    }
    const type = blob.contentType ?? "";
    if (
      type &&
      type !== "application/pdf" &&
      type !== "application/msword" &&
      type !== WORD
    ) {
      throw new ConvexError("Only PDF or Word files can be uploaded");
    }

    const version = {
      storageId: args.storageId,
      name,
      createdAt: Date.now(),
      bytes: blob.size,
    };
    const existing = await findDoc(ctx, user.email, args.type, period);
    if (existing) {
      await ctx.db.patch(existing._id, {
        status: "uploaded",
        storageId: args.storageId,
        name,
        comment: undefined,
        versions: [version, ...(existing.versions ?? [])],
      });
      await notifySubmitted(ctx, user, args.type, period);
      return;
    }
    await ctx.db.insert("coordinatorDocuments", {
      studentEmail: user.email,
      type: args.type,
      period,
      status: "uploaded",
      storageId: args.storageId,
      name,
      versions: [version],
    });
    await notifySubmitted(ctx, user, args.type, period);
  },
});

export const addPeriod = mutation({
  args: { type: documentType, period: v.string() },
  handler: async (ctx, { type, period: raw }) => {
    const user = await requireStudent(ctx);
    const period = validatePeriod(type, raw);
    if (!REPEATING.has(type)) {
      throw new ConvexError("This document does not use periods");
    }
    const existing = await findDoc(ctx, user.email, type, period);
    if (existing) return;
    await ctx.db.insert("coordinatorDocuments", {
      studentEmail: user.email,
      type,
      period,
      status: "generated",
      name: period ?? type,
    });
  },
});

export const saveDraft = mutation({
  args: {
    type: documentType,
    period: v.optional(v.string()),
    values: fieldValues,
  },
  handler: async (ctx, { type, period: raw, values }) => {
    const user = await requireStudent(ctx);
    const period = validatePeriod(type, raw);
    const existing = await findDoc(ctx, user.email, type, period);
    if (existing) {
      if (existing.status === "approved") {
        throw new ConvexError("This document is already approved");
      }
      await ctx.db.patch(existing._id, { values });
      return;
    }
    await ctx.db.insert("coordinatorDocuments", {
      studentEmail: user.email,
      type,
      period,
      status: "generated",
      name: period ?? type,
      values,
    });
  },
});

export const submitFill = mutation({
  args: {
    type: documentType,
    period: v.optional(v.string()),
    values: fieldValues,
  },
  handler: async (ctx, { type, period: raw, values }) => {
    const user = await requireStudent(ctx);
    const period = validatePeriod(type, raw);
    const existing = await findDoc(ctx, user.email, type, period);
    if (existing) {
      if (existing.status === "approved") {
        throw new ConvexError("This document is already approved");
      }
      await ctx.db.patch(existing._id, {
        status: "uploaded",
        values,
        comment: undefined,
      });
      await notifySubmitted(ctx, user, type, period);
      return;
    }
    await ctx.db.insert("coordinatorDocuments", {
      studentEmail: user.email,
      type,
      period,
      status: "uploaded",
      name: period ?? type,
      values,
    });
    await notifySubmitted(ctx, user, type, period);
  },
});
