'use strict'
;(async function(){
  function bindAnnouncement() {
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const link = event.target.closest?.('.journal-links a[href="/announcements/"]')
    if (link && link.origin === location.origin && location.pathname.replace(/\/$/, '') === '/announcements' &&
        !location.search && !location.hash) event.preventDefault()
  })
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented) return
    const button = document.querySelector('.headrow .diary-update[aria-expanded="true"]')
    if (button) {
      button.click()
      button.focus({ preventScroll: true })
    }
  })
}
  function announcementStore(item) {
  const key = 'diary-published-update'
  try {
    if (item === null) return sessionStorage.removeItem(key)
    if (item) {
      sessionStorage.setItem(key, JSON.stringify({ item, time: Date.now() }))
      return
    }
    const record = JSON.parse(sessionStorage.getItem(key))
    if (record && Date.now() - record.time < 120000) return record.item
  } catch {}
  return null
}
  async function loadAnnouncement(signal) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const request = new AbortController()
    const cancel = () => request.abort()
    if (signal?.aborted) throw new Error('Navigation cancelled')
    signal?.addEventListener('abort', cancel, { once: true })
    const timer = setTimeout(cancel, 7000)
    try {
      const response = await fetch('/api/diary-updates', {signal: request.signal, cache: 'no-cache'})
      if (!response.ok) throw new Error('Update unavailable')
      const {status, update} = await response.json()
      if (status !== 'ready' || (update !== null && !(update && typeof update.title === 'string' &&
          typeof update.message === 'string' && Number.isFinite(Date.parse(update.publishedAt))))) {
        throw new Error('Invalid update')
      }
      if (signal?.aborted) throw new Error('Navigation cancelled')
      announcementStore(update)
      return update
    } catch (error) {
      if (attempt || signal?.aborted) throw error
      await new Promise(resolve => setTimeout(resolve, 800))
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', cancel)
    }
  }
}
  bindAnnouncement()
  const container = document.getElementById('journal-current-update')
  const panel = document.getElementById('announcement-body')
  const button = document.createElement('button')
  button.type = 'button'
  button.className = 'diary-update'
  button.setAttribute('aria-controls', panel.id)
  button.setAttribute('aria-expanded', 'false')
  const title = document.createElement('span')
  title.className = 'diary-update-title'
  const time = document.createElement('time')
  button.append(title,' \u00b7 ',time)
  const message = document.createElement('div')
  message.className = 'diary-update-message'
  button.addEventListener('click',()=>{
    const expand = !message.isConnected
    if (expand) panel.append(message)
    else message.remove()
    button.setAttribute('aria-expanded', String(expand))
  })
  function show(item) {
    if (!item) {
      button.remove()
      message.remove()
      button.setAttribute('aria-expanded','false')
      return
    }
    if (title.textContent !== item.title) title.textContent = item.title
    if (time.dateTime !== item.publishedAt) {
      time.dateTime = item.publishedAt
      time.textContent = new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'America/New_York'}).format(new Date(item.publishedAt))
    }
    message.replaceChildren()
    for (const v of announcementParts(item.message)) {
      if (typeof v==='string') { message.append(v); continue }
      const link = document.createElement('a')
      link.target='_blank'
      link.rel='noopener noreferrer'
      link.href=v.href
      link.textContent=v.text
      message.append(link)
    }
    for (const [i,url] of (item.photos||[]).entries()) {
      if (typeof url !== 'string' || !url.startsWith('https://')) continue
      const img=document.createElement('img')
      img.className='diary-photo'
      img.loading='lazy'
      img.decoding='async'
      img.src=url
      img.alt=item.title+' — photo '+(i+1)
      message.append(img)
    }
    if (!button.isConnected) container.append(button)
  }
  show(announcementStore())
  try { show(await loadAnnouncement()) } catch {}
})()
;(function(){
  const section=document.querySelector('.journal-comments');if(!section)return
  const slug=section.dataset.slug,form=section.querySelector('form'),list=section.querySelector('.journal-comment-list'),more=section.querySelector('.journal-more-comments'),status=section.querySelector('.journal-comment-status')
  const message=(text,parent=list)=>{const p=document.createElement('p');p.textContent=text;parent.append(p)}
  let skip=0,loading=false
  async function load(){
    if(loading)return;loading=true;more.disabled=true
    try{
      const r=await fetch('/api/comments?slug='+encodeURIComponent(slug)+'&skip='+skip,{cache:'no-store'}),data=await r.json()
      if(!r.ok||!data.enabled||!Array.isArray(data.comments))throw Error('Unavailable')
      form.hidden=false;if(skip===0)list.replaceChildren()
      if(!data.comments.length&&skip===0)message('No comments yet. Be the first to leave one!')
      for(const c of data.comments){const item=document.createElement('article'),head=document.createElement('strong');head.textContent=c.name;item.append(head);message(c.comment,item);list.append(item)}
      skip+=data.comments.length;more.hidden=!data.hasMore
    }catch{if(skip===0)message('Comments are temporarily unavailable. Please try again later.')}
    finally{loading=false;more.disabled=false}
  }
  more.addEventListener('click',load)
  form.addEventListener('submit',async event=>{
    event.preventDefault();const button=form.querySelector('button');button.disabled=true;status.textContent='Submitting…'
    try{
      const data=Object.fromEntries(new FormData(form));data.post=slug
      const r=await fetch('/api/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      const output=await r.json();if(!r.ok||!output.ok)throw Error('Submission failed')
      form.reset();status.textContent='Thank you! Your comment is awaiting moderation.'
    }catch{status.textContent='Your comment could not be submitted. Please try again.'}
    finally{button.disabled=false}
  })
  load()
})()

function announcementParts(text) {
  const parts = []
  let start = 0
  for (const m of text.matchAll(/(?:^|[\s(\[{"'“‘])((?:https?:\/\/|www\.)[^\s<>"'“”‘’]+)/gi)) {
    const pos = m.index + m[0].length - m[1].length
    let label = m[1].replace(/[.,;:!?]+$/, '')
    for (const [a,b] of ['()', '[]', '{}']) {
      while (label.endsWith(b) && label.split(b).length > label.split(a).length)
        label = label.slice(0,-1)
    }
    let url
    try { url = new URL(/^www\./i.test(label) ? 'https://' + label : label) }
    catch { continue }
    if (!url.hostname || url.username || url.password) continue
    parts.push(text.slice(start,pos), {text:label, href:url.href})
    start = pos + label.length
  }
  return [...parts, text.slice(start)]
}
