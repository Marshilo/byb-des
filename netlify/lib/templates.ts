// قوالب BYB.DES: خلفيات من تصاميم المتجر نفسها (بدون أسماء) + أماكن النصوص
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"

type Font = "ruqaa" | "plex" | "amiri" | "kufi" | "latin"
type Slot = {
  key: string; x: number; y: number; size: number; font: Font
  maxw: number; color?: string; rotate?: number; spacing?: number; hint: string
}
type Tpl = { w: number; h: number; color: string; desc: string; slots: Slot[]; photo?: { x: number; y: number; w: number; h: number } }

const FONTS: Record<Font, { family: string; weight: number; k: number; ltr?: boolean }> = {
  ruqaa: { family: "Aref Ruqaa", weight: 700, k: 0.5 },
  plex: { family: "IBM Plex Sans Arabic, Montserrat", weight: 400, k: 0.48 },
  amiri: { family: "Amiri", weight: 400, k: 0.45 },
  kufi: { family: "Reem Kufi", weight: 600, k: 0.55 },
  latin: { family: "Montserrat", weight: 500, k: 0.68, ltr: true },
}

const names = (y1: number, y2: number, x = 455, size = 120, maxw = 440): Slot[] => [
  { key: "name1", x, y: y1, size, font: "ruqaa", maxw, hint: "groom's first name (Arabic)" },
  { key: "name2", x, y: y2, size, font: "ruqaa", maxw, hint: "bride's first name (Arabic)" },
]

