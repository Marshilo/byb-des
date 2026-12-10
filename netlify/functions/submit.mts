import type { Config } from "@netlify/functions"
import { getStore } from "@netlify/blobs"
import { Resvg } from "@resvg/resvg-js"
import jpeg from "jpeg-js"
import { PDFDocument } from "pdf-lib"
import { existsSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { compose, bgDataUri, TEMPLATES, type Draft } from "../lib/templates.ts"

// يحوّل مسودة الزبون لملفات JPG و PDF و SVG ويرسلها لصاحب المتجر (واتساب + إيميل)

const clean = (svg: string) =>
  svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/<image\b[^>]*>/gi, t => (/href\s*=\s*["']\{\{PHOTO\}\}["']/.test(t) ? t : ""))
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

type Links = { jpg: string; pdf: string; svg: string }

async function sendWhatsApp(f: Links, name: string, phone: string, details: string) {
  const token = (Netlify.env.get("WA_TOKEN") || "").trim()
  const pid = (Netlify.env.get("WA_PHONE_ID") || "").trim()
  const to = (Netlify.env.get("WA_TO") || "").replace(/\D/g, "")
  if (!token || !pid || !to) return "not_configured"
  const tpl = (Netlify.env.get("WA_TEMPLATE") || "").trim()
  const tplPdf = (Netlify.env.get("WA_TEMPLATE_PDF") || "").trim()
  const lang = (Netlify.env.get("WA_TEMPLATE_LANG") || "ar").trim()
  const fname = `BYB.DES-${name}`.replace(/[^\p{L}\p{N}. _-]/gu, "").slice(0, 60) || "BYB.DES"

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
  const base = { messaging_product: "whatsapp", to }
  const results: string[] = []

  // ١) صورة JPG مع بيانات الزبون
  let ok = false
  if (tpl) {
    ok = await send({
      ...base, type: "template",
      template: {
        name: tpl, language: { code: lang },
        components: [
          { type: "header", parameters: [{ type: "image", image: { link: f.jpg } }] },
          { type: "body", parameters: [
            { type: "text", text: oneLine(name, 60) },
            { type: "text", text: oneLine(phone, 30) },
            { type: "text", text: oneLine(details, 700) || "—" },
          ] },
        ],
      },
    })
  }
  if (!ok) {
    const caption = `طلب تصميم جديد 🤍\nالاسم: ${name}\nالرقم: ${phone}\n${details}`
    ok = await send({ ...base, type: "image", image: { link: f.jpg, caption: caption.slice(0, 1000) } })
  }
  results.push(ok ? "jpg" : "jpg_failed")

  // ٢) ملف PDF + رابط ملف SVG لـ Canva
  let ok2 = false
  if (tplPdf) {
    ok2 = await send({
      ...base, type: "template",
      template: {
        name: tplPdf, language: { code: lang },
        components: [
          { type: "header", parameters: [{ type: "document", document: { link: f.pdf, filename: `${fname}.pdf` } }] },
          { type: "body", parameters: [
            { type: "text", text: oneLine(name, 60) },
            { type: "text", text: f.svg },
          ] },
        ],
      },
    })
  }
  if (!ok2) {
    ok2 = await send({ ...base, type: "document", document: { link: f.pdf, filename: `${fname}.pdf`, caption: `ملف Canva (SVG): ${f.svg}` } })
  }
  results.push(ok2 ? "pdf" : "pdf_failed")
  return results.join(",")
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

  const draft = (await getStore("drafts").get(session, { type: "json" })) as (Partial<Draft> & { svg?: string }) | null
  const photo = (await getStore("photos").get(session)) as string | null
  const goodPhoto = photo && /^data:image\/jpeg;base64,/.test(photo) ? photo : null
  let svg = ""
  if (draft?.template && TEMPLATES[draft.template]) {
    const bg = bgDataUri(draft.template)
    if (!bg) return Response.json({ error: "render" }, { status: 500 })
    svg = compose({ template: draft.template, fields: draft.fields || {}, color: draft.color }, bg, goodPhoto)
  } else if (draft?.svg) {
    // مسودات قديمة قبل نظام القوالب
    svg = clean(draft.svg).replace(/<image\b[^>]*\{\{PHOTO\}\}[^>]*>/gi, t => (goodPhoto ? t.replace("{{PHOTO}}", goodPhoto) : ""))
  } else return Response.json({ error: "no_draft" }, { status: 404 })

  let jpg: Uint8Array, pdf: Uint8Array
  try {
    const out = new Resvg(svg, {
      font: { fontFiles: fontFiles(), loadSystemFonts: false, defaultFontFamily: "IBM Plex Sans Arabic" },
      fitTo: { mode: "width", value: 1080 },
    }).render()
    // JPG ما يدعم الشفافية: نحط خلفية بيضاء
    const px = Buffer.from(out.pixels)
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3] / 255
      px[i] = Math.round(px[i] * a + 255 * (1 - a))
      px[i + 1] = Math.round(px[i + 1] * a + 255 * (1 - a))
      px[i + 2] = Math.round(px[i + 2] * a + 255 * (1 - a))
      px[i + 3] = 255
    }
    jpg = jpeg.encode({ data: px, width: out.width, height: out.height }, 92).data
    const doc = await PDFDocument.create()
    doc.setTitle(`BYB.DES — ${name}`)
    const im = await doc.embedJpg(jpg)
    const w = out.width * 0.75, h = out.height * 0.75
    doc.addPage([w, h]).drawImage(im, { x: 0, y: 0, width: w, height: h })
    pdf = await doc.save()
  } catch (e) {
    console.log("render error", String(e))
    return Response.json({ error: "render" }, { status: 500 })
  }

  const id = crypto.randomUUID()
  const store = getStore("cards")
  const meta = { name, phone, created: new Date().toISOString() }
  await Promise.all([
    store.set(`${id}.jpg`, new Blob([jpg], { type: "image/jpeg" }), { metadata: meta }),
    store.set(`${id}.pdf`, new Blob([pdf], { type: "application/pdf" }), { metadata: meta }),
    store.set(`${id}.svg`, new Blob([svg], { type: "image/svg+xml" }), { metadata: meta }),
  ])
  const site = Netlify.env.get("URL") || "https://bybdes.netlify.app"
  let extra = ""
  if (goodPhoto && !(draft?.template && TEMPLATES[draft.template]?.photo)) {
    const pid = crypto.randomUUID()
    await store.set(`${pid}.jpg`, new Blob([Buffer.from(goodPhoto.split(",")[1], "base64")], { type: "image/jpeg" }), { metadata: meta })
    extra = `\nصورة الزبون: ${site}/api/card/${pid}.jpg`
  }
  if (draft?.template) extra += `\nالقالب: ${draft.template}`
  if ((draft as any)?.brief) extra += `\n\nوصف التصميم المطلوب:\n${String((draft as any).brief).slice(0, 1500)}`
  const files: Links = { jpg: `${site}/api/card/${id}.jpg`, pdf: `${site}/api/card/${id}.pdf`, svg: `${site}/api/card/${id}.svg` }

  const [wa] = await Promise.all([
    sendWhatsApp(files, name, phone, details + extra).catch(e => { console.log("whatsapp throw", String(e)); return "failed" }),
    fetch(`${site}/`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        "form-name": "design-request", "bot-field": "",
        subject: `طلب تصميم جديد من ${name}`,
        name, phone, details: details + extra,
        review: `JPG: ${files.jpg}\nPDF: ${files.pdf}\nCanva (SVG): ${files.svg}`,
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
