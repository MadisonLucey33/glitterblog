import {useEffect,useRef,useState} from 'react'
import {PushFace} from './Details'

const api='/api/comments/'
const contactKey='diary:remember'
const keyFor=c=>[c.name,c.text].map(s=>s.trim().replace(/\s+/g,' ')).join('\n')
const dateLabel=d=>new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'2-digit',year:'numeric',timeZone:'UTC'})

function Prompt({online}){
  return <div className="prompt" aria-hidden="true">
    <svg viewBox="0 0 310 129" fill="none">
      <path stroke="currentColor" strokeWidth="3" d="M10.9756 5C31.3756 18.3237 42.2813 22.3973 46.3024 42.0904C51.5051 67.5697 18.9366 75 6.00002 96.4577C-15.9765 132.91 85.5 124.914 108 124.914H310M10.9756 5C16.4488 12.6215 18.9366 26.9662 18.9366 26.9662M10.9756 5C22.5 8.5 38 7 38 7"/>
    </svg>
    <span>{online?'To comment!':'Save draft'}</span>
  </div>
}

export default function Comments({slug,play,archived=[]}){
  const draftKey='diary:draft:'+slug
  const form=useRef(null)
  const sending=useRef(false)
  const [endpoint,connect]=useState(null)
  const [items,setItems]=useState(archived)
  const [state,status]=useState('')
  const [saved,setSaved]=useState(false)
  const [skip,setSkip]=useState(0)
  const [busy,setBusy]=useState(false)
  const [failed,setFailed]=useState(false)

  useEffect(()=>{
    const fields=form.current.elements
    try {
      const draft=localStorage.getItem(draftKey)
      if(draft){fields.comment.value=draft;setSaved(true)}
      const data=JSON.parse(localStorage.getItem(contactKey))
      if(data){fields.namedItem('name').value=data.name;fields.email.value=data.email;fields.remember.checked=true}
    }catch{}
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),9500)
    const get=url=>fetch(url,{signal:controller.signal,cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null)
    let active=true
    Promise.all([get(api+'?slug='+encodeURIComponent(slug)),get('/reader-notes.json')]).then(([data,config])=>{
      clearTimeout(timeout)
      if(!active)return
      const id=config?.formId
      const live=data?.enabled===true&&Array.isArray(data.comments)
      const inbox=typeof id==='string'&&/^[a-zA-Z0-9]{6,32}$/.test(id)?'https://formspree.io/f/'+id:''
      connect(live?api:inbox)
      if(live){merge(data.comments);setSkip(data.hasMore?100:0)}
    })
    return ()=>{active=false;clearTimeout(timeout);controller.abort()}
  },[slug,draftKey])

  function merge(rows){
    const fresh=rows.filter(r=>r?.id&&r.name&&r.comment&&Number.isFinite(Date.parse(r.createdAt)))
      .map(r=>({id:r.id,name:r.name,date:new Date(r.createdAt).toISOString().slice(0,10),text:r.comment}))
    setItems(old=>{
      const ids=new Set(old.map(r=>r.id))
      const copies=new Set(old.filter(r=>!r.id).map(keyFor))
      return [...old,...fresh.filter(r=>!ids.has(r.id)&&!copies.has(keyFor(r)))].sort((a,b)=>a.date.localeCompare(b.date))
    })
  }
  async function more(){
    setBusy(true);setFailed(false)
    try{
      const res=await fetch(api+'?slug='+encodeURIComponent(slug)+'&skip='+skip,{cache:'no-store',signal:AbortSignal.timeout(13000)})
      const data=await res.json()
      if(!res.ok||!data.enabled||!Array.isArray(data.comments))throw new Error()
      merge(data.comments);setSkip(data.hasMore?skip+100:0)
    }catch{setFailed(true)}finally{setBusy(false)}
  }
  function clearDraft(){
    try{localStorage.removeItem(draftKey);setSaved(false);return true}catch{return false}
  }
  function forget(){
    try{localStorage.removeItem(contactKey)}catch{}
  }
  async function submit(event){
    event.preventDefault()
    if(endpoint===null||sending.current)return
    const fields=form.current.elements
    const values=new FormData(form.current)
    values.delete('remember')
    if(values.get('_gotcha'))return
    if(!values.get('comment').trim()){status('Please enter a comment.');return}
    if(!endpoint){
      try{
        localStorage.setItem(draftKey,values.get('comment'));setSaved(true)
        status('Draft saved on this device. Nothing was sent.')
      }catch{status('This browser could not save your draft. Please copy it before leaving.')}
      return
    }
    if(!values.get('name').trim()){status('Please enter your first name.');return}
    sending.current=true
    status('Sending…')
    const controller=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),18000)
    const useAPI=endpoint===api
    try{
      const res=await fetch(endpoint,{
        method:'POST',redirect:'error',credentials:useAPI?'same-origin':'omit',
        headers:useAPI?{'Content-Type':'application/json',Accept:'application/json'}:{Accept:'application/json'},
        body:useAPI?JSON.stringify({...Object.fromEntries(values),slug}):values,signal:controller.signal
      })
      if(res.status===429){status('Please wait a few minutes before sending another comment.');return}
      if(!res.ok||(useAPI&&res.status!==201)||(await res.json())?.ok!==true)throw new Error()
      if(fields.remember.checked){
        try{localStorage.setItem(contactKey,JSON.stringify({name:values.get('name'),email:values.get('email')}))}catch{}
      }else{
        forget();fields.namedItem('name').value='';fields.email.value=''
      }
      fields.comment.value=''
      clearDraft()
      status('Thank you! Your note has been sent to Madison for review.')
    }catch{
      status('Delivery could not be confirmed. Your note is still here.')
    }finally{clearTimeout(timeout);sending.current=false}
  }

  return <div id="comments" tabIndex={-1}>
    <section className="panel notes">
      <h2>Write me a note</h2>
      <form ref={form} onSubmit={submit} method="post" action={api} onInput={()=>status('')}>
        <input type="hidden" name="post" value={slug}/>
        <input name="_gotcha" hidden tabIndex={-1} autoComplete="off"/>
        <fieldset disabled={state==='Sending…'}>
          <textarea aria-label="Comment" placeholder="Comment" name="comment" rows="5" maxLength="3000" required/>
          <div className="identity">
            <input aria-label="First name" placeholder="First name" name="name" autoComplete="given-name" maxLength="60" disabled={!endpoint} required/>
            <input aria-label="Email (optional, private)" placeholder="Email (optional)" name="email" type="email" autoComplete="email" maxLength="250" disabled={!endpoint}/>
          </div>
          <label><input type="checkbox" name="remember" disabled={!endpoint} onChange={e=>{if(!e.target.checked)forget()}}/> Remember my name and any email I provide on this device.</label>
          <p className="privacy">{endpoint===null?'Checking comment availability…':endpoint?
            <>Your first name and comment may appear after review. If you provide an email, it stays private. {endpoint!==api&&<a href="https://formspree.io/legal/privacy-policy/" target="_blank" rel="noopener noreferrer">Formspree privacy policy</a>}</>:
            'Commenting is offline. You can save a draft on this device.'}</p>
          <div className="write">
            <button className="push" type="submit" disabled={endpoint===null} aria-label={endpoint?'Push Me — send comment for review':'Push Me — save draft'} onClick={()=>play('fanfare')}><PushFace>Push Me 😋</PushFace></button>
            <Prompt online={!!endpoint}/>
          </div>
        </fieldset>
        <p role="status">{state}</p>
        {saved&&<button type="button" className="discard" onClick={()=>{if(clearDraft()){form.current.elements.comment.value='';status('Saved draft removed.')}}}>Delete saved draft</button>}
      </form>
    </section>
    {items.length>0&&<section className="panel comments">
      <h2>{items.length} {items.length===1?'Comment':'Comments'}</h2>
      {items.map((c,i)=><article key={c.id||i}>
        <strong>{c.name}</strong> on <time dateTime={c.date}>{dateLabel(c.date)}</time><p>{c.text}</p>
      </article>)}
      {!!skip&&<button type="button" disabled={busy} onClick={more}>{failed?'Try again':'Read more comments'}</button>}
    </section>}
  </div>
}
