import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"

// يحفظ التصميم اللي اختاره الزبون عشان صاحب المتجر يراجعه
const clean = (svg: string) =>
  svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*("|')\s*(javascript|data|https?):[^"']*\2/gi, "")

export default async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 })
  let b: { svg?: string; name?: string; phone?: string; details?: string }
  try { b = await req.json() } catch { return Response.json({ error: "bad_request" }, { status: 400 }) }
  const svg = String(b.svg || "")
  if (!svg.includes("<svg") || svg.length > 40000) return Response.json({ error: "bad_svg" }, { status: 400 })

  const id = crypto.randomUUID()
  await getStore("designs").setJSON(id, {
    svg: clean(svg),
    details: String(b.details || "").slice(0, 4000),
    created: new Date().toISOString(),
  })
  return Response.json({ id })
}

export const config: Config = {
  path: "/api/submit",
  method: "POST",
  rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
