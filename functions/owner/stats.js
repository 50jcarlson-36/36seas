import { gate } from '../../owner-auth.js'
import postgres from 'postgres'
import { logo } from '../../owner-logos.js'
import { inboxes } from '../../owner-mail.js'

const groups = {
  Outvision: { outUsers: 'Users', courses: 'Catalog courses', enrollments: 'App enrollments', completions: 'Courses finished', lessons: 'Lessons finished' },
  Firstmate: { firstUsers: 'Users' },
  MowMatter: { businesses: 'Businesses', homeowners: 'Customer records' },
  Pixel: { pixelUsers: 'Plugin users', installs: 'Installs' },
  '36seas': { subscribers: 'Email signups' }
}
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, noarchive', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'Content-Type': 'text/html; charset=utf-8' }

export async function onRequest({ request, env }) {
  const denial = await gate(request, headers)
  if (denial) return denial
  if (request.method !== 'GET') return new Response(null, { status: 405, headers })
  const now = new Date()
  const day = new Date(now.getTime() - 7 * 3600000).toISOString().slice(0, 10)
  const mail = inboxes(env.ZOHO_MAIL_AUTH, Date.parse(day+'T00:00:00-07:00'), now.getTime()).catch(()=>[])
  const data = {}
  let pixelAsOf = ''
  try {
    const snapshot = JSON.parse(env.PIXEL_USAGE_SNAPSHOT)
    const observed = new Date(snapshot.observed_at)
    if (Number.isSafeInteger(snapshot.users) && snapshot.users >= 0 && observed <= now && now - observed < 86400000) {
      data.pixelUsers = [snapshot.users, null]
      pixelAsOf = observed.toLocaleString('en-US', {timeZone:'America/Phoenix',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}) + ' AZ'
    }
  } catch {}
  await Promise.all([[env.OV_COUNTS, ['outUsers','enrollments','completions','lessons']], [env.MOW_COUNTS, ['businesses','homeowners']]].map(async ([binding, allowed]) => {
    if (!binding) return
    const sql = postgres(binding.connectionString, {max:1,connect_timeout:5,prepare:false})
    try {
      for (const row of await sql`select metric,total,today,local_day::text from owner_dashboard_stats.counts`) {
        if (allowed.includes(row.metric)) data[row.metric] = [row.total, row.local_day === day ? row.today : null]
      }
    } catch {} finally { await sql.end({timeout:1}) }
  }))
  try {
    const catalog = await fetch('https://courses.outvision.com/courses', { signal: AbortSignal.timeout(6000) })
    if (catalog.ok) {
      const total = (await catalog.text()).replaceAll('<!-- -->','').match(/>(\d+)\s+LIVE COURSES</i)?.[1]
      if (total) data.courses = [total, null]
    }
  } catch {}
  if (env.FIRSTMATE_COUNTS) {
    const sql = postgres(env.FIRSTMATE_COUNTS.connectionString, { max: 1, connect_timeout: 5, prepare: false })
    try { const [row] = await sql`select total, today, local_day::text from owner_metrics.firstmate_users`; data.firstUsers = [row.total, row.local_day === day ? row.today : null] } catch {} finally { await sql.end({ timeout: 1 }) }
  }
  const value = (number, today) => {
    if (number == null || !/^\d+$/.test(String(number))) return '<span class="missing" aria-label="Unavailable">—</span>'
    const count = BigInt(number)
    const formatted = count.toLocaleString('en-US')
    return today && count > 0n ? '<span class="up">+' + formatted + '</span>' : formatted
  }
  const sections = Object.entries(groups).map(([name, metrics]) => {
    const rows = Object.entries(metrics).map(([key, label]) => {
      const note = key === 'pixelUsers' && pixelAsOf ? '<small class="note">Snapshot · ' + pixelAsOf + '</small>' : ''
      return '<tr><th scope="row">' + label + note + '</th><td>' + value(data[key]?.[1], true) + '</td><td>' + value(data[key]?.[0], false) + '</td></tr>'
    }).join('')
    return '<tbody><tr class="group"><th scope="rowgroup" colspan="3">' + logo(name) + name + '</th></tr>' + rows + '</tbody>'
  }).join('')
  const escape = text => String(text).replace(/[&<>"']/g, char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char])
  const mailRows = (await mail).map(row=>'<tr><th scope="row"><!--email_off-->'+escape(row.address)+'<!--/email_off--></th><td>'+value(row.today,true)+'</td><td>'+value(row.unread,false)+'</td></tr>').join('')
  const mailTable = '<table class="mail" aria-label="Zoho inboxes"><thead><tr><th scope="col">'+logo('Zoho Mail')+'Zoho Mail</th><th scope="col">Today</th><th scope="col">Unread</th></tr></thead><tbody>'+(mailRows||'<tr><td colspan="3">Unavailable</td></tr>')+'</tbody></table>'
  const stamp = now.toLocaleString('en-US', {timeZone:'America/Phoenix',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
  return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Owner stats · 36seas</title><style>*{box-sizing:border-box}body{margin:0;background:#f4f6f5;color:#172d31;font:1rem/1.4 system-ui,sans-serif}main{max-width:38rem;margin:auto;padding:1.4rem clamp(.75rem,4vw,2rem) 3rem}header{display:flex;align-items:center;justify-content:space-between;gap:.75rem}h1{font-size:1.8rem;letter-spacing:-.05em;margin:.2rem 0}header small{color:#47615b;font-weight:700;font-size:.72rem;letter-spacing:.12em}p{font-size:.82rem;color:#50635e;margin:.15rem 0 1rem}table{width:100%;border-spacing:0;table-layout:fixed;background:white;border:1px solid #d8e1dc;border-radius:.8rem}th,td{padding:.35rem .85rem}thead th{position:sticky;top:0;background:#213c37;color:white;text-align:right;font-size:.82rem;z-index:1}thead th:first-child{border-radius:.75rem 0 0 0;text-align:left;width:50%}thead th:last-child{border-radius:0 .75rem 0 0}tbody th{text-align:left;font-weight:500}tbody td{text-align:right;font-variant-numeric:tabular-nums;font-weight:650}tbody tr:last-child>*{padding-bottom:.7rem}.group th{padding-top:.7rem;color:#20594b;font-size:.84rem;font-weight:750;border-top:1px solid #dfebe4}.up{background:#d9f5e5;color:#12563a;border-radius:1rem;padding:.08rem .42rem}.missing{color:#687870}.note{display:block;font-size:.68rem;color:#566960}footer{margin:.7rem .3rem;font-size:.8rem;color:#50635e}td,tbody th{overflow-wrap:anywhere}.brand-mark{width:1.6rem;height:1.6rem;object-fit:contain;vertical-align:middle;margin-right:.55rem;border-radius:.35rem}.mail{margin-top:.8rem}.mail thead th{padding-top:.45rem;padding-bottom:.45rem}.mail .brand-mark{background:white}</style><main><header><h1>Owner stats</h1><small>36SEAS</small></header><p>Updated ${stamp} AZ</p><table aria-label="Owner metrics"><thead><tr><th scope="col">Metric</th><th scope="col">New today</th><th scope="col">Current</th></tr></thead>${sections}</table>${mailTable}<footer>— Unavailable · Day starts at midnight AZ</footer></main></html>`, { headers })
}
