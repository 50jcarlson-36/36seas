import { gate } from '../../owner-auth.js'
import postgres from 'postgres'

const groups = {
  '36seas': { subscribers: 'Marketing signups' },
  Outvision: { outUsers: 'Users', courses: 'Catalog courses', enrollments: 'Enrollments', completions: 'Completions' },
  Pixel: { pixelUsers: 'Plugin users', installs: 'Installs' },
  Firstmate: { firstUsers: 'Registered users' },
  MowMatter: { businesses: 'Business customers', homeowners: 'Homeowner customers' }
}
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, noarchive', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'", 'Content-Type': 'text/html; charset=utf-8' }

export async function onRequest({ request, env }) {
  const denial = await gate(request, headers)
  if (denial) return denial
  if (request.method !== 'GET') return new Response(null, { status: 405, headers })
  const now = new Date()
  const day = new Date(now.getTime() - 7 * 3600000).toISOString().slice(0, 10)
  const data = {}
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
  const value = number => number != null && /^\d+$/.test(String(number)) ? BigInt(number).toLocaleString('en-US') : 'Unavailable'
  const cards = Object.entries(groups).map(([name, metrics]) => '<section><h2>'+name+'</h2><table><thead><tr><th>Metric</th><th>Current</th><th>New today</th></tr></thead><tbody>'+Object.entries(metrics).map(([key, label]) => '<tr><th>'+label+'</th><td>'+value(data[key]?.[0])+'</td><td>'+value(data[key]?.[1])+'</td></tr>').join('')+'</tbody></table></section>').join('')
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Owner stats · 36seas</title><style>*{box-sizing:border-box}body{margin:auto;max-width:48rem;padding:1rem;background:#f3f6f4;color:#102d31;font:1rem/1.5 system-ui}section{background:white;border:1px solid #cfdbd6;border-radius:.8rem;padding:.8rem;margin:1rem 0}h2{margin:.2rem 0}table{width:100%;table-layout:fixed;border-collapse:collapse}th,td{text-align:right;padding:.5rem .1rem;border-top:1px solid #dde6e1;overflow-wrap:anywhere}th:first-child{text-align:left;width:38%}td{font-variant-numeric:tabular-nums}</style><main><small>36SEAS / PRIVATE</small><h1>Owner stats</h1><p>Last refresh '+now.toLocaleString('en-US',{timeZone:'America/Phoenix'})+' Arizona time. Today starts at midnight in Phoenix.</p>'+cards+'</main></html>', { headers })
}
