import { Script } from 'node:vm'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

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

function installDiary(version, bindAnnouncement) {
  bindAnnouncement()
  const home = () => location.pathname === '/' || location.pathname === '/index.html'
  let checking = false
  let requestedCover

  function prepareCover(event) {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const link = event.target.closest?.('a[href]')
    if (!link || link.origin !== location.origin || link.hash || !link.pathname.startsWith('/post/')) return
    const data = window.__NEXT_DATA__?.props?.pageProps
    const slug = link.pathname.split('/')[2]
    const card = data?.cards?.find(item => item.slug === slug)
    const image = data?.images?.[card?.cover]
    if (!image || requestedCover?.dataset.cover === image.file) return
    const hint = document.createElement('link')
    hint.rel = 'preload'
    hint.as = 'image'
    hint.fetchPriority = 'high'
    hint.dataset.cover = image.file
    if (image.width > image.smallWidth && 'imageSrcset' in hint) {
      const sources = [[image.small, image.smallWidth], [image.medium, image.mediumWidth], [image.file, image.width]]
      hint.imageSizes = '(max-width: 960px) 100vw, min(65vw, 1040px)'
      hint.imageSrcset = sources.filter(([file]) => file).map(([file, width]) => '/media/' + file + ' ' + width + 'w').join(', ')
    } else if (image.width > image.smallWidth) {
      return
    } else {
      hint.href = '/media/' + image.file
    }
    requestedCover?.remove()
    requestedCover = hint
    document.head.append(hint)
  }

  if (!navigator.connection?.saveData && !/2g/.test(navigator.connection?.effectiveType || '')) {
    document.addEventListener('pointerdown', prepareCover, { passive: true, capture: true })
  }
  let frame
  let wasHome = home()

  async function checkVersion() {
    if (checking || !home() || document.hidden || !navigator.onLine) return
    if (document.querySelector('textarea:focus, input:focus, [contenteditable="true"]:focus')) return
    checking = true
    try {
      const response = await fetch('/diary-version.json', { cache: 'no-store' })
      if (!response.ok) return
      const current = (await response.json()).version
      if (!home() || !/^[a-f0-9]{20}$/.test(current) || current === version) return
      const key = 'diary-refresh'
      if (sessionStorage.getItem(key) === current) return
      sessionStorage.setItem(key, current)
      location.reload()
    } catch {
      return
    } finally {
      checking = false
    }
  }

  function update() {
    if (home() && !wasHome) checkVersion()
    wasHome = home()
    if (wasHome) {
      const first = document.querySelector('.featured .strip > a')
      const card = document.querySelector('#read .layout h1.sr ~ article.summary')
      if (card) {
        const link = card.querySelector('a.cover')
        const match = !!first && !!link && first.pathname === link.pathname
        if (card.dataset.featuredMatch !== String(match)) card.dataset.featuredMatch = String(match)
      }
    }
  }

  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }

  const observer = new MutationObserver(records => {
    if (home() !== wasHome) return schedule()
    if (!wasHome) return
    if (records.some(({target}) => target.matches?.('#__next, #read, .layout, .layout > div, .featured, .strip, .strip > a, article.summary, a.cover'))) schedule()
  })
  observer.observe(document.getElementById('__next'), { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] })
  addEventListener('popstate', schedule)
  addEventListener('pageshow', event => {
    schedule()
    if (event.persisted) checkVersion()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkVersion()
  })
  schedule()
}

const read = path => readFileSync(path, 'utf8')
const write = (path, text) => writeFileSync(path, text)
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 20)
function openArticle() {
  const nav = performance.getEntriesByType('navigation')[0]
  if (location.hash || (nav && nav.type !== 'navigate')) return
  function position() {
    const article = document.querySelector('#read .story img.hero') || document.querySelector('#read .story .copy')
    if (!article) return
    observer.disconnect()
    article.scrollIntoView({ block: 'start', behavior: 'instant' })
  }
  const observer = new MutationObserver(position)
  observer.observe(document.documentElement, { childList: true, subtree: true })
  document.addEventListener('DOMContentLoaded', () => observer.disconnect(), { once: true })
  position()
}

const entry = '<script data-entry>(' + openArticle.toString() + ')()</script>'

function replaceOnce(text, marker, replacement) {
  if (text.split(marker).length !== 2) throw new Error('Unexpected diary template: ' + marker)
  return text.replace(marker, () => replacement)
}

