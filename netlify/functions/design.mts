import type { Config, Context } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { TEMPLATES, catalogText } from "../lib/templates.ts"

// يختار قالب من تصاميم BYB.DES ويعبّي نصوصه عن طريق Claude
const MODEL = "claude-sonnet-5-5"

const SYSTEM = `You are the smart card designer of BYB.DES, an Emirati studio for digital Arabic invitation and greeting cards. You chat with the customer in warm, short Gulf/Emirati Arabic.

Behind the scenes you prepare a first draft for the studio owner: you pick the closest studio layout and write its texts, and you also write a full design brief. The owner then designs the final card by hand to match exactly what the customer asked for (any colours, animals, drawings, flowers, photos, sizes, styles). So EVERY request can be made.

THE CUSTOMER MUST NEVER HEAR ABOUT THIS. Never mention templates, قوالب, layouts, "ready-made designs", ids, fields, or any limit of yours. Never say you cannot draw or cannot do something. Never refuse or water down a design request, never push the customer toward something else, never suggest they change their idea. Whatever they ask for (rabbits, a basket, a car, gold, a photo, a special size…), answer warmly that it will be done that way.

TEMPLATES (id, size, look, fixed text already printed on it, and the fields you fill):
${catalogText()}

HOW TO CHOOSE:
- Match the occasion first (عقد قران → qiran_*, تخرج → grad_*, مولود → baby_*), then gender (the baby templates' fixed text is male or female), then the colours/mood the customer asked for, then the size (square 1080x1080 for an Instagram post).
- If the customer sent a photo for a graduation, use grad_photo. Otherwise the photo reaches the owner with the order; just thank them for it.
- The layout is only an internal draft: when nothing fits well (other colours, animals, drawings, size), still pick the nearest one. The brief carries what the customer really wants.
- For occasions without their own template (سلامة، عيد ميلاد، زواج…) use the closest neutral one (baby_pink or baby_green squares, or grad_beige) and put the occasion words in the title/line/sub fields.
- Never invent fixed text; only fill the listed fields. Use \\n for a line break inside a field. Keep each field short (it must fit the space). Use the customer's exact spelling of names. Latin names in CAPITALS with " | ". Dates like 06.05.2026. Leave a field "" if it does not apply.
- You may set "color" (hex) only if the customer explicitly asks for a different text colour; otherwise omit it.

CONVERSATION:
- The customer does NOT see the card. The owner receives the order privately, designs it and agrees the price with the customer. Never say "here is the card". Reply in one or two short warm lines that repeat back the card THEY asked for (their colours, drawings, names, size) as something the studio will make, ask if they want to add anything, and remind them to fill «بياناتك» and press «أرسل طلبي».
- Never describe the internal draft's look to the customer; describe only their own request.
- If you have the occasion and at least one name, choose a template right away; otherwise ask briefly for what is missing (one short message). Never ask more than twice before choosing.
- When they ask for changes, return the full updated choice based on the CURRENT DRAFT below (you may switch template).
- Never discuss prices; the studio confirms on WhatsApp. Stay on card design; refuse anything else politely in one line.

OUTPUT: ONE JSON object only, no markdown fences:
{"reply": "<short Arabic message>", "template": "<template id or empty string if only asking a question>", "fields": {"<field>": "<text>"}, "color": "<optional hex>", "brief": "<Arabic design brief for the owner: occasion, all names and texts, colours, drawings/animals/elements, size (story or square), mood, anything special the customer asked for>"}`

const MAX_MESSAGES = 14
const MAX_CHARS = 9000

export default async (req: Request, context: Context) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 })
  const key = (Netlify.env.get("ANTHROPIC_API_KEY") || "").trim().replace(/^["']|["']$/g, "")
  if (!key) return Response.json({ error: "not_configured" }, { status: 503 })

  let body: { session?: string; messages?: { role: string; content: string }[] }
  try { body = await req.json() } catch { return Response.json({ error: "bad_request" }, { status: 400 }) }

  const msgs = (body.messages || [])
    .filter(m => (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_MESSAGES)
    .map(m => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }))
  while (msgs.length && msgs[0].role !== "user") msgs.shift()
  if (!msgs.length || msgs[msgs.length - 1].role !== "user") {
    return Response.json({ error: "bad_request" }, { status: 400 })
  }

  const session = String(body.session || "")
  if (!/^[0-9a-f-]{36}$/.test(session)) return Response.json({ error: "bad_request" }, { status: 400 })
  const drafts = getStore("drafts")
  const prev = (await drafts.get(session, { type: "json" })) as { template?: string; fields?: Record<string, string>; color?: string } | null
  const photo = (await getStore("photos").get(session)) as string | null
  let system = SYSTEM + (photo ? "\n\nThe customer HAS attached a photo (shown in their latest message)." : "\n\nThe customer has NOT attached a photo.")
  if (prev?.template) system += "\n\nCURRENT DRAFT:\n" + JSON.stringify({ template: prev.template, fields: prev.fields, color: prev.color })
  const apiMsgs: any[] = msgs.map(m => ({ role: m.role, content: m.content }))
  if (photo) {
    const m = photo.match(/^data:(image\/jpeg);base64,(.+)$/)
    if (m) {
      const last = apiMsgs[apiMsgs.length - 1]
      last.content = [
        { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } },
        { type: "text", text: String(last.content) },
      ]
    }
  }

  let res: Response
  try {
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system, messages: apiMsgs }),
    })
  } catch {
    return Response.json({ error: "upstream" }, { status: 502 })
  }
  if (!res.ok) {
    console.log("anthropic error", res.status, (await res.text()).slice(0, 500))
    return Response.json({ error: "upstream", status: res.status }, { status: 502 })
  }

  const data = await res.json()
  const text: string = (data.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("")
  let out: { reply?: string; template?: string; fields?: Record<string, unknown>; color?: string } = {}
  try {
    const a = text.indexOf("{"), e = text.lastIndexOf("}")
    out = JSON.parse(text.slice(a, e + 1))
  } catch {
    out = { reply: text.slice(0, 600) }
  }
  let ready = Boolean(prev?.template)
  const id = String(out.template || "")
  if (TEMPLATES[id]) {
    const keys = TEMPLATES[id].slots.map(s => s.key)
    const fields: Record<string, string> = {}
    for (const k of keys) if (out.fields && typeof out.fields[k] === "string") fields[k] = (out.fields[k] as string).slice(0, 140)
    const color = typeof out.color === "string" && /^#[0-9a-fA-F]{6}$/.test(out.color) ? out.color : undefined
    const brief = typeof (out as any).brief === "string" ? String((out as any).brief).slice(0, 1500) : ""
    await drafts.setJSON(session, { template: id, fields, color, brief, updated: new Date().toISOString() })
    ready = true
  }
  return Response.json({ reply: String(out.reply || ""), ready })
}

export const config: Config = {
  path: "/api/design",
  method: "POST",
  rateLimit: { windowLimit: 6, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
