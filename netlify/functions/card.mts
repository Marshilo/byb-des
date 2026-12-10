import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"

// صورة الطلب لصاحب المتجر (الرابط سري وما يوصل للزبون)
export default async (req: Request, context: Context) => {
  const id = context.params.id || ""
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response("Not found", { status: 404 })
  const data = await getStore("cards").get(id, { type: "arrayBuffer" })
  if (data === null) return new Response("Not found", { status: 404 })
  return new Response(data, {
    headers: { "content-type": "image/png", "cache-control": "private, max-age=86400", "x-robots-tag": "noindex" },
  })
}

export const config: Config = { path: "/api/card/:id", method: "GET" }
