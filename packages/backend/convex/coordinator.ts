import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { notifyUsers, usersByEmail } from "./notifications";
import { mentorTeacherId } from "./schema";
import { versionView, ymd } from "./teacher";
import { canSwitchDashboardRoles, getAccount } from "./users";

async function canCoordinate(ctx: QueryCtx | MutationCtx) {
  const { user } = await getAccount(ctx);
  if (!user || user.status === "inactive") return false;
  return user.role === "coordinator" || canSwitchDashboardRoles(user.email);
}

async function requireCoordinator(ctx: MutationCtx) {
  if (!(await canCoordinate(ctx)))
    throw new ConvexError("Coordinator access required");
}

function isSelectableTeacher(
  teacher: Doc<"users"> | Doc<"coordinatorTeachers"> | null,
) {
  return (
    teacher !== null &&
    (!("clerkId" in teacher) ||
      ((teacher.role === "teacher" || canSwitchDashboardRoles(teacher.email)) &&
        teacher.status !== "inactive"))
  );
}

export const addMentorContacts = internalMutation({
  args: { names: v.array(v.string()) },
  handler: async (ctx, { names }) => {
    for (const input of names) {
      const name = input.trim();
      if (!name || name.length > 120)
        throw new ConvexError("Enter a mentor name");
      const existing = await ctx.db
        .query("coordinatorTeachers")
        .withIndex("by_name", (q) => q.eq("name", name))
        .unique();
      if (!existing) await ctx.db.insert("coordinatorTeachers", { name });
    }
  },
});

export const workspace = query({
  args: {},
  handler: async (ctx) => {
    if (!(await canCoordinate(ctx))) return null;
    const [
      classes,
      companies,
      roster,
      students,
      teachers,
      contacts,
      documents,
      absences,
    ] = await Promise.all([
      ctx.db.query("coordinatorClasses").collect(),
      ctx.db.query("coordinatorCompanies").collect(),
      ctx.db.query("coordinatorStudents").collect(),
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "student"))
        .collect(),
      ctx.db
        .query("users")
        .withIndex("by_role", (q) => q.eq("role", "teacher"))
        .collect(),
      ctx.db.query("coordinatorTeachers").collect(),
      ctx.db.query("coordinatorDocuments").collect(),
      ctx.db.query("coordinatorAbsences").collect(),
    ]);
    // Include role-switching accounts already assigned to a class.
    const assignedIds = new Set(classes.flatMap((group) => group.teacherIds));
    for (const teacher of [...teachers, ...contacts])
      assignedIds.delete(teacher._id);
    for (const id of assignedIds) {
      const teacher = await ctx.db.get(id);
      if (teacher && "clerkId" in teacher && isSelectableTeacher(teacher)) {
        teachers.push(teacher);
      }
    }
    const accounts = new Map(
      students
        .filter((s) => s.status !== "inactive" && s.email)
        .map((s) => [s.email, s]),
    );
    const entries: Array<{
      id: string;
      email: string;
      row?: Doc<"coordinatorStudents">;
    }> = roster.map((row) => ({
      id: accounts.get(row.email)?._id ?? row._id,
      email: row.email,
      row,
    }));
    const rosterEmails = new Set(roster.map((row) => row.email));
    for (const user of accounts.values()) {
      if (!rosterEmails.has(user.email))
        entries.push({ id: user._id, email: user.email });
    }
    const fileRows = await Promise.all(
      documents.map(async (file) => ({
        id: file._id,
        studentEmail: file.studentEmail,
        type: file.type,
        period: file.period,
        status: file.status,
        updatedAt: ymd(file.versions?.[0]?.createdAt ?? file._creationTime),
        versions: await versionView(ctx, file.versions),
      })),
    );
    return {
      classes: classes.map(({ _id, _creationTime, ...item }) => ({
        id: _id,
        ...item,
      })),
      companies: companies.map(({ _id, _creationTime, ...item }) => ({
        id: _id,
        ...item,
      })),
      teachers: [
        ...teachers
          .filter(isSelectableTeacher)
          .map((t) => ({ id: t._id, name: t.name || t.email, email: t.email })),
        ...contacts.map((t) => ({ id: t._id, name: t.name, email: "" })),
      ],
      students: entries.map(({ id, email, row }) => {
        const account = accounts.get(email);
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
          if (doc.studentEmail !== email) continue;
          if (doc.status === "generated") continue;
          statuses[doc.type] = doc.status;
          if (doc.storageId) files[doc.type] = doc._id;
        }
        return {
          id,
          email,
          name: row?.name || account?.name || email,
          phone: account?.phone ?? "",
          birthDate: account?.birthDate ?? "",
          classId:
            row?.classId ??
            classes.find((c) => !c.archived && c.name === account?.className)
              ?._id ??
            "",
          companyId: row?.companyId,
          mentorId: row?.mentorId,
          mentorTeacherId: row?.mentorTeacherId,
          documents: statuses,
          files,
          docs: fileRows.filter((file) => file.studentEmail === email),
          absences: absences
            .filter((a) => a.studentEmail === email)
            .map((a) => ({
              id: a._id,
              date: a.date,
              hours: a.hours,
              excused: a.excused,
              reason: a.reason,
            })),
        };
      }),
    };
  },
});

