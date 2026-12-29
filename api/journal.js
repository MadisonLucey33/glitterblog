'use strict'
const J = require('../lib/journal')
const shell = require('../lib/journal-shell.json')
const e = J.escape
const nav = '<nav class="journal-links" aria-label="Diary archives"><a href="/journal/">All Posts</a><span aria-hidden="true">·</span><a href="/announcements/">Announcements</a></nav>'
function document(title,description,content) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#21232c"><title>'+e(title)+' · Madison Rose Lucey Blog/Diary</title><meta name="description" content="'+e(description)+'"><link rel="icon" href="/media/XsUqsQB8Qgqwpa02m5h9-sm.webp" type="image/webp"><link rel="preload" href="/fonts/montserrat-latin-700-normal.woff2" as="font" type="font/woff2" crossorigin="anonymous"><link rel="preload" href="/fonts/montserrat-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin="anonymous"><link rel="preload" href="/fonts/montserrat-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin="anonymous"><link rel="stylesheet" href="'+shell.css+'"><script src="/journal.js" defer></script><script src="/release.js" defer></script><script src="/diary-stats.js" defer></script>' + (content.includes('journal-article-layout') ? "<script data-entry>(function openArticle() {\n  const nav = performance.getEntriesByType('navigation')[0]\n  if (location.hash || (nav && nav.type !== 'navigate')) return\n  function position() {\n    const article = document.querySelector('#read .story img.hero') || document.querySelector('#read .story .copy')\n    if (!article) return\n    observer.disconnect()\n    article.scrollIntoView({ block: 'start', behavior: 'instant' })\n  }\n  const observer = new MutationObserver(position)\n  observer.observe(document.documentElement, { childList: true, subtree: true })\n  document.addEventListener('DOMContentLoaded', () => observer.disconnect(), { once: true })\n  position()\n})()</script>" : '') + '</head><body class="live-journal"><a href="#read" class="skip">Skip to the diary</a><header class="mast"><svg class="wave" viewBox="0 0 1200 600" preserveAspectRatio="none" aria-hidden="true"><path d="M 0,150 C 400,0 800,400 1200,150 L 1200,600 L 0,600 Z" fill="#21232c"/></svg><div class="wrap"><div class="headrow"><div><a class="brand" href="/"><strong><span><b>M</b>adison</span><span> <b>R</b>ose</span><span> <b>L</b>ucey</span></strong> <span>Blog/Diary</span></a><div id="journal-current-update"></div>'+nav+'</div><nav class="diary-nav" aria-label="Blog navigation"><a href="/category/seattle/">Seattle</a><a href="/category/travel/">Travel</a><a class="home" href="/">Blog Home</a></nav><a class="push" href="https://www.madisonlucey.com/" target="_blank" rel="noopener noreferrer"><span class="shadow" aria-hidden="true"></span><span class="edge" aria-hidden="true"></span><span class="front">Career Portfolio ✨</span></a></div><div id="announcement-body"></div></div></header><main id="read" class="wrap journal-page">'+content+'</main>'+shell.footer+'</body></html>'
}
function paginated(path,page,more) {
  const href = n => path+(n===1?'':'?page='+n)
  return '<nav class="journal-pagination" aria-label="Pagination">'+(page>1?'<a class="rainbow" rel="prev" href="'+href(page-1)+'">← Newer entries</a>':'')+'<span>Page '+page+'</span>'+(more?'<a class="rainbow" rel="next" href="'+href(page+1)+'">Older entries →</a>':'')+'</nav>'
}
function liveCardAccent(slug) {
  let value = 0
  for (const character of slug) value = (value * 31 + character.charCodeAt(0)) >>> 0
  return value % 8
}
function card(p) {
  const path=J.urlFor(p.slug), category=p.categories?.map(c=>c.name).join(' · ')||p.category||''
  return '<article class="panel summary journal-archive-card" data-accent="'+(J.legacySlugs.includes(p.slug)?J.legacySlugs.indexOf(p.slug)%8:liveCardAccent(p.slug))+'">'+(p.image?'<a class="cover" href="'+path+'" aria-label="'+e(p.title)+'">'+J.picture(p.image,p.title)+'</a>':'')+'<div><h2><a href="'+path+'">'+e(p.title)+'</a></h2><div class="journal-card-meta">'+J.time(p.date)+(category?' · '+e(category):'')+'</div>'+(p.excerpt?'<p>'+e(p.excerpt)+'</p>':'')+'<a class="rainbow" href="'+path+'"><span class="card-label">Continue Reading</span></a></div></article>'
}
function comments(slug) {
  return '<section class="panel journal-comments" id="comments" data-slug="'+e(slug)+'"><h2>Comments</h2><div class="journal-comment-list" aria-live="polite"></div><button type="button" class="journal-more-comments" hidden>Show more comments</button><form class="journal-comment-form" hidden><h3>Leave a comment</h3><label>Name<input name="name" required maxlength="60" autocomplete="name"></label><label>Email (optional)<input name="email" type="email" maxlength="250" autocomplete="email"></label><label>Comment<textarea name="comment" required maxlength="3000" rows="5"></textarea></label><button class="rainbow" type="submit">Post Comment</button><p role="status" class="journal-comment-status"></p></form></section>'
}
function articlePage(p) {
  const body=J.richText(p.body,p.references)
  const gallery=p.photos.filter((x,i,a)=>a.indexOf(x)===i&&!body.used.has(x)&&x!==p.cover)
  const category=p.categories.map(c=>e(c.name)).join(' · ')
  const html='<div class="journal-article-layout"><article class="panel story" data-accent="'+liveCardAccent(p.slug)+'">'+J.picture(p.cover,p.title,'hero',true)+'<div class="copy"><div class="journal-card-meta">'+e(p.author)+' · '+J.time(p.date)+(category?' · '+category:'')+' <a href="#comments">Comments</a></div><h1>'+e(p.title)+'</h1><div class="prose journal-rich-text">'+body.html+'</div></div>'+(gallery.length?'<section class="journal-photos" aria-label="Photos"><h2>Photos</h2>'+gallery.map((u,i)=>'<figure>'+J.picture(u,p.title+' · Photo '+(i+1),'journal-inline-photo')+'</figure>').join('')+'</section>':'')+'</article>'+comments(p.slug)+'</div>'
  return document(p.title,p.excerpt||p.title,'<nav class="journal-back"><a href="/journal/">← All Posts</a></nav>'+html)
}
function pageNumber(q) {
  if(q===undefined||q===null||q==='')return 1
  if(typeof q!=='string'||!/^\d{1,6}$/.test(q)||Number(q)<1)return null
  return Number(q)
}
function respond(res,status,html,cache=false) {
  if(cache)res.setHeader('Cache-Control','public, max-age=0, s-maxage=30, must-revalidate')
  res.setHeader('Content-Type','text/html; charset=utf-8')
  return res.status(status).send(html)
}
module.exports=async function journal(req,res) {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.method!=='GET'){res.setHeader('Allow','GET');return res.status(405).json({status:'method_not_allowed'})}
  const parsed=new URL(req.url,'https://localhost')
  const get=k=>req.query?.[k]??parsed.searchParams.get(k)??undefined
  const mode=get('view')||'posts', page=pageNumber(get('page'))
  if(!page)return respond(res,400,document('Invalid page','','<section class="panel journal-list"><h1>Invalid page</h1><p><a href="/journal/">Return to all posts</a></p></section>'))
  try {
    if(mode==='feed') {
      const category=get('category')
      if(category&&!J.slugOK(category))return res.status(400).json({status:'invalid_category',posts:[]})
      const posts=await J.posts(6,0,category)
      res.setHeader('Cache-Control','public, max-age=0, s-maxage=30, must-revalidate')
      return res.status(200).json({status:'ready',posts})
    }
    if(mode==='article') {
      const slug=get('slug')
      if(J.slugOK(slug)&&J.legacySlugs.includes(slug)){res.setHeader('Location',J.urlFor(slug));return res.status(308).send('')}
      const p=J.slugOK(slug)?await J.article(slug):null
      if(!p)return respond(res,404,document('Post not found','','<section class="panel journal-list"><h1>Post not found</h1><p>This article may not be published. <a href="/journal/">Browse all posts.</a></p></section>'))
      return respond(res,200,articlePage(p),true)
    }
    if(mode==='announcements') {
      const all=await J.updates(J.pageSize+1,(page-1)*J.pageSize)
      const entries=all.slice(0,J.pageSize)
      const list=entries.map(u=>'<article class="panel journal-announcement"><h2>'+e(u.title)+'</h2>'+J.time(u.date)+'<p>'+announcementHTML(u)+'</p></article>').join('')
      return respond(res,200,document('Announcements','Announcements and updates from Madison Rose Lucey.','<h1 class="journal-page-title">Announcements</h1><div class="journal-archive">'+(list||'<div class="panel journal-list"><p>No announcements on this page.</p></div>')+paginated('/announcements/',page,all.length>J.pageSize)+'</div>'),true)
    }
    if(mode==='posts') {
      const list=await J.posts(J.pageSize+1,(page-1)*J.pageSize)
      const more=list.length>J.pageSize
      const original=!more&&(list.length>0||page===1)?'<h2 class="journal-legacy-heading">Original diary · 2021–2022</h2>'+J.legacy.map(card).join(''):''
      return respond(res,200,document('All Posts','Browse Madison Rose Lucey’s diary and travel articles.','<h1 class="journal-page-title">All Posts</h1><div class="journal-archive">'+list.slice(0,J.pageSize).map(card).join('')+(original||(!list.length?'<div class="panel journal-list"><p>No posts on this page.</p><a href="/journal/">Return to all posts</a></div>':''))+paginated('/journal/',page,more)+'</div>'),true)
    }
    return respond(res,404,document('Page not found','','<section class="panel journal-list"><h1>Page not found</h1><a href="/journal/">All Posts</a></section>'))
  } catch {
    if(mode==='feed')return res.status(503).json({status:'unavailable',posts:[]})
    return respond(res,503,document('Diary temporarily unavailable','','<section class="panel journal-list"><h1>Diary temporarily unavailable</h1><p>Please try again in a moment. Your original diary is still available on the <a href="/">blog homepage</a>.</p></section>'))
  }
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

function announcementHTML(u) {
  const text = announcementParts(u.message).map(v=>typeof v==='string' ? e(v) :
    '<a target="_blank" rel="noopener noreferrer" href="'+e(v.href)+'">'+e(v.text)+'</a>').join('')
  return text + (u.photos||[]).map((url,i)=>'<img class="diary-photo" loading="lazy" decoding="async" src="'+e(url)+'" alt="'+e(u.title)+' — photo '+(i+1)+'">').join('')
}
