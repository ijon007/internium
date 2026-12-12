import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { notifyUsers } from "./notifications";
import { role } from "./schema";

export async function getAccount(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  const user = identity
    ? await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
        .unique()
    : null;
  return { identity, user };
}

/** ponytail: two-dev allowlist so we can open any role UI without swapping accounts. Drop when impersonation exists. */
const DEV_ROLE_SWITCH_EMAILS = new Set([
  "zuriqienea@gmail.com",
  "kushta.joni@gmail.com",
]);

export function canSwitchDashboardRoles(email: string | undefined) {
  return Boolean(
    email && DEV_ROLE_SWITCH_EMAILS.has(email.trim().toLowerCase()),
  );
}

export function isActiveAdmin(
  user: Doc<"users"> | null,
): user is Doc<"users"> {
  return Boolean(
    user &&
      user.status !== "inactive" &&
      (user.role === "admin" || canSwitchDashboardRoles(user.email)),
  );
}

export async function requireAdmin(ctx: QueryCtx | MutationCtx) {
  const { user } = await getAccount(ctx);
  if (!isActiveAdmin(user)) throw new Error("Administrator access required");
  return user;
}

export const store = mutation({
  args: {},
  handler: async (ctx) => {
    const { identity, user } = await getAccount(ctx);
    if (!identity) throw new Error("Not authenticated");

    const email = identity.email?.trim().toLowerCase() ?? "";
    let assignedRole = user?.role;
    let name = user?.name ?? identity.name;
    let className = user?.className;
    let company = user?.company;
    if (!assignedRole && email && identity.emailVerified === true) {
      const bootstrapEmail =
        process.env.INTERNIUM_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
      if (email === bootstrapEmail) {
        const admin = await ctx.db
          .query("users")
          .withIndex("by_role", (q) => q.eq("role", "admin"))
          .first();
        if (!admin) assignedRole = "admin";
      }
      if (!assignedRole) {
        const invitation = await ctx.db
          .query("invitations")
          .withIndex("by_email", (q) => q.eq("email", email))
          .unique();
        if (invitation) {
          assignedRole = invitation.role;
          name = invitation.name ?? name;
          className = invitation.className;
          company = invitation.company;
          await ctx.db.delete(invitation._id);
        }
      }
    }

    const profile = {
      email: user?.role ? user.email : email,
      name,
      className,
      company,
      imageUrl: identity.pictureUrl,
      role: assignedRole,
    };
    if (user) {
      await ctx.db.patch(user._id, profile);
      return user._id;
    }
    return await ctx.db.insert("users", {
      ...profile,
      clerkId: identity.subject,
      createdAt: Date.now(),
    });
  },
});

export const current = query({
  args: {},
  handler: async (ctx) => (await getAccount(ctx)).user,
});

export const requestAccess = mutation({
  args: {},
  handler: async (ctx) => {
    const { identity, user } = await getAccount(ctx);
    if (!user || identity?.emailVerified !== true || !identity.email) {
      throw new Error("A verified email is required");
    }
    if (!user.role && user.requestedAt === undefined) {
      await ctx.db.patch(user._id, { requestedAt: Date.now() });
    }
  },
});

export const accessQueue = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAccount(ctx);
    if (!isActiveAdmin(user)) return null;
    const users = await ctx.db
      .query("users")
      .withIndex("by_role", (q) => q.eq("role", undefined))
      .collect();
    return {
      requests: users.filter((user) => user.requestedAt !== undefined),
      invitations: await ctx.db.query("invitations").collect(),
    };
  },
});

export const invite = mutation({
  args: { entries: v.array(v.object({ email: v.string(), role })) },
  handler: async (ctx, { entries }) => {
    const admin = await requireAdmin(ctx);
    if (entries.length < 1 || entries.length > 100)
      throw new Error("Enter 1 to 100 invitations");
    const seen = new Set<string>();
    for (const entry of entries) {
      const email = entry.email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
        throw new Error("Enter valid email addresses");
      }
      if (seen.has(email))
        throw new Error("Each email can appear only once per batch");
      seen.add(email);
      const invitation = await ctx.db
        .query("invitations")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (invitation?.role === entry.role) continue;
      if (invitation) await ctx.db.patch(invitation._id, { role: entry.role });
      else await ctx.db.insert("invitations", { email, role: entry.role });
      await recordActivity(ctx, admin, "invited-user", email);
    }
  },
});

export const approve = mutation({
  args: { userId: v.id("users"), role },
  handler: async (ctx, { userId, role }) => {
    const admin = await requireAdmin(ctx);
    const user = await ctx.db.get(userId);
    if (!user || user.role || user.requestedAt === undefined) {
      throw new Error("This account has no pending request");
    }
    await ctx.db.patch(userId, { role, requestedAt: undefined });
    await notifyUsers(ctx, [userId], {
      category: "account",
      title: "Access approved",
      body: `You now have ${role.replace("-", " ")} access to Internium.`,
      href: "/dashboard",
    });
    await recordActivity(
      ctx,
      admin,
      "approved-request",
      user.name || user.email,
    );
  },
});

