import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"

// ملفات الطلب لصاحب المتجر: JPG و PDF و SVG (الرابط سري وما يوصل للزبون)
const TYPES: Record<string, string> = { jpg: "image/jpeg", pdf: "application/pdf", svg: "image/svg+xml" }

export default async (req: Request, context: Context) => {
  const file = context.params.file || ""
  const m = file.match(/^([0-9a-f-]{36})\.(jpg|pdf|svg)$/)
  if (!m) return new Response("Not found", { status: 404 })
  const [, id, ext] = m
  const data = await getStore("cards").get(`${id}.${ext}`, { type: "arrayBuffer" })
  if (data === null) return new Response("Not found", { status: 404 })
  const headers: Record<string, string> = {
    "content-type": TYPES[ext],
    "content-disposition": `${ext === "svg" ? "attachment" : "inline"}; filename="BYB.DES-${id.slice(0, 8)}.${ext}"`,
    "cache-control": "private, max-age=86400",
    "x-robots-tag": "noindex",
    "x-content-type-options": "nosniff",
  }
  if (ext === "svg") headers["content-security-policy"] = "default-src 'none'; style-src 'unsafe-inline'; font-src https://fonts.gstatic.com"
  return new Response(data, { headers })
}

export const config: Config = { path: "/api/card/:file", method: "GET" }