export const TEMPLATES: Record<string, Tpl> = {
  qiran_linen: {
    w: 900, h: 1600, color: "#8a8581",
    desc: "عقد قران — linen paper, grey ink. Fixed text: «تم بحمد الله عقد قران» above, calligraphy dua «بارك الله لكما…» below, @BYB.DES.",
    slots: [...names(565, 715),
      { key: "latin", x: 455, y: 812, size: 22, font: "latin", maxw: 300, spacing: 2, hint: "Latin names in caps, e.g. SULTAN | LAILA" },
      { key: "date", x: 455, y: 845, size: 22, font: "latin", maxw: 260, spacing: 1, hint: "date like 06.05.2026" }],
  },
  qiran_satin: {
    w: 900, h: 1600, color: "#fefbf8",
    desc: "عقد قران — dark brown satin with a soft light beam, white text. Same fixed text as linen. Elegant, darker mood.",
    slots: [...names(650, 790, 462, 105, 330),
      { key: "latin", x: 462, y: 862, size: 21, font: "latin", maxw: 270, spacing: 2, hint: "KHALED | KHAWLA" },
      { key: "date", x: 462, y: 893, size: 21, font: "latin", maxw: 240, spacing: 1, hint: "1.12.2026" }],
  },
  qiran_white: {
    w: 900, h: 1600, color: "#a8a8a8",
    desc: "عقد قران — white with soft leaf shadows, light grey text. Fixed: «الحمدلله الذي بنعمته تتم الصالحات / تم بحمد الله عقد قران», dua «اللهم بارك لهما وعليهما واجمع بينهما في خير».",
    slots: [...names(705, 850, 435, 110, 300),
      { key: "latin", x: 440, y: 950, size: 20, font: "latin", maxw: 240, spacing: 2, hint: "AHMED | AMNA" },
      { key: "date", x: 440, y: 982, size: 20, font: "latin", maxw: 230, spacing: 1, hint: "13.09.2026" }],
  },
  grad_lavender: {
    w: 900, h: 1600, color: "#786796",
    desc: "تخرج (invitation to a reception) — white with lavender flowers, purple text, info column with date/time/place icons. Fixed: «بحمد الله وتوفيقه يسعدني أن أشارككم فرحة تخرجي», «وأتشرف بدعوتكم لحضور حفل الاستقبال الذي سيقام بمناسبة هذا اليوم السعيد», «حضوركم يشرفني ويزيد من فرحتي». Suits a female graduate.",
    slots: [
      { key: "name", x: 445, y: 405, size: 135, font: "ruqaa", maxw: 480, hint: "graduate's first name" },
      { key: "sub", x: 450, y: 495, size: 26, font: "plex", maxw: 300, hint: "family name, e.g. عوض اليماحي" },
      { key: "date", x: 415, y: 712, size: 21, font: "plex", maxw: 150, hint: "day\\ndate, e.g. السبت\\n22.02.2026" },
      { key: "time", x: 415, y: 855, size: 21, font: "plex", maxw: 150, hint: "الساعة\\n4:30 عصراً" },
      { key: "place", x: 415, y: 1000, size: 21, font: "plex", maxw: 160, hint: "venue, 1–2 short lines" }],
  },
  grad_arch: {
    w: 900, h: 1600, color: "#610808",
    desc: "تخرج (invitation) — deep red arch with red flowers and a graduation cap, maroon text, row of 3 icons (time, date, place). Fixed: «وذلك بمشيئة الله تعالى», «وبحضوركم تكتمل فرحتي». Bold and festive; any gender.",
    slots: [
      { key: "name", x: 455, y: 545, size: 95, font: "ruqaa", maxw: 500, hint: "full name like علياء بنت سحمي" },
      { key: "invite", x: 447, y: 705, size: 24, font: "plex", maxw: 540, hint: "2 lines, e.g. بكل حب يسعدني دعوتكم لحضور الحفل\\nالمقام بمناسبة حصولي على درجة الماجستير" },
      { key: "time", x: 268, y: 1000, size: 19, font: "plex", maxw: 120, hint: "الساعة\\n7:00 مساءً" },
      { key: "date", x: 465, y: 1000, size: 19, font: "plex", maxw: 140, hint: "يوم الجمعة\\n29 / 11 / 2026" },
      { key: "place", x: 650, y: 1000, size: 19, font: "plex", maxw: 120, hint: "venue\\n(2 short lines)" }],
  },
  grad_beige: {
    w: 900, h: 1600, color: "#8f877f",
    desc: "تخرج (announcement) — soft beige with small hanging caps, taupe text, very minimal. Fixed: «الحمد لله الذي يسر البدايات وأكمل النهايات وبلغنا الغايات», «فالحمدلله الذي ما تم جهد ولا ختم سعي إلا بفضله». Any gender.",
    slots: [
      { key: "line", x: 455, y: 572, size: 26, font: "plex", maxw: 380, hint: "تم بحمد الله تخرجي من\\nالثانوية العامة" },
      { key: "name", x: 457, y: 860, size: 170, font: "ruqaa", maxw: 600, hint: "first name" },
      { key: "sub", x: 457, y: 1030, size: 26, font: "plex", maxw: 360, hint: "full name, e.g. محمد سالم المزروعي" }],
  },
  grad_photo: {
    w: 900, h: 1600, color: "#272727",
    desc: "تخرج WITH THE CUSTOMER'S PHOTO — white marble, black text, hanging cap on a thin string with the year; the graduate's photo stands bottom-left. Fixed: «﴿وآخر دعواهم أن الحمد لله رب العالمين﴾», «فالحمدلله الذي هيأ البدء ويسر الطريق وطيب المنتهى». Use this whenever the customer sends a photo for a graduation.",
    photo: { x: 10, y: 900, w: 470, h: 700 },
    slots: [
      { key: "line", x: 455, y: 432, size: 26, font: "plex", maxw: 520, hint: "تم بحمد الله تخرجي من الثانوية العامة" },
      { key: "detail", x: 445, y: 510, size: 24, font: "plex", maxw: 320, hint: "optional, e.g. بنسبة 90.2 %" },
      { key: "name", x: 450, y: 660, size: 80, font: "ruqaa", maxw: 380, hint: "full name in 2 lines: سيف عبدالله\\nالمطروشي" },
      { key: "year", x: 772, y: 360, size: 34, font: "latin", maxw: 120, rotate: 90, hint: "2026" }],
  },
  baby_sky: {
    w: 900, h: 1600, color: "#4c7973",
    desc: "مولود BOY — painted sky, river, ducklings and a fawn, teal text. Fixed: «الحمد لله الذي أنعم علينا بنعمته وجعل لنا من زينة الحياة نصيباً / بفضل الله وكرمه رزقنا بمولودنا», «اللهم أنبته نباتاً حسناً».",
    slots: [
      { key: "name", x: 450, y: 590, size: 150, font: "ruqaa", maxw: 380, hint: "baby's name" },
      { key: "sub", x: 450, y: 748, size: 28, font: "plex", maxw: 380, hint: "بن محمد المزروعي" }],
  },
  baby_maroon: {
    w: 900, h: 1600, color: "#fde9eb",
    desc: "مولودة GIRL — deep maroon with white line-art flowers, white text. Fixed: «بفضل الله وكرمه رزقنا بمولودتنا», «اللهم أنبتها نباتاً حسناً».",
    slots: [
      { key: "name", x: 455, y: 790, size: 150, font: "ruqaa", maxw: 520, hint: "baby girl's name" },
      { key: "sub", x: 455, y: 918, size: 26, font: "plex", maxw: 300, hint: "بنت خلفان" }],
  },
  baby_green: {
    w: 1080, h: 1080, color: "#fdfefd",
    desc: "SQUARE (Instagram post) — sage green with flowing white ribbons, white text. Good for طلوع (first tooth), a newborn boy, or a short greeting.",
    slots: [
      { key: "title", x: 540, y: 330, size: 40, font: "plex", maxw: 360, hint: "short label stretched with kashida, e.g. طـــلـــوع or مـبـروك" },
      { key: "name", x: 540, y: 520, size: 150, font: "ruqaa", maxw: 620, hint: "child's name" },
      { key: "sub", x: 540, y: 648, size: 30, font: "plex", maxw: 380, hint: "بن محمد آل علي" }],
  },
  baby_lines_sq: {
    w: 1080, h: 1080, color: "#b0927a",
    desc: "SQUARE (Instagram post) — white paper with hand-drawn line flowers in soft brown hanging from the top and growing from the bottom, brown text, very elegant and neutral. Good for a newborn boy or girl, or any soft greeting.",
    slots: [
      { key: "name", x: 540, y: 470, size: 220, font: "ruqaa", maxw: 620, hint: "name" },
      { key: "latin", x: 470, y: 655, size: 30, font: "latin", maxw: 300, spacing: 1, hint: "name in Latin, e.g. Khaled" },
      { key: "sub", x: 540, y: 745, size: 40, font: "plex", maxw: 420, hint: "بن هاشم (stretched with kashida)" }],
  },
  baby_pink: {
    w: 1080, h: 1080, color: "#c99a9a",
    desc: "SQUARE (Instagram post) — white with pink wildflowers and butterflies along the bottom, dusty-pink text. Good for a newborn girl or a soft greeting (e.g. سلامة, birthday).",
    slots: [
      { key: "name", x: 525, y: 555, size: 150, font: "ruqaa", maxw: 620, hint: "name" },
      { key: "sub", x: 545, y: 678, size: 30, font: "plex", maxw: 380, hint: "بنت علي" }],
  },
}

