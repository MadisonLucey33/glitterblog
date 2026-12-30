import categories from './lib/categories.cjs'
import publishedAccents from './lib/post-colors.cjs'
import postStrip from './lib/post-strip.cjs'
import discovery from './lib/discovery.cjs'
import { Script } from 'node:vm'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

const cardPalette = [
  ['#E60045', '#fff', '#92002C'],
  ['#F06418', '#19111A', '#A2360B'],
  ['#EDAA12', '#19111A', '#A46504'],
  ['#65B346', '#101C14', '#367327'],
  ['#00B8B0', '#071F22', '#00736E'],
  ['#3478E5', '#080D18', '#1D489B'],
  ['#8538B5', '#fff', '#502271'],
  ['#E73991', '#170812', '#9B1857']
]

function cardColors() {
  const groups = cardPalette.map((_, i) => ['[data-accent="' + i + '"]'])
  for (const [index, post] of legacyCards.entries()) {
    if (!/^[a-z0-9-]+$/.test(post.slug)) throw new Error('Unexpected post slug')
    const link = 'a[href="/post/' + post.slug + '/"]'
    groups[index % groups.length].push(
      ':is(.strip,.recent,.adjacent) > ' + link,
      '.summary:has(> .cover' + link.slice(1) + ')'
    )
  }
  return groups.map((selectors, i) => {
    const [color, ink, edge] = cardPalette[i]
    return selectors.join(',\n') + ' { --card-color:' + color + '; --card-ink:' + ink + '; --card-edge:' + edge + '; --card-index:' + i + '; }'
  }).join('\n')
}

function installCardControls() {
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
}

// Build both the exported HTML and the React navigation with the exact
// staggered pair from "truly" in Amazon Day 1. Keep the same highlighted words.
function originalSparkle(blogNine) {
  const pair = blogNine.match(/<em class="glimmer">(<svg viewBox="0 0 20 20"[^>]*><path [^>]*><\/path><\/svg>)truly\1<\/em>/)
  if (!pair) throw new Error('Missing the original paired sparkle in Blog 9.')
  return pair[1]
}

function pairedSparkleMarkup(html, star) {
  return html.replace(/<span class="word-stars (?:honors|spectrum)">([^<]+)(?:<svg [^>]*><path [^>]*><\/path><\/svg>){6}<\/span>/g,
    (_, word) => '<span class="glimmer paired-accent">' + star + word + star + '</span>')
}

function pairedSparkleReact(code) {
  // Reuse the same icon component I() as the two-star **word** renderer.
  const first = code.indexOf('(0,r.jsxs)("span",{className:"word-stars "+')
  const end = code.indexOf(',index))}function R({text:e', first)
  if (first < 0 || end < first || !code.includes('function I(){return(0,r.jsx)("svg",{viewBox:"0 0 20 20"')) {
    throw new Error('Check the diary sparkle component.')
  }
  return code.slice(0, first) +
    '(0,r.jsxs)("span",{className:"glimmer paired-accent",children:[(0,r.jsx)(I,{}),word,(0,r.jsx)(I,{})]}' +
    code.slice(end)
}

function patchCards(code) {
  const story = 'className:"panel story"'
  code = replaceOnce(code, story, story + ',"data-accent":' + JSON.stringify(storyAccents) + '[d.slug]')
  const label = 'children:"Continue Reading"'
  if (code.split(label).length !== 3) throw new Error('Unexpected post link template')
  code = code.replaceAll(label, 'children:(0,r.jsx)("span",{className:"card-label",children:"Continue Reading"})')
  return code
}

function cardMarkup(html) {
  return html.replaceAll('>Continue Reading</a>', '><span class="card-label">Continue Reading</span></a>')
}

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

function watchRelease(version) {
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
}

function installDiary(checkVersion, bindAnnouncement) {
  bindAnnouncement()
  let previousPage = location.pathname + location.search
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

  function update() {
    const nextPage = location.pathname + location.search
    if (nextPage !== previousPage) {
      previousPage = nextPage
      checkVersion()
    }
  }

  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }

  const observer = new MutationObserver(() => {
    if (location.pathname + location.search !== previousPage) schedule()
  })
  observer.observe(document.getElementById('__next'), { childList:true, subtree:true })
  addEventListener('popstate', schedule)
  addEventListener('pageshow', schedule)
  schedule()
}

