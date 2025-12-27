import { mutation, query } from "./_generated/server";
import { v } from "convex/values";
import { Id } from "./_generated/dataModel";

export const createSale = mutation({
  args: {
    sellerId: v.id("users"),
    productId: v.id("products"),
    quantity: v.number(),
    businessDate: v.string(),
  },
  returns: v.id("sales"),
  handler: async (ctx, args) => {
    const product = await ctx.db.get(args.productId);
    if (!product) {
      throw new Error("Producto no encontrado");
    }

    if (product.stock < args.quantity) {
      throw new Error("Stock insuficiente");
    }

    const totalAmount = product.price * args.quantity;

    await ctx.db.patch(args.productId, {
      stock: product.stock - args.quantity,
    });

    return await ctx.db.insert("sales", {
      sellerId: args.sellerId,
      productId: args.productId,
      quantity: args.quantity,
      totalAmount,
      businessDate: args.businessDate,
      isClosed: false,
    });
  },
});

export const getSalesBySeller = query({
  args: {
    sellerId: v.id("users"),
    businessDate: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      _id: v.id("sales"),
      _creationTime: v.number(),
      sellerId: v.id("users"),
      productId: v.id("products"),
      quantity: v.number(),
      totalAmount: v.number(),
      businessDate: v.string(),
      isClosed: v.boolean(),
      productName: v.string(),
      productPrice: v.number(),
    })
  ),
  handler: async (ctx, args) => {
    let salesQuery = ctx.db
      .query("sales")
      .withIndex("by_seller", (q) => q.eq("sellerId", args.sellerId));

    const allSales = await salesQuery.collect();
    
    const filteredSales = args.businessDate
      ? allSales.filter((s) => s.businessDate === args.businessDate)
      : allSales;

    const salesWithProducts = await Promise.all(
      filteredSales.map(async (sale) => {
        const product = await ctx.db.get(sale.productId);
        return {
          _id: sale._id,
          _creationTime: sale._creationTime,
          sellerId: sale.sellerId,
          productId: sale.productId,
          quantity: sale.quantity,
          totalAmount: sale.totalAmount,
          businessDate: sale.businessDate,
          isClosed: sale.isClosed,
          productName: product?.name || "Desconocido",
          productPrice: product?.price || 0,
        };
      })
    );

    return salesWithProducts;
  },
});

export const getAllSales = query({
  args: {
    businessDate: v.optional(v.string()),
  },
  returns: v.array(
    v.object({
      _id: v.id("sales"),
      _creationTime: v.number(),
      sellerId: v.id("users"),
      productId: v.id("products"),
      quantity: v.number(),
      totalAmount: v.number(),
      businessDate: v.string(),
      isClosed: v.boolean(),
      productName: v.string(),
      productPrice: v.number(),
      sellerName: v.string(),
    })
  ),
  handler: async (ctx, args) => {
    const allSales = await ctx.db.query("sales").collect();
    
    const filteredSales = args.businessDate
      ? allSales.filter((s) => s.businessDate === args.businessDate)
      : allSales;

    const salesWithDetails = await Promise.all(
      filteredSales.map(async (sale) => {
        const product = await ctx.db.get(sale.productId);
        const seller = await ctx.db.get(sale.sellerId);
        return {
          _id: sale._id,
          _creationTime: sale._creationTime,
          sellerId: sale.sellerId,
          productId: sale.productId,
          quantity: sale.quantity,
          totalAmount: sale.totalAmount,
          businessDate: sale.businessDate,
          isClosed: sale.isClosed,
          productName: product?.name || "Desconocido",
          productPrice: product?.price || 0,
          sellerName: seller?.name || "Desconocido",
        };
      })
    );

    return salesWithDetails;
  },
});

export const closeDay = mutation({
  args: {
    businessDate: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const sales = await ctx.db.query("sales").collect();
    const dateSales = sales.filter((s) => s.businessDate === args.businessDate);

    for (const sale of dateSales) {
      await ctx.db.patch(sale._id, { isClosed: true });
    }

    return null;
  },
});