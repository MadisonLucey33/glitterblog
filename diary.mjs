import { Script } from 'node:vm'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

function installDiary(version) {
  const home = () => location.pathname === '/' || location.pathname === '/index.html'
  let checking = false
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

  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] })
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

const navigation = buildNavigation()
const shell = JSON.parse(read('lib/journal-shell.json'))
const original = readdirSync('public/_next/static/css').find(name => '/_next/static/css/' + name === shell.css)
if (!original && !shell.diaryStyle) throw new Error('Original diary stylesheet not found.')
const source = shell.diaryStyle || shell.css
const css = read('public' + source) + `
#read .story { min-height: 100svh; }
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

function preparePage(html) {
  return withoutTagline(clean(html)).replace(/(<\/a>)<p>[^<]*<\/p>(?=<nav class="journal-links")/, '$1')
}

const homepage = preparePage(read('public/index.html'))
if (!homepage.includes(shell.css) || !homepage.includes('class="featured"')) {
  throw new Error('Check the diary homepage and stylesheet before publishing.')
}
const version = digest([process.env.VERCEL_GIT_COMMIT_SHA, homepage.replaceAll(shell.css, source), css, read('diary.mjs')].join('\n'))
const script = '/diary-' + version + '.js'
write('public' + style, css)
write('public' + script, '(' + installDiary.toString() + ')(' + JSON.stringify(version) + ')\n')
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
  if (name.startsWith('post/') && !page.includes('data-entry>')) page = page.replace('</head>', entry + '</head>')
  write(file, page.replaceAll(shell.css, style).replace('</body>', '<script defer src="' + script + '"></script></body>'))
}
write('lib/journal-shell.json', JSON.stringify({ ...shell, diaryStyle: source, css: style }))
const template = 'api/journal.js'
const content = read(template)
const dynamic = content.replace(/(<div id="journal-current-update">)<p>[^<]*<\/p>/, '$1')
const journalPage = dynamic.includes('data-entry>') ? dynamic :
  replaceOnce(dynamic, '</head>', "' + (content.includes('journal-article-layout') ? " + JSON.stringify(entry) + " : '') + '</head>")
if (journalPage !== content) write(template, journalPage)
