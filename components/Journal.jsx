import Head from 'next/head'
import {useRef,useState,createContext,useContext} from 'react'
import {Drums,useAudio} from './Sounds'
import Comments from './Comments'
import {PushFace,SocialLinks,InfoIcon} from './Details'

const Photos=createContext({})
const dateLabel=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'2-digit',year:'numeric',timeZone:'UTC'})
const href=p=>'/post/'+p.slug+'/'
function Photo({id,alt='',small=false,eager=false,...rest}){
  const photo=useContext(Photos)[id]
  return <img {...rest} alt={alt} src={'/media/'+(small?photo.small:photo.file)}
    width={photo.width} height={photo.height} decoding="async" loading={eager?'eager':'lazy'}/>
}
function Wave({bottom=false}){
  return <svg viewBox={bottom?'0 0 1200 400':'0 0 1200 600'} aria-hidden="true" preserveAspectRatio="none" className={bottom?'footer-wave':'wave'}>
    <path d={bottom?'M 0,50 C 250,400 900,-200 1200,200 L 1200,400 L 0,400 Z':'M 0,150 C 400,0 800,400 1200,150 L 1200,600 L 0,600 Z'} fill={bottom?'black':'#21232c'}/>
  </svg>
}
function Arrow({direction=1}){
  return <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true" style={{transform:direction===1?'none':'rotate(180deg)'}}><path d="M14 5l7 7m0 0l-7 7m7-7H3"/></svg>
}
function Byline(){
  return <span className="byline"><Photo id="XsUqsQB8Qgqwpa02m5h9" small/>Madison</span>
}
function Meta({date}){
  return <div className="meta"><Byline/><time dateTime={date}><svg width="24" height="24" aria-hidden="true" fill="none" stroke="#ef3984" strokeWidth="2" strokeLinecap="round" viewBox="0 0 24 24"><path d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>{dateLabel(date)}</time></div>
}
function Featured({cards,play}){
  const strip=useRef(null)
  function move(n){
    const el=strip.current,step=el.children[1].offsetLeft-el.children[0].offsetLeft
    let left=el.scrollLeft+n*step
    if(n<0&&el.scrollLeft<2)left=el.scrollWidth
    if(n>0&&el.scrollLeft+el.clientWidth>=el.scrollWidth-2)left=0
    el.scrollTo({left});play('pop')
  }
  return <nav aria-label="Featured posts" className="featured">
    <div className="strip" ref={strip}>{cards.map((p,i)=><a href={href(p)} key={p.slug} onClick={()=>play('pop')}>
      <Photo id={p.cover} small eager={i<5}/>
      <time dateTime={p.date}>{dateLabel(p.date)}</time>
      <strong>{p.title}</strong><Byline/>
    </a>)}</div>
    {[-1,1].map(n=><button type="button" key={n} className={n<0?'prev':'next'} onClick={()=>move(n)} aria-label={n<0?'Previous featured post':'Next featured post'}><Arrow direction={n}/></button>)}
  </nav>
}
function Author({site}){
  const first='I am a 20 year old second year graduate student'
  const intro=site.bio.startsWith(first)?first:''
  return <section className="author" aria-labelledby="greeting">
    <Wave/>
    <div className="bio">
      <div className="portrait">
        <Photo id="golden22" alt="Madison overlooking the Golden Gate Bridge in San Francisco"/>
        <h2 id="greeting">Hi, I'm Madison!</h2>
      </div>
      <div className="bio-copy">
        <p>{intro&&<span>{intro}</span>}{site.bio.slice(intro.length).split(/("[^"]+")/).map((part,i)=>i%2?<em key={i}>{part}</em>:part)}</p>
        {site.bioLabel&&<small>{site.bioLabel}</small>}
      </div>
    </div>
    <Wave/>
  </section>
}
function Summary({p,i}){
  return <article className="panel summary">
    <a href={href(p)} className="cover" data-post={p.slug} aria-label={p.title}><Photo id={p.preview} eager={i===0}/></a>
    <div><h2><a href={href(p)}>{p.title}</a></h2><Meta date={p.date}/>
      <p>{p.excerpt}</p><a href={href(p)} className="rainbow" aria-label={'Continue reading '+p.title}>Continue Reading</a>
    </div>
  </article>
}
function Sidebar({post,cards,categories,category}){
  const rest=cards.filter(c=>c.slug!==post?.slug)
  const related=rest.filter(c=>c.category===post?.category)
  return <aside className="sidebar">
    {!category&&<nav className="panel recent" aria-label="More posts"><h2>{related.length?'Related Posts':'Recent Posts'}</h2>
      {(related.length?related:rest).slice(0,3).map(c=><a key={c.slug} href={href(c)}>
        <Photo id={c.cover} small/><span><time dateTime={c.date}>{dateLabel(c.date)}</time>{c.title}</span>
      </a>)}</nav>}
    <nav className="panel categories" aria-label="Categories"><h2>Categories</h2>
      {categories.map(c=><a key={c.slug} aria-current={category===c.name?'page':undefined} href={'/category/'+c.slug+'/'}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>
        </svg>{c.name}
      </a>)}</nav>
  </aside>
}
function Inline({text}){
  return text.split(/(\*\*.+?\*\*|__.+?__)/g).map((s,i)=>i%2?<strong key={i} className={s.startsWith('__')?'heading':''}>{s.slice(2,-2)}</strong>:s)
}
export function Prose({body}){
  return <div className="prose">{body.split(/\n[ \t]*\n/).map((text,i)=>{
    const mark=text.match(/-\[INFO([234]?)\]-/)
    if(!mark)return <p key={i}><Inline text={text}/></p>
    const n=mark[1]||'1',before=text.slice(0,mark.index).trim()
    const rest=text.slice(mark.index+mark[0].length).trim()
    const title=rest.match(/^\*([^*]+)\*/)
    return <div key={i}>{before&&<p><Inline text={before}/></p>}
      <div className={'callout tone'+n}><span aria-hidden="true"><InfoIcon tone={n}/></span>
        {title&&<strong>{title[1]}</strong>}<Inline text={rest.slice(title?.[0].length||0).trimStart()}/>
      </div></div>
  })}</div>
}
function Gallery({post}){
  const dialog=useRef(null)
  const [index,select]=useState(null)
  const items=post.gallery, current=items[index]
  function move(n){select(i=>(i+n+items.length)%items.length)}
  if(!items.length)return null
  return <section aria-label="Photo gallery" className="gallery">
    {items.map((item,i)=><button type="button" key={i} aria-label={(item.video?'Play video ':'Open photo ')+(i+1)+' of '+items.length}
      onClick={()=>{select(i);dialog.current.showModal()}}>
      <Photo small id={item.image} alt={item.alt}/>{item.video&&<span aria-hidden="true">▶︎</span>}
    </button>)}
    <dialog ref={dialog} aria-label="Gallery viewer" onClick={e=>{if(e.target===dialog.current)dialog.current.close()}} onClose={()=>select(null)}
      onKeyDown={e=>{if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)}}>
      {current&&<div className="viewer">
        {current.video?<div className="movie"><iframe key={current.video} title={post.title+' video'} src={'https://www.youtube-nocookie.com/embed/'+current.video} allow="encrypted-media; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/>
          <a target="_blank" rel="noopener noreferrer" href={'https://www.youtube.com/watch?v='+current.video}>Watch on YouTube ↗</a></div>
        :<Photo id={current.full||current.image} alt={current.alt||post.title+' · photo '+(index+1)} eager/>}
        <div className="viewer-nav">
          <button type="button" aria-label="Previous photo" onClick={()=>move(-1)}><Arrow direction={-1}/></button>
          <span aria-live="polite">{index+1} / {items.length}</span>
          <button type="button" aria-label="Next photo" onClick={()=>move(1)}><Arrow/></button>
          <button type="button" aria-label="Close gallery" onClick={()=>dialog.current.close()}>×</button>
        </div>
      </div>}
    </dialog>
  </section>
}
function EndOfPost({post,cards,play}){
  const n=cards.findIndex(c=>c.slug===post.slug)
  return <div className="wrap below"><div className="after">
    <nav className="adjacent" aria-label="Adjacent posts">
      {[cards[n+1],cards[n-1]].map((p,i)=>p&&<a key={p.slug} className={i?'newer':'older'} onClick={()=>play('pop')} href={href(p)}>
        <Photo id={p.preview} small/><time dateTime={p.date}>{dateLabel(p.date)}</time><strong>{p.title}</strong>
        <span><span className="sr">{i?'Newer post':'Older post'}</span><Arrow direction={i?1:-1}/></span>
      </a>)}
    </nav>
    <Comments key={post.slug} slug={post.slug} play={play} archived={post.comments}/>
  </div></div>
}
function Brand({name}){
  return <strong>{name.split(' ').map((word,i)=><span key={i}>{i?' ':''}<b>{word.slice(0,1)}</b>{word.slice(1)}</span>)}</strong>
}
export default function Journal({site,cards,categories,category,post,images}){
  const {play,error}=useAudio()
  const filtered=cards.filter(p=>!category||p.category===category)
  const title=[post?.title||category,site.name+' '+site.label].filter(Boolean).join(' · ')
  return <Photos.Provider value={images}>
    <Head><title>{title}</title><meta name="description" content={post?.excerpt||'Madison Lucey’s travel diary, from Pennsylvania to Seattle by way of Route 66, with photographs and stories from the road.'}/></Head>
    <a href="#read" className="skip">Skip to the diary</a>
    <header className="mast"><Wave/><div className="wrap">
      <div className="headrow">
        <div><a className="brand" href="/"><Brand name={site.name}/> <span>{site.label}</span></a>
        {site.tagline&&<p>{site.tagline}</p>}</div>
        <nav className="diary-nav" aria-label="Blog navigation">
          {categories.map(c=><a key={c.slug} href={'/category/'+c.slug+'/'} aria-current={category===c.name?'page':undefined}>{c.name}</a>)}
          <a className="home" href="/" aria-current={!category&&!post?'page':undefined}>Blog Home</a>
        </nav>
        {site.portfolio&&<a className="push" href={site.portfolio} target="_blank" rel="noopener noreferrer" onClick={()=>play('portfolio')}><PushFace>Career Portfolio ✨</PushFace></a>}
      </div>
      {site.showCarousel&&cards.length>1&&<Featured cards={cards} play={play}/>}
    </div></header>
    {error&&<p className="notice" role="status">{error}</p>}
    <main id="read"><div className="wrap layout">
      <div>{post?<article className="panel story">
        <Photo id={post.cover} eager alt={post.title} className="hero"/>
        <div className="copy"><div className="story-byline"><Meta date={post.date}/><a className="jump-comments" href="#comments">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M20 3H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h2v4l6-4h8a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2Z"/></svg>Comments</a></div><h1>{post.title}</h1><Prose body={post.body}/></div>
        <Gallery post={post}/><Drums play={play}/>
      </article>:<><h1 className={category?'category-name':'sr'}>{category||title}</h1>
        {filtered.map((p,i)=><Summary key={p.slug} p={p} i={i}/>)}</>}</div>
      <Sidebar post={post} cards={cards} categories={categories} category={category}/>
    </div>
    {(post||category)&&<Author site={site}/>}
    {post&&<EndOfPost post={post} cards={cards} play={play}/>}
    </main>
    <footer><Wave bottom/><nav aria-label="Footer">
      {site.portfolio&&<a href={site.portfolio} target="_blank" rel="noopener noreferrer">About</a>}<a href="/">Blog</a>
      <a href="mailto:madisonlucey1@proton.me">madisonlucey1@proton.me</a>
    </nav><SocialLinks/>
      <p className="credits">
        <span>Developed Full Stack - Client &amp; Server Side by Madison Rose Lucey, M.S.</span>
        <span>Professional Software Engineering / Full-Stack Development.</span>
        <span>© 2022–2027 Madison Rose Lucey, M.S. All rights reserved. Proprietary content.</span>
        <span>Responsive Website Design | Search Engine Friendly</span>
      </p>
    </footer>
  </Photos.Provider>
}
