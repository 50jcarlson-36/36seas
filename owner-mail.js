let cachedToken

async function getToken(secret) {
  if (cachedToken?.expires > Date.now()) return cachedToken.value
  const {client_id,client_secret,refresh_token} = JSON.parse(secret)
  const response = await fetch('https://accounts.zoho.com/oauth/v2/token', {method:'POST',body:new URLSearchParams({client_id,client_secret,refresh_token,grant_type:'refresh_token'}),redirect:'error',signal:AbortSignal.timeout(6000)})
  const grant = await response.json()
  if (!response.ok || !grant.access_token) throw Error()
  cachedToken = {value:grant.access_token,expires:Date.now()+Math.min(3000,Math.max(0,Number(grant.expires_in)-90))*1000}
  return cachedToken.value
}

export async function inboxes(secret, start, until) {
  const token = await getToken(secret)
  const list = async path => {
    const response = await fetch('https://mail.zoho.com/api/accounts'+path,{headers:{Authorization:'Zoho-oauthtoken '+token},redirect:'error',signal:AbortSignal.timeout(6000)})
    const result = await response.json()
    if (!response.ok || Number(result.status?.code)!==200 || !Array.isArray(result.data)) throw Error()
    return result.data
  }
  return Promise.all((await list('')).map(async account => {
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
