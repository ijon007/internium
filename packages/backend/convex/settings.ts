import { v } from "convex/values";
import {
  type MutationCtx,
  mutation,
  type QueryCtx,
  query,
} from "./_generated/server";
import { messagePolicy } from "./schema";
import { getAccount } from "./users";

export const DEFAULT_PREFS = {
  inAppDocuments: true,
  inAppAbsences: true,
  inAppChat: true,
  emailDocuments: true,
  emailAbsences: true,
  emailChat: false,
  chatSound: true,
  enterToSend: true,
  readReceipts: true,
  messagePolicy: "placement" as const,
};

export const DEFAULT_SCHOOL = {
  name: "Colegiul Tehnic Internium",
  timezone: "Europe/Bucharest",
  year: "2026/2027",
  weeklyReports: true,
  lockAbsences: true,
};

const prefsPatch = v.object({
  inAppDocuments: v.optional(v.boolean()),
  inAppAbsences: v.optional(v.boolean()),
  inAppChat: v.optional(v.boolean()),
  emailDocuments: v.optional(v.boolean()),
  emailAbsences: v.optional(v.boolean()),
  emailChat: v.optional(v.boolean()),
  chatSound: v.optional(v.boolean()),
  enterToSend: v.optional(v.boolean()),
  readReceipts: v.optional(v.boolean()),
  messagePolicy: v.optional(messagePolicy),
});

async function requireActiveUser(ctx: QueryCtx | MutationCtx) {
  const { user } = await getAccount(ctx);
  if (!user?.role || user.status === "inactive") {
    throw new Error("Account access required");
  }
  return user;
}

function canManageSchool(
  user: Awaited<ReturnType<typeof getAccount>>["user"],
) {
  return Boolean(
    user &&
      user.status !== "inactive" &&
      (user.role === "admin" || user.role === "coordinator"),
  );
}

export const updateOwnPrefs = mutation({
  args: { prefs: prefsPatch },
  handler: async (ctx, { prefs: patch }) => {
    const user = await requireActiveUser(ctx);
    const prefs = { ...DEFAULT_PREFS, ...user.prefs };
    for (const key of Object.keys(patch) as (keyof typeof patch)[]) {
      const value = patch[key];
      if (value !== undefined) {
        Object.assign(prefs, { [key]: value });
      }
    }
    await ctx.db.patch(user._id, { prefs });
  },
});

export const school = query({
  args: {},
  handler: async (ctx) => {
    const { user } = await getAccount(ctx);
    if (!canManageSchool(user)) return null;
    const row = await ctx.db.query("schoolSettings").first();
    return row
      ? {
          name: row.name,
          timezone: row.timezone,
          year: row.year,
          weeklyReports: row.weeklyReports,
          lockAbsences: row.lockAbsences,
        }
      : DEFAULT_SCHOOL;
  },
});

export const updateSchool = mutation({
  args: {
    name: v.string(),
    timezone: v.string(),
    year: v.string(),
    weeklyReports: v.boolean(),
    lockAbsences: v.boolean(),
  },
  handler: async (ctx, args) => {
    const { user } = await getAccount(ctx);
    if (!canManageSchool(user)) {
      throw new Error("School settings access required");
    }
    const name = args.name.trim();
    const year = args.year.trim();
    const timezone = args.timezone.trim();
    if (!name || name.length > 160 || !year || year.length > 32 || !timezone) {
      throw new Error("Check the school name, year, and time zone");
    }
    const row = await ctx.db.query("schoolSettings").first();
    const next = {
      name,
      year,
      timezone,
      weeklyReports: args.weeklyReports,
      lockAbsences: args.lockAbsences,
    };
    if (row) await ctx.db.patch(row._id, next);
    else await ctx.db.insert("schoolSettings", next);
  },
});
