import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const setBusinessDate = mutation({
  args: {
    date: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("appSettings")
      .withIndex("by_key", (q) => q.eq("key", "businessDate"))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, { value: args.date });
    } else {
      await ctx.db.insert("appSettings", {
        key: "businessDate",
        value: args.date,
      });
    }

    return null;
  },
});

export const getBusinessDate = query({
  args: {},
  returns: v.union(v.string(), v.null()),
  handler: async (ctx) => {
    const setting = await ctx.db
      .query("appSettings")
      .withIndex("by_key", (q) => q.eq("key", "businessDate"))
      .unique();

    return setting?.value || null;
  },
});

export const setDayStarted = mutation({
  args: {
    started: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("appSettings")
      .withIndex("by_key", (q) => q.eq("key", "dayStarted"))
      .unique();

    if (existing) {
      await ctx.db.patch(existing._id, { value: String(args.started) });
    } else {
      await ctx.db.insert("appSettings", {
        key: "dayStarted",
        value: String(args.started),
      });
    }

    return null;
  },
});

export const isDayStarted = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const setting = await ctx.db
      .query("appSettings")
      .withIndex("by_key", (q) => q.eq("key", "dayStarted"))
      .unique();

    return setting?.value === "true";
  },
});