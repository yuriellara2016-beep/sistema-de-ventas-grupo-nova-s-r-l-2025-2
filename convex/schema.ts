import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  users: defineTable({
    email: v.string(),
    password: v.string(),
    name: v.string(),
    role: v.union(v.literal("admin"), v.literal("seller")),
    isActive: v.boolean(),
  }).index("by_email", ["email"]),

  products: defineTable({
    name: v.string(),
    price: v.number(),
    stock: v.number(),
    category: v.string(),
    isActive: v.boolean(),
  }),

  sales: defineTable({
    sellerId: v.id("users"),
    productId: v.id("products"),
    quantity: v.number(),
    totalAmount: v.number(),
    businessDate: v.string(), // fecha de operación (YYYY-MM-DD)
    isClosed: v.boolean(), // si el día está cerrado
  })
    .index("by_seller", ["sellerId"])
    .index("by_business_date", ["businessDate"])
    .index("by_seller_and_date", ["sellerId", "businessDate"]),

  appSettings: defineTable({
    key: v.string(),
    value: v.string(),
  }).index("by_key", ["key"]),

  backups: defineTable({
    userId: v.id("users"),
    data: v.string(), // JSON stringificado de los datos
    businessDate: v.string(),
  }),

  // Added: classified products catalog used by convex/products.ts and convex/classifiedProducts.ts
  classifiedProducts: defineTable({
    code: v.string(),
    description: v.string(),
    unit: v.string(),
  }).index("by_code", ["code"]),
});