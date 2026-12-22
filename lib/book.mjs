import fs from 'node:fs'
import path from 'node:path'

export const read = file => JSON.parse(fs.readFileSync(path.join('content',file+'.json'),'utf8'))
export const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'')
export function entries() {
  return fs.readdirSync('content/posts').filter(f=>f.endsWith('.json')).map(file=>{
    const p=read('posts/'+file.slice(0,-5))
    if (file!==p.slug+'.json') throw Error('Check filename for '+p.title)
    return p
  }).sort((a,b)=>b.date.localeCompare(a.date)||a.slug.localeCompare(b.slug))
}
export function imageKeys(posts) {
  const used=new Set(['golden22','XsUqsQB8Qgqwpa02m5h9'])
  for (const p of posts) {
    used.add(p.cover); used.add(p.preview)
    for (const item of p.gallery) {
      used.add(item.image)
      if(item.full) used.add(item.full)
    }
  }
  return used
}
export function siteData(slug='',category='') {
  const all=entries()
  const post=all.find(p=>p.slug===slug)||null
  const cards=all.map(({slug,title,date,category,excerpt,preview,cover})=>({slug,title,date,category,excerpt,preview,cover}))
  const categories=[...new Set(all.map(p=>p.category))].sort().map(name=>({name,slug:slugify(name)}))
  const photos=read('images')
  const images=Object.fromEntries([...imageKeys(post?[post]:[])].map(k=>[k,photos[k]]))
  for (const c of cards) for(const key of [c.cover,c.preview])images[key]=photos[key]
  return {props:{site:read('site'),cards,post,images,categories,category:categories.find(c=>c.slug===category)?.name||''}}
}