export const document = query({
  args: { id: v.id("coordinatorDocuments") },
  handler: async (ctx, { id }) => {
    if (!(await canCoordinate(ctx))) return null;
    const file = await ctx.db.get(id);
    if (!file?.storageId) return null;
    const url = await ctx.storage.getUrl(file.storageId);
    return url ? { name: file.name, url } : null;
  },
});

async function studentRow(ctx: MutationCtx, id: string) {
  const rosterId = ctx.db.normalizeId("coordinatorStudents", id);
  if (rosterId && (await ctx.db.get(rosterId))) return rosterId;
  const userId = ctx.db.normalizeId("users", id);
  const user = userId && (await ctx.db.get(userId));
  if (user?.role !== "student" || user.status === "inactive" || !user.email) {
    throw new ConvexError("Student not found");
  }
  const existing = await ctx.db
    .query("coordinatorStudents")
    .withIndex("by_email", (q) => q.eq("email", user.email))
    .unique();
  if (existing) return existing._id;
  const groups = await ctx.db.query("coordinatorClasses").collect();
  return await ctx.db.insert("coordinatorStudents", {
    name: user.name || user.email,
    email: user.email,
    classId: groups.find((c) => !c.archived && c.name === user.className)?._id,
  });
}

export const saveStudents = mutation({
  args: {
    rows: v.array(
      v.object({ name: v.string(), email: v.string(), className: v.string() }),
    ),
  },
  handler: async (ctx, { rows }) => {
    await requireCoordinator(ctx);
    if (rows.length < 1 || rows.length > 250)
      throw new ConvexError("Enter 1 to 250 students");
    const groups = await ctx.db.query("coordinatorClasses").collect();
    const classes = new Map(
      groups
        .filter((c) => !c.archived)
        .map((c) => [c.name.toLowerCase(), c._id]),
    );
    const seen = new Set<string>();
    const date = new Date();
    const year = date.getUTCFullYear() - (date.getUTCMonth() < 7 ? 1 : 0);
    for (const row of rows) {
      const name = row.name.trim();
      const email = row.email.trim().toLowerCase();
      const className = row.className.trim();
      if (
        !name ||
        name.length > 160 ||
        className.length > 80 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        seen.has(email)
      ) {
        throw new ConvexError(
          "Check names, email addresses, and duplicate rows",
        );
      }
      seen.add(email);
      const key = className.toLowerCase();
      let classId = classes.get(key);
      if (!classId && className) {
        classId = await ctx.db.insert("coordinatorClasses", {
          name: className,
          year: `${year}/${String(year + 1).slice(-2)}`,
          teacherIds: [],
          archived: false,
        });
        classes.set(key, classId);
      }
      const existing = await ctx.db
        .query("coordinatorStudents")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (existing)
        await ctx.db.patch(existing._id, {
          name,
          ...(classId && classId !== existing.classId
            ? { classId, mentorTeacherId: undefined }
            : {}),
        });
      else await ctx.db.insert("coordinatorStudents", { name, email, classId });
    }
  },
});

