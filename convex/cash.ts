import { mutation } from "./_generated/server";
import { v } from "convex/values";

// Close a session
export const closeSession = mutation({
  args: { sessionId: v.id("cashSessions"), endingBalance: v.number() },
  returns: v.id("cashSessions"),
  handler: async (ctx, { sessionId, endingBalance }) => {
    await ctx.db.patch(sessionId, {
      closedAt: Date.now(),
      endingBalance,
    });
    return sessionId;
  },
});

// Reopen a closed session
export const reopenSession = mutation({
  args: { sessionId: v.id("cashSessions") },
  returns: v.id("cashSessions"),
  handler: async (ctx, { sessionId }) => {
    await ctx.db.patch(sessionId, {
      closedAt: null,
      endingBalance: null,
    });
    return sessionId;
  },
});