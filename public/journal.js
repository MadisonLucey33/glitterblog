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
  const section=document.querySelector('.journal-comments')
  if(!section)return
  const slug=section.dataset.slug
  const form=section.querySelector('form')
  const fields=form.elements
  const firstName=fields.namedItem('name')
  const button=form.querySelector('button[type="submit"]')
  const privacy=form.querySelector('.privacy')
  const prompt=form.querySelector('.prompt span')
  const status=form.querySelector('[role="status"]')
  const discard=form.querySelector('.discard')
  const panel=section.querySelector('.comments')
  const list=panel.querySelector('.journal-comment-list')
  const more=panel.querySelector('.journal-more-comments')
  const endpoint='/api/comments/'
  const draftKey='diary:draft:'+slug
  const rememberKey='diary:remember'
  let online=null, sending=false, loading=false, skip=0, fanfare
  const seen=new Set()
  const dates=new Intl.DateTimeFormat('en-US',{month:'short',day:'2-digit',year:'numeric',timeZone:'UTC'})

  function forgetIdentity(){
    try{ localStorage.removeItem(rememberKey) }catch{}
  }
  function removeDraft(){
    try{
      localStorage.removeItem(draftKey)
      discard.hidden=true
      return true
    }catch{return false}
  }
  try{
    const draft=localStorage.getItem(draftKey)
    if(draft){fields.comment.value=draft;discard.hidden=false}
    const saved=JSON.parse(localStorage.getItem(rememberKey))
    if(saved && typeof saved.name==='string' && typeof saved.email==='string'){
      firstName.value=saved.name
      fields.email.value=saved.email
      fields.remember.checked=true
    }
  }catch{}
  fields.remember.addEventListener('change',()=>{
    if(!fields.remember.checked)forgetIdentity()
  })
  discard.addEventListener('click',()=>{
    if(sending)return
    if(removeDraft()){
      fields.comment.value=''
      status.textContent='Saved draft removed.'
    }else status.textContent='This browser could not remove your saved draft.'
  })
  function setAvailable(enabled){
    online=enabled
    firstName.disabled=fields.email.disabled=fields.remember.disabled=!online
    privacy.textContent=online
      ? 'Your first name and comment may appear after review. If you provide an email, it stays private.'
      : 'Commenting is offline. You can save a draft on this device.'
    button.setAttribute('aria-label',online?'Push Me — send comment for review':'Push Me — save draft')
    prompt.textContent=online?'To comment!':'Save draft'
    button.disabled=false
  }
  function addComment(row){
    if(!row?.id||seen.has(row.id)||!row.name||!row.comment||!Number.isFinite(Date.parse(row.createdAt)))return
    seen.add(row.id)
    const item=document.createElement('article')
    const name=document.createElement('strong')
    const date=document.createElement('time')
    const message=document.createElement('p')
    name.textContent=row.name
    date.dateTime=new Date(row.createdAt).toISOString().slice(0,10)
    date.textContent=dates.format(new Date(row.createdAt))
    message.textContent=row.comment
    item.append(name,' on ',date,message)
    list.append(item)
  }
  async function load(){
    if(loading)return
    loading=more.disabled=true
    try{
      const response=await fetch(endpoint+'?slug='+encodeURIComponent(slug)+'&skip='+skip,{
        cache:'no-store',signal:AbortSignal.timeout(skip?13000:9500)
      })
      const result=await response.json()
      if(!response.ok||result.enabled!==true||!Array.isArray(result.comments))throw Error()
      if(!skip)setAvailable(true)
      result.comments.forEach(addComment)
      panel.querySelector('h2').textContent=seen.size+(seen.size===1?' Comment':' Comments')
      more.hidden=!result.hasMore
      panel.hidden=!seen.size && more.hidden
      more.textContent='Read more comments'
      // The server fetches 100 records and filters invalid records before delivery.
      skip+=100
    }catch{
      if(skip)more.textContent='Try again'
      else setAvailable(false)
    }finally{
      loading=more.disabled=false
    }
  }
  more.addEventListener('click',load)
  button.addEventListener('click',()=>{
    try{
      if(!fanfare||fanfare.error){
        fanfare=new Audio('/sounds/fanfare.mp3')
        fanfare.volume=.78
      }
      fanfare.currentTime=0
      fanfare.play()?.catch(()=>{})
    }catch{}
  })
  form.addEventListener('input',()=>{status.textContent=''})
  form.addEventListener('submit',async event=>{
    event.preventDefault()
    if(online===null||sending||fields._gotcha.value)return
    const comment=fields.comment.value
    if(!comment.trim()){status.textContent='Please enter a comment.';return}
    if(!online){
      try{
        localStorage.setItem(draftKey,comment)
        discard.hidden=false
        status.textContent='Draft saved on this device. Nothing was sent.'
      }catch{status.textContent='This browser could not save your draft. Please copy it before leaving.'}
      return
    }
    const name=firstName.value.trim(), email=fields.email.value.trim()
    if(!name){status.textContent='Please enter your first name.';return}
    const fieldset=form.querySelector('fieldset')
    sending=fieldset.disabled=discard.disabled=true
    status.textContent='Sending…'
    try{
      const response=await fetch(endpoint,{
        method:'POST',redirect:'error',credentials:'same-origin',
        headers:{'Content-Type':'application/json',Accept:'application/json'},
        body:JSON.stringify({post:slug,name,email,comment}),signal:AbortSignal.timeout(18000)
      })
      if(response.status===429){status.textContent='Please wait a few minutes before sending another comment.';return}
      if(response.status!==201 || (await response.json())?.ok!==true)throw Error()
      if(fields.remember.checked){
        try{localStorage.setItem(rememberKey,JSON.stringify({name,email}))}catch{}
      }else{
        forgetIdentity()
        firstName.value=fields.email.value=''
      }
      fields.comment.value=''
      removeDraft()
      status.textContent='Thank you! Your note has been sent to Madison for review.'
    }catch{
      status.textContent='Delivery could not be confirmed. Your note is still here.'
    }finally{
      sending=fieldset.disabled=discard.disabled=false
    }
  })
  load()
})()