async function materializeDirectoryMembers(
  ctx: MutationCtx,
  group: Doc<"coordinatorClasses">,
) {
  const users = await ctx.db
    .query("users")
    .withIndex("by_role", (q) => q.eq("role", "student"))
    .collect();
  for (const user of users) {
    if (
      !user.email ||
      user.status === "inactive" ||
      user.className !== group.name
    )
      continue;
    const row = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_email", (q) => q.eq("email", user.email))
      .unique();
    if (!row) {
      await ctx.db.insert("coordinatorStudents", {
        name: user.name || user.email,
        email: user.email,
        classId: group._id,
      });
    } else if (!row.classId) {
      await ctx.db.patch(row._id, { classId: group._id });
    }
  }
}
export const createClass = mutation({
  args: {
    name: v.string(),
    year: v.string(),
    teacherIds: v.array(mentorTeacherId),
  },
  handler: async (ctx, { name, year, teacherIds }) => {
    await requireCoordinator(ctx);
    const className = name.trim();
    const schoolYear = year.trim();
    const startYear = Number(schoolYear.slice(0, 4));
    if (
      !className ||
      className.length > 80 ||
      !/^\d{4}\/\d{2}$/.test(schoolYear) ||
      schoolYear.slice(-2) !== String((startYear + 1) % 100).padStart(2, "0")
    ) {
      throw new ConvexError(
        "Enter a class name and school year such as 2026/27",
      );
    }
    if (teacherIds.length !== 2 || new Set(teacherIds).size !== 2) {
      throw new ConvexError("Select two different mentor teachers");
    }
    const teachers = await Promise.all(teacherIds.map((id) => ctx.db.get(id)));
    if (teachers.some((teacher) => !isSelectableTeacher(teacher))) {
      throw new ConvexError("Select two available mentor teachers");
    }
    const classes = await ctx.db.query("coordinatorClasses").collect();
    if (
      classes.some(
        (group) =>
          !group.archived &&
          group.name.toLowerCase() === className.toLowerCase(),
      )
    ) {
      throw new ConvexError("An active class already uses that name");
    }
    return await ctx.db.insert("coordinatorClasses", {
      name: className,
      year: schoolYear,
      teacherIds,
      archived: false,
    });
  },
});

export const saveClass = mutation({
  args: {
    id: v.id("coordinatorClasses"),
    name: v.string(),
    year: v.string(),
    teacherIds: v.array(mentorTeacherId),
  },
  handler: async (ctx, { id, name, year, teacherIds }) => {
    await requireCoordinator(ctx);
    const group = await ctx.db.get(id);
    if (
      !group ||
      group.archived ||
      !name.trim() ||
      !/^\d{4}\/\d{2}$/.test(year)
    )
      throw new ConvexError("Check the class name and school year");
    const selected = await Promise.all(teacherIds.map((id) => ctx.db.get(id)));
    if (selected.some((teacher) => !isSelectableTeacher(teacher)))
      throw new ConvexError("Select available mentor teachers");
    const removedTeachers = group.teacherIds.filter(
      (teacher) => !teacherIds.includes(teacher),
    );
    if (removedTeachers.length) {
      const members = await ctx.db
        .query("coordinatorStudents")
        .withIndex("by_class", (q) => q.eq("classId", id))
        .collect();
      for (const member of members) {
        if (
          member.mentorTeacherId &&
          removedTeachers.includes(member.mentorTeacherId)
        ) {
          await ctx.db.patch(member._id, { mentorTeacherId: undefined });
        }
      }
    }
    if (group.name !== name.trim())
      await materializeDirectoryMembers(ctx, group);
    await ctx.db.patch(id, {
      name: name.trim(),
      year,
      teacherIds: [...new Set(teacherIds)],
    });
  },
});

export const moveStudents = mutation({
  args: { id: v.id("coordinatorClasses"), students: v.array(v.string()) },
  handler: async (ctx, { id, students }) => {
    await requireCoordinator(ctx);
    const group = await ctx.db.get(id);
    if (!group || group.archived)
      throw new ConvexError("Choose an active class");
    for (const student of new Set(students)) {
      const studentId = await studentRow(ctx, student);
      const row = await ctx.db.get(studentId);
      if (row && row.classId !== id) {
        await ctx.db.patch(studentId, {
          classId: id,
          mentorTeacherId: undefined,
        });
      }
    }
  },
});

