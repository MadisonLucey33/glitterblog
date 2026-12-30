(function installDiary(checkVersion, bindAnnouncement) {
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
})((function watchRelease(version) {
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
})("d78b2c69e788daf33b8f"),function bindAnnouncement() {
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
})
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

;(()=>{const c=document.createElement("style");c.textContent=`
 .entry-media .inline-photo[data-diary-caption]{position:relative}
 .entry-media .inline-photo[data-diary-caption]::after{content:attr(data-diary-caption);position:absolute;bottom:9px;left:50%;transform:translateX(-50%);width:max-content;max-width:calc(100% - 20px);box-sizing:border-box;padding:7px 13px;background:rgba(24,23,38,.86);color:#fff;font:500 15px/1.45 Montserrat,sans-serif;text-align:center;white-space:normal;overflow-wrap:anywhere;border-radius:7px;opacity:0;pointer-events:none;transition:opacity .15s}
 .entry-media .inline-photo[data-diary-caption]:is(:hover,:focus-visible)::after{opacity:1}
 @media(hover:none){.entry-media .inline-photo[data-diary-caption]::after{opacity:1}}
 @media(prefers-reduced-motion:reduce){.entry-media .inline-photo[data-diary-caption]::after{transition:none}}`,document.head.append(c);let i;function n(){const s=location.pathname.match(/^\/post\/([^/]+)\/?$/)?.[1],r=document.querySelector(".entry-media");if(!s||!r)return;if(!i){i={},fetch("/photo-captions.json",{cache:"no-cache"}).then(t=>t.json()).then(t=>{t&&typeof t=="object"&&(i=t,n())}).catch(()=>{});return}const p=i[s]||{},e=r.querySelector(".inline-photo");let o="";r.querySelectorAll(".photo-picker button").forEach((t,l)=>{const d=p[l+1],a=typeof d=="string"?d.trim():"";a?t.title=a:t.removeAttribute("title"),t.getAttribute("aria-pressed")==="true"&&(o=a)}),e&&(o?(e.dataset.diaryCaption=o,e.setAttribute("aria-description",o)):(delete e.dataset.diaryCaption,e.removeAttribute("aria-description")))}new MutationObserver(n).observe(document.body,{childList:!0,subtree:!0,attributes:!0,attributeFilter:["aria-pressed","src"]}),n()})();
