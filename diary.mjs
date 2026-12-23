import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'

function installDiary(version) {
  const home = () => location.pathname === '/' || location.pathname === '/index.html'
  let checking = false
  let pending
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
    if (!pending || pending.path !== location.pathname || performance.now() > pending.until) return
    const photo = document.querySelector('#read .story img.hero')
    if (!photo || photo === pending.previous) return
    pending = null
    photo.scrollIntoView({ block: 'start', behavior: 'instant' })
  }

  function schedule() {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(update)
  }

  document.addEventListener('click', event => {
    pending = null
    const link = event.target.closest?.('a[href]')
    if (!link || link.origin !== location.origin || link.hash || link.target || link.hasAttribute('download')) return
    if (!/^\/(post|journal)\/[^/]+\/?$/.test(link.pathname) || !link.querySelector('img')) return
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (link.pathname.startsWith('/journal/')) {
      link.hash = 'entry-photo'
      return
    }
    pending = {
      path: link.pathname,
      previous: document.querySelector('#read .story img.hero'),
      until: performance.now() + 15000
    }
  }, true)

  const observer = new MutationObserver(schedule)
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] })
  addEventListener('popstate', () => { pending = null; schedule() })
  addEventListener('pageshow', event => {
    schedule()
    if (event.persisted) checkVersion()
  })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkVersion()
  })
  update()
}

const read = path => readFileSync(path, 'utf8')
const write = (path, text) => writeFileSync(path, text)
const digest = text => createHash('sha256').update(text).digest('hex').slice(0, 20)
const shell = JSON.parse(read('lib/journal-shell.json'))
const original = readdirSync('public/_next/static/css').find(name => '/_next/static/css/' + name === shell.css)
if (!original && !shell.diaryStyle) throw new Error('Original diary stylesheet not found.')
const source = shell.diaryStyle || shell.css
const css = read('public' + source) + `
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
  write(file, html.replaceAll(shell.css, style).replace('</body>', '<script defer src="' + script + '"></script></body>'))
}
write('lib/journal-shell.json', JSON.stringify({ ...shell, diaryStyle: source, css: style }))
const template = 'api/journal.js'
const content = read(template)
const dynamic = content.replace(/(<div id="journal-current-update">)<p>[^<]*<\/p>/, '$1')
if (dynamic !== content) write(template, dynamic)

const journal = 'public/journal.js'
const journalCode = read(journal)
if (!journalCode.includes('function linkDiaryPhotos()')) {
  write(journal, journalCode + `
;(() => {
  function linkDiaryPhotos() {
    const photo = document.querySelector('#read .story img.hero') || document.querySelector('#read .story')
    if (photo && location.hash === '#entry-photo') {
      photo.scrollIntoView({ block: 'start', behavior: 'instant' })
    }
  }
  document.addEventListener('click', event => {
    const cover = event.target.closest?.('a.cover')
    if (!cover || cover.origin !== location.origin || cover.hash) return
    cover.hash = cover.pathname.startsWith('/journal/') ? 'entry-photo' : 'read'
  }, true)
  addEventListener('pageshow', event => {
    if (!event.persisted) linkDiaryPhotos()
  })
  linkDiaryPhotos()
})()
`)
}
