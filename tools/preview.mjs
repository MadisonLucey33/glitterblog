import comments from '../hosting/api/comments.js'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
const root=path.resolve('out')
const mime={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',json:'application/json',webp:'image/webp',woff2:'font/woff2',mp3:'audio/mpeg',wav:'audio/wav'}
if(!fs.existsSync(path.join(root,'index.html')))throw Error('Run npm run build first')
const port=Number(process.env.PORT||4173)
http.createServer(async(req,res)=>{
  try{
    const p=decodeURIComponent(new URL(req.url,'http://localhost').pathname)
    if(p==='/api/comments/'||p==='/api/comments'){
      if(req.headers.host!=='127.0.0.1:'+port){res.writeHead(403);res.end();return}
      if(req.method==='POST'){
        let size=0
        const chunks=[]
        for await(const part of req){
          size+=part.length
          if(size>16384){res.writeHead(413);res.end();return}
          chunks.push(part)
        }
        req.body=Buffer.concat(chunks).toString('utf8')
      }
      res.status=code=>{res.statusCode=code;return res}
      res.json=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data))}
      await comments(req,res)
      return
    }
    let file=path.resolve(root,'.'+p)
    if(file!==root&&!file.startsWith(root+path.sep)) throw Error()
    if(fs.statSync(file).isDirectory())file=path.join(file,'index.html')
    const len=fs.statSync(file).size
    const opts={};let status=200
    const m=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
    res.setHeader('Content-Type',mime[path.extname(file).slice(1)]||'application/octet-stream')
    res.setHeader('Accept-Ranges','bytes')
    if(m){
      opts.start=+m[1];opts.end=m[2]?Math.min(+m[2],len-1):len-1
      if(opts.start>opts.end){res.writeHead(416);res.end();return}
      res.setHeader('Content-Range','bytes '+opts.start+'-'+opts.end+'/'+len)
      status=206
    }
    res.setHeader('Content-Length',m?opts.end-opts.start+1:len)
    res.writeHead(status)
    if(req.method==='HEAD')res.end()
    else fs.createReadStream(file,opts).on('error',()=>res.destroy()).pipe(res)
  }catch{res.writeHead(404,{'Content-Type':'text/html'});res.end(fs.readFileSync(path.join(root,'404.html')))}
}).listen(port,'127.0.0.1',()=>console.log('Preview at http://127.0.0.1:'+port))
