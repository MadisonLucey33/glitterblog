import {createContext,useContext,useState,useEffect,useRef} from 'react';
import images from './images.json';

export const offline=typeof location!=='undefined' && location.protocol==='file:';
export const assets=offline?'./public/':'/';
export const route=path=>offline?'#'+path:path;
const Site=createContext({});
export function active(url){return useContext(Site).path===url?'page':undefined}
export function Picture({file,full=false,...props}){
  const item=images[file],base=assets+'media/';
  if(!item)return <img {...props} src={base+file}/>;
  const variants=new Map();
  for(const [key,width] of [['small','smallWidth'],['medium','mediumWidth'],['file','width']]){
    if(item[key]&&item[width])variants.set(item[width],base+item[key]);
  }
  const choices=[...variants].map(([w,url])=>url+' '+w+'w').join(', ');
  return <img {...props} src={base+item.file} srcSet={full?undefined:choices}
    sizes={full?undefined:props.className==='hero'?'(max-width:960px) 100vw, 65vw':props.width<200?'120px':'(max-width:960px) 94vw, 640px'}/>;
}
async function read(url,signal){
  const response=await fetch(url,{cache:'no-store',signal});
  if(!response.ok)throw Error('Unavailable');
  return response.json();
}
export function SiteProvider({path,children}){
  const [posts,setPosts]=useState([]),[update,setUpdate]=useState(null);
  useEffect(()=>{
    if(offline)return;
    const controller=new AbortController();
    const category=path.match(/^\/category\/([a-z0-9-]+)\/$/)?.[1];
    async function refresh(){
      if(document.hidden)return;
      const options=category?'&category='+encodeURIComponent(category):'';
      read('/api/journal?view=feed'+options,controller.signal)
        .then(data=>{if(data.status==='ready'&&Array.isArray(data.posts))setPosts(data.posts)}).catch(()=>{});
      read('/api/diary-updates',controller.signal)
        .then(data=>{if(data.status==='ready')setUpdate(data.update)}).catch(()=>{});
    }
    refresh();
    document.addEventListener('visibilitychange',refresh);
    window.addEventListener('online',refresh);
    return ()=>{controller.abort();document.removeEventListener('visibilitychange',refresh);window.removeEventListener('online',refresh)};
  },[path]);
  useEffect(()=>{window.dispatchEvent(new Event('diary-carousel'))},[posts]);
  return <Site.Provider value={{path,posts,update}}>{children}</Site.Provider>
}
export function Broadcast(){
  const {update}=useContext(Site);
  const [open,toggle]=useState(false);
  if(!update)return null;
  return <div id="journal-current-update">
    <button className="diary-update" aria-expanded={open} aria-controls="latest-message" onClick={()=>toggle(!open)}
      onKeyDown={e=>{if(e.key==='Escape')toggle(false)}}>
      <span className="diary-update-title">{update.title}</span> · <time dateTime={update.publishedAt}>{new Intl.DateTimeFormat("en-US",{dateStyle:"long",timeZone:"America/New_York"}).format(new Date(update.publishedAt))}</time>
    </button>
    {open&&<div className="diary-update-message" id="latest-message">{announcementParts(update.message).map((v,i)=>typeof v==='string' ? v :
      <a key={i} target="_blank" rel="noopener noreferrer" href={v.href}>{v.text}</a>)}{(update.photos||[]).map((url,i)=>
      <img className="diary-photo" key={url} loading="lazy" decoding="async" src={url} alt={update.title+' — photo '+(i+1)} />)}</div>}
  </div>
}
function accent(slug){
  let value=0;
  for(const c of slug)value=(value*31+c.charCodeAt(0))>>>0;
  return value%8;
}
export function NewCards({mode}){
  const {posts}=useContext(Site);
  if(mode==="archive")return posts.length?<p className="panel archive-more"><a href="/journal/">Browse journal archive →</a></p>:null;
  return posts.slice(0,mode==='recent'?3:6).map(post=>{
    const href='/journal/'+encodeURIComponent(post.slug)+'/';
    const date=<time dateTime={post.date}>{new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'America/New_York'}).format(new Date(post.date))}</time>;
    const image=post.image?<img src={post.image} alt="" loading="lazy"/>:<span className="journal-recent-placeholder"/>;
    if(mode==='summary')return <article key={post.slug} className="panel summary journal-live-card" data-accent={accent(post.slug)}>
      {post.image&&<a href={href} className="cover" aria-label={post.title}>{image}</a>}
      <div><h2><a href={href}>{post.title}</a></h2><div className="meta">{date}</div><p>{post.excerpt}</p>
      <a href={href} className="rainbow"><span className="card-label">Continue Reading</span></a></div>
    </article>;
    return <a key={post.slug} href={href} data-accent={accent(post.slug)}>{image}{mode==='recent'?<span>{date}{post.title}</span>:<>{date}<strong>{post.title}</strong></>}</a>
  });
}
export function Comments({slug,archived=[]}){
  const [items,setItems]=useState(null),[more,setMore]=useState(false),[busy,setBusy]=useState(false);
  const [notice,setNotice]=useState('Loading comments…');
  const offset=useRef(0);
  async function load(signal){
    setBusy(true);
    try{
      const data=await read('/api/comments?slug='+encodeURIComponent(slug)+'&skip='+offset.current,signal);
      if(!data.enabled||!Array.isArray(data.comments))throw Error();
      offset.current+=data.comments.length;
      setItems(old=>[...(old||[]),...data.comments]);setMore(data.hasMore);setNotice('');
    }catch{if(!signal?.aborted)setNotice('Live comments are unavailable. Any archived notes below are from the saved diary.')}
    finally{if(!signal?.aborted)setBusy(false)}
  }
  useEffect(()=>{const c=new AbortController();load(c.signal);return ()=>c.abort()},[slug]);
  async function submit(e){
    e.preventDefault();if(busy)return;
    const form=e.currentTarget;
    setBusy(true);setNotice('Submitting…');
    try{
      const res=await fetch('/api/comments',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({...Object.fromEntries(new FormData(form)),post:slug})});
      if(!res.ok||!(await res.json()).ok)throw Error();
      form.reset();setNotice('Thank you! Your comment is awaiting moderation.');
    }catch{setNotice('Submission failed. Your text is still here. Please try again later.')}
    finally{setBusy(false)}
  }
  return <section id="comments" tabIndex={-1} className="panel journal-comments">
    <h2>Comments</h2>
    <div className="journal-comment-list">{(items??archived).map((item,i)=><article key={item.id||i}><strong>{item.name}</strong><p>{item.comment??item.text}</p></article>)}</div>
    {(more||items===null)&&<button disabled={busy} onClick={()=>load()}>{more?'Show more comments':'Retry'}</button>}
    {items!==null&&<form className="journal-comment-form" onSubmit={submit}>
      <label>Name<input name="name" maxLength={60} required autoComplete="name"/></label>
      <label>Email (optional)<input name="email" maxLength={250} type="email" autoComplete="email"/></label>
      <input hidden tabIndex={-1} name="_gotcha" autoComplete="off"/>
      <label>Comment<textarea name="comment" maxLength={3000} rows={5} required/></label>
      <button className="rainbow" disabled={busy}>Post Comment</button>
    </form>}
    <p role="status">{notice}</p>
  </section>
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