;(function installCardControls() {
  const target = '.summary a.rainbow, .adjacent > a, .featured > button'
  const current = new Map()
  function press(id, control) {
    if (!control || current.has(id)) return
    current.set(id, control)
    control.dataset.motion = 'down'
  }
  function release(id, cancelled = false) {
    const control = current.get(id)
    if (!control) return
    current.delete(id)
    if (cancelled) delete control.dataset.motion
    else control.dataset.motion = 'rebound'
  }
  document.addEventListener('pointerdown', event => {
    if (event.button === 0 && event.isPrimary) press(event.pointerId, event.target.closest(target))
  }, { passive:true })
  window.addEventListener('pointerup', event => release(event.pointerId), { passive:true })
  window.addEventListener('pointercancel', event => release(event.pointerId, true))
  document.addEventListener('keydown', event => {
    if (event.repeat) return
    const control = event.target.closest(target)
    if (event.key === 'Enter' || (event.key === ' ' && control?.tagName === 'BUTTON')) press(event.key, control)
  })
  document.addEventListener('keyup', event => release(event.key))
  window.addEventListener('blur', () => {
    for (const id of current.keys()) release(id, true)
  })
  document.addEventListener('pointerout', event => {
    const control = event.target.closest(target)
    if (control && !control.contains(event.relatedTarget) && control.dataset.motion === 'rest') delete control.dataset.motion
  })
  document.addEventListener('animationend', event => {
    if (event.animationName !== 'card-rebound') return
    const control = event.target.closest(target)
    if (!control || control.dataset.motion !== 'rebound') return
    if (control.matches(':hover')) control.dataset.motion = 'rest'
    else delete control.dataset.motion
  })
  function align(strip) {
    const cards = Array.from(strip.children).filter(c=>c.offsetWidth)
    if (!cards.length) return
    const stride = cards.length > 1 ? cards[1].offsetLeft - cards[0].offsetLeft : strip.clientWidth
    if (stride <= 0) return
    const first = Math.min(cards.length - 1, Math.max(0, Math.round(strip.scrollLeft / stride)))
    const visible = Number(getComputedStyle(strip).getPropertyValue('--num')) || 1
    const last = Math.min(first + visible - 1, cards.length - 1)
    for (const [selector, card] of [['.prev', cards[first]], ['.next', cards[last]]]) {
      const button = strip.parentNode.querySelector(selector)
      const accent = getComputedStyle(card).getPropertyValue('--card-index').trim()
      if (button && accent && accent !== button.dataset.accent) button.dataset.accent = accent
    }
  }
  let frame
  function schedule() {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      const strip = document.querySelector('.featured .strip')
      if (strip) align(strip)
    })
  }
  document.addEventListener('scroll', event => {
    if (event.target.classList?.contains('strip')) schedule()
  }, { passive:true, capture:true })
  window.addEventListener('resize', schedule, { passive:true })
  window.addEventListener('pageshow', schedule)
  window.addEventListener('diary-carousel', schedule)
  schedule()
})()

