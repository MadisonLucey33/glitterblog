'use strict'
const legacy = require('./journal-legacy.json')
const legacySlugs = legacy.map(p => p.slug)
const pageSize = 12
const slugOK = s => typeof s === 'string' && s.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s)
const dateOK = d => typeof d === 'string' && Number.isFinite(Date.parse(d))
const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function httpsURL(v) {
  try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password ? u.href : '' } catch { return '' }
}
function linkURL(v) {
  if (typeof v !== 'string') return ''
  if (/^\/(?![\/\\])/.test(v)) return v
  return httpsURL(v)
}
function config() {
  const token = (process.env.HYGRAPH_TOKEN || process.env.GRAPHCMS_TOKEN || process.env.DIARY_UPDATES_TOKEN || '').trim()
  const endpoint = (process.env.HYGRAPH_ENDPOINT || process.env.NEXT_PUBLIC_GRAPHCMS_ENDPOINT || process.env.DIARY_UPDATES_ENDPOINT || '').trim()
  if (!token || !/^https:\/\/[a-z0-9-]+(?:\.cdn)?\.(?:hygraph|graphcms)\.com\/(?:v2|content)\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(endpoint)) throw Error('Configuration unavailable')
  return {token, endpoint}
}
async function query(document, variables = {}) {
  const {token, endpoint} = config()
  const response = await fetch(endpoint, {
    method:'POST', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(5500),
    headers:{Authorization:'Bearer '+token, 'Content-Type':'application/json', Accept:'application/json'},
    body:JSON.stringify({query:document, variables})
  })
  if (!response.ok) throw Error('Content unavailable')
  const result = await response.json()
  if (!result?.data || result.errors?.length) throw Error('Content unavailable')
  return result.data
}
const fields = 'slug title excerpt createdAt featuredImage { url } previewImage { url } categories { name slug }'
const postsQuery = `query JournalPosts($where: PostWhereInput!, $first: Int!, $skip: Int!) {
  posts(stage: PUBLISHED, where: $where, orderBy: createdAt_DESC, first: $first, skip: $skip) { ${fields} }
}`
const updatesQuery = `query JournalAnnouncements($first: Int!, $skip: Int!) {
  diaryUpdates(stage: PUBLISHED, orderBy: publishedAt_DESC, first: $first, skip: $skip) { id title message publishedAt }
}`
function postCard(p) {
  if (!p || !slugOK(p.slug) || typeof p.title !== 'string' || !p.title.trim() || !dateOK(p.createdAt)) throw Error('Invalid article')
  return {slug:p.slug, title:p.title, excerpt:typeof p.excerpt==='string'?p.excerpt:'',
    date:p.createdAt, image:httpsURL(p.previewImage?.url)||httpsURL(p.featuredImage?.url),
    categories:Array.isArray(p.categories)?p.categories.filter(c=>c && slugOK(c.slug) && typeof c.name==='string').map(c=>({slug:c.slug,name:c.name})):[]}
}
async function posts(first,skip,category) {
  const where = {slug_not_in:legacySlugs}
  if(category)where.categories_some={slug:category}
  const result = await query(postsQuery,{where,first,skip})
  if(!Array.isArray(result.posts))throw Error('Invalid article list')
  return result.posts.filter(p=>!legacySlugs.includes(p?.slug)).map(postCard)
}
async function updates(first,skip) {
  const withPhotos = updatesQuery.replace('id title message publishedAt','id title message publishedAt announcementPhotos(first: 50) { url mimeType }')
  const result = await query(withPhotos,{first,skip}).catch(()=>query(updatesQuery,{first,skip}))
  if(!Array.isArray(result.diaryUpdates))throw Error('Invalid announcement list')
  return result.diaryUpdates.map(u=>{
    if(!u || typeof u.id!=='string'||typeof u.title!=='string'||typeof u.message!=='string'||!dateOK(u.publishedAt))throw Error('Invalid announcement')
    return {id:u.id,title:u.title,message:u.message,date:u.publishedAt,...announcementPhotos(u)}
  })
}
function articleQuery(content) {
  return `query JournalArticle($slug: String!) {
    post(stage: PUBLISHED, where:{slug:$slug}) {
      ${fields} author { name } postPhotos(first: 100) { url } content { ${content} }
    }
  }`
}
async function article(slug) {
  // The original project uses raw Rich Text. Newer schemas may enable Asset embeds.
  // Try the embedded representation first, then the original field definition.
  let result
  try { result = await query(articleQuery('json references { ... on Asset { id url } }'),{slug}) }
  catch { result = await query(articleQuery('raw'),{slug}) }
  const p = result.post
  if(!p) return null
  if(p.slug!==slug) throw Error('Invalid article')
  const data = postCard(p)
  const photos=Array.isArray(p.postPhotos)?p.postPhotos.slice():[]
  // Fetch subsequent photo batches rather than silently truncating larger albums.
  let batch=photos.length
  while(batch===100){
    const more=await query('query MoreJournalPhotos($slug:String!, $skip:Int!) { post(stage:PUBLISHED, where:{slug:$slug}) { postPhotos(first:100,skip:$skip) { url } } }',{slug,skip:photos.length})
    if(!Array.isArray(more.post?.postPhotos))throw Error('Invalid photo list')
    batch=more.post.postPhotos.length
    photos.push(...more.post.postPhotos)
  }
  return {...data, cover:httpsURL(p.featuredImage?.url), author:typeof p.author?.name==='string'&&p.author.name.trim()?p.author.name:'Madison',
    body:p.content?.json || p.content?.raw || {children:[]},
    references:Array.isArray(p.content?.references)?p.content.references:[],
    photos:photos.map(x=>httpsURL(x?.url)).filter(Boolean)}
}
function dateLabel(d) {
  return new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:d.length===10?'UTC':'America/New_York'}).format(new Date(d))
}
const time = d => '<time datetime="'+escape(d)+'">'+escape(dateLabel(d))+'</time>'
const urlFor = slug => legacySlugs.includes(slug)?'/post/'+slug+'/':'/journal/'+slug+'/'
function picture(url,alt,cls='',eager=false) {
  if(!url)return ''
  return '<img class="'+escape(cls)+'" src="'+escape(url)+'" alt="'+escape(alt)+'" loading="'+(eager?'eager':'lazy')+'" decoding="async">'
}
function richText(body,refs) {
  const ref = new Map(refs.filter(x=>x&&typeof x.id==='string').map(x=>[x.id,x]))
  const used = new Set()
  const tags = {paragraph:'p','heading-one':'h2','heading-two':'h2','heading-three':'h3','heading-four':'h4','heading-five':'h5','heading-six':'h6','block-quote':'blockquote',blockquote:'blockquote','bulleted-list':'ul','numbered-list':'ol','list-item':'li','list-item-child':'div','code-block':'pre','table':'table','table-head':'thead','table-body':'tbody','table-row':'tr','table-cell':'td','table-header':'th'}
  function render(n,depth=0) {
    if(!n || typeof n!=='object'||depth>80)return ''
    if(typeof n.text==='string') {
      let s=escape(n.text).replace(/\r?\n/g,'<br>')
      for(const [field,tag] of [['code','code'],['bold','strong'],['italic','em'],['underline','u'],['strikethrough','s']]) if(n[field])s='<'+tag+'>'+s+'</'+tag+'>'
      return s
    }
    const children=Array.isArray(n.children)?n.children.map(x=>render(x,depth+1)).join(''):''
    if(n.type==='image'||n.type==='embed') {
      const asset=ref.get(n.nodeId)
      const src=httpsURL(asset?.url||n.src||n.url)
      if(!src)return children
      used.add(src)
      return '<figure>'+picture(src,n.alt||n.title||'Photograph from this diary entry','journal-inline-photo')+(n.caption?'<figcaption>'+escape(n.caption)+'</figcaption>':'')+'</figure>'
    }
    if(n.type==='link') {
      const u=linkURL(n.href||n.url)
      return u?'<a href="'+escape(u)+'" rel="noopener noreferrer">'+children+'</a>':children
    }
    if(n.type==='horizontal-rule')return '<hr>'
    const tag=tags[n.type]
    return tag?'<'+tag+'>'+children+'</'+tag+'>':children
  }
  return {html:render(body),used}
}
module.exports={legacy,legacySlugs,pageSize,slugOK,escape,posts,updates,article,dateLabel,time,urlFor,picture,richText}

