import puppeteer from 'puppeteer-core'
const root = 'C:/Users/Perry/Kaldera/design/share-card'
const browser = await puppeteer.launch({ executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', headless: 'new', args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb'] })
const page = await browser.newPage()
await page.setViewport({ width: 2200, height: 1280, deviceScaleFactor: 2 })
await page.goto('file:///' + root + '/index.html', { waitUntil: 'networkidle0' })
await page.evaluate(() => document.fonts.ready)
await new Promise(r => setTimeout(r, 700))
for (const [id, name] of [['card-story', 'share-card-story@2x.png'], ['card-feed', 'share-card-feed@2x.png']]) {
  const el = await page.$('#' + id)
  await el.screenshot({ path: root + '/' + name })
  console.log('saved', name)
}
await page.evaluate(() => {
  const s = document.querySelector('.overlay-stage')
  s.style.backgroundImage = 'none'
  s.style.backgroundColor = '#000'
  s.style.boxShadow = 'none'
  document.documentElement.style.background = '#000'
  document.body.style.background = '#000'
})
const overlay = await page.$('#card-overlay')
await overlay.screenshot({ path: root + '/share-card-overlay-flat.png' })
console.log('saved overlay flat')
await page.evaluate(() => {
  const s = document.querySelector('.overlay-stage')
  s.style.backgroundImage = ''
  s.style.backgroundColor = ''
  s.style.boxShadow = ''
  document.documentElement.style.background = ''
  document.body.style.background = ''
})
await page.screenshot({ path: root + '/share-card-board.png', fullPage: true })
console.log('saved board')
await browser.close()