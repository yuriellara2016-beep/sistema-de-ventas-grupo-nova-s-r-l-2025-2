import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

// Create a new classified product
export const createClassifiedProduct = mutation({
  args: {
    code: v.string(),
    description: v.string(),
    unit: v.string(),
  },
  returns: v.id("classifiedProducts"),
  handler: async (ctx, args) => {
    // Verify code is unique
    const existing = await ctx.db
      .query("classifiedProducts")
      .withIndex("by_code", (q) => q.eq("code", args.code.toUpperCase()))
      .unique();
    
    if (existing) {
      throw new Error(`Producto con código ${args.code} ya existe`);
    }

    return await ctx.db.insert("classifiedProducts", {
      code: args.code.toUpperCase(),
      description: args.description,
      unit: args.unit,
    });
  },
});

// Update a classified product
export const updateClassifiedProduct = mutation({
  args: {
    id: v.id("classifiedProducts"),
    code: v.optional(v.string()),
    description: v.optional(v.string()),
    unit: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { id, code, ...updates } = args;
    
    // If updating code, verify new code is unique
    if (code) {
      const existing = await ctx.db
        .query("classifiedProducts")
        .withIndex("by_code", (q) => q.eq("code", code.toUpperCase()))
        .unique();
      
      if (existing && existing._id !== id) {
        throw new Error(`Producto con código ${code} ya existe`);
      }
      
      updates.code = code.toUpperCase();
    }
    
    await ctx.db.patch(id, updates);
    return null;
  },
});

// Delete a classified product
export const deleteClassifiedProduct = mutation({
  args: {
    id: v.id("classifiedProducts"),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.delete(args.id);
    return null;
  },
});

// Get all classified products
export const getAllClassifiedProducts = query({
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
    const products = await ctx.db.query("classifiedProducts").collect();
    return products.map((p) => ({
      _id: p._id,
      _creationTime: p._creationTime,
      code: p.code,
      description: p.description,
      unit: p.unit,
    }));
  },
});

// Search classified products by code or description
export const searchClassifiedProducts = query({
  args: {
    query: v.string(),
  },
  returns: v.array(
    v.object({
      _id: v.id("classifiedProducts"),
      _creationTime: v.number(),
      code: v.string(),
      description: v.string(),
      unit: v.string(),
    })
  ),
  handler: async (ctx, args) => {
    if (!args.query.trim()) {
      return [];
    }

    const q = args.query.toUpperCase();
    const allProducts = await ctx.db.query("classifiedProducts").collect();
    
    const filtered = allProducts.filter((p) =>
      p.code.includes(q) || p.description.toUpperCase().includes(q)
    );
    
    return filtered.map((p) => ({
      _id: p._id,
      _creationTime: p._creationTime,
      code: p.code,
      description: p.description,
      unit: p.unit,
    }));
  },
});

// Find product by exact code match
export const findProductByCode = query({
  args: {
    code: v.string(),
  },
  returns: v.union(
    v.object({
      _id: v.id("classifiedProducts"),
      _creationTime: v.number(),
      code: v.string(),
      description: v.string(),
      unit: v.string(),
    }),
    v.null()
  ),
  handler: async (ctx, args) => {
    const product = await ctx.db
      .query("classifiedProducts")
      .withIndex("by_code", (q) => q.eq("code", args.code.toUpperCase()))
      .unique();
    
    if (!product) {
      return null;
    }

    return {
      _id: product._id,
      _creationTime: product._creationTime,
      code: product.code,
      description: product.description,
      unit: product.unit,
    };
  },
});

// Get unique units used in classified products
export const getAvailableUnits = query({
  args: {},
  returns: v.array(v.string()),
  handler: async (ctx) => {
    const products = await ctx.db.query("classifiedProducts").collect();
    const uniqueUnits = new Set(products.map((p) => p.unit));
    return Array.from(uniqueUnits).sort();
  },
});