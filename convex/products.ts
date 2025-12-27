import { mutation, query } from "./_generated/server";
import { v } from "convex/values";

export const createProduct = mutation({
  args: {
    name: v.string(),
    price: v.number(),
    stock: v.number(),
    category: v.string(),
  },
  returns: v.id("products"),
  handler: async (ctx, args) => {
    return await ctx.db.insert("products", {
      ...args,
      isActive: true,
    });
  },
});

export const updateProduct = mutation({
  args: {
    id: v.id("products"),
    name: v.optional(v.string()),
    price: v.optional(v.number()),
    stock: v.optional(v.number()),
    category: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(id, updates);
    return null;
  },
});

export const getAllProducts = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("products"),
      name: v.string(),
      price: v.number(),
      stock: v.number(),
      category: v.string(),
      isActive: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const products = await ctx.db.query("products").collect();
    return products.map((p) => ({
      _id: p._id,
      name: p.name,
      price: p.price,
      stock: p.stock,
      category: p.category,
      isActive: p.isActive,
    }));
  },
});

export const getActiveProducts = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("products"),
      name: v.string(),
      price: v.number(),
      stock: v.number(),
      category: v.string(),
      isActive: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const products = await ctx.db.query("products").collect();
    const activeProducts = products.filter((p) => p.isActive && p.stock > 0);
    return activeProducts.map((p) => ({
      _id: p._id,
      name: p.name,
      price: p.price,
      stock: p.stock,
      category: p.category,
      isActive: p.isActive,
    }));
  },
});

// ---------------- Classified catalog API ----------------
export const listClassified = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("classifiedProducts"),
      _creationTime: v.number(),
      code: v.string(),
      description: v.string(),
      unit: v.string(),
    })
  ),
  handler: async (ctx) => {
    const docs = await ctx.db.query("classifiedProducts").collect();
    return docs.map((d) => ({
      _id: d._id,
      _creationTime: d._creationTime,
      code: d.code,
      description: d.description,
      unit: d.unit,
    }));
  },
});

export const upsertClassified = mutation({
  args: {
    items: v.array(v.object({
      code: v.string(),
      description: v.string(),
      unit: v.string(),
    }))
  },
  returns: v.object({ pushed: v.number() }),
  handler: async (ctx, args) => {
    let pushed = 0;
    for (const item of args.items) {
      const existing = await ctx.db
        .query("classifiedProducts")
        .withIndex("by_code", (q) => q.eq("code", item.code))
        .unique();
      if (existing) {
        await ctx.db.patch(existing._id, { description: item.description, unit: item.unit });
      } else {
        await ctx.db.insert("classifiedProducts", { ...item });
      }
      pushed++;
    }
    return { pushed };
  },
});