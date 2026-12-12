import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { notifyUsers, teachersOfStudent, usersByEmail } from "./notifications";
import { canSwitchDashboardRoles, getAccount } from "./users";

/** First Monday of the internship; attendance is tracked once per week from here. */
export const INTERNSHIP_START = "2026-08-31";
/** How many weeks the mentor may still change: the current week and the one before it. */
const ATTENDANCE_EDIT_WEEKS = 2;
const WEEK_HOURS = 8;
const DAY = 86_400_000;

const attendanceStatus = v.union(
  v.literal("pending"),
  v.literal("present"),
  v.literal("absent"),
);

type Scope = {
  user: Doc<"users">;
  mentorIds: Set<string>;
  companyIds: Set<Id<"coordinatorCompanies">>;
  match: "email" | "company" | "none";
};

const pad = (n: number) => String(n).padStart(2, "0");
const utc = (iso: string) => new Date(`${iso}T00:00:00Z`);
const iso = (d: Date) =>
  `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;

export function weekOf(day: string) {
  const d = utc(day);
  return iso(new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * DAY));
}

export const addWeeks = (week: string, n: number) =>
  iso(new Date(utc(week).getTime() + n * 7 * DAY));

export function isEditableWeek(week: string, currentWeek: string) {
  return (
    week <= currentWeek && week > addWeeks(currentWeek, -ATTENDANCE_EDIT_WEEKS)
  );
}

function weeksUpTo(currentWeek: string) {
  const out: string[] = [];
  for (let w = INTERNSHIP_START; w <= currentWeek; w = addWeeks(w, 1))
    out.push(w);
  return out;
}

async function mentorScope(ctx: QueryCtx | MutationCtx): Promise<Scope | null> {
  const { user } = await getAccount(ctx);
  if (!user || user.status === "inactive") return null;
  if (user.role !== "business-mentor" && !canSwitchDashboardRoles(user.email)) {
    return null;
  }

  const companies = await ctx.db.query("coordinatorCompanies").collect();
  const email = user.email.trim().toLowerCase();
  const mentorIds = new Set<string>();
  const companyIds = new Set<Id<"coordinatorCompanies">>();
  for (const company of companies) {
    for (const mentor of company.mentors) {
      if (mentor.email.trim().toLowerCase() === email) {
        mentorIds.add(mentor.id);
        companyIds.add(company._id);
      }
    }
  }
  if (mentorIds.size > 0) {
    return { user, mentorIds, companyIds, match: "email" };
  }

  const companyName = user.company?.trim().toLowerCase();
  if (companyName) {
    for (const company of companies) {
      if (company.name.trim().toLowerCase() === companyName) {
        companyIds.add(company._id);
      }
    }
    if (companyIds.size > 0) {
      return { user, mentorIds, companyIds, match: "company" };
    }
  }
  return { user, mentorIds, companyIds, match: "none" };
}

function isMine(scope: Scope, row: Doc<"coordinatorStudents">) {
  if (scope.match === "email") {
    return Boolean(row.mentorId && scope.mentorIds.has(row.mentorId));
  }
  return Boolean(row.companyId && scope.companyIds.has(row.companyId));
}

async function requireMentor(ctx: MutationCtx) {
  const scope = await mentorScope(ctx);
  if (!scope) throw new ConvexError("Business mentor access required");
  return scope;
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

async function attendanceRow(
  ctx: QueryCtx | MutationCtx,
  studentEmail: string,
  week: string,
) {
  return await ctx.db
    .query("mentorAttendance")
    .withIndex("by_student_week", (q) =>
      q.eq("studentEmail", studentEmail).eq("week", week),
    )
    .unique();
}

async function teacherOf(
  ctx: QueryCtx,
  mentorTeacherId: Doc<"coordinatorStudents">["mentorTeacherId"],
) {
  if (!mentorTeacherId) return null;
  const userId = ctx.db.normalizeId("users", mentorTeacherId);
  if (userId) {
    const teacher = await ctx.db.get(userId);
    if (teacher) {
      return {
        name: teacher.name || teacher.email,
        email: teacher.email,
        phone: teacher.phone ?? "",
      };
    }
  }
  const contactId = ctx.db.normalizeId("coordinatorTeachers", mentorTeacherId);
  if (!contactId) return null;
  const contact = await ctx.db.get(contactId);
  return contact ? { name: contact.name, email: "", phone: "" } : null;
}

export const workspace = query({
  args: {},
  handler: async (ctx) => {
    const scope = await mentorScope(ctx);
    if (!scope) return null;

    const currentWeek = weekOf(iso(new Date()));
    const weeks = weeksUpTo(currentWeek);
    const [classes, companies, roster, documents, attendance, students] =
      await Promise.all([
        ctx.db.query("coordinatorClasses").collect(),
        ctx.db.query("coordinatorCompanies").collect(),
        ctx.db.query("coordinatorStudents").collect(),
        ctx.db.query("coordinatorDocuments").collect(),
        ctx.db.query("mentorAttendance").collect(),
        ctx.db
          .query("users")
          .withIndex("by_role", (q) => q.eq("role", "student"))
          .collect(),
      ]);

    const mine = roster.filter((row) => isMine(scope, row));
    const accounts = new Map(
      students
        .filter((s) => s.status !== "inactive" && s.email)
        .map((s) => [s.email, s]),
    );
    const classById = new Map(classes.map((c) => [c._id, c]));
    const companyById = new Map(companies.map((c) => [c._id, c]));
    const attendanceByEmail = new Map<
      string,
      Record<string, { status: "present" | "absent"; reason?: string }>
    >();
    for (const row of attendance) {
      const book = attendanceByEmail.get(row.studentEmail) ?? {};
      book[row.week] = {
        status: row.status,
        reason: row.reason,
      };
      attendanceByEmail.set(row.studentEmail, book);
    }

    const companyNames = [
      ...new Set(
        [...scope.companyIds]
          .map((id) => companyById.get(id)?.name)
          .filter((name): name is string => Boolean(name)),
      ),
    ];

    return {
      companyName: companyNames.join(", "),
      currentWeek,
      weeks,
      students: await Promise.all(
        mine.map(async (row) => {
          const account = accounts.get(row.email);
          const group = row.classId ? classById.get(row.classId) : undefined;
          const company = row.companyId
            ? companyById.get(row.companyId)
            : undefined;
          const statuses = {
            agreement: "missing",
            plan: "missing",
            diary: "missing",
            evaluation: "missing",
            certificate: "missing",
          } as Record<
            Doc<"coordinatorDocuments">["type"],
            "missing" | "uploaded" | "approved" | "returned"
          >;
          const files: Partial<
            Record<Doc<"coordinatorDocuments">["type"], string>
          > = {};
          for (const doc of documents) {
            if (doc.studentEmail !== row.email) continue;
            if (doc.status === "generated") continue;
            statuses[doc.type] = doc.status;
            if (doc.storageId) files[doc.type] = doc._id;
          }
          return {
            id: account?._id ?? row._id,
            email: row.email,
            name: row.name || account?.name || row.email,
            phone: account?.phone ?? "",
            className: group?.name ?? "",
            classYear: group?.year ?? "",
            companyName: company?.name ?? "",
            teacher: await teacherOf(ctx, row.mentorTeacherId),
            documents: statuses,
            files,
            attendance: attendanceByEmail.get(row.email) ?? {},
          };
        }),
      ),
    };
  },
});

export const document = query({
  args: { id: v.id("coordinatorDocuments") },
  handler: async (ctx, { id }) => {
    const scope = await mentorScope(ctx);
    if (!scope) return null;
    const file = await ctx.db.get(id);
    if (!file) return null;
    const row = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_email", (q) => q.eq("email", file.studentEmail))
      .unique();
    if (!row || !isMine(scope, row)) return null;
    if (!file.storageId) return null;
    const url = await ctx.storage.getUrl(file.storageId);
    return url ? { name: file.name, url } : null;
  },
});

async function syncAbsence(
  ctx: MutationCtx,
  row: Doc<"mentorAttendance"> | null,
  studentEmail: string,
  week: string,
  status: "pending" | "present" | "absent",
  reason: string | undefined,
) {
  if (status !== "absent") {
    if (row?.absenceId) {
      const existing = await ctx.db.get(row.absenceId);
      if (existing) await ctx.db.delete(row.absenceId);
    }
    return undefined;
  }
  const excused = reason?.trim().toLowerCase() !== "unexcused";
  if (row?.absenceId) {
    const existing = await ctx.db.get(row.absenceId);
    if (existing) {
      await ctx.db.patch(row.absenceId, {
        date: week,
        hours: WEEK_HOURS,
        excused,
        reason: reason ?? "",
        source: "mentor",
      });
      return row.absenceId;
    }
  }
  return await ctx.db.insert("coordinatorAbsences", {
    studentEmail,
    date: week,
    hours: WEEK_HOURS,
    excused,
    reason: reason ?? "",
    source: "mentor",
  });
}

export const setAttendance = mutation({
  args: {
    changes: v.array(
      v.object({
        studentId: v.string(),
        week: v.string(),
        status: attendanceStatus,
        reason: v.optional(v.string()),
      }),
    ),
  },
  handler: async (ctx, { changes }) => {
    const scope = await requireMentor(ctx);
    const currentWeek = weekOf(iso(new Date()));
    for (const change of changes) {
      if (!isEditableWeek(change.week, currentWeek)) {
        throw new ConvexError("That week can no longer be changed");
      }
      if (change.status === "absent" && !change.reason?.trim()) {
        throw new ConvexError("Enter an absence reason");
      }
      const student = await rosterById(ctx, change.studentId);
      if (!student || !isMine(scope, student)) {
        throw new ConvexError("Student not found");
      }
      const existing = await attendanceRow(ctx, student.email, change.week);
      if (change.status === "pending") {
        if (existing?.absenceId) await ctx.db.delete(existing.absenceId);
        if (existing) await ctx.db.delete(existing._id);
        continue;
      }
      const absenceId = await syncAbsence(
        ctx,
        existing,
        student.email,
        change.week,
        change.status,
        change.reason?.trim(),
      );
      const fields = {
        studentEmail: student.email,
        week: change.week,
        status: change.status,
        reason: change.status === "absent" ? change.reason?.trim() : undefined,
        recordedBy: scope.user._id,
        absenceId,
      };
      if (existing) await ctx.db.patch(existing._id, fields);
      else await ctx.db.insert("mentorAttendance", fields);
      if (change.status === "absent" && existing?.status !== "absent") {
        await notifyUsers(
          ctx,
          await usersByEmail(ctx, [student.email]),
          {
            category: "absences",
            title: "Absence recorded",
            body: `Your business mentor marked you absent for the week of ${change.week}.`,
            href: "/dashboard/student/absences",
          },
          { except: scope.user._id },
        );
        await notifyUsers(
          ctx,
          await teachersOfStudent(ctx, student.email),
          {
            category: "absences",
            title: "Absence recorded",
            body: `${student.name} was marked absent for the week of ${change.week}.`,
            href: "/dashboard/teacher/students",
          },
          { except: scope.user._id },
        );
      }
    }
  },
});