;(function installPostStrip() {
  const strip = document.querySelector('.mast .featured > .strip')
  if (!strip || strip.children.length < 2) return
  const nav = strip.parentNode
  let pop
  function playPop() {
    try {
      pop ||= new Audio('/sounds/pop-down.mp3')
      pop.volume = 0.42
      pop.currentTime = 0
      pop.play()?.catch(() => {})
    } catch {}
  }
  function move(direction) {
    const cards = Array.from(strip.children).filter(c=>c.offsetWidth)
    if (cards.length < 2) return
    const stride = cards[1].offsetLeft - cards[0].offsetLeft
    const end = strip.scrollWidth - strip.clientWidth
    if (stride <= 0 || end <= 0) return
    let left = strip.scrollLeft + direction * stride
    if (direction < 0 && strip.scrollLeft < 2) left = end
    if (direction > 0 && strip.scrollLeft >= end - 2) left = 0
    strip.scrollTo({ left })
    playPop()
  }
  nav.querySelector('.prev').addEventListener('click', () => move(-1))
  nav.querySelector('.next').addEventListener('click', () => move(1))
  strip.addEventListener('click', event => {
    if (event.target.closest('a')) playPop()
  })
  strip.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const link = event.target.closest('a')
    if (!link) return
    const cards = Array.from(strip.children).filter(c=>c.offsetWidth)
    const index = cards.indexOf(link)
    if (index < 0) return
    const next = {
      ArrowLeft: cards.at(index-1),
      ArrowRight: cards[(index+1)%cards.length],
      Home: cards[0],
      End: cards.at(-1)
    }[event.key]
    if (!next?.focus) return
    event.preventDefault()
    next.focus({ preventScroll: true })
    next.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  })
})()
;(function installPostPhotos(){
  const section=document.querySelector('.journal-article-layout .entry-media')
  if(!section)return
  const stage=section.querySelector('.photo-stage')
  const toggle=stage.querySelector('.inline-photo')
  const image=toggle.querySelector('img')
  const buttons=Array.from(section.querySelectorAll('.photo-picker button'))
  function dimensions(){
    if(!image.naturalWidth || !image.naturalHeight)return
    toggle.style.setProperty('--ratio',String(image.naturalWidth/image.naturalHeight))
    toggle.style.setProperty('--source',image.naturalWidth+'px')
  }
  image.addEventListener('load',dimensions)
  dimensions()
  function zoom(expanded){
    toggle.setAttribute('aria-expanded',String(expanded))
    toggle.setAttribute('aria-label',(expanded?'Collapse ':'Expand ')+image.alt)
  }
  toggle.addEventListener('click',()=>{
    const expanded=toggle.getAttribute('aria-expanded')!=='true'
    zoom(expanded)
    if(!expanded && toggle.getBoundingClientRect().bottom<44)toggle.scrollIntoView({block:'center',behavior:'instant'})
  })
  function select(index,keyboard){
    const selected=buttons[index]
    buttons.forEach(button=>button.setAttribute('aria-pressed',String(button===selected)))
    image.alt=selected.getAttribute('aria-label').replace(/^Show /,'')
    image.src=selected.querySelector('img').src
    image.loading='eager'
    zoom(false)
    if(keyboard)selected.focus({preventScroll:true})
    requestAnimationFrame(()=>{
      const bounds=stage.getBoundingClientRect()
      if(bounds.bottom<Math.min(120,bounds.height)||bounds.top>innerHeight-60)stage.scrollIntoView({block:'center',behavior:'instant'})
    })
  }
  buttons.forEach((button,index)=>{
    button.addEventListener('click',()=>select(index,false))
    button.addEventListener('keydown',event=>{
      const count=buttons.length
      const columns=getComputedStyle(button.parentNode).gridTemplateColumns.trim().split(/\s+/).length
      const positions={
        ArrowLeft:(index+count-1)%count,ArrowRight:(index+1)%count,
        ArrowUp:Math.max(0,index-columns),ArrowDown:Math.min(count-1,index+columns),
        Home:0,End:count-1
      }
      if(!Object.hasOwn(positions,event.key))return
      event.preventDefault()
      select(positions[event.key],true)
    })
  })
})()