const profileFields = {
  name: v.string(),
  email: v.string(),
  role,
  className: v.optional(v.string()),
  company: v.optional(v.string()),
  birthDate: v.optional(v.string()),
};
const status = v.union(v.literal("active"), v.literal("inactive"));

export const classOptions = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAccount(ctx);
    if (!isActiveAdmin(user)) return [];
    const classes = await ctx.db.query("coordinatorClasses").collect();
    return classes.filter((item) => !item.archived).map((item) => item.name);
  },
});

export const directory = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAccount(ctx);
    if (!isActiveAdmin(user)) return null;
    const [accounts, roster, classes] = await Promise.all([
      ctx.db.query("users").order("desc").collect(),
      ctx.db.query("coordinatorStudents").collect(),
      ctx.db.query("coordinatorClasses").collect(),
    ]);
    const classNames = new Map(classes.map((item) => [item._id, item.name]));
    const studentClasses = new Map(
      roster.flatMap((item) =>
        item.classId
          ? [[item.email, classNames.get(item.classId)] as const]
          : [],
      ),
    );
    return accounts.flatMap((account) =>
      account.role
        ? [
            {
              id: account._id,
              name: account.name || account.email,
              email: account.email,
              role: account.role,
              status: account.status ?? ("active" as const),
              createdAt: account.createdAt,
              className:
                account.role === "student"
                  ? (studentClasses.get(account.email) ?? account.className)
                  : undefined,
              company: account.company,
              birthDate: account.birthDate,
            },
          ]
        : [],
    );
  },
});

export const managedAccount = query({
  args: { id: v.id("users") },
  handler: async (ctx, { id }) => {
    await requireAdmin(ctx);
    return await ctx.db.get(id);
  },
});

export const provision = mutation({
  args: { ...profileFields, clerkId: v.optional(v.string()) },
  handler: async (ctx, { clerkId, ...profile }) => {
    const admin = await requireAdmin(ctx);
    const email = normalizeEmail(profile.email);
    if (clerkId) {
      const existing = await ctx.db
        .query("users")
        .withIndex("by_clerk_id", (q) => q.eq("clerkId", clerkId))
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, { ...profile, email });
      } else {
        await ctx.db.insert("users", {
          ...profile,
          email,
          clerkId,
          createdAt: Date.now(),
        });
      }
      const invitation = await ctx.db
        .query("invitations")
        .withIndex("by_email", (q) => q.eq("email", email))
        .unique();
      if (invitation) await ctx.db.delete(invitation._id);
      if (!existing?.role)
        await recordActivity(ctx, admin, "created-user", profile.name || email);
      return;
    }
    const invitation = await ctx.db
      .query("invitations")
      .withIndex("by_email", (q) => q.eq("email", email))
      .unique();
    if (invitation) await ctx.db.patch(invitation._id, { ...profile, email });
    else await ctx.db.insert("invitations", { ...profile, email });
    if (!invitation || invitation.role !== profile.role)
      await recordActivity(ctx, admin, "invited-user", email);
  },
});