const read = path => readFileSync(path, 'utf8')
const write = (path, text) => writeFileSync(path, text)
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 20)
function openArticle() {
  const nav = performance.getEntriesByType('navigation')[0]
  if (location.hash || (nav && nav.type !== 'navigate')) return
  function position() {
    const article = document.querySelector('.journal-article-layout') || document.querySelector('#read .story img.hero') || document.querySelector('#read .story .copy')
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

const shopLabel = 'Shop CatsCraft Slime'
const shopURL = 'https://catscraft.com/'
const shopAttrs = 'href="' + shopURL + '" target="_blank" rel="noopener noreferrer"'
function shopFooter(html) {
  if (html.includes('class="catscraft-footer"')) return html
  return html.replace(/(<a href="mailto:[^"]+">[^<]+<\/a>)(?=<\/nav>)/,
    '$1<a class="catscraft-footer" ' + shopAttrs + '>' + shopLabel + '</a>')
}
function shopLinks(html) {
  if (!html.includes('class="diary-actions"')) {
    const portfolio = /<a class="push" href="[^"]+"[^>]*><span class="shadow"[^>]*><\/span><span class="edge"[^>]*><\/span><span class="front">Career Portfolio[^<]*<\/span><\/a>/
    html = html.replace(portfolio, old => '<span class="diary-actions">' + old +
      '<a class="push catscraft-shop" ' + shopAttrs + '><span class="shadow" aria-hidden="true"></span><span class="edge" aria-hidden="true"></span><span class="front">' + shopLabel + '</span></a></span>')
  }
  return shopFooter(html)
}

// Integrate Hygraph cards into the original diary list. Keep real links for
// server-rendered articles since the archived Next export has no page data for them.
function unifyPosts(code) {
  const start=code.indexOf('function useJournalFeed(')
  const end=code.indexOf('function JournalRecent(',start)
  if (start<0 || end<=start) throw Error('Check published post feed template')
  const feed=`
function useJournalFeed(){
  const [state,setState]=i.useState([]);
  i.useEffect(()=>{
    const controller=new AbortController();
    const url="/api/journal?view=feed";
    const seen=new Map();
    async function load(){
      for(let page=1;!controller.signal.aborted;page++){
        const res=await fetch(url+(page>1?"&page="+page:""),{headers:{Accept:"application/json"},signal:controller.signal});
        if(!res.ok)return;
        const data=await res.json();
        if(controller.signal.aborted||data.status!=="ready"||!Array.isArray(data.posts))return;
        const before=seen.size;
        for(const p of data.posts)seen.set(p.slug,p);
        const posts=Array.from(seen.values());
        const accent=publishedAccents(posts);
        setState(posts.map(p=>({...p,accent:accent(p.slug)})));
        if(!data.more||seen.size===before)return;
      }
    }
    load().catch(()=>{});
    return ()=>controller.abort();
  },[]);
  return state;
}
function JournalLinks(){
  return (0,r.jsx)("nav",{className:"journal-links","aria-label":"Diary archives",children:
    (0,r.jsx)("a",{href:"/announcements/",children:"Announcements"})});
}
function journalDate(date){
  return new Intl.DateTimeFormat("en-US",{dateStyle:"long",timeZone:"America/New_York"}).format(new Date(date));
}
function JournalCard({post}){
  const url=b(post);
  return (0,r.jsxs)("article",{className:"panel summary journal-live-card","data-accent":post.accent,children:[
    post.image&&(0,r.jsx)("a",{className:"cover",href:url,"data-post":post.slug,"aria-label":post.title,children:
      (0,r.jsx)("img",{src:post.image,alt:post.title,loading:"lazy",decoding:"async"})}),
    (0,r.jsxs)("div",{children:[
      (0,r.jsx)("h2",{children:(0,r.jsx)("a",{href:url,children:post.title})}),
      (0,r.jsx)(C,{date:post.date}),
      post.excerpt&&(0,r.jsx)("p",{children:post.excerpt}),
      (0,r.jsx)("a",{href:url,className:"rainbow","aria-label":"Continue reading "+post.title,children:
        (0,r.jsx)("span",{className:"card-label",children:"Continue Reading"})})
    ]})
  ]});
}
function JournalLatest({posts}){
  return posts.map(post=>(0,r.jsx)(JournalCard,{post},post.slug));
}
function LiveFeature({post,play}){
  return (0,r.jsxs)("a",{href:b(post),className:"post-strip-live","data-accent":post.accent,onClick:()=>play("pop"),children:[
    post.image&&(0,r.jsx)("img",{src:post.image,alt:"",decoding:"async",loading:"lazy"}),
    (0,r.jsx)("time",{dateTime:post.date,children:journalDate(post.date)}),
    (0,r.jsx)("strong",{children:post.title}),(0,r.jsx)(k,{})
  ]});
}
`
  code=code.slice(0,start)+publishedAccents.toString()+feed+code.slice(end)
  code=replaceOnce(code,'href:"/journal/"+encodeURIComponent(post.slug)+"/",children:[','href:b(post),"data-accent":post.accent,children:[')
  code=replaceOnce(code,'}),v(e)]})]})}function S(', '}),e.length===10?v(e):journalDate(e)]})]})}function S(')
  code=replaceOnce(code,'function S({cards:e,play:t,reading}){',
    `function S({cards:e,play:t,reading,live}){
      const [wide,setWide]=i.useState(false);
      i.useEffect(()=>{
        const mq=matchMedia("(min-width:768px)");
        const update=()=>setWide(mq.matches);
        update();
        mq.addEventListener("change",update);
        return ()=>mq.removeEventListener("change",update);
      },[]);
      const items=i.useMemo(()=>[...live.slice(wide?0:1,12),...e],[live,e,wide]);
      const first=i.useRef(null);
      i.useLayoutEffect(()=>{
        // When data arrives, scroll snap can keep the old first item in view.
        // Only reset on initial insertion, never while loading subsequent batches.
        const strip=a.current;
        const slug=items[0]?.slug;
        if(strip && first.current && slug!==first.current && strip.scrollLeft < (strip.children[1]?.offsetLeft || 0) + 2){
          strip.scrollTo({left:0,behavior:"instant"});
        }
        first.current=slug;
        window.dispatchEvent(new Event("diary-carousel"));
      },[items,e]);`)
  code=replaceOnce(code,'className:"strip",ref:a,children:e.map((e,a)=>(0,r.jsxs)(DiaryLink,',
    'className:"strip",ref:a,children:items.map((e,a)=>!e.cover?(0,r.jsx)(LiveFeature,{post:e,play:t},e.slug):(0,r.jsxs)(DiaryLink,')
  code=replaceOnce(code,'jsx)(S,{cards:t,play:u,reading:!!d})','jsx)(S,{cards:t,play:u,reading:!!d,live:allPublished})')
  code=replaceOnce(code,'journalPosts=useJournalFeed(a.find(c=>c.name===n)?.slug,!d)',
    'allPublished=useJournalFeed(),journalPosts=n?allPublished.filter(p=>p.categories?.some(c=>c.name===n)):allPublished')
  if (/Latest Posts|Browse all posts|href:"\/journal\//.test(code)) throw Error('Unexpected archive navigation in diary')
  return code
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
function openDiaryLink(router, href, link) {
  const url = new URL(href, location.href)
  const article = url.origin === location.origin && /^\\/post\\/[^/]+\\/?$/.test(url.pathname) && !url.hash
  const fromCarousel = link.closest(".featured .strip") && matchMedia("(min-width: 768px)").matches
  if (!article || fromCarousel) {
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
  let code = replaceOnce(source, 'router.push(href).catch(', 'openDiaryLink(router, href, event.currentTarget).catch(')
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
  code = unifyPosts(patchCards(patchAnnouncement(code)))
  // Next Head must keep the same metadata when a reader changes pages.
  const oldHead = "(0,r.jsxs)(s(),{children:[(0,r.jsx)(\"title\",{children:j}),(0,r.jsx)(\"meta\",{name:\"description\",content:d?.excerpt||\"Madison Lucey’s travel diary, from Pennsylvania to Seattle by way of Route 66, with photographs and stories from the road.\"})]})"
  const newHead = '(0,r.jsxs)(s(),{children:('+JSON.stringify(headRows)+')[d?.slug||n||"home"].map(([tag,props],idx)=>(0,r.jsx)(tag,props,"seo-"+idx))})'
  code = replaceOnce(code,oldHead,newHead)
  // The live Slime Life archive runs on the journal endpoint, outside the static Next router.
  for (const [factory, prefix] of [['jsx','href:"/category/"'],['jsxs','"aria-current":n===e.name?"page":void 0,href:"/category/"']]) {
    const marker='a.map(e=>(0,r.'+factory+')(DiaryLink,{'+prefix
    code=replaceOnce(code,marker,JSON.stringify(categories)+'.map(e=>(0,r.'+factory+')(e.slug==="slime-life"?"a":DiaryLink,{'+prefix)
  }

  const portfolio = 'e.portfolio&&(0,r.jsx)("a",{className:"push",href:e.portfolio,target:"_blank",rel:"noopener noreferrer",onClick:()=>u("portfolio"),children:(0,r.jsx)(c,{children:"Career Portfolio ✨"})})'
  const shop = 'href:'+JSON.stringify(shopURL)+',target:"_blank",rel:"noopener noreferrer",children:'
  code = replaceOnce(code,portfolio,'(0,r.jsxs)("span",{className:"diary-actions",children:['+portfolio+',(0,r.jsx)("a",{className:"push catscraft-shop",'+shop+'(0,r.jsx)(c,{children:'+JSON.stringify(shopLabel)+'})})]})')
  const email = code.match(/\(0,r\.jsx\)\("a",\{href:"mailto:[^"]+",children:"[^"]+"\}\)/)?.[0]
  if (!email) throw Error('Check footer email location')
  code = replaceOnce(code,email,email+',(0,r.jsx)("a",{className:"catscraft-footer",'+shop+JSON.stringify(shopLabel)+'})')
  code = pairedSparkleReact(code)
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
      className:"diary-update-message",children:[
        ...announcementParts(update.message).map((v,i)=>typeof v==="string" ? v :
          (0,r.jsx)("a",{href:v.href,target:"_blank",rel:"noopener noreferrer",children:v.text},"link-"+i)),
        ...(update.photos||[]).map((url,i)=>(0,r.jsx)("img",{
          src:url,alt:update.title+" — photo "+(i+1),loading:"lazy",decoding:"async",className:"diary-photo"
        },url))
      ]
    }),panel) : null
  ]});
}
`
  return code.slice(0,start) + announcementParts.toString() + '\n' + announcementStore.toString() + '\n' + loadAnnouncement.toString() + component + code.slice(end)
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

function installPostStrip() {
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
}

function installPostPhotos(){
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
}

function patchJournal(release) {
  const file = 'public/journal.js'
  const src = read(file)
  const comments = src.indexOf(';(function(){\n  const section=document.querySelector(\'.journal-comments\')')
  if (comments < 0) throw new Error('Unexpected journal template')
  const header = `'use strict'
