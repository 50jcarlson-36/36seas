const endpoint = 'https://ijffyuxvsrvuwruwtdlm.supabase.co'
const apikey = 'sb_publishable_1I5U0-pTS5XXbhIGgkpdGw_waOM9F_g'

export async function gate(request, headers) {
  const denied = () => new Response('Access denied', { status: 403, headers })
  if (new URL(request.url).hostname !== '36seas.com') return denied()
  const login = request.method === 'POST'
  if (login && request.headers.get('Origin') !== 'https://36seas.com') return denied()
  const token = login ? request.headers.get('Authorization')?.replace(/^Bearer /, '') : request.headers.get('Cookie')?.match(/(?:^|; )__Host-owner=([^;]+)/)?.[1]
  if (!token && !login) {
    const nonce = crypto.randomUUID()
    const policy = headers['Content-Security-Policy'] + "; script-src 'nonce-" + nonce + "'; connect-src 'self' " + endpoint
    return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Owner sign-in · 36seas</title><style>body{font:1rem/1.5 system-ui;max-width:24rem;margin:10vh auto;padding:1rem;color:#102d31}label,input,button{display:block}input,button{box-sizing:border-box;width:100%;margin:.4rem 0 1rem;padding:.7rem;font:inherit}</style><main><small>36SEAS / PRIVATE</small><h1>Owner sign-in</h1><p>Use your Firstmate account to view stats.</p><form method="post"><label>Email<input id="email" type="email" required autocomplete="username"></label><label>Password<input id="password" type="password" required autocomplete="current-password"></label><button>Sign in</button></form><p role="alert" id="notice"></p></main><script nonce="${nonce}">document.querySelector('form').onsubmit=async event=>{event.preventDefault();try{const res=await fetch('${endpoint}/auth/v1/token?grant_type=password',{method:'POST',headers:{apikey:'${apikey}','Content-Type':'application/json'},body:JSON.stringify({email:document.querySelector('#email').value,password:document.querySelector('#password').value})});document.querySelector('#password').value='';if(!res.ok)throw Error();const {access_token}=await res.json();const check=await fetch(location.pathname,{method:'POST',headers:{Authorization:'Bearer '+access_token}});if(!check.ok)throw Error();location.reload()}catch{document.querySelector('#notice').textContent='Unable to sign in with this account.'}}</script></html>`, {status:401,headers:{...headers,'Content-Security-Policy':policy}})
  }
  try {
    if (!token || token.length > 8192) return denied()
    const res = await fetch(endpoint + '/auth/v1/user', {headers:{apikey,Authorization:'Bearer '+token}, cache:'no-store'})
    if (!res.ok) return denied()
    const user = await res.json()
    if (user.id !== '0b1d9dfb-0f02-48cd-b292-df17e304e1ae' || user.email !== '50jcarlson@gmail.com' || !user.email_confirmed_at || user.factors?.some(factor=>factor.status==='verified')) return denied()
  } catch { return denied() }
  if (login) return new Response(null,{status:204,headers:{...headers,'Set-Cookie':'__Host-owner='+token+'; Path=/; Max-Age=1800; Secure; HttpOnly; SameSite=Strict'}})
}
