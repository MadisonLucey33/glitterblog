(async function () {
  if (location.protocol !== 'https:' || navigator.globalPrivacyControl || navigator.doNotTrack === '1') return
  if (['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return
  try {
    const config = await fetch('/api/diary-config', {credentials:'omit',referrerPolicy:'no-referrer'})
    if (!config.ok) return
    const {websiteId} = await config.json()
    if (!websiteId || document.getElementById('diary-traffic')) return
    const tracker = document.createElement('script')
    tracker.id = 'diary-traffic'
    tracker.src = 'https://cloud.umami.is/script.js'
    tracker.referrerPolicy = 'no-referrer'
    Object.assign(tracker.dataset, {
      websiteId, excludeSearch:'true', excludeHash:'true', doNotTrack:'true'
    })
    document.head.appendChild(tracker)
  } catch {
    // The diary remains available when analytics cannot load.
  }
})()
