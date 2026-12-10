import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"

// يرجع التصميم المحفوظ لصفحة المراجعة
export default async (req: Request, context: Context) => {
  const id = context.params.id || ""
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 })
  const entry = await getStore("designs").get(id, { type: "json" })
  if (entry === null) return new Response("Not found", { status: 404 })
  return Response.json(entry, { headers: { "cache-control": "no-store" } })
}

export const config: Config = { path: "/api/review/:id", method: "GET" }
