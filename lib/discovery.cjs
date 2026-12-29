'use strict'
// Same origin and markup for static pages, hydrated navigation and the journal API.
const home = 'https://www.luceyblog.com/'
const site = 'Madison Rose Lucey Blog'
const person = 'Madison Rose Lucey'
const absolute = path => new URL(path,home).href
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const safeJSON = obj => JSON.stringify(obj).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')
function summary(value) {
  const text = String(value||'').replace(/\s+/g,' ').trim()
  return text.length<=165 ? text : text.slice(0,161).replace(/\s+\S*$/,'')+'…'
}
// If a published post has no excerpt, use the opening text that readers see.
function articleSummary(post) {
  if (post.excerpt?.trim()) return summary(post.excerpt)
  let text=''
  function collect(node,depth=0) {
    if(!node||depth>80||text.length>=200)return
    if(typeof node.text==='string')text+=node.text
    else if(Array.isArray(node.children)) {
      for(const child of node.children)collect(child,depth+1)
      if(node.type!=='link')text+=' '
    }
  }
  collect(post.body)
  return summary(text.trim()||post.title)
}
function tags({title,description,path,headline,image,author,published,category,topics,parent,created}) {
  const url = absolute(path)
  const article = Boolean(headline)
  const front = path==='/'
  const id = home+'#site'
  const graph = []
  if(front) graph.push({'@type':'WebSite','@id':id,name:site,url:home,inLanguage:'en-US',author:{'@type':'Person',name:person}})
  const page = {'@type':front?'Blog':article?'BlogPosting':'CollectionPage','@id':url+(article?'#article':'#page'),
    name:headline||title,url,description,inLanguage:'en-US',isPartOf:{'@id':id}}
  if(article) {
    page.headline=headline
    page.mainEntityOfPage={'@type':'WebPage','@id':url}
    page.author={'@type':'Person',name:author||person}
    if(published)page.datePublished=published
    if(created)page.dateCreated=created
    if(category)page.articleSection=category
  }
  if(topics?.length) {
    page.keywords=topics.join(', ')
    page.about=topics.map(name=>({'@type':'Thing',name}))
  }
  if(image) page.image=absolute(image)
  if(!front) {
    const trail=[['Blog Home','/']]
    if(parent)trail.push(parent)
    trail.push([headline||category||title,path])
    const crumbs={'@type':'BreadcrumbList','@id':url+'#breadcrumbs',itemListElement:trail.map(([name,link],i)=>({
      '@type':'ListItem',position:i+1,name,item:absolute(link)
    }))}
    if(!article)page.breadcrumb={'@id':crumbs['@id']}
    graph.push(crumbs)
  }
  graph.push(page)
  const out=[['title',{children:title}],['meta',{name:'description',content:description}],['link',{rel:'canonical',href:url}]]
  const property=(name,content)=>out.push(['meta',{property:name,content}])
  const meta=(name,content)=>out.push(['meta',{name,content}])
  property('og:site_name',site)
  property('og:type',article?'article':'website')
  property('og:url',url)
  property('og:title',title)
  property('og:description',description)
  if(image)property('og:image',page.image)
  meta('twitter:card',image?'summary_large_image':'summary')
  meta('twitter:title',title)
  meta('twitter:description',description)
  if(image)meta('twitter:image',page.image)
  meta('robots','max-image-preview:large')
  out.push(['script',{type:'application/ld+json',dangerouslySetInnerHTML:{__html:safeJSON({'@context':'https://schema.org','@graph':graph})}}])
  return out
}
function render(rows,next=false) {
  const marker=next?' data-next-head=""':''
  return rows.map(([tag,props])=>{
    if(tag==='title')return '<title'+marker+'>'+esc(props.children)+'</title>'
    if(tag==='script')return '<script type="application/ld+json"'+marker+'>'+props.dangerouslySetInnerHTML.__html+'</script>'
    return '<'+tag+Object.entries(props).map(([name,value])=>' '+name+'="'+esc(value)+'"').join('')+marker+'/>'
  }).join('')
}
function decorate(html,options) {
  const head=render(tags(options))
  return html.replace(/<title>[^<]*<\/title><meta name="description" content="[^"]*">/,()=>head)
}
function archive(html,path,page,title,description,category) {
  return decorate(html,{path:path+(page>1?'?page='+page:''),title:page>1?title+' | Page '+page:title,
    description:page>1?'Page '+page+'. '+description:description,category})
}
function staticPages(legacy,read) {
  const copy=require('./diary-copy.json')
  const pages={
    home:{path:'/',title:'Madison Rose Lucey | Travel, Seattle & Slime Life',description:'Read Madison Rose Lucey’s travel diary, from Route 66 to Seattle, and follow Slime Life for stories about CatsCraft Slime, slime care and slime collecting.'},
    Seattle:{path:'/category/seattle/',title:'Seattle Diary and My Amazon Internship | Madison Rose Lucey',description:'Follow my move to Seattle, my first day as an Amazon intern and the job offer that arrived after I finished my degree.',category:'Seattle'},
    Travel:{path:'/category/travel/',title:'Travel Diary and Route 66 Road Trip | Madison Rose Lucey',description:'Ride along on my road trip from Pennsylvania to Seattle, with photographs from Chicago, Route 66, New Mexico, California and Oregon.',category:'Travel'}
  }
  for(const p of legacy){
    const path='/post/'+p.slug+'/'
    const html=read('public'+path+'index.html')
    const image=html.match(/<img (?:fetchpriority="high" )?class="hero"[^>]*\bsrc="(\/media\/[^"]+)"/)?.[1]
    if(!copy[p.slug]||!image)throw Error('Check article metadata for '+p.slug)
    const mid=image.replace(/\.webp$/,'-mid.webp')
    pages[p.slug]={...copy[p.slug],path,headline:p.title,category:p.category,published:p.date,
      parent:[p.category,'/category/'+p.category.toLowerCase()+'/'],image:html.includes(mid+' ')?mid:image}
  }
  for(const key of ['home','Travel','Seattle']){
    const html=read('public'+pages[key].path+'index.html')
    const cover=html.match(/<article class="panel summary"[^>]*>\s*<a [^>]*>\s*(<img [^>]*>)/)?.[1]||''
    const image=cover.match(/\bsrc="(\/media\/[^"]+)"/)?.[1]
    const mid=image?.replace(/-sm\.webp$/,'-mid.webp')
    pages[key].image=mid&&cover.includes(mid+' ')?mid:image
  }
  return pages
}
const xml='<?xml version="1.0" encoding="UTF-8"?>\n'
const ns='http://www.sitemaps.org/schemas/sitemap/0.9'
function sitemap(paths,index=false){
  const [outer,inner]=index?['sitemapindex','sitemap']:['urlset','url']
  return xml+'<'+outer+' xmlns="'+ns+'">\n'+[...new Set(paths)].map(path=>
    '  <'+inner+'><loc>'+esc(absolute(path))+'</loc></'+inner+'>').join('\n')+'\n</'+outer+'>\n'
}
module.exports={home,absolute,summary,articleSummary,tags,render,decorate,archive,staticPages,sitemap}