function buildNavigation() {
  const folder = 'public/_next/static/chunks/'
  const candidates = readdirSync(folder).filter(file => /^243-[a-f0-9]+\.js$/.test(file))
  if (candidates.length !== 1) throw new Error('Check the shared diary chunk before publishing.')
  const original = candidates[0]
  const source = read(folder + original)
  const link = 'function DiaryLink('
  const component = 'function _({site:e,cards:t,categories:a,category:n,post:d,images:h}){'
  const helpers = `
let articleDestination = null
function openDiaryLink(router, href) {
  const url = new URL(href, location.href)
  const article = url.origin === location.origin && /^\\/post\\/[^/]+\\/?$/.test(url.pathname) && !url.hash
  if (!article) {
    articleDestination = null
    return router.push(href)
  }
  const target = url.pathname.replace(/\\/$/, "")
  if (target === location.pathname.replace(/\\/$/, "") && !location.hash) {
    document.querySelector("#read .story img.hero")?.scrollIntoView({ block: "start", behavior: "instant" })
    return Promise.resolve(true)
  }
  articleDestination = target
  return router.push(href, undefined, { scroll: false }).finally(() => {
    if (articleDestination === target) articleDestination = null
  })
}

function useArticlePosition(slug) {
  i.useLayoutEffect(() => {
    if (!slug || !articleDestination || location.hash) return
    if (location.pathname.replace(/\\/$/, "") !== articleDestination) return
    articleDestination = null
    document.querySelector("#read .story img.hero")?.scrollIntoView({ block: "start", behavior: "instant" })
  }, [slug])
}
`
  let code = replaceOnce(source, 'router.push(href).catch(', 'openDiaryLink(router, href).catch(')
  code = replaceOnce(code, link, helpers + link)
  code = replaceOnce(code, component, component + 'useArticlePosition(d?.slug);')
  code = replaceOnce(code, 'function S({cards:e,play:t})', 'function S({cards:e,play:t,reading})')
  code = replaceOnce(code, 'jsx)(S,{cards:t,play:u})', 'jsx)(S,{cards:t,play:u,reading:!!d})')
  code = replaceOnce(code, 'eager:a<5', 'eager:!reading&&a===0,fetchPriority:!reading&&a===0?"high":"low"')
  code = replaceOnce(code, 'alt:d.title,className:"hero"', 'alt:d.title,className:"hero",fetchPriority:"high"')
  code = replaceOnce(code, 'id:e.preview,eager:0===t', 'id:e.preview,eager:false')
  code = replaceOnce(code, 'e.showCarousel&&t.length>1&&', '(0,r.jsx)("div",{id:"announcement-body"}),e.showCarousel&&t.length>1&&')
  code = replaceOnce(code, 'DiaryAnnouncement,{fallback:e.tagline}', 'DiaryAnnouncement,{route:d?.slug||n||"/"}')
  const main = readdirSync(folder).find(name => /^main-[a-f0-9]+\.js$/.test(name))
  if (!main || !read(folder + main).includes('a=r(8465),o=({children:e,type:t})')) {
    throw new Error('Check the React portal module for this export.')
  }
  code = patchAnnouncement(code)
  new Script(code)
  const file = 'diary-nav-' + digest(code) + '.js'
  write(folder + file, code)
  const manifest = read('public/index.html').match(/src="(\/_next\/static\/[^/]+\/)_(?:buildManifest|diary-[a-f0-9]{20})\.js"/)
  if (!manifest) throw new Error('Missing Next.js page manifest.')
  const directory = 'public' + manifest[1]
  const routes = replaceOnce(read(directory + '_buildManifest.js'), original, file)
  const routeFile = '_diary-' + digest(routes) + '.js'
  write(directory + routeFile, routes)
  return { original, file, routeFile }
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

function patchAnnouncement(code) {
  const start = code.indexOf('function DiaryAnnouncement(')
  const end = code.indexOf('function useJournalFeed(', start)
  if (start < 0 || end < start) throw new Error('Unexpected announcement component')
  const component = `
function DiaryAnnouncement({route}){
  const [openedOn,setOpenedOn] = i.useState(null);
  const expanded = openedOn === route;
  i.useEffect(()=>{if(openedOn && !expanded)setOpenedOn(null)},[openedOn,expanded]);
  const [update,setUpdate] = (0,i.useState)(null);
  (0,i.useLayoutEffect)(()=>{
    setUpdate(announcementStore());
    let active=true, pending=false, checked=0;
    const controller=new AbortController();
    async function refresh(){
      if(!active || pending || Date.now()-checked<30000)return;
      pending=true;
      try {
        const item=await loadAnnouncement(controller.signal);
        if(active){
          checked=Date.now();
          setUpdate(previous => previous?.title === item?.title &&
            previous?.message === item?.message &&
            previous?.publishedAt === item?.publishedAt ? previous : item);
        }
      }catch{}
      finally{pending=false}
    }
    function visible(){if(!document.hidden)refresh()}
    refresh();
    window.addEventListener('focus',refresh);
    window.addEventListener('online',refresh);
    document.addEventListener('visibilitychange',visible);
    return ()=>{
      active=false;
      controller.abort();
      window.removeEventListener('focus',refresh);
      window.removeEventListener('online',refresh);
      document.removeEventListener('visibilitychange',visible);
    };
  },[]);
  if(!update)return null;
  const date = new Intl.DateTimeFormat("en-US",{dateStyle:"long",timeZone:"America/New_York"}).format(new Date(update.publishedAt));
  const panel = document.getElementById("announcement-body");
  return (0,r.jsxs)(r.Fragment,{children:[
    (0,r.jsxs)("button",{type:"button",className:"diary-update","aria-expanded":expanded,
      "aria-controls":"announcement-body",onClick:()=>setOpenedOn(expanded?null:route),children:[
        (0,r.jsx)("span",{className:"diary-update-title",children:update.title}),
        " \\u00b7 ",
        (0,r.jsx)("time",{dateTime:update.publishedAt,children:date})
    ]}),
    expanded && panel ? a(8465).createPortal((0,r.jsx)("div",{
      className:"diary-update-message",children:update.message
    }),panel) : null
  ]});
}
`
  return code.slice(0,start) + announcementStore.toString() + '\n' + loadAnnouncement.toString() + component + code.slice(end)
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

function patchJournal() {
  const file = 'public/journal.js'
  const src = read(file)
  const comments = src.indexOf(';(function(){\n  const section=document.querySelector(\'.journal-comments\')')
  if (comments < 0) throw new Error('Unexpected journal template')
  const header = `'use strict'
;(async function(){
  ${bindAnnouncement}
  ${announcementStore}
  ${loadAnnouncement}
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
  button.append(title,' \\u00b7 ',time)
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
    if (message.textContent !== item.message) message.textContent = item.message
    if (!button.isConnected) container.append(button)
  }
  show(announcementStore())
  try { show(await loadAnnouncement()) } catch {}
})()
`
  const result = header + src.slice(comments)
  new Script(result)
  write(file,result)
}

patchJournal()
const navigation = buildNavigation()
const shell = JSON.parse(read('lib/journal-shell.json'))
const original = readdirSync('public/_next/static/css').find(name => '/_next/static/css/' + name === shell.css)
if (!original && !shell.diaryStyle) throw new Error('Original diary stylesheet not found.')
const source = shell.diaryStyle || shell.css
const css = read('public' + source) + `
.mast .wave {
  pointer-events: none;
}
#announcement-body {
  display: flow-root;
}
#announcement-body:empty {
  display: none;
}
#announcement-body .diary-update-message {
  margin: 16px 0 0;
  max-width: 76ch;
  font-size: clamp(12px, 1.24vw, 16px);
}
.headrow button.diary-update {
  display: block;
  padding: 2px 0;
  min-height: 32px;
  background: transparent;
  text-align: left;
  text-underline-offset: 3px;
}
.headrow button.diary-update::before {
  content: "";
  display: inline-block;
  border: .35em solid transparent;
  border-left-color: currentColor;
  vertical-align: .02em;
}
.headrow button.diary-update[aria-expanded="true"]::before {
  transform: rotate(90deg);
  transform-origin: 25% 50%;
}
.headrow button.diary-update:hover .diary-update-title {
  text-decoration: underline;
}
.headrow button.diary-update:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}
.headrow .journal-links a[href="/journal/"],
.headrow .journal-links a[href="/journal/"] + span {
  display: none;
}
.headrow .journal-links a[href="/announcements/"] {
  min-width: 9em;
}
.headrow .diary-nav a {
  justify-content: center;
  white-space: nowrap;
}
.headrow .diary-nav a:first-child {
  min-width: 4.12em;
}
.headrow .diary-nav a:nth-child(2) {
  min-width: 3.55em;
}
.headrow .diary-nav .home {
  min-width: 6em;
}
.headrow .push .front {
  box-sizing: content-box;
  min-width: 9.8em;
}
.mast .headrow {
  position: relative;
  --name-size: clamp(28.6px, 2.882vw, 37.4px);
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  column-gap: 16px;
}
.mast .headrow .brand > span {
  flex-basis: 100%;
}
.headrow .brand strong,
.headrow .diary-nav .home {
  font-size: var(--name-size);
  font-weight: 700;
  line-height: 1.1;
  letter-spacing: normal;
  text-shadow: 1px 1px #000;
}
.headrow .push {
  justify-self: end;
}
.headrow .diary-nav {
  display: grid;
  grid-template-columns: 1fr 1fr;
  justify-items: center;
  gap: 4px 12px;
}
.headrow .diary-nav .home {
  grid-area: 1 / 1 / 2 / -1;
  white-space: nowrap;
}
@media (max-width: 1023px) {
  .mast .headrow {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .headrow .diary-nav {
    grid-column: 1 / -1;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    column-gap: 8px;
  }
  .headrow .diary-nav .home {
    grid-column: 2;
  }
  .headrow .diary-nav a:first-child {
    justify-self: end;
  }
  .headrow .diary-nav a:nth-child(2) {
    justify-self: start;
  }
}
@media (max-width: 767px) {
  .mast .headrow {
    grid-template-columns: minmax(0, 1fr);
  }
  .headrow .push {
    justify-self: center;
  }
}
@media (max-width: 440px) {
  .mast .headrow {
    --name-size: min(28.6px, 7.5vw);
  }
}
#read .story { min-height: 100svh; }
@media (min-width: 768px) {
  #read .story img.hero {
    scroll-margin-top: 16px;
  }
}
.headrow .brand + p,
#journal-current-update > p {
  display: none;
}
.headrow .brand + .journal-links {
  margin-top: 46px;
}
#journal-current-update {
  display: flow-root;
  min-height: 40px;
}
@media (max-width: 640px) {
  .headrow .brand + .journal-links {
    margin-top: 44px;
  }
}
@media (max-width: 767px) {
  body:has(.featured) #read .layout h1.sr ~ article.summary:first-of-type:not(.journal-live-card):not([data-featured-match="false"]),
  #read .layout h1.sr ~ article.summary[data-featured-match="true"] {
    display: none;
  }
  #read .layout h1.sr ~ article.summary[data-featured-match="true"] + article.summary {
    margin-top: 0;
  }
  body:has(.featured) #read .layout h1.sr ~ article.summary:first-of-type[data-featured-match="false"] {
    display: block;
  }
}
`
const style = '/diary-' + digest(css) + '.css'
const clean = html => html.replace(/<script defer src="\/diary-[a-f0-9]{20}\.js"><\/script>/g, '')
function withoutTagline(text) {
  return text.replace(/("pageProps":\{"site":\{[^{}]*?"tagline":)"(?:[^"\\]|\\.)*"/, '$1""')
}

function prioritizeCover(html, article) {
  if (html.includes('data-cover-preload')) return html
  const images = []
  let page = html.replace(/<link rel="preload" as="image"[^>]*>/g, tag => {
    images.push(tag)
    return ''
  })
  if (!images.length) return html
  const primary = article ? html.match(/<img class="hero"[^>]*>/)?.[0] : html.match(/<div class="strip">.*?(<img [^>]*>)/)?.[1]
  const asset = primary?.match(/srcset="([^"]+)"/i)?.[1] || primary?.match(/src="([^"]+)"/)?.[1]
  const lead = images.find(tag => asset && tag.includes('"' + asset + '"'))
  if (!lead) throw new Error('Check the cover image preload.')
  const hint = lead.replace('<link ', '<link data-cover-preload fetchpriority="high" ')
  const opening = '<div class="strip">'
  const start = page.indexOf(opening)
  const end = page.indexOf('</div>', start)
  if (start < 0 || end < 0) throw new Error('Check carousel markup before publishing.')
  let index = 0
  const carousel = page.slice(start, end).replace(/<img [^>]*>/g, tag => {
    if (!tag.includes('sizes="(max-width: 640px)')) return tag
    const first = index++ === 0 && !article
    const priority = first ? 'high' : 'low'
    return tag.replace('<img ', '<img fetchpriority="' + priority + '" ')
      .replace('loading="eager"', first ? 'loading="eager"' : 'loading="lazy"')
  })
  page = page.slice(0, start) + carousel + page.slice(end)
  if (!article) page = page.slice(0, start + carousel.length) + page.slice(start + carousel.length).replace('loading="eager"', 'loading="lazy"')
  if (article) page = replaceOnce(page, '<img class="hero"', '<img fetchpriority="high" class="hero"')
  return replaceOnce(page, '<title', hint + '<title')
}

const fontHints = [700,600,400].map(weight =>
  '<link rel="preload" href="/fonts/montserrat-latin-' + weight + '-normal.woff2" as="font" type="font/woff2" crossorigin="anonymous">'
).join('')
const region = '<div id="announcement-body"></div>'
function prepareHeader(html) {
  if (!html.includes('class="headrow"')) return html
  if (!html.includes('id="announcement-body"')) {
    const end = '</span></a></div>'
    const start = html.indexOf('class="headrow"')
    const index = html.indexOf(end, html.indexOf('class="push"', start))
    if (index < start) throw new Error('Check the navigation structure')
    html = html.slice(0,index+end.length) + region + html.slice(index+end.length)
  }
  if (!html.includes(fontHints)) html = html.replace('<link rel="stylesheet"', fontHints + '<link rel="stylesheet"')
  return html
}
function preparePage(html) {
  return withoutTagline(clean(prepareHeader(html))).replace(/(<\/a>)<p>[^<]*<\/p>(?=<nav class="journal-links")/, '$1')
}

const homepage = preparePage(read('public/index.html'))
if (!homepage.includes(shell.css) || !homepage.includes('class="featured"')) {
  throw new Error('Check the diary homepage and stylesheet before publishing.')
}
const version = digest([process.env.VERCEL_GIT_COMMIT_SHA, homepage.replaceAll(shell.css, source), css, read('diary.mjs')].join('\n'))
const script = '/diary-' + version + '.js'
write('public' + style, css)
write('public' + script, '(' + installDiary.toString() + ')(' + JSON.stringify(version) + ',' + bindAnnouncement.toString() + ')\n')
write('public/diary-version.json', JSON.stringify({ version }))

for (const name of readdirSync('public', { recursive: true })) {
  const file = 'public/' + name
  if (name.startsWith('_next/data/') && name.endsWith('.json')) {
    const data = read(file)
    const updated = withoutTagline(data)
    if (updated !== data) write(file, updated)
    continue
  }
  if (!name.endsWith('.html')) continue
  const html = preparePage(read(file))
  if (!html.includes(shell.css) || !html.includes('id="__next"')) continue
  let page = html.replace(/diary-nav-[a-f0-9]{20}\.js/g, navigation.original).replaceAll(navigation.original, navigation.file)
  page = page.replace(/\/(?:_buildManifest|_diary-[a-f0-9]{20})\.js"/, '/' + navigation.routeFile + '"')
  if (page.includes('class="strip"')) page = prioritizeCover(page, name.startsWith('post/'))
  if (name.startsWith('post/') && !page.includes('data-entry>')) page = page.replace('</head>', entry + '</head>')
  write(file, page.replaceAll(shell.css, style).replace('</body>', '<script defer src="' + script + '"></script></body>'))
}
write('lib/journal-shell.json', JSON.stringify({ ...shell, diaryStyle: source, css: style }))
const template = 'api/journal.js'
const content = read(template)
const brandPattern = /<a class="brand" href="\/">[\s\S]*?<\/a>/
const brand = homepage.match(brandPattern)?.[0]
if (!brand || !brandPattern.test(content)) throw new Error('Missing diary brand')
const dynamic = prepareHeader(content).replace(/src="\/journal\.js(?:\?v=[a-f0-9]+)?"/, 'src="/journal.js?v=' + digest(read('public/journal.js')) + '"').replace(brandPattern, () => brand.replaceAll("'", "&#39;")).replace(/(<div id="journal-current-update">)<p>[^<]*<\/p>/, '$1')
const journalPage = dynamic.includes('data-entry>') ? dynamic :
  replaceOnce(dynamic, '</head>', "' + (content.includes('journal-article-layout') ? " + JSON.stringify(entry) + " : '') + '</head>")
if (journalPage !== content) write(template, journalPage)

const library = 'lib/journal.js'
const helpers = read(library)
if (!helpers.includes('fetchpriority="high"')) {
  write(library, replaceOnce(helpers, `return '<img class="'+escape(cls)`, `return '<img '+(eager?'fetchpriority="high" ':'')+'class="'+escape(cls)`))
}