;(function watchRelease(version) {
  const marker = 'diary-refresh'
  const bookmark = 'diary-position'
  const page = () => location.pathname + location.search + location.hash
  const blocks = '.story .copy h1, .story .prose > *, .journal-rich-text > *, .entry-media, .journal-photos figure, .adjacent, #comments, .journal-announcement, article.summary'
  let pending
  let leaving = false
  let timer
  const edited = new WeakSet()
  document.addEventListener('input', event => {
    if (event.target.form) edited.add(event.target.form)
  }, true)
  document.addEventListener('reset', event => edited.delete(event.target), true)

  function busy() {
    if (document.hidden || !navigator.onLine || leaving) return true
    if (document.activeElement?.matches('input,textarea,select,[contenteditable],iframe')) return true
    if (document.querySelector('fieldset:disabled,.journal-comment-form button:disabled,.movie iframe,.inline-photo[aria-expanded="true"],.diary-update[aria-expanded="true"]')) return true
    for (const field of document.querySelectorAll('textarea,input[name="name"],input[name="email"],[contenteditable="true"]')) {
      if (field.isContentEditable ? field.textContent : field.value) {
        if (field.name === 'name' || field.name === 'email') {
          if (field.form?.elements.remember?.checked && !edited.has(field.form)) continue
        }
        return true
      }
    }
    return false
  }

  function position() {
    const nodes = Array.from(document.querySelectorAll(blocks))
    const index = nodes.findIndex(node => {
      const rect = node.getBoundingClientRect()
      return rect.height && rect.top <= innerHeight / 3 && rect.bottom > innerHeight / 3
    })
    return { path: page(), time: Date.now(), y: scrollY, index, top: nodes[index]?.getBoundingClientRect().top }
  }

  function restore() {
    const raw = sessionStorage.getItem(bookmark)
    if (!raw) return
    sessionStorage.removeItem(bookmark)
    if (performance.getEntriesByType('navigation')[0]?.type !== 'reload') return
    const saved = JSON.parse(raw)
    if (saved.path !== page() || Date.now() - saved.time > 60000) return
    const events = ['pointerdown', 'wheel', 'keydown', 'touchstart', 'input', 'pagehide']
    const resize = new ResizeObserver(move)
    function stop() {
      resize.disconnect()
      for (const name of events) removeEventListener(name, stop, true)
    }
    function move() {
      if (page() !== saved.path || document.hidden) return stop()
      const node = document.querySelectorAll(blocks)[saved.index]
      const y = node?.getClientRects().length && saved.y > 0
        ? scrollY + node.getBoundingClientRect().top - saved.top : saved.y
      if (Number.isFinite(y) && Math.abs(scrollY - y) > 1) scrollTo({top:y,behavior:'instant'})
    }
    for (const name of events) addEventListener(name, stop, {capture:true,passive:true})
    resize.observe(document.body)
    move()
    setTimeout(stop, 2500)
  }

  async function check() {
    if (busy()) return
    const path = page()
    if (pending?.path === path) return
    pending?.controller.abort()
    const controller = new AbortController()
    pending = {path,controller}
    const timeout = setTimeout(() => controller.abort(), 5000)
    try {
      const response = await fetch('/diary-version.json', {cache:'no-store',signal:controller.signal})
      if (!response.ok) return
      const current = (await response.json()).version
      if (controller.signal.aborted || path !== page() || busy()) return
      if (typeof current !== 'string' || !/^[a-f0-9]{20}$/.test(current)) return
      const key = location.pathname + ':' + current
      if (current === version) {
        if (sessionStorage.getItem(marker) === key) sessionStorage.removeItem(marker)
        return
      }
      if (sessionStorage.getItem(marker) === key) return
      sessionStorage.setItem(bookmark, JSON.stringify(position()))
      sessionStorage.setItem(marker, key)
      leaving = true
      location.reload()
    } catch {
      return
    } finally {
      clearTimeout(timeout)
      if (pending?.controller === controller) pending = null
    }
  }

  function schedule() {
    clearTimeout(timer)
    timer = setTimeout(check, 300)
  }
  addEventListener('pagehide', () => {
    clearTimeout(timer)
    pending?.controller.abort()
    pending = null
  })
  addEventListener('pageshow', schedule)
  addEventListener('online', schedule)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) schedule()
  })
  try { restore() } catch {}
  if (document.readyState === 'complete') schedule()
  return schedule
})("d78b2c69e788daf33b8f")

