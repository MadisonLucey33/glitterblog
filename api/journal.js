'use strict'
const J = require('../lib/journal')
const seo = require('../lib/discovery.cjs')
const shell = require('../lib/journal-shell.json')
const e = J.escape
const nav = '<nav class="journal-links" aria-label="Diary archives"><a href="/journal/">All Posts</a><span aria-hidden="true">·</span><a href="/announcements/">Announcements</a></nav>'
function document(title,description,content) {
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#21232c"><title>'+e(title)+' · Madison Rose Lucey Blog/Diary</title><meta name="description" content="'+e(description)+'"><link rel="icon" href="/media/XsUqsQB8Qgqwpa02m5h9-sm.webp" type="image/webp"><link rel="stylesheet" href="'+shell.css+'"><script src="/journal.js" defer></script><script src="/diary-stats.js" defer></script></head><body class="live-journal"><a href="#read" class="skip">Skip to the diary</a><header class="mast"><svg class="wave" viewBox="0 0 1200 600" preserveAspectRatio="none" aria-hidden="true"><path d="M 0,150 C 400,0 800,400 1200,150 L 1200,600 L 0,600 Z" fill="#21232c"/></svg><div class="wrap"><div class="headrow"><div><a class="brand" href="/"><strong>Madison Rose Lucey</strong> <span>Blog/Diary</span></a><div id="journal-current-update"><p>✨ More coming soon! Last updated: December 22, 2026 ✨</p></div>'+nav+'</div><nav class="diary-nav" aria-label="Blog navigation"><a href="/category/seattle/">Seattle</a><a href="/category/travel/">Travel</a><a class="home" href="/">Blog Home</a></nav><a class="push" href="https://www.madisonlucey.com/" target="_blank" rel="noopener noreferrer"><span class="shadow" aria-hidden="true"></span><span class="edge" aria-hidden="true"></span><span class="front">Career Portfolio ✨</span></a></div></div></header><main id="read" class="wrap journal-page">'+content+'</main>'+shell.footer+'</body></html>'
}
function paginated(path,page,more) {
  const href = n => path+(n===1?'':'?page='+n)
  return '<nav class="journal-pagination" aria-label="Pagination">'+(page>1?'<a class="rainbow" rel="prev" href="'+href(page-1)+'">← Newer entries</a>':'')+'<span>Page '+page+'</span>'+(more?'<a class="rainbow" rel="next" href="'+href(page+1)+'">Older entries →</a>':'')+'</nav>'
}
function card(p) {
  const path=J.urlFor(p.slug), category=p.categories?.map(c=>c.name).join(' · ')||p.category||''
  return '<article class="panel summary journal-archive-card">'+(p.image?'<a class="cover" href="'+path+'" aria-label="'+e(p.title)+'">'+J.picture(p.image,p.title)+'</a>':'')+'<div><h2><a href="'+path+'">'+e(p.title)+'</a></h2><div class="journal-card-meta">'+J.time(p.date)+(category?' · '+e(category):'')+'</div>'+(p.excerpt?'<p>'+e(p.excerpt)+'</p>':'')+'<a class="rainbow" href="'+path+'">Continue Reading</a></div></article>'
}
function comments(slug) {
  return '<section class="panel journal-comments" id="comments" data-slug="'+e(slug)+'"><h2>Comments</h2><div class="journal-comment-list" aria-live="polite"></div><button type="button" class="journal-more-comments" hidden>Show more comments</button><form class="journal-comment-form" hidden><h3>Leave a comment</h3><label>Name<input name="name" required maxlength="60" autocomplete="name"></label><label>Email (optional)<input name="email" type="email" maxlength="250" autocomplete="email"></label><label>Comment<textarea name="comment" required maxlength="3000" rows="5"></textarea></label><button class="rainbow" type="submit">Post Comment</button><p role="status" class="journal-comment-status"></p></form></section>'
}
function articlePage(p) {
  const body=J.richText(p.body,p.references)
  const gallery=p.photos.filter((x,i,a)=>a.indexOf(x)===i&&!body.used.has(x)&&x!==p.cover)
  const category=p.categories.map(c=>c.slug==='slime-life'?'<a class="slime-link" href="/category/slime-life/">Slime Life</a>':e(c.name)).join(' · ')
  const html='<div class="journal-article-layout"><article class="panel story">'+J.picture(p.cover,p.title,'hero',true)+'<div class="copy"><div class="journal-card-meta">'+e(p.author)+' · '+J.time(p.date)+(category?' · '+category:'')+' <a href="#comments">Comments</a></div><h1>'+e(p.title)+'</h1><div class="prose journal-rich-text">'+body.html+'</div></div>'+(gallery.length?'<section class="journal-photos" aria-label="Photos"><h2>Photos</h2>'+gallery.map((u,i)=>'<figure>'+J.picture(u,p.title+' · Photo '+(i+1),'journal-inline-photo')+'</figure>').join('')+'</section>':'')+'</article>'+comments(p.slug)+'</div>'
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
    if(mode==='slimeLife')return await slimeArchive(res,page)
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
      const html=articlePage(p)
      const inSlimeLife=p.categories.some(c=>c.slug==='slime-life')
      return respond(res,200,seo.decorate(html,{
        title:slug===slimeSlug?slimeTitle:p.title+' | Madison Rose Lucey',
        description:slug===slimeSlug?slimeDescription:seo.articleSummary(p),
        path:J.urlFor(slug),headline:p.title,author:p.author,created:p.date,
        image:p.cover||p.photos[0]||p.image,category:p.categories.map(c=>c.name).filter(Boolean).join(', '),
        parent:inSlimeLife?['Slime Life',slimePath]:['All Posts','/journal/']
      }),true)
    }
    if(mode==='announcements') {
      const all=await J.updates(J.pageSize+1,(page-1)*J.pageSize)
      const entries=all.slice(0,J.pageSize)
      const list=entries.map(u=>'<article class="panel journal-announcement"><h2>'+e(u.title)+'</h2>'+J.time(u.date)+'<p>'+announcementHTML(u)+'</p></article>').join('')
      if(page>1&&!entries.length)return respond(res,404,document('Page not found','','<a href="/announcements/">Announcements</a>'))
      const html=document('Announcements','Announcements and updates from Madison Rose Lucey.','<h1 class="journal-page-title">Announcements</h1><div class="journal-archive">'+(list||'<div class="panel journal-list"><p>No announcements on this page.</p></div>')+paginated('/announcements/',page,all.length>J.pageSize)+'</div>')
      return respond(res,200,seo.archive(html,'/announcements/',page,'Announcements | Madison Rose Lucey','Read the latest announcements from Madison Rose Lucey, including blog updates, photographs and new projects.','Announcements'),true)
    }
    if(mode==='posts') {
      const list=await J.posts(J.pageSize+1,(page-1)*J.pageSize)
      const more=list.length>J.pageSize
      const original=!more&&(list.length>0||page===1)?'<h2 class="journal-legacy-heading">Original diary · 2021–2022</h2>'+J.legacy.map(card).join(''):''
      if(page>1&&!list.length)return respond(res,404,document('Page not found','','<a href="/journal/">All Posts</a>'))
      const html=document('All Posts','Browse Madison Rose Lucey’s diary and travel articles.','<h1 class="journal-page-title">All Posts</h1><div class="journal-archive">'+list.slice(0,J.pageSize).map(card).join('')+(original||(!list.length?'<div class="panel journal-list"><p>No posts on this page.</p><a href="/journal/">Return to all posts</a></div>':''))+paginated('/journal/',page,more)+'</div>')
      return respond(res,200,seo.archive(html,'/journal/',page,'All Posts | Madison Rose Lucey','Browse my Route 66 road trip, my move to Seattle and my Slime Life stories about CatsCraft Slime.','All Posts'),true)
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

const slimePath='/category/slime-life/'
const slimeSlug='slime-life-travel-catscraft-slime'
const slimeTitle='Slime, Life & Travel with CatsCraft Slime | Madison Lucey'
const slimeDescription='Follow Madison Rose Lucey as she shares travel adventures, everyday life, and behind-the-scenes stories about building CatsCraft Slime with her sister Mallory.'
const intro='<section class="panel slime-intro"><h2>Slime, Life &amp; Travel | My Adventures with CatsCraft Slime</h2><p>Somewhere between traveling, law school, and everyday life, I found myself helping my sister Mallory build a little corner of the internet dedicated to slime. From handmade butter slime and crunchy ASMR slime to programming our very own virtual slime claw machine, there’s always something happening behind the scenes at <a href="https://catscraft.com/" target="_blank" rel="noopener noreferrer">CatsCraft Slime</a>. I thought it would be fun to bring you along for the adventure.</p>'+
  '<h3>Slime care</h3><p>How did all that slime ever fit in that little jar? Some slimes puff up as you stretch and fold them. Put what fits back in the jar, seal the lid and tuck the extra into a clean, new, airtight ziplock bag. Once the slime settles, you can put the rest back. Mallory and I share more <a href="https://catscraft.com/apps/help-center" target="_blank" rel="noopener noreferrer">slime care tips at CatsCraft</a>.</p>'+
  '<h3>Slime collecting</h3><p>What makes you pick one jar over another? Maybe it’s the crunch of the foam beads in Kitty Confetti or the way the tiny sequins catch the light in Purrismatic. I’ll be writing about slime collecting, how the different textures feel and sound, and how to take care of the jars you keep coming back to.</p></section>'
async function slimeArchive(res,page) {
  let list, unavailable=false
  try { list=await J.posts(J.pageSize+1,(page-1)*J.pageSize,'slime-life') }
  catch (err) { if(page!==1)throw err;unavailable=true;list=[] }
  if(page>1&&!list.length)return respond(res,404,document('Page not found','','<a href="'+slimePath+'">Slime Life</a>'))
  const first=page===1, path=slimePath+(first?'':'?page='+page)
  const title=first?'Slime Care & Slime Collecting | CatsCraft Slime Life':'Slime Life | Page '+page+' | Madison Lucey'
  const heading='<h1 class="journal-page-title">Slime Life</h1>'
  const body=heading+(first?intro:'')+'<div class="journal-archive">'+list.slice(0,J.pageSize).map(card).join('')+'</div>'+paginated(slimePath,page,list.length>J.pageSize)
  const html=document(title,slimeDescription,body).replace('href="/category/slime-life/"','href="/category/slime-life/" aria-current="page"')
  return respond(res,200,seo.decorate(html,{
    title,path,category:'Slime Life',
    description:first?'Join Madison Rose Lucey and her sister Mallory behind the scenes at CatsCraft Slime for slime care tips, slime collecting and the sounds of handmade slime.':'Slime Life, page '+page+'. More stories about handmade slime and CatsCraft from Madison Rose Lucey.',
    topics:first?['slime care','slime collecting','CatsCraft Slime','handmade slime','ASMR slime']:undefined
  }),!unavailable)
}