;(async function(){
  ${bindAnnouncement}
  ${announcementParts}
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
`
  const result = header + src.slice(comments).split('\n;(function installCardControls()')[0] + '\n;(' + installCardControls.toString() + ')()\n'
  const publicJS=result+'\n;('+installPostStrip.toString()+')()\n;('+installPostPhotos.toString()+')()\n'+release
  new Script(publicJS)
  write(file,publicJS)
}

const legacyCards = JSON.parse(read('lib/journal-legacy.json'))
const storyAccents = Object.fromEntries(legacyCards.map((post, i) => [post.slug, i % cardPalette.length]))
// Pre-render permanent pages. New Hygraph posts have their own live sitemap.
const pages = discovery.staticPages(legacyCards,read)
const headRows = Object.fromEntries(Object.entries(pages).map(([k,p])=>[k,discovery.tags(p)]))
const byPath = new Map(Object.entries(pages).map(([k,p])=>[p.path,k]))
write('public/sitemap.xml', discovery.sitemap(['/diary-pages.xml','/journal-posts.xml'],true))
write('public/diary-pages.xml', discovery.sitemap([...byPath.keys(),'/category/slime-life/']))
write('public/robots.txt', 'User-agent: *\nAllow: /\n\nSitemap: '+discovery.absolute('/sitemap.xml')+'\n')
const star = originalSparkle(read('public/post/blog-9/index.html'))
const navigation = buildNavigation()
const shell = JSON.parse(read('lib/journal-shell.json'))
const original = readdirSync('public/_next/static/css').find(name => '/_next/static/css/' + name === shell.css)
if (!original && !shell.diaryStyle) throw new Error('Original diary stylesheet not found.')
const source = shell.diaryStyle || shell.css
const css = read('public' + source) + `
.headrow .diary-actions{display:grid;gap:13px;justify-self:end;max-width:100%}
.headrow .diary-actions .push{justify-self:stretch}
.headrow .diary-actions .front{min-width:0;padding-inline:clamp(14px,2.2vw,34px)}
@media(max-width:767px){.headrow .diary-actions{justify-self:center}}
footer .catscraft-footer{white-space:nowrap}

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
  /* All feed cards stay in the list. React omits the newest in its strip.
     Match that behavior on the server-rendered article and Slime Life page. */
  body:has(.featured) #read .layout h1.sr ~ article.summary:first-of-type {display:block}
  .live-journal .featured .strip > .post-strip-live:first-child {display:none}
}
${cardColors()}
.story[data-accent]::before {
  content: "";
  display: block;
  position: relative;
  height: 6px;
  margin-bottom: -6px;
  background: var(--card-color);
  border-radius: 7px 7px 0 0;
  pointer-events: none;
}
@media (min-width: 768px) {
  .story[data-accent]::before {
    top: -12px;
    border-radius: 3px;
  }
}
.story[data-accent] .copy > h1 {
  position: relative;
}
.story[data-accent] .copy > h1::after {
  content: "";
  position: absolute;
  left: 0;
  bottom: -13px;
  width: 3em;
  height: 4px;
  border-radius: 2px;
  background: var(--card-color);
  pointer-events: none;
}
.summary .cover {
  position: relative;
  border-radius: 9px;
}
/* Featured post lift and announcement links */
@media (prefers-reduced-motion: no-preference) {
  .featured .strip > a { transition: transform .22s ease; }
  .featured .strip > a:focus-visible { transform: translateY(-7px); }
}
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .featured .strip > a:hover { transform: translateY(-7px); }
}
.diary-update-message a[href], .journal-announcement p a[href] {
  color: #0758c5;
  text-decoration: underline;
  text-underline-offset: .15em;
  overflow-wrap: anywhere;
}
.mast .diary-update-message a[href], .headrow .diary-update-message a[href],
#announcement-body .diary-update-message a[href] { color: #91d5ff; }
.diary-update-message img.diary-photo, .journal-announcement img.diary-photo {
  display: block;
  width: auto;
  height: auto;
  max-width: min(100%, 46rem);
  max-height: 75vh;
  object-fit: contain;
  margin: 1rem auto 0;
  border-radius: 9px;
}
#journal-current-update .diary-update-message {white-space:pre-wrap; overflow-wrap:anywhere}