export const updateAccount = mutation({
  args: {
    id: v.id("users"),
    profile: v.optional(v.object(profileFields)),
    role: v.optional(role),
    status: v.optional(status),
  },
  handler: async (ctx, { id, profile, role: nextRole, status: nextStatus }) => {
    const admin = await requireAdmin(ctx);

    const user = await ctx.db.get(id);
    if (!user?.role) throw new Error("Account not found");
    const targetRole = profile?.role ?? nextRole ?? user.role;
    if (
      id === admin._id &&
      (targetRole !== "admin" || nextStatus === "inactive")
    ) {
      throw new Error(
        "You cannot deactivate or remove administrator access from your own account",
      );
    }
    const updatedProfile = profile && {
      ...profile,
      email: normalizeEmail(profile.email),
      birthDate:
        profile.birthDate === undefined
          ? user.birthDate
          : validateBirthDate(profile.birthDate),
      className: targetRole === "student" ? profile.className : undefined,
      company: targetRole === "business-mentor" ? profile.company : undefined,
      role: targetRole,
    };
    if (updatedProfile) {
      if (targetRole === "student") {
        const roster = await ctx.db
          .query("coordinatorStudents")
          .withIndex("by_email", (q) => q.eq("email", user.email))
          .unique();
        const currentClass = roster?.classId
          ? await ctx.db.get(roster.classId)
          : null;
        if (
          updatedProfile.className !== (currentClass?.name ?? user.className)
        ) {
          const classes = await ctx.db.query("coordinatorClasses").collect();
          const group = classes.find(
            (item) => !item.archived && item.name === updatedProfile.className,
          );
          if (updatedProfile.className && !group)
            throw new Error("Choose an active class");
          if (roster) {
            await ctx.db.patch(roster._id, {
              classId: group?._id,
              mentorTeacherId: undefined,
            });
          }
        }
      }
      await ctx.db.patch(id, updatedProfile);
    } else {
      await ctx.db.patch(id, {
        role: targetRole,
        status: nextStatus ?? user.status,
        className: targetRole === "student" ? user.className : undefined,
        company: targetRole === "business-mentor" ? user.company : undefined,
      });
    }
    const target = profile?.name || user.name || user.email;
    if (targetRole !== user.role) {
      await recordActivity(
        ctx,
        admin,
        "changed-role",
        `${target} → ${targetRole}`,
      );
    }
    if (updatedProfile) {
      const fields = [
        ["name", updatedProfile.name, user.name],
        ["email", updatedProfile.email, user.email],
        ["date of birth", updatedProfile.birthDate, user.birthDate],
        ["class", updatedProfile.className, user.className],
        ["company", updatedProfile.company, user.company],
      ]
        .filter(([, next, previous]) => next !== previous)
        .map(([field]) => field);

      if (fields.length > 0) {
        const detail =
          fields.length === 1 &&
          fields[0] === "class" &&
          user.className &&
          updatedProfile.className
            ? `Class ${user.className} → ${updatedProfile.className}`
            : `Updated ${fields.join(", ")}`;
        await recordActivity(
          ctx,
          admin,
          "updated-user",
          `${target} · ${detail}`,
        );
      }
    }
    if (nextStatus && nextStatus !== (user.status ?? "active")) {
      await recordActivity(
        ctx,
        admin,
        nextStatus === "inactive" ? "deactivated-user" : "reactivated-user",
        target,
      );
    }
  },
});

function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    throw new Error("Enter a valid email address");
  }
  return email;
}

export const recentActivity = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAccount(ctx);
    if (!isActiveAdmin(user)) return [];
    const rows = await ctx.db.query("adminActivity").order("desc").take(8);
    return rows.map(activityRow);
  },
});

export const activityLog = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const { user } = await getAccount(ctx);
    if (!isActiveAdmin(user)) {
      return { page: [], isDone: true, continueCursor: "" };
    }
    const result = await ctx.db
      .query("adminActivity")
      .order("desc")
      .paginate(paginationOpts);
    return { ...result, page: result.page.map(activityRow) };
  },
});

function activityRow(row: Doc<"adminActivity">) {
  return {
    id: row._id,
    at: new Date(row._creationTime).toISOString(),
    actor: row.actor,
    actorId: row.actorId,
    action: row.action,
    target: row.target,
  };
}

export async function recordActivity(
  ctx: MutationCtx,
  admin: Doc<"users">,
  action: Doc<"adminActivity">["action"],
  target: string,
) {
  await ctx.db.insert("adminActivity", {
    actor: admin.name || admin.email,
    actorId: admin._id,
    action,
    target,
  });
}

export const recordPasswordReset = mutation({
  args: { id: v.id("users"), eventKey: v.string() },
  handler: async (ctx, { id, eventKey }) => {
    const admin = await requireAdmin(ctx);
    if (
      !process.env.INTERNIUM_ACTIVITY_EVENT_KEY ||
      eventKey !== process.env.INTERNIUM_ACTIVITY_EVENT_KEY
    ) {
      throw new Error("Server authorization required");
    }
    const user = await ctx.db.get(id);
    if (!user?.role) throw new Error("Account not found");
    await recordActivity(ctx, admin, "reset-password", user.name || user.email);
  },
});

export const updateOwnProfile = mutation({
  args: { name: v.string(), phone: v.string() },
  handler: async (ctx, { name, phone }) => {
    const { user } = await getAccount(ctx);
    if (!user?.role || user.status === "inactive") {
      throw new Error("Account access required");
    }
    const displayName = name.trim();
    const contactPhone = phone.trim();
    if (!displayName || displayName.length > 120 || contactPhone.length > 40) {
      throw new Error("Check your name and contact phone");
    }
    await ctx.db.patch(user._id, {
      name: displayName,
      phone: contactPhone || undefined,
    });
  },
});

function validateBirthDate(value: string) {
  if (!value) return undefined;
  const parsed = new Date(`${value}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== value ||
    value < "1900-01-01" ||
    value > new Date().toISOString().slice(0, 10)
  ) {
    throw new ConvexError(
      "Enter a valid date of birth that is not in the future.",
    );
  }
  return value;
}

export const storeSignupBirthDate = mutation({
  args: { birthDate: v.string() },
  handler: async (ctx, { birthDate }) => {
    const { user } = await getAccount(ctx);
    if (!user || user.status === "inactive")
      throw new ConvexError("Account access required");
    if (user.birthDate) return;
    const date = validateBirthDate(birthDate);
    if (date) await ctx.db.patch(user._id, { birthDate: date });
  },
});
