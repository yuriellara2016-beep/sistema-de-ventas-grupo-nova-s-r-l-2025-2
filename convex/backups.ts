import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const createBackup = mutation({
  args: {
    userId: v.id("users"),
    businessDate: v.string(),
  },
  returns: v.id("backups"),
  handler: async (ctx, args) => {
    const sales = await ctx.db.query("sales").collect();
    const products = await ctx.db.query("products").collect();
    const users = await ctx.db.query("users").collect();

    const backupData = {
      sales,
      products,
      users: users.map((u) => ({
        _id: u._id,
        email: u.email,
        name: u.name,
        role: u.role,
        isActive: u.isActive,
      })),
      timestamp: Date.now(),
    };

    return await ctx.db.insert("backups", {
      userId: args.userId,
      data: JSON.stringify(backupData),
      businessDate: args.businessDate,
    });
  },
});

export const getBackups = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("backups"),
      _creationTime: v.number(),
      userId: v.id("users"),
      businessDate: v.string(),
      data: v.string(),
    })
  ),
  handler: async (ctx) => {
    const backups = await ctx.db.query("backups").collect();
    return backups.map((b) => ({
      _id: b._id,
      _creationTime: b._creationTime,
      userId: b.userId,
      businessDate: b.businessDate,
      data: b.data,
    }));
  },
});

export const getBackupData = query({
  args: {
    backupId: v.id("backups"),
  },
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const backup = await ctx.db.get(args.backupId);
    return backup?.data || null;
  },
});