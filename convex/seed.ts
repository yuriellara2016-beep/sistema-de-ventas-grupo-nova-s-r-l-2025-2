import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const seedData = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const existingUsers = await ctx.db.query("users").collect();
    if (existingUsers.length > 0) {
      console.log("Database already has data, skipping seed");
      return null;
    }

    await ctx.db.insert("users", {
      email: "admin@pos.com",
      password: "admin123",
      name: "Administrador",
      role: "admin",
      isActive: true,
    });

    await ctx.db.insert("users", {
      email: "vendedor1@pos.com",
      password: "vend123",
      name: "Juan Pérez",
      role: "seller",
      isActive: true,
    });

    await ctx.db.insert("users", {
      email: "vendedor2@pos.com",
      password: "vend123",
      name: "María García",
      role: "seller",
      isActive: true,
    });

    await ctx.db.insert("products", {
      name: "Coca Cola 500ml",
      price: 2.5,
      stock: 100,
      category: "Bebidas",
      isActive: true,
    });

    await ctx.db.insert("products", {
      name: "Pan Blanco",
      price: 1.0,
      stock: 50,
      category: "Panadería",
      isActive: true,
    });

    await ctx.db.insert("products", {
      name: "Leche 1L",
      price: 3.0,
      stock: 30,
      category: "Lácteos",
      isActive: true,
    });

    await ctx.db.insert("products", {
      name: "Arroz 1kg",
      price: 2.0,
      stock: 40,
      category: "Granos",
      isActive: true,
    });

    await ctx.db.insert("products", {
      name: "Aceite 1L",
      price: 4.5,
      stock: 25,
      category: "Aceites",
      isActive: true,
    });

    console.log("Database seeded successfully");
    return null;
  },
});