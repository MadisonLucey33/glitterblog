import fs from 'node:fs'
import {entries,imageKeys,read,slugify} from '../lib/book.mjs'
const posts=entries(),photos=read('images'),used=imageKeys(posts)
const known=new Map()
for (const p of posts) {
  if (!p.title || !p.body || !p.category || !slugify(p.category) || slugify(p.slug)!==p.slug || !p.slug || !/^\d{4}-\d\d-\d\d$/.test(p.date)) throw Error('Check fields in '+p.slug)
  const cat=slugify(p.category)
  if (known.has(cat)&&known.get(cat)!==p.category) throw Error('Use consistent spelling and case for '+p.category)
  known.set(cat,p.category)
  for(const photo of p.gallery) if(photo.video&&!/^[\w-]{11}$/.test(photo.video))throw Error('Check video ID on '+p.slug)
}
if (!posts.length) throw Error('Add at least one post')
for(const key of used){
  const m=photos[key]
  if (!m || !/^[A-Za-z0-9_-]+$/.test(key) || m.file!==key+'.webp' || m.small!==key+'-sm.webp') throw Error('Check photo '+key)
  for(const file of [m.file,m.small])fs.accessSync('library/'+file)
}
fs.rmSync('public/media',{recursive:true,force:true})
fs.mkdirSync('public/media')
for(const key of used) for(const file of [photos[key].file,photos[key].small])fs.copyFileSync('library/'+file,'public/media/'+file)
console.log(posts.length,'entries and',used.size,'photo references ready')
