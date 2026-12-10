import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { Resvg } from "@resvg/resvg-js"
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"

// يحوّل مسودة الزبون لصورة PNG ويرسلها لصاحب المتجر (واتساب + إيميل)

const clean = (svg: string) =>
  svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<image\b[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|xlink:href)\s*=\s*("|')\s*(javascript|data|https?):[^"']*\2/gi, "")

const fontFiles = () => {
  const dirs = [join(process.cwd(), "fonts"), "/var/task/fonts", join(process.cwd(), "..", "fonts")]
  for (const d of dirs) {
    if (existsSync(d)) return readdirSync(d).filter(f => f.endsWith(".ttf")).map(f => join(d, f))
  }
  return []
}

const oneLine = (s: string, n: number) => s.replace(/[\r\n\t]+/g, " | ").replace(/ {4,}/g, "   ").slice(0, n)

async function sendWhatsApp(img: string, name: string, phone: string, details: string) {
  const token = (Netlify.env.get("WA_TOKEN") || "").trim()
  const pid = (Netlify.env.get("WA_PHONE_ID") || "").trim()
  const to = (Netlify.env.get("WA_TO") || "").replace(/\D/g, "")
  if (!token || !pid || !to) return "not_configured"
  const tpl = (Netlify.env.get("WA_TEMPLATE") || "").trim()
  const lang = (Netlify.env.get("WA_TEMPLATE_LANG") || "ar").trim()
  const caption = `طلب تصميم جديد 🤍\nالاسم: ${name}\nالرقم: ${phone}\n${details}`
  let registered = false
  const send = async (body: unknown): Promise<boolean> => {
    const r = await fetch(`https://graph.facebook.com/v23.0/${pid}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    })
    if (!r.ok) {
      const t = await r.text()
      console.log("whatsapp error", r.status, t.slice(0, 600))
      // الرقم مب مسجّل: نسجله مرة وحدة بالـ PIN ونعيد المحاولة
      if (t.includes("133010") && !registered) {
        registered = true
        const pin = (Netlify.env.get("WA_PIN") || "").trim()
        if (pin) {
          const rr = await fetch(`https://graph.facebook.com/v23.0/${pid}/register`, {
            method: "POST",
            headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
            body: JSON.stringify({ messaging_product: "whatsapp", pin }),
          })
          console.log("whatsapp register", rr.status, (await rr.text()).slice(0, 300))
          if (rr.ok) return send(body)
        }
      }
    }
    return r.ok
  }
  if (tpl) {
    const ok = await send({
      messaging_product: "whatsapp", to, type: "template",
      template: {
        name: tpl, language: { code: lang },
        components: [
          { type: "header", parameters: [{ type: "image", image: { link: img } }] },
          { type: "body", parameters: [
            { type: "text", text: oneLine(name, 60) },
            { type: "text", text: oneLine(phone, 30) },
            { type: "text", text: oneLine(details, 700) || "—" },
          ] },
        ],
      },
    })
    if (ok) return "sent_template"
  }
  // بديل: رسالة صورة عادية (تشتغل إذا راسلت رقم البزنس خلال آخر 24 ساعة)
  const ok = await send({ messaging_product: "whatsapp", to, type: "image", image: { link: img, caption: caption.slice(0, 1000) } })
  return ok ? "sent_image" : "failed"
}

export default async (req: Request) => {
  if (req.method !== "POST") return new Response("Method not allowed", { status: 405 })
  let b: { session?: string; name?: string; cc?: string; phone?: string; details?: string }
  try { b = await req.json() } catch { return Response.json({ error: "bad_request" }, { status: 400 }) }

  const session = String(b.session || "")
  const name = String(b.name || "").trim().slice(0, 80)
  const cc = String(b.cc || "").replace(/[^\d+]/g, "").slice(0, 5)
  const num = String(b.phone || "").replace(/\D/g, "").replace(/^0+/, "").slice(0, 15)
  const details = String(b.details || "").slice(0, 3000)
  if (!/^[0-9a-f-]{36}$/.test(session) || !name || num.length < 6 || !cc) {
    return Response.json({ error: "bad_request" }, { status: 400 })
  }
  const phone = `${cc.startsWith("+") ? cc : "+" + cc} ${num}`

  const draft = (await getStore("drafts").get(session, { type: "json" })) as { svg?: string } | null
  if (!draft?.svg) return Response.json({ error: "no_draft" }, { status: 404 })

  let png: Uint8Array
  try {
    const r = new Resvg(clean(draft.svg), {
      font: { fontFiles: fontFiles(), loadSystemFonts: false, defaultFontFamily: "IBM Plex Sans Arabic" },
      fitTo: { mode: "width", value: 1080 },
    })
    png = r.render().asPng()
  } catch (e) {
    console.log("render error", String(e))
    return Response.json({ error: "render" }, { status: 500 })
  }

  const id = crypto.randomUUID()
  await getStore("cards").set(id, new Blob([png], { type: "image/png" }), {
    metadata: { name, phone, created: new Date().toISOString() },
  })
  const site = Netlify.env.get("URL") || "https://bybdes.netlify.app"
  const img = `${site}/api/card/${id}`

  const [wa] = await Promise.all([
    sendWhatsApp(img, name, phone, details).catch(e => { console.log("whatsapp throw", String(e)); return "failed" }),
    fetch(`${site}/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        "form-name": "design-request", "bot-field": "",
        subject: `طلب تصميم جديد من ${name}`,
        name, phone, details, review: img,
      }).toString(),
    }).catch(e => console.log("form throw", String(e))),
  ])
  console.log("order", id, "whatsapp:", wa)
  return Response.json({ ok: true })
}

export const config: Config = {
  path: "/api/submit",
  method: "POST",
  rateLimit: { windowLimit: 4, windowSize: 60, aggregateBy: ["ip", "domain"] },
}
