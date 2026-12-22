'use strict'

const { randomBytes, createHmac } = require('node:crypto')
const { isIP } = require('node:net')

const postQuery = `query PublishedPost($slug: String!) {
  post(stage: PUBLISHED, where: {slug: $slug}) { slug }
}`
const listQuery = `query PublishedComments($slug: String!, $skip: Int!) {
  post(stage: PUBLISHED, where: {slug: $slug}) { slug }
  comments(stage: PUBLISHED, where: {post: {slug: $slug}},
           orderBy: createdAt_ASC, first: 100, skip: $skip) {
    id name comment createdAt
  }
}`
const createMutation = `mutation SubmitForModeration($slug: String!, $name: String!, $email: String!, $comment: String!) {
  createComment(data: {post: {connect: {slug: $slug}},
                       name: $name, email: $email, comment: $comment}) { id }
}`

// Per-instance spam throttling. Counters contain no raw addresses.
const salt = randomBytes(32)
const meters = new Map()
function limited(group, key, count, seconds) {
  const now = Date.now()
  if (meters.size >= 2048) {
    for (const [k, record] of meters) if (record.until <= now) meters.delete(k)
    if (meters.size >= 2048) return true
  }
  const id = createHmac('sha256', salt).update(group + ':' + key).digest('hex')
  const current = meters.get(id)
  if (!current || now >= current.until) {
    meters.set(id, { count: 1, until: now + seconds * 1000 })
    return false
  }
  return ++current.count > count
}

function config() {
  const token = (process.env.HYGRAPH_TOKEN || process.env.GRAPHCMS_TOKEN || '').trim()
  const url = (process.env.HYGRAPH_ENDPOINT || process.env.NEXT_PUBLIC_GRAPHCMS_ENDPOINT || '').trim()
  if (!token || !/^https:\/\/[a-z0-9-]+(?:\.cdn)?\.(?:hygraph|graphcms)\.com\/(?:v2|content)\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(url)) return
  return { url, token }
}

async function request(target, query, variables) {
  const res = await fetch(target.url, {
    method: 'POST',
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(5500),
    headers: {
      Authorization: 'Bearer ' + target.token,
      Accept: 'application/json',
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ query, variables })
  })
  if (!res.ok) throw new Error('Service unavailable')
  const result = await res.json()
  if (!result?.data || result.errors?.length) throw new Error('Invalid service response')
  return result.data
}

function slugOK(value) {
  return typeof value === 'string' && value.length <= 100 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
}

function fields(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return
  const { name, email = '', comment } = input
  const slug = input.post ?? input.slug
  if (![name, email, comment].every(value => typeof value === 'string') || !slugOK(slug)) return
  if (input._gotcha || input.company || input.website) return
  if (!name.trim() || name.length > 60 || /[@<>\r\n\t]/.test(name)) return
  if (email.length > 250 || email.trim() && !/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(email.trim())) return
  if (!comment.trim() || comment.length > 3000) return
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(name+email+comment)) return
  return { slug, name: name.trim(), email: email.trim(), comment: comment.trim() }
}

function sameOrigin(req) {
  try {
    const url = new URL(req.headers.origin)
    return url.origin === req.headers.origin && url.host === req.headers.host &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost','127.0.0.1'].includes(url.hostname)))
  } catch { return false }
}

// Preserve text, omit extra properties, and redact email addresses accidentally included by a reader.
// Render name and comment as plain React children. Never parse them as HTML.
function safeComment(row) {
  if (!row || ![row.id, row.name, row.comment, row.createdAt].every(x => typeof x === 'string')) return
  if (!/^[a-zA-Z0-9_-]{1,100}$/.test(row.id) || !Number.isFinite(Date.parse(row.createdAt))) return
  const name = row.name.trim().split(/\s+/)[0]
  const text = row.comment.trim().replace(/[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+/g, '[email removed]')
  return { id: row.id, name: !name || name.includes('@') ? 'Reader' : name, comment: text, createdAt: row.createdAt }
}

module.exports = async function comments(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  const status = (enabled, comments = [], hasMore = false) => res.status(200).json({ enabled, comments, hasMore })
  const fail = code => res.status(code).json({ ok: false })
  const target = config()
  const addr = req.headers['x-real-ip']
  const ip = typeof addr === 'string' && isIP(addr) ? addr : req.socket?.remoteAddress || 'local'
  if (req.method === 'GET') {
    if (!target) return status(false)
    const url = new URL(req.url, 'https://localhost')
    const slug = url.searchParams.get('slug') ?? url.searchParams.get('post')
    if (slug === null) return status(true)
    const skip = url.searchParams.get('skip') || '0'
    if (!slugOK(slug) || !/^\d{1,5}$/.test(skip)) return fail(400)
    if (limited('read', ip, 90, 60)) return fail(429)
    try {
      const data = await request(target, listQuery, { slug, skip: Number(skip) })
      if (data.post?.slug !== slug || !Array.isArray(data.comments)) return status(false)
      return status(true, data.comments.map(safeComment).filter(Boolean), data.comments.length === 100)
    } catch { return status(false) }
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    return fail(405)
  }
  if (!target) return fail(503)
  if (!sameOrigin(req)) return fail(403)
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || '')) return fail(415)
  if (Number(req.headers['content-length']) > 16384) return fail(413)
  let entry
  try {
    const data = req.body
    const raw = typeof data === 'string' ? data : JSON.stringify(data)
    if (Buffer.byteLength(raw) > 16384) return fail(413)
    entry = fields(typeof data === 'string' ? JSON.parse(raw) : data)
  } catch { return fail(400) }
  if (!entry) return fail(400)
  if (limited('address', ip, 4, 600) || (entry.email && limited('email', entry.email.toLowerCase(), 3, 600)) || limited('instance', 'total', 30, 60)) {
    res.setHeader('Retry-After', '600')
    return fail(429)
  }
  try {
    const { post } = await request(target, postQuery, { slug: entry.slug })
    if (post?.slug !== entry.slug) return fail(404)
    // Hygraph creates a DRAFT. Publishing is reserved for moderation in Studio.
    const { createComment } = await request(target, createMutation, entry)
    if (typeof createComment?.id !== 'string' || !createComment.id) return fail(502)
    return res.status(201).json({ ok: true })
  } catch { return fail(502) }
}