:is(.strip,.adjacent) > a::after,
.summary .cover::after {
  content: "";
  position: absolute;
  inset: 0;
  border: 3px solid var(--card-color,#E60045);
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px #0002;
  pointer-events: none;
}
.recent a > img,
.recent a > .journal-recent-placeholder {
  outline: 3px solid var(--card-color,#E60045);
  outline-offset: -3px;
}
.summary .rainbow {
  position: relative;
  vertical-align: baseline;
}
.summary a.rainbow,
.adjacent a > span,
.featured button {
  --lift: -5px;
  background: var(--card-edge,#92002C);
  color: var(--card-ink,#fff);
  box-shadow: 0 3px 6px #14142935;
  animation: none;
  text-shadow: none;
  isolation: isolate;
  touch-action: manipulation;
}
.summary a.rainbow::after,
.featured button::after {
  content: "";
  position: absolute;
  inset: -8px 0 0;
  border-radius: inherit;
  pointer-events: auto;
}
.summary a.rainbow:hover {
  transform: none;
}
.summary a.rainbow::before,
.adjacent a > span::before,
.featured button::before {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--card-color,#E60045);
  box-shadow: inset 0 1px 0 #ffffff55, inset 0 -1px 0 #0001;
  pointer-events: none;
}
.summary a.rainbow > .card-label,
.adjacent a > span .nav-arrow,
.featured button .nav-arrow {
  position: relative;
  display: block;
  pointer-events: none;
}
:is(.summary a.rainbow,.adjacent a > span,.featured button)::before,
:is(.summary a.rainbow,.adjacent a > span,.featured button) > :is(.card-label,.nav-arrow) {
  transform: translateY(var(--lift));
  transition: transform 180ms cubic-bezier(.18,.84,.32,1.38), filter 140ms ease;
}
@media (hover:hover) and (pointer:fine) {
  .summary a.rainbow:hover,
  .adjacent a:hover > span,
  .featured button:hover {
    --lift: -8px;
  }
  :is(.summary a.rainbow:hover,.adjacent a:hover > span,.featured button:hover)::before {
    filter: saturate(1.1);
  }
}
.summary a.rainbow[data-motion="rest"],
.adjacent a[data-motion="rest"] > span,
.featured button[data-motion="rest"] {
  --lift: -5px;
}
.summary a.rainbow[data-motion="down"],
.adjacent a[data-motion="down"] > span,
.featured button[data-motion="down"] {
  --lift: -1px;
}
:is(.summary a.rainbow,.featured button)[data-motion="down"]::before,
.adjacent a[data-motion="down"] > span::before,
:is(.summary a.rainbow,.adjacent a,.featured button)[data-motion="down"] :is(.card-label,.nav-arrow) {
  transition-duration: 45ms;
}
@keyframes card-rebound {
  0% { transform: translateY(-1px) }
  37% { transform: translateY(-12px) }
  70% { transform: translateY(-4px) }
  100% { transform: translateY(-5px) }
}
@media (prefers-reduced-motion:no-preference) {
  :is(.summary a.rainbow[data-motion="rebound"],.adjacent a[data-motion="rebound"] > span,.featured button[data-motion="rebound"])::before,
  :is(.summary a.rainbow[data-motion="rebound"],.adjacent a[data-motion="rebound"] > span,.featured button[data-motion="rebound"]) > :is(.card-label,.nav-arrow) {
    animation: card-rebound 420ms cubic-bezier(.32,.08,.46,1) both;
  }
}
:is(.featured button,.summary a.rainbow,.adjacent > a,.strip > a,.summary .cover,.recent a):focus-visible {
  outline: 3px solid #17142c;
  outline-offset: 3px;
  box-shadow: 0 0 0 4px white, 0 0 0 7px #17142c;
}
:is(.summary .cover,.strip > a):focus-visible {
  outline: 3px solid white;
  outline-offset: -7px;
}
:is(.summary .cover,.strip > a):focus-visible::after {
  box-shadow: inset 0 0 0 6px #17142c;
}
@media (prefers-reduced-motion:reduce) {
  :is(.summary a.rainbow,.adjacent a > span,.featured button)::before,
  :is(.summary a.rainbow,.adjacent a > span,.featured button) > :is(.card-label,.nav-arrow) {
    transform: translateY(-5px);
    transition: none;
  }
  .adjacent a > span,.featured button { transition: none }
  .strip { scroll-behavior: auto }
}
.mast .headrow .diary-nav {
  grid-template-columns: auto auto auto;
  justify-content:center;
  column-gap:clamp(10px,1.4vw,22px);
}
.mast .headrow .diary-nav .home {grid-column:1 / -1;grid-row:1;justify-self:center}
.mast .headrow .diary-nav a:not(.home){grid-row:2;min-width:0;justify-self:center}
@media(max-width:1100px) and (min-width:1024px){
 .mast .headrow .diary-nav{font-size:14px;column-gap:10px}
}
@media(max-width:380px){.mast .headrow .diary-nav{font-size:14px;column-gap:12px}}
/* The original twinkle applies to the two SVGs. Preserve the surrounding type. */
.glimmer.paired-accent { color:inherit; font:inherit; }

.live-journal .journal-page:has(.slime-layout){padding-top:0}
.slime-layout>div,.slime-layout .sidebar,.slime-layout .recent a>span{min-width:0}

/* Keep the original .notes, .write and .prompt styles. Remove just the extra
   spacing and full-width checkbox that the live form previously inherited. */
#comments.journal-comments{margin:32px 0 0;padding:0}
#comments .notes .journal-comment-form{display:block;margin:0}
#comments .notes .journal-comment-form label{display:flex;gap:7px;font-weight:inherit}
#comments .notes .journal-comment-form input[type=checkbox]{width:auto;padding:0}
#comments .notes .journal-comment-form button[hidden]{display:none}
#comments .journal-comment-list article{padding-bottom:0;border-bottom:0}
#comments .journal-comment-list article:first-child{padding-top:0}
#comments .journal-comment-list article p{margin:12px 0 20px}
#comments .notes .journal-comment-form textarea{background:#f3f4f6;border:0;color:#1f2937;padding:10px 16px}

.journal-article-layout .jump-comments {margin-left:auto;flex-shrink:0}
/* The original phone rule hid the author inside a story. Keep Madison and
   the calendar together, with the topic and Comments on their own row. */
@media (max-width:767px) {
  .journal-article-layout .story-byline {display:grid;grid-template-columns:auto 1fr;gap:8px;font-size:14px}
  .journal-article-layout .story-byline .meta {display:contents}
  .journal-article-layout .story-byline .byline {display:flex;gap:6px;color:#34435c}
  .journal-article-layout .story-byline .byline img {width:22px;height:22px}
  .journal-article-layout .story-byline time {justify-self:end;color:#34435c}
  .journal-article-layout .jump-comments {grid-column:2;justify-self:end}
}
@media (max-width:359px) {
  .layout .journal-live-card .meta {gap:8px;font-size:12px}
  .layout .journal-live-card .byline {gap:6px}
  .layout .journal-live-card .meta time svg {width:19px}
  .journal-article-layout .story-byline {font-size:12px;column-gap:4px}
  .journal-article-layout .story-byline time {gap:3px}
  .journal-article-layout .story-byline time svg {width:19px}
}
.journal-rich-text > :is(h2,h3,h4,h5,h6).heading {margin:0 0 30px;color:#2c0b8e;font-size:20px;font-weight:800}
/* Published Hygraph posts share the original diary's story/sidebar grid. */
.live-journal .layout.journal-article-layout{max-width:none;margin:0;overflow-wrap:anywhere}
.journal-article-layout>div,.journal-article-layout .sidebar,.journal-article-layout .recent a>span{min-width:0}
.live-journal .journal-article-layout .story .copy{padding:0}
.live-journal .journal-article-layout .story img.hero{max-height:none;height:auto;background:none}
.live-journal .journal-article-layout .story h1{margin:0}
.journal-article-layout .post-topics a{color:#084db1;text-decoration:underline;text-underline-offset:3px}
.journal-article-layout .adjacent{margin-top:32px}
.journal-article-layout .inline-photo{--ratio:1.5;--source:100%}
.journal-article-layout .inline-photo:not([aria-expanded=true])>img{max-height:var(--limit);object-fit:contain}
.journal-article-layout .journal-rich-text{overflow-x:auto}
.journal-article-layout .photo-picker:has(>button:nth-child(5):last-child){grid-template-columns:repeat(5,minmax(0,1fr));gap:clamp(8px,2vw,24px)}
@media(max-width:767px){.live-journal .journal-article-layout .story .copy{padding:0 21px}}
/* Keep longer live headlines clear of the original fixed byline. */
.featured .strip > .post-strip-live { padding-block: 20px 54px; }
.featured .post-strip-live strong { text-wrap: balance; }
@media(min-width:1024px) and (max-width:1180px) {
  .featured .strip > .post-strip-live { padding-inline: 25px; }
  .featured .post-strip-live strong { font-size: 16px; }
}


.live-journal .journal-page:has(.journal-article-layout){padding-top:0}
.journal-article-layout{scroll-margin-top:clamp(44px,10vh,108px)}
#read .layout h1.sr ~ article.summary.journal-live-card:first-of-type { display:block }
#read .layout .journal-live-card > .cover > img {max-height:none}
#read .layout .cover[data-post="catscraft-slime-claw-machine"] img{object-position:50% 23%}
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
  // Preserve the original SVG arrows and selected state in both navigation lists.
  html = html.replace(/<nav class="(?:diary-nav|panel categories)"[^>]*>[\s\S]*?<\/nav>/g, nav => {
    const pattern = /(?:<a [^>]*href="\/category\/[a-z0-9-]+\/"[^>]*>[\s\S]*?<\/a>)+/
    const links = nav.match(pattern)?.[0]
    if (!links) throw Error('Expected diary category links')
    const icon = links.match(/<svg [\s\S]*?<\/svg>/)?.[0] || ''
    const current = links.match(/<a [^>]*aria-current="page"[^>]*>/)?.[0] || ''
    return nav.replace(pattern, categories.map(({slug,name}) => {
      const url = '/category/'+slug+'/'
      const selected = current.includes(url) ? ' aria-current="page"' : ''
      return '<a href="'+url+'"'+selected+'>'+icon+name+'</a>'
    }).join(''))
  })
  return shopLinks(html)
}
function preparePage(html) {
  html=html.replace('<a href="/journal/">All Posts</a><span aria-hidden="true">·</span>','')
  return withoutTagline(clean(prepareHeader(html))).replace(/(<\/a>)<p>[^<]*<\/p>(?=<nav class="journal-links")/, '$1')
}

const homepage = preparePage(read('public/index.html'))
if (!homepage.includes(shell.css) || !homepage.includes('class="featured"')) {
  throw new Error('Check the diary homepage and stylesheet before publishing.')
}
const version = digest([process.env.VERCEL_GIT_COMMIT_SHA, homepage.replaceAll(shell.css, source), css, JSON.stringify(headRows), read('diary.mjs')].join('\n'))
const script = '/diary-' + version + '.js'
const watcher = '(' + watchRelease.toString() + ')(' + JSON.stringify(version) + ')'
patchJournal('\n;' + watcher + '\n')
write('public' + style, css)
write('public' + script, '(' + installDiary.toString() + ')(' + watcher + ',' + bindAnnouncement.toString() + ')\n;(' + installCardControls.toString() + ')()\n')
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
  if (name === 'analytics-notice.html') {
    const notice = read(file).replace(/<script data-release>[\s\S]*?<\/script>/g, '')
    write(file, notice.replace('</html>', '<script data-release>' + watcher + '</script></html>'))
    continue
  }
  const html = pairedSparkleMarkup(cardMarkup(preparePage(read(file))),star)
  if (!html.includes(shell.css) || !html.includes('id="__next"')) continue
  let page = html.replace(/diary-nav-[a-f0-9]{20}\.js/g, navigation.original).replaceAll(navigation.original, navigation.file)
  page = page.replace(/\/(?:_buildManifest|_diary-[a-f0-9]{20})\.js"/, '/' + navigation.routeFile + '"')
  if (name.startsWith('post/') && page.includes('<article class="panel story">')) {
    const accent = storyAccents[name.split('/')[1]]
    if (!Number.isInteger(accent)) throw new Error('Unknown article: ' + name)
    page = replaceOnce(page, '<article class="panel story">', '<article class="panel story" data-accent="' + accent + '">')
  }
  if (page.includes('class="strip"')) page = prioritizeCover(page, name.startsWith('post/'))
  if (name.startsWith('post/') && !page.includes('data-entry>')) page = page.replace('</head>', entry + '</head>')
  const key = byPath.get('/'+name.replace(/index\.html$/,''))
  if(key) {
    const originalHead = page.match(/<title data-next-head="">[^<]*<\/title><meta name="description" content="[^"]*" data-next-head=""\/>(?:<link rel="canonical"[^>]* data-next-head=""\/>[\s\S]*?<script type="application\/ld\+json" data-next-head="">[^<]*<\/script>)?/)?.[0]
    if(!originalHead) throw Error('Check search metadata for '+name)
    page = replaceOnce(page,originalHead,discovery.render(headRows[key],true))
  }
  write(file, page.replaceAll(shell.css, style).replace('</body>', '<script defer src="' + script + '"></script></body>'))
}
write('lib/journal-shell.json', JSON.stringify({ ...shell, star, postStrip:postStrip.buildStrip(read('public/post/blog-11/index.html')), footer:shopFooter(shell.footer), diaryStyle: source, css: style }))
const template = 'api/journal.js'
let content = cardMarkup(read(template))
const brandPattern = /<a class="brand" href="\/">[\s\S]*?<\/a>/
const brand = homepage.match(brandPattern)?.[0]
if (!brand || !brandPattern.test(content)) throw new Error('Missing diary brand')
const dynamic = prepareHeader(content).replace(/src="\/journal\.js(?:\?v=[a-f0-9]+)?"/, 'src="/journal.js?v=' + digest(read('public/journal.js')) + '"').replace(brandPattern, () => brand.replaceAll("'", "&#39;")).replace(/(<div id="journal-current-update">)<p>[^<]*<\/p>/, '$1')
const journalPage = dynamic.includes('data-entry>') ? dynamic :
  replaceOnce(dynamic, '</head>', "' + (content.includes('journal-article-layout') ? " + JSON.stringify(entry) + " : '') + '</head>")
if (journalPage !== read(template)) write(template, journalPage)

const library = 'lib/journal.js'
const helpers = read(library)
if (!helpers.includes('fetchpriority="high"')) {
  write(library, replaceOnce(helpers, `return '<img class="'+escape(cls)`, `return '<img '+(eager?'fetchpriority="high" ':'')+'class="'+escape(cls)`))
}