;(()=>{const c=document.createElement("style");c.textContent=`
 .entry-media .inline-photo[data-diary-caption]{position:relative}
 .entry-media .inline-photo[data-diary-caption]::after{content:attr(data-diary-caption);position:absolute;bottom:9px;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 20px);box-sizing:border-box;padding:7px 13px;background:rgba(24,23,38,.86);color:#fff;font:500 15px/1.45 Montserrat,sans-serif;text-align:center;white-space:normal;overflow-wrap:anywhere;border-radius:7px;opacity:0;pointer-events:none;transition:opacity .15s}
 .entry-media .inline-photo[data-diary-caption]:is(:hover,:focus-visible)::after{opacity:1}
 @media(hover:none){.entry-media .inline-photo[data-diary-caption]::after{opacity:1}}
 @media(prefers-reduced-motion:reduce){.entry-media .inline-photo[data-diary-caption]::after{transition:none}}`,document.head.append(c);let i;function n(){const s=location.pathname.match(/^\/post\/([^/]+)\/?$/)?.[1],r=document.querySelector(".entry-media");if(!s||!r)return;if(!i){i={},fetch("/photo-captions.json",{cache:"no-cache"}).then(t=>t.json()).then(t=>{t&&typeof t=="object"&&(i=t,n())}).catch(()=>{});return}const p=i[s]||{},e=r.querySelector(".inline-photo");let o="";r.querySelectorAll(".photo-picker button").forEach((t,l)=>{const d=p[l+1],a=typeof d=="string"?d.trim():"";a?t.title=a:t.removeAttribute("title"),t.getAttribute("aria-pressed")==="true"&&(o=a)}),e&&(o?(e.dataset.diaryCaption=o,e.setAttribute("aria-description",o)):(delete e.dataset.diaryCaption,e.removeAttribute("aria-description")))}new MutationObserver(n).observe(document.body,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["aria-pressed","src"]}),n()})();
