import fs from 'node:fs'
import {entries,slugify} from '../lib/book.mjs'
const all=entries()
const mustExist=['index.html','404.html','reader-notes.json',...all.flatMap(p=>['post/'+p.slug+'/index.html','category/'+slugify(p.category)+'/index.html'])]
for(const f of new Set(mustExist)) fs.accessSync('out/'+f)
for(const name of ['kick.wav','hihat.wav','snare.wav','cowbell.wav','pop-down.mp3','plunger-immediate.mp3','fanfare.mp3'])fs.accessSync('out/sounds/'+name)
for (const f of fs.readdirSync('out',{recursive:true})){
  if(!f.endsWith('.html'))continue
  const html=fs.readFileSync('out/'+f,'utf8')
  for(const [,url] of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)){
    const path=decodeURIComponent(url.split(/[?#]/)[0])
    fs.accessSync('out'+path+(path.endsWith('/')?'index.html':''))
  }
  if(/-\[INFO[234]?\]-/.test(html.split('<script id="__NEXT_DATA__"')[0]))throw Error('Unrendered callout in '+f)
}
console.log('Static pages, local links and audio assets verified.')

const home=fs.readFileSync('out/index.html','utf8')
for (const post of all){
  const html=fs.readFileSync('out/post/'+post.slug+'/index.html','utf8')
  const category='href="/category/'+slugify(post.category)+'/"'
  for(const page of [home,html]){
    const menu=page.match(/<nav class="diary-nav"[^>]*>(.*?)<\/nav>/s)?.[1]
    if(!menu?.includes(category))throw Error('Missing category in header for '+post.slug)
  }
  for(const marker of ['class="portrait"', 'id="greeting"', 'id="comments"', 'name="comment"', 'name="email"']){
    if(!html.includes(marker))throw Error('Missing '+marker+' on '+post.slug)
  }
  if(post.comments?.length&&!html.includes('class="panel comments"'))throw Error('Missing comments on '+post.slug)
}
console.log('Header links, portraits and comment forms verified.')
