'use strict'

const query = `query LatestDiaryUpdate {
  diaryUpdates(stage: PUBLISHED, orderBy: publishedAt_DESC, first: 1) {
    title
    message
    publishedAt
  }
}`

function config() {
  const endpoint = (process.env.DIARY_UPDATES_ENDPOINT || process.env.HYGRAPH_ENDPOINT || process.env.NEXT_PUBLIC_GRAPHCMS_ENDPOINT || '').trim()
  const token = (process.env.DIARY_UPDATES_TOKEN || process.env.HYGRAPH_TOKEN || process.env.GRAPHCMS_TOKEN || '').trim()
  if (!token || !/^https:\/\/[a-z0-9-]+(?:\.cdn)?\.(?:hygraph|graphcms)\.com\/(?:v2|content)\/[a-z0-9_-]+\/[a-z0-9_-]+\/?$/i.test(endpoint)) return null
  return { endpoint, token }
}

function readUpdate(data) {
  if (!Array.isArray(data)) throw new Error('Invalid response')
  if (!data.length) return null
  const { title, message, publishedAt } = data[0] || {}
  if (typeof title !== 'string' || !title.trim() ||
      typeof message !== 'string' || !message.trim() ||
      typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt))) {
    throw new Error('Invalid update')
  }
  return { title, message, publishedAt, ...announcementPhotos(data[0]) }
}

module.exports = async function diaryUpdates(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ status: 'method_not_allowed', update: null })
  }
  const target = config()
  if (!target) return res.status(200).json({ status: 'not_configured', update: null })
  try {
    async function load(document) {
    const response = await fetch(target.endpoint, {
      method: 'POST',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: 'Bearer ' + target.token,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({ query: document })
    })
    if (!response.ok) throw new Error('Unavailable')
    const result = await response.json()
    return result
    }
    let result
    try { result = await load(query.replace('    publishedAt','    publishedAt\n    announcementPhotos(first: 50) { url mimeType }')) } catch {}
    if (!Array.isArray(result?.data?.diaryUpdates) || result.errors?.length) result = await load(query)
    if (result.errors?.length) throw new Error('Invalid response')
    const update = readUpdate(result.data?.diaryUpdates)
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, must-revalidate')
    return res.status(200).json({ status: 'ready', update })
  } catch {
    return res.status(503).json({ status: 'unavailable', update: null })
  }
}

function announcementPhotos(row) {
  const seen = new Set()
  const photos = []
  for (const file of Array.isArray(row.announcementPhotos) ? row.announcementPhotos : []) {
    if (!/^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(file?.mimeType)) continue
    let url
    try { url = new URL(file.url) } catch { continue }
    if (url.protocol !== 'https:' || url.username || url.password || seen.has(url.href)) continue
    seen.add(url.href)
    photos.push(url.href)
  }
  return photos.length ? {photos} : {}
}