function announcementPhotos(row) {
  const seen = new Set()
  const photos = []
  for (const file of Array.isArray(row.announcementPhotos) ? row.announcementPhotos : []) {
    if (!/^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(file?.mimeType)) continue
    let url
    try { url = new URL(file.url) } catch { continue }
    if (url.protocol !== 'https:' || url.username || url.password || seen.has(url.href)) continue
    seen.add(url.href)
    photos.push(url.href)
  }
  return photos.length ? {photos} : {}
}

// Page through published slugs only. Never expose drafts or silently truncate an interrupted feed.
module.exports.publishedSlugs=async function publishedSlugs(){
  const result=new Set()
  const batch=100
  const doc=`query DiarySitemap($first: Int!, $skip: Int!) {
    posts(stage: PUBLISHED, orderBy: createdAt_DESC, first: $first, skip: $skip) { slug }
  }`
  const batches=new Set()
  for(let skip=0;skip<50000;skip+=batch){
    const {posts}=await query(doc,{first:batch,skip})
    if(!Array.isArray(posts)||posts.length>batch)throw Error('Invalid post page')
    const key=JSON.stringify(posts.map(p=>p?.slug))
    if(batches.has(key))throw Error('Repeated post page')
    batches.add(key)
    for(const p of posts)if(slugOK(p?.slug)&&!legacySlugs.includes(p.slug))result.add(p.slug)
    if(posts.length<batch&&result.size<=49998)return result
  }
  throw Error('Split large sitemaps before publishing')
}