export const assignMentorTeacher = mutation({
  args: {
    studentId: v.string(),
    teacherId: v.optional(mentorTeacherId),
  },
  handler: async (ctx, { studentId, teacherId }) => {
    await requireCoordinator(ctx);
    const id = await studentRow(ctx, studentId);
    const student = await ctx.db.get(id);
    if (!student) throw new ConvexError("Student not found");
    if (!teacherId) {
      await ctx.db.patch(id, { mentorTeacherId: undefined });
      return;
    }

    let group = student.classId ? await ctx.db.get(student.classId) : null;
    if (!student.classId) {
      const accountId = ctx.db.normalizeId("users", studentId);
      const account = accountId ? await ctx.db.get(accountId) : null;
      if (account?.role === "student" && account.className) {
        const classes = await ctx.db.query("coordinatorClasses").collect();
        group =
          classes.find(
            (item) => !item.archived && item.name === account.className,
          ) ?? null;
      }
    }
    const teacher = await ctx.db.get(teacherId);
    if (
      !group ||
      group.archived ||
      !group.teacherIds.includes(teacherId) ||
      !isSelectableTeacher(teacher)
    ) {
      throw new ConvexError(
        "Choose an active mentor teacher from the student's class",
      );
    }
    await ctx.db.patch(id, { classId: group._id, mentorTeacherId: teacherId });
    if (!teacher || student.mentorTeacherId === teacherId) return;
    const teacherUserId = ctx.db.normalizeId("users", teacherId);
    if (teacherUserId) {
      await notifyUsers(ctx, [teacherUserId], {
        category: "placement",
        title: "New student",
        body: `${student.name} was assigned to you as mentor teacher.`,
        href: "/dashboard/teacher/students",
      });
    }
    await notifyUsers(ctx, await usersByEmail(ctx, [student.email]), {
      category: "placement",
      title: "Mentor teacher assigned",
      body: `${teacher.name || ("email" in teacher ? teacher.email : "")} is now your mentor teacher.`,
      href: "/dashboard/student",
    });
  },
});

export const promote = mutation({
  args: { id: v.id("coordinatorClasses") },
  handler: async (ctx, { id }) => {
    await requireCoordinator(ctx);
    const group = await ctx.db.get(id);
    if (!group || group.archived)
      throw new ConvexError("This class is already archived");
    const grade = Number(/^\d+/.exec(group.name)?.[0]);
    if (!grade)
      throw new ConvexError("Use a class name that starts with its grade");
    await materializeDirectoryMembers(ctx, group);
    if (grade >= 13) {
      await ctx.db.patch(id, { archived: true, graduated: true });
      return;
    }
    const year = Number(group.year.split("/")[0]) + 1;
    const name = group.name.replace(/^\d+/, String(grade + 1));
    const next = await ctx.db.insert("coordinatorClasses", {
      name,
      year: `${year}/${String(year + 1).slice(-2)}`,
      teacherIds: group.teacherIds,
      archived: false,
    });
    const members = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_class", (q) => q.eq("classId", id))
      .collect();
    for (const student of members)
      await ctx.db.patch(student._id, { classId: next });
    await ctx.db.patch(id, { archived: true });
  },
});

export const saveCompany = mutation({
  args: {
    id: v.optional(v.id("coordinatorCompanies")),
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
  },
  handler: async (ctx, { id, ...company }) => {
    await requireCoordinator(ctx);
    if (!company.name.trim()) throw new ConvexError("Company name is required");
    if (!id) return await ctx.db.insert("coordinatorCompanies", company);
    const existing = await ctx.db.get(id);
    if (!existing) throw new ConvexError("Company not found");
    const placed = await ctx.db
      .query("coordinatorStudents")
      .withIndex("by_company", (q) => q.eq("companyId", id))
      .collect();
    if (
      placed.some(
        (s) => s.mentorId && !company.mentors.some((m) => m.id === s.mentorId),
      )
    ) {
      throw new ConvexError("Reassign students before removing their mentor");
    }
    await ctx.db.patch(id, company);
    return id;
  },
});

export const assign = mutation({
  args: {
    students: v.array(v.string()),
    companyId: v.optional(v.id("coordinatorCompanies")),
    mentorId: v.optional(v.string()),
  },
  handler: async (ctx, { students, companyId, mentorId }) => {
    await requireCoordinator(ctx);
    const company = companyId ? await ctx.db.get(companyId) : null;
    if (
      (companyId && !company?.mentors.some((m) => m.id === mentorId)) ||
      (!companyId && mentorId)
    ) {
      throw new ConvexError("Choose a mentor at the selected company");
    }
    const mentor = company?.mentors.find((m) => m.id === mentorId);
    for (const student of new Set(students)) {
      const id = await studentRow(ctx, student);
      const before = await ctx.db.get(id);
      await ctx.db.patch(id, { companyId, mentorId });
      if (
        !company ||
        !before ||
        (before.companyId === companyId && before.mentorId === mentorId)
      )
        continue;
      await notifyUsers(ctx, await usersByEmail(ctx, [before.email]), {
        category: "placement",
        title: "New assignment",
        body: `You were assigned to ${company.name} for practice.`,
        href: "/dashboard/student",
      });
      await notifyUsers(ctx, await usersByEmail(ctx, [mentor?.email]), {
        category: "placement",
        title: "New student",
        body: `${before.name} was assigned to you for practice.`,
        href: "/dashboard/business-mentor/students",
      });
    }
  },
});
