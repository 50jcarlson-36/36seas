let cachedToken

async function getToken(secret) {
  if (cachedToken?.expires > Date.now()) return cachedToken.value
  const {client_id,client_secret,refresh_token} = JSON.parse(secret)
  const response = await fetch('https://accounts.zoho.com/oauth/v2/token', {method:'POST',body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'}),redirect:'manual',signal:AbortSignal.timeout(6000)})
  if (!response.headers.get('content-type')?.includes('json')) { console.warn('Zoho non-JSON response',response.status); throw Error() }
  const grant = await response.json()
  if (!response.ok || !grant.access_token) { console.warn('Zoho token unavailable',response.status,String(grant.error || '').replace(/[^a-z_]/gi,'').slice(0,48)); throw Error() }
  cachedToken = {value:grant.access_token,expires:Date.now()+Math.min(3000,Math.max(0,Number(grant.expires_in)-90))*1000}
  return cachedToken.value
}

export async function inboxes(secret, start, until) {
  const token = await getToken(secret).catch(error=>{console.warn('Zoho token unavailable',error.name);throw error})
  const list = async path => {
    const response = await fetch('https://mail.zoho.com/api/accounts'+path,{headers:{Authorization:'Zoho-oauthtoken '+token},redirect:'manual',signal:AbortSignal.timeout(6000)})
    if (!response.headers.get('content-type')?.includes('json')) { console.warn('Zoho non-JSON response',response.status); throw Error() }
    const result = await response.json()
    if (!response.ok || Number(result.status?.code)!==200 || !Array.isArray(result.data)) { console.warn('Zoho list unavailable',response.status,Number(result.status?.code),Array.isArray(result.data)); throw Error() }
    return result.data
  }
  const accounts = await list('').catch(error=>{console.warn('Zoho list unavailable',error.name);throw error})
  if(!accounts.length) console.warn('Zoho list unavailable','no mailboxes')
  return Promise.all(accounts.map(async account => {
    const address = account.primaryEmailAddress || account.incomingUserName || 'Mailbox'
    const row = {address,unread:null,today:null}
    try {
      if (!/^\d+$/.test(account.accountId)) return row
      const base = '/'+account.accountId
      const folder = (await list(base+'/folders')).find(item=>item.folderType==='Inbox')
      if (!/^\d+$/.test(folder?.folderId)) return row
      const count = async unread => {
        const ids = new Set()
        for (let offset=1;offset<=2000;offset+=200) {
          const page = await list(base+'/messages/view?folderId='+folder.folderId+'&limit=200&sortBy=date&sortorder=false&start='+offset+(unread?'&status=unread':''))
          let older=false
          for(const message of page) {
            const time = Number(message.receivedTime)
            if (!message.messageId || !Number.isFinite(time) || time<=0) return null
            if(!unread && time<start) older=true
            if(unread || (time>=start && time<=until)) ids.add(String(message.messageId))
          }
          if(page.length<200 || older) return ids.size
        }
        return null
      }
      ;[row.unread,row.today] = await Promise.all([count(true).catch(()=>null),count(false).catch(()=>null)])
    } catch {}
    return row
  }))
}
