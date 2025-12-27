import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { api } from "./_generated/api";

const http = httpRouter();

// GET /classified/sync -> returns the list of classified products
http.route({
  path: "/classified/sync",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const list: Array<{ _id: string; _creationTime: number; code: string; description: string; unit: string }> = await ctx.runQuery(api.products.listClassified, {});
    return new Response(JSON.stringify(list), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

// POST /classified/sync -> upserts items by code
http.route({
  path: "/classified/sync",
  method: "POST",
  handler: httpAction(async (ctx, req) => {
    const body = await req.json();
    const items = Array.isArray(body?.items) ? body.items : [];
    const result: { pushed: number } = await ctx.runMutation(api.products.upsertClassified, { items });
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }),
});

export default http;