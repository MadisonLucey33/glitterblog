'use strict'
const J=require('../lib/journal')
const {sitemap}=require('../lib/discovery.cjs')
module.exports=async function postMap(req,res) {
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(!['GET','HEAD'].includes(req.method)){
    res.setHeader('Allow','GET, HEAD')
    return res.status(405).end()
  }
  try {
    const paths=['/journal/','/announcements/']
    const slugs=await J.publishedSlugs()
    for (const slug of slugs) paths.push(J.urlFor(slug))
    const body=sitemap(paths)
    res.setHeader('Content-Type','application/xml; charset=utf-8')
    res.setHeader('Cache-Control','public, max-age=0, s-maxage=300, stale-if-error=86400')
    return req.method==='HEAD'?res.status(200).end():res.status(200).send(body)
  } catch {
    res.setHeader('Retry-After','300')
    return res.status(503).end()
  }
}