export function catalogText() {
  return Object.entries(TEMPLATES).map(([id, t]) =>
    `- ${id} (${t.w}x${t.h}): ${t.desc}\n  fields: ${t.slots.map(s => `${s.key} = ${s.hint}`).join("; ")}`).join("\n")
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!))

function bgPath(id: string) {
  for (const d of [join(process.cwd(), "templates"), "/var/task/templates", join(process.cwd(), "..", "templates")]) {
    const p = join(d, `${id}.jpg`)
    if (existsSync(p)) return p
  }
  return ""
}

export function bgDataUri(id: string) {
  const p = bgPath(id)
  return p ? "data:image/jpeg;base64," + readFileSync(p).toString("base64") : ""
}

export type Draft = { template: string; fields: Record<string, string>; color?: string }

export function compose(d: Draft, bg: string, photo?: string | null) {
  const t = TEMPLATES[d.template]
  if (!t) throw new Error("unknown template")
  const color = /^#[0-9a-fA-F]{6}$/.test(d.color || "") ? d.color! : t.color
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${t.w}" height="${t.h}" viewBox="0 0 ${t.w} ${t.h}">`,
    `<image href="${bg}" xlink:href="${bg}" x="0" y="0" width="${t.w}" height="${t.h}" preserveAspectRatio="none"/>`,
  ]
  if (t.photo && photo) {
    const p = t.photo
    parts.push(
      `<defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".22" stop-color="#fff" stop-opacity="1"/></linearGradient>`,
      `<mask id="pm"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="url(#fade)"/></mask></defs>`,
      `<image href="${photo}" xlink:href="${photo}" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" preserveAspectRatio="xMidYMax slice" mask="url(#pm)"/>`)
  }
  for (const s of t.slots) {
    const raw = String(d.fields?.[s.key] ?? "").replace(/\\n/g, "\n").trim().slice(0, 140)
    if (!raw) continue
    const f = FONTS[s.font]
    const lines = raw.split(/\n+/).map(l => l.trim()).filter(Boolean).slice(0, 3)
    const longest = Math.max(...lines.map(l => l.length))
    const extra = (s.spacing || 0) * longest
    const size = Math.max(12, Math.min(s.size, (s.maxw - extra) / Math.max(1, longest * f.k)))
    const lh = size * (s.font === "ruqaa" ? 1.15 : 1.45)
    const y0 = s.y - ((lines.length - 1) * lh) / 2
    const dir = f.ltr ? "ltr" : "rtl"
    const rot = s.rotate ? ` transform="rotate(${s.rotate} ${s.x} ${s.y})"` : ""
    const tspans = lines.map((l, i) =>
      `<tspan x="${s.x}" y="${(y0 + i * lh).toFixed(1)}">${esc(l)}</tspan>`).join("")
    parts.push(`<text${rot} direction="${dir}" text-anchor="middle" dominant-baseline="central" font-family="${f.family.split(', ').map(n => `'${n}'`).join(', ')}" font-weight="${f.weight}" font-size="${size.toFixed(1)}"${s.spacing ? ` letter-spacing="${s.spacing}"` : ""} fill="${color}">${tspans}</text>`)
  }
  parts.push("</svg>")
  return parts.join("\n")
}
