'use strict'
module.exports = function diaryConfig(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return res.status(405).end()
  const id = (process.env.UMAMI_WEBSITE_ID ?? 'a5d92244-a3ea-426e-8556-4bab1ffc1c4a').trim()
  const valid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)
  return res.status(200).json({websiteId: valid && process.env.VERCEL_ENV === 'production' ? id : null})
}
