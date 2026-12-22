'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const { mock } = require('node:test')
const mod = require.resolve('./api/comments.js')
const endpoint = 'https://us-east-1.cdn.hygraph.com/content/project/master'
const url = '/api/comments/?slug=blog-3'
const form = {post:'blog-3',name:'Jane',comment:'Interesting!\nThank you.',email:'reader@example.invalid',_gotcha:''}
const post = {slug:'blog-3'}
const pub = {id:'xyz',name:'Sarah',createdAt:'2023-06-01T16:06:00.000Z',comment:'Exciting!'}
const origin = 'https://blog.example.invalid'
const vars = ['HYGRAPH_TOKEN','GRAPHCMS_TOKEN','HYGRAPH_ENDPOINT','NEXT_PUBLIC_GRAPHCMS_ENDPOINT']
const previous = Object.fromEntries(vars.map(k=>[k,process.env[k]]))
test.afterEach(()=>{
  mock.restoreAll()
  for(const key of vars) {
    if(previous[key]===undefined) delete process.env[key]
    else process.env[key]=previous[key]
  }
})
function fixture(responses=[],env={HYGRAPH_TOKEN:'dummy',HYGRAPH_ENDPOINT:endpoint}){
  for(const key of vars) delete process.env[key]
  Object.assign(process.env,env)
  const requests=[]
  delete require.cache[mod]
  const handler = require(mod)
  mock.method(global,'fetch',async (url,opts)=>{
    const body = JSON.parse(opts.body)
    requests.push({url,opts,...body})
    const result=responses.shift()
    if(!result || result instanceof Error) throw (result || new Error('Unanticipated fetch'))
    if(result instanceof Response) return result
    return Response.json(result)
  })
  async function call(method='POST',data=form,path=url,headers={}){
    const req={method,body:data,url:path,headers:{'content-type':'application/json; charset=utf-8',origin,host:'blog.example.invalid','x-real-ip':'192.0.2.1',...headers}}
    const res={headers:{},setHeader(k,v){this.headers[k]=v},status(code){this.code=code;return this},json(d){this.data=d}}
    await handler(req,res)
    assert.equal(res.headers['Cache-Control'],'private, no-store')
    assert.doesNotMatch(JSON.stringify(res.data),/Authorization|Bearer|dummy|@|reader@example|private detail/)
    return res
  }
  return {call,requests}
}
test('missing configuration gives disabled state and no writes',async()=>{
  const {call,requests} =fixture([],{})
  assert.deepEqual((await call('GET')).data,{enabled:false,comments:[],hasMore:false})
  assert.equal((await call()).code,503)
  assert.equal(requests.length,0)
})
test('bad host, plain HTTP and userinfo never receive credentials',async()=>{
  const {call,requests}=fixture()
  for (const value of ['https://hygraph.com.example.org/v2/project/master', 'http://us.hygraph.com/v2/project/master', 'https://us.hygraph.com@other.example/v2/project/master', 'https://us.hygraph.com/v2/project/master?token=oops']) {
    process.env.HYGRAPH_ENDPOINT=value
    assert.equal((await call('GET')).data.enabled,false)
    assert.equal((await call()).code,503)
  }
  assert.equal(requests.length,0)
})
test('published fields only, support legacy variables, minimize reader data',async()=>{
  const {call,requests}= fixture([{data:{post,comments:[{...pub,name:'Sarah Doe',email:'reader@example.invalid',comment:'Exciting! jane@example.invalid',extra:'private detail'}]}}],{GRAPHCMS_TOKEN:'dummy',NEXT_PUBLIC_GRAPHCMS_ENDPOINT:'https://api-us-east-1.graphcms.com/v2/project/master'})
  assert.equal((await call('GET',null,'/api/comments/')).data.enabled,true)
  const result = await call('GET')
  assert.equal(result.code,200)
  assert.deepEqual(result.data,{enabled:true,comments:[{...pub,comment:'Exciting! [email removed]'}],hasMore:false})
  const q=requests[0]
  assert.match(q.query,/comments\(stage: PUBLISHED/)
  assert.match(q.query,/post\(stage: PUBLISHED/)
  assert.doesNotMatch(q.query,/email|DRAFT|mutation/i)
  assert.equal(q.opts.headers.Authorization,'Bearer dummy')
  assert.equal(q.opts.redirect,'error')
  assert.deepEqual(q.variables,{slug:post.slug,skip:0})
})
test('next comments page receives a numeric offset',async()=>{
  const {call,requests}=fixture([{data:{post,comments:Array(100).fill(pub)}}])
  const result=await call('GET',null,url+'&skip=100')
  assert.equal(result.data.comments.length,100)
  assert.equal(result.data.hasMore,true)
  assert.equal(requests[0].variables.skip,100)
})
test('invalid and unpublished targets never expose comments',async()=>{
  const {call,requests}=fixture([{data:{post:null,comments:[pub]}},{data:{post,comments:[pub]},errors:[{message:'private detail'}]},new Error('private detail')])
  for(const target of ['/api/comments/?slug=abc%2Fdef',url+'&skip=-100'])assert.equal((await call('GET',null,target)).code,400)
  for(let i=0;i<3;i++)assert.deepEqual((await call('GET')).data,{enabled:false,comments:[],hasMore:false})
  assert.equal(requests.length,3)
})
test('one draft create uses variables and original slug, the response never echoes personal data',async()=>{
  const {call,requests}=fixture([{data:{post}},{data:{createComment:{id:'foo'}}}])
  const result = await call('POST',JSON.stringify({...form, comment:'Nice! <img> $test " \nשלום',publish:true}))
  assert.equal(result.code,201)
  assert.deepEqual(result.data,{ok:true})
  assert.equal(requests.length,2)
  assert.deepEqual(requests[0].variables,{slug:form.post})
  assert.match(requests[0].query,/PUBLISHED/)
  assert.match(requests[1].query,/createComment/)
  assert.doesNotMatch(requests[1].query,/publishComment|reader@example|img|updateComment|deleteComment/)
  assert.deepEqual(requests[1].variables,{slug:form.post,name:form.name,comment:'Nice! <img> $test " \nשלום',email:form.email})
})
test('same-origin JSON required, malformed requests, bot fields and oversized messages fail closed',async()=>{
  const {call,requests}=fixture()
  assert.equal((await call('HEAD')).code,405)
  assert.equal((await call('POST',form,url,{origin:'https://other.invalid'})).code,403)
  assert.equal((await call('POST',form,url,{'content-type':'text/plain'})).code,415)
  assert.equal((await call('POST',form,url,{'content-length':'20000'})).code,413)
  assert.equal((await call('POST','x'.repeat(16385))).code,413)
  for(const data of ['oops',null,{},[],1, ...[{_gotcha:'bot'},{company:'spam'},{comment:' '},{comment:'a'.repeat(3001)},{name:'b'.repeat(61)},{name:'\u202er'},{name:5},{post:'evil/target'},{email:'a@@b.com'}].map(f=>({...form,...f}))]) {
    assert.equal((await call('POST',data)).code,400)
  }
  assert.equal(requests.length,0)
})
test('unpublished parent, refused mutation, missing confirmation and network errors never claim success',async()=>{
  const {call,requests}=fixture([{data:{post:null}},{data:{post}},{errors:[{message:'private detail'}]},{data:{post}},{data:{createComment:{}}},new Error('private detail')])
  assert.equal((await call()).code,404)
  assert.equal(requests.length,1)
  assert.equal((await call()).code,502)
  assert.equal((await call()).code,502)
  assert.equal((await call('POST',{...form,email:'other@email.invalid'})).code,502)
})
test('throttles an address without persisting client details',async()=>{
  const {call,requests}=fixture(Array.from({length:4},()=>({data:{post:null}})))
  for(let i=0;i<4;i++)assert.equal((await call('POST',{...form,email:'user'+i+'@example.invalid'})).code,404)
  assert.equal((await call()).code,429)
  assert.equal(requests.length,4)
})
test('a blank or omitted email is accepted without inventing an address',async()=>{
  const {call,requests}=fixture(Array.from({length:4},()=>[{data:{post}},{data:{createComment:{id:'accepted'}}}]).flat())
  for(const email of [undefined,'',' ','']){
    const result=await call('POST',JSON.stringify({...form,email}))
    assert.equal(result.code,201)
    assert.equal(requests.at(-1).variables.email,'')
  }
})
