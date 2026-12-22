'use strict'
;(async function(){
  const container=document.getElementById('journal-current-update')
  if(!container)return
  try{
    const response=await fetch('/api/diary-updates')
    if(!response.ok)return
    const data=await response.json(),u=data.update
    if(data.status!=='ready'||!u||typeof u.title!=='string'||typeof u.message!=='string'||!Number.isFinite(Date.parse(u.publishedAt)))return
    const detail=document.createElement('details'),summary=document.createElement('summary'),title=document.createElement('span'),time=document.createElement('time'),message=document.createElement('div')
    detail.className='diary-update';title.className='diary-update-title';title.textContent=u.title
    time.dateTime=u.publishedAt;time.textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'long',timeZone:'America/New_York'}).format(new Date(u.publishedAt))
    summary.append(title,' · ',time);message.className='diary-update-message';message.textContent=u.message;detail.append(summary,message);container.replaceChildren(detail)
  }catch{}
})()
;(function(){
  const section=document.querySelector('.journal-comments');if(!section)return
  const slug=section.dataset.slug,form=section.querySelector('form'),list=section.querySelector('.journal-comment-list'),more=section.querySelector('.journal-more-comments'),status=section.querySelector('.journal-comment-status')
  const message=(text,parent=list)=>{const p=document.createElement('p');p.textContent=text;parent.append(p)}
  let skip=0,loading=false
  async function load(){
    if(loading)return;loading=true;more.disabled=true
    try{
      const r=await fetch('/api/comments?slug='+encodeURIComponent(slug)+'&skip='+skip,{cache:'no-store'}),data=await r.json()
      if(!r.ok||!data.enabled||!Array.isArray(data.comments))throw Error('Unavailable')
      form.hidden=false;if(skip===0)list.replaceChildren()
      if(!data.comments.length&&skip===0)message('No comments yet. Be the first to leave one!')
      for(const c of data.comments){const item=document.createElement('article'),head=document.createElement('strong');head.textContent=c.name;item.append(head);message(c.comment,item);list.append(item)}
      skip+=data.comments.length;more.hidden=!data.hasMore
    }catch{if(skip===0)message('Comments are temporarily unavailable. Please try again later.')}
    finally{loading=false;more.disabled=false}
  }
  more.addEventListener('click',load)
  form.addEventListener('submit',async event=>{
    event.preventDefault();const button=form.querySelector('button');button.disabled=true;status.textContent='Submitting…'
    try{
      const data=Object.fromEntries(new FormData(form));data.post=slug
      const r=await fetch('/api/comments',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
      const output=await r.json();if(!r.ok||!output.ok)throw Error('Submission failed')
      form.reset();status.textContent='Thank you! Your comment is awaiting moderation.'
    }catch{status.textContent='Your comment could not be submitted. Please try again.'}
    finally{button.disabled=false}
  })
  load()
})()
