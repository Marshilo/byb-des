import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"

// يحفظ صورة الزبون (JPG مصغّرة من المتصفح) عشان تنحط في البطاقة
export default async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 })
  let b: { session?: string; data?: string; remove?: boolean }
  try { b = await req.json() } catch { return Response.json({ error: "bad_request" }, { status: 400 }) }
  const session = String(b.session || "")
  if (!/^[0-9a-f-]{36}$/.test(session)) return Response.json({ error: "bad_request" }, { status: 400 })
  const store = getStore("photos")
  if (b.remove) {
    await store.delete(session)
    return Response.json({ ok: true })
  }
  const data = String(b.data || "")
  if (!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data) || data.length > 2_500_000) {
    return Response.json({ error: "bad_image" }, { status: 400 })
  }
  await store.set(session, data)
  return Response.json({ ok: true })
}

export const config: Config = {
  path: "/api/photo",
  method: "POST",
  rateLimit: { windowLimit: 8, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
