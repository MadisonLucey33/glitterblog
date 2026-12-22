// Private editing utility. Runs on this computer and never ships in the static site.
import fs from 'node:fs'
import http from 'node:http'
import {randomBytes,randomUUID,createHash} from 'node:crypto'
import {spawn} from 'node:child_process'
import sharp from 'sharp'
import {read,entries,slugify} from '../lib/book.mjs'
const address='127.0.0.1:4174',token=randomBytes(32).toString('hex')
const revision=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex')
const dataPath=key=>'content/'+key+'.json'
let busy=false
function store(key,data){
  const target=dataPath(key),id=Date.now()+'-'+randomUUID().slice(0,8)
  if(fs.existsSync(target)){
    fs.mkdirSync('.history',{recursive:true})
    fs.copyFileSync(target,'.history/'+key.replace('/','-')+'-'+id+'.json')
  }
  const temp=target+'.tmp'
  fs.writeFileSync(temp,JSON.stringify(data,null,2)+'\n')
  fs.renameSync(temp,target)
}
function requireThat(ok,why){if(!ok)throw new Error(why)}
function approvedComments(rows,original=[]){
  if(rows===undefined) rows=original
  requireThat(Array.isArray(rows),'Check the approved comments.')
  return rows.map((row,i)=>{
    const check=(ok,reason)=>requireThat(ok,'Comment '+(i+1)+' — '+reason)
    check(row&&[row.name,row.text,row.date].every(v=>typeof v==='string'),'Check the name, date and comment.')
    const name=row.name.trim(), date=row.date, text=row.text.trim()
    check(name.length>0&&name.length<=60&&!/[\s@<>\d]/u.test(name),'Enter only the reader’s first name.')
    check(/^\d{4}-\d\d-\d\d$/.test(date)&&Number.isFinite(Date.parse(date))&&new Date(date).toISOString().slice(0,10)===date,'Choose a valid date.')
    check(text.length>0&&text.length<=3000,'Enter up to 3,000 characters.')
    check(!/[^\s@]+@[^\s@]+\.[^\s@]+|(?:\+?\d[() .-]*){10,}|(?:mailto|tel):/i.test(text),'Remove email addresses and phone numbers.')
    const unchanged=original.some(c=>c.name===name&&c.date===date&&c.text===text)
    check(row.approved===true||(row.approved===undefined&&unchanged),'Approve the public wording before saving.')
    return {name,date,text}
  })
}
function save({key,post:p,version}){
  requireThat(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(p.slug)&&p.slug.length<=100,'Choose a short address using lower-case letters, numbers and dashes.')
  requireThat(!/^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(p.slug),'Choose a different post address.')
  const name='posts/'+p.slug
  let original
  if(key){
    requireThat(key===p.slug,'Keep your original post address.')
    original=read(name)
    requireThat(version===revision(original),'This entry changed in another window. Reload it before saving.')
  }else requireThat(!fs.existsSync(dataPath(name)),'That address already belongs to a post.')
  requireThat([p.title,p.body,p.excerpt,p.category].every(x=>typeof x==='string'&&x.trim()),'Fill out the title, category, excerpt and story.')
  requireThat(/^\d{4}-\d{2}-\d{2}$/.test(p.date)&&new Date(p.date).toISOString().slice(0,10)===p.date,'Check the date.')
  requireThat(slugify(p.category)&&!entries().some(q=>q.slug!==key&&q.category!==p.category&&slugify(q.category)===slugify(p.category)),'Use the existing spelling for that category or choose a new one.')
  const images=read('images')
  const valid=k=>typeof k==='string'&&Object.hasOwn(images,k)
  requireThat(valid(p.cover)&&valid(p.preview),'Select a cover photo first.')
  const gallery=p.gallery.map(item=>{
    requireThat(valid(item.image)&&(!item.full||valid(item.full)),'Choose a valid photo.')
    requireThat(!item.video||/^[\w-]{11}$/.test(item.video),'Check the 11-character YouTube video ID.')
    return {image:item.image,alt:String(item.alt||''),...(item.video?{video:item.video}:{}),...(item.full?{full:item.full}:{})}
  })
  const comments=approvedComments(p.comments,original?.comments)
  const post={slug:p.slug,title:p.title.trim(),date:p.date,category:p.category.trim(),excerpt:p.excerpt,cover:p.cover,preview:p.preview,body:p.body,gallery,comments}
  store(name,post)
  return {version:revision(post),post}
}
async function importImage(bytes){
  const img=sharp(bytes,{limitInputPixels:60000000,failOn:'error'})
  requireThat(['jpeg','png','webp'].includes((await img.metadata()).format),'Choose a JPG, PNG or WebP photo.')
  const id='image-'+randomUUID(),file=id+'.webp',small=id+'-sm.webp'
  const encode=(size,name)=>img.clone().rotate().resize({width:size,height:size,fit:'inside',withoutEnlargement:true}).webp({quality:84}).toFile('library/'+name)
  const a=await encode(1728,file),b=await encode(480,small)
  const images=read('images')
  images[id]={file,small,width:a.width,height:a.height,smallWidth:b.width,smallHeight:b.height}
  store('images',images)
  return {id}
}
function build(){
  return new Promise((resolve,reject)=>{
    const cmd=process.env.npm_execpath
    if(!cmd)return reject(Error('Start the editor with npm run edit.'))
    const job=spawn(process.execPath,[cmd,'run','build'],{stdio:'inherit',env:{...process.env,NEXT_TELEMETRY_DISABLED:'1'}})
    job.on('error',reject)
    job.on('close',code=>code===0?resolve({built:true}):reject(Error('Build failed. See the terminal. Keep your last upload.')))
  })
}
const editor=http.createServer(async(req,res)=>{
  const respond=(status,body,type='application/json')=>{
    res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"})
    res.end(type==='application/json'?JSON.stringify(body):body)
  }
  if(req.headers.host!==address)return respond(403,{error:'Open the address in the terminal.'})
  if(req.method==='GET'&&req.url==='/')return respond(200,fs.readFileSync('tools/editor.html','utf8').replace('EDITOR_TOKEN',token),'text/html; charset=utf-8')
  if(req.method==='GET'&&/^\/image\/[a-zA-Z0-9_-]+$/.test(req.url)){
    const name='library/'+req.url.slice(7)+'-sm.webp'
    if(!fs.existsSync(name))return respond(404,{})
    return respond(200,fs.readFileSync(name),'image/webp')
  }
  if(req.method!=='POST'||req.headers['x-diary']!==token||req.headers.origin!=='http://'+address)return respond(403,{error:'Reopen the editor.'})
  if(busy)return respond(409,{error:'Please wait for the current action to finish.'})
  busy=true
  try{
    let size=0;const chunks=[]
    for await(const chunk of req){size+=chunk.length;requireThat(size<=30*1024*1024,'Maximum file size is 30 MB.');chunks.push(chunk)}
    const bytes=Buffer.concat(chunks)
    if(req.url==='/image')return respond(200,await importImage(bytes))
    const data=JSON.parse(bytes.toString())
    if(req.url==='/read'){
      const site=read('site')
      return respond(200,{site,siteVersion:revision(site),posts:entries().map(post=>({post,version:revision(post)})),images:Object.keys(read('images')).reverse()})
    }
    if(req.url==='/save')return respond(200,save(data))
    if(req.url==='/settings'){
      const site=read('site')
      requireThat(revision(site)===data.version,'Reload the settings before saving.')
      requireThat(typeof data.tagline==='string'&&typeof data.bio==='string'&&typeof data.bioLabel==='string','Check the wording.')
      Object.assign(site,{tagline:data.tagline,bio:data.bio,bioLabel:data.bioLabel,showCarousel:Boolean(data.showCarousel)})
      store('site',site);return respond(200,{version:revision(site)})
    }
    if(req.url==='/build')return respond(200,await build())
    respond(404,{error:'Unknown action.'})
  }catch(e){respond(400,{error:e.message})}finally{busy=false}
})
editor.listen(4174,'127.0.0.1',()=>console.log('Open http://'+address+' in your browser. Stop with Ctrl+C.'))
