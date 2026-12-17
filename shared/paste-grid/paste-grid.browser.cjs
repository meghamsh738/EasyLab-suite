const assert = require('node:assert/strict')
const fs = require('node:fs')
const http = require('node:http')
const os = require('node:os')
const path = require('node:path')
const { chromium } = require('../../web/node_modules/playwright')

const root = __dirname
const fixture = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>EasyLab editable paste grid</title>
<link rel="stylesheet" href="/paste-grid.css">
<style>
  body { background:#f4f6fa; margin:0; color:#142138; font-family:Inter,-apple-system,sans-serif; }
  main { background:#fff; border:1px solid #dfe4ec; border-radius:14px; margin:24px auto; padding:24px; width:min(940px,calc(100vw - 48px)); }
  h1 { font-size:26px; letter-spacing:-.4px; margin:0; } p { color:#617087; margin:5px 0 22px; }
</style>
<main><h1>Samples</h1><p>Paste from Excel or type in a cell.</p><div id="grid"></div></main>
<script type="module">
  import { mountGrid } from '/paste-grid.js'
  window.lastValue = 'Sample ID\\tRNA (ng/µL)\\tStock (µL)\\nPractice A\\t50\\t10\\nPractice B\\t1000\\t5\\nPractice C\\t1\\t\\nPractice D\\tinvalid\\t5'
  window.grid = mountGrid(document.querySelector('#grid'), {
    id: 'samples', label: 'Sample table', value: window.lastValue, hasHeader: true,
    onHeaderChange: value => window.header = value,
    onChange: value => window.lastValue = value,
    issues: [{ row: 4, col: 1, message: 'Enter a positive number.' }]
  })
</script>`

const server = http.createServer((request, response) => {
  const file = request.url === '/paste-grid.js' ? 'paste-grid.js' : request.url === '/paste-grid.css' ? 'paste-grid.css' : null
  if (!file) {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    response.end(fixture)
    return
  }
  response.writeHead(200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : 'text/css' })
  response.end(fs.readFileSync(path.join(root, file)))
})

;(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
    || path.join(os.homedir(), 'Library/Caches/ms-playwright/chromium_headless_shell-1223/chrome-headless-shell-mac-arm64/chrome-headless-shell')
  const browser = await chromium.launch({ executablePath, headless: true })
  try {
    const page = await browser.newPage({ viewport: { width: 1080, height: 720 }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto(`http://127.0.0.1:${server.address().port}/`)
    await page.getByRole('grid', { name: 'Sample table' }).waitFor()

    assert.equal(await page.locator('tbody tr').count(), 5)
    assert.equal(await page.getByLabel('B5').inputValue(), 'invalid')
    assert.equal(await page.getByLabel('B5').getAttribute('aria-invalid'), 'true')
    await page.getByLabel('B5').focus()
    assert.match(await page.locator('.easylab-paste-grid__issue').innerText(), /B5\s+Enter a positive number/)

    await page.getByLabel('B5').fill('100')
    assert.match(await page.evaluate(() => window.lastValue), /Practice D\t100\t5$/)
    await page.getByLabel('B5').press('ArrowDown')
    assert.equal(await page.locator('.easylab-paste-grid__address').innerText(), 'B5')

    await page.getByLabel('A2').focus()
    await page.getByLabel('A2').evaluate(input => {
      const data = new DataTransfer()
      data.setData('text/plain', 'Alpha\t1\t\nBeta\t2\t5')
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    })
    assert.equal(await page.getByLabel('A2').inputValue(), 'Alpha')
    assert.equal(await page.getByLabel('C2').inputValue(), '')
    assert.equal(await page.getByLabel('A3').inputValue(), 'Beta')
    assert.equal(await page.getByLabel('C3').inputValue(), '5')

    await page.getByLabel('A2').focus()
    await page.getByLabel('A2').press('Shift+ArrowRight')
    assert.equal(
      await page.locator('td.is-selected').count(),
      2,
      JSON.stringify({
        address: await page.locator('.easylab-paste-grid__address').innerText(),
        selected: await page.locator('td.is-selected').evaluateAll(cells => cells.map(cell => [cell.dataset.row, cell.dataset.column])),
      }),
    )
    const copied = await page.getByLabel('A2').evaluate(input => {
      const data = new DataTransfer()
      input.dispatchEvent(new ClipboardEvent('copy', { clipboardData: data, bubbles: true, cancelable: true }))
      return data.getData('text/plain')
    })
    assert.equal(copied, 'Alpha\t1')

    const first = await page.getByLabel('A2').boundingBox()
    const last = await page.getByLabel('C3').boundingBox()
    assert.ok(first && last)
    await page.mouse.move(first.x + 5, first.y + 5)
    await page.mouse.down()
    assert.equal(await page.locator('[data-paste-grid]').getAttribute('data-dragging'), 'true')
    const lastPoint = { x: last.x + last.width / 2, y: last.y + last.height / 2 }
    await page.mouse.move(lastPoint.x, lastPoint.y)
    const duringDrag = await page.locator('td.is-selected').count()
    const pointerTarget = await page.evaluate(({ x, y }) => {
      const target = document.elementFromPoint(x, y)?.closest?.('[data-row][data-column]')
      return target ? [target.dataset.row, target.dataset.column] : null
    }, lastPoint)
    await page.mouse.up()
    assert.equal(await page.locator('td.is-selected').count(), 6, `during drag: ${duringDrag}; pointer: ${JSON.stringify(pointerTarget)}; first: ${JSON.stringify(first)}; last: ${JSON.stringify(last)}`)

    const rowCount = await page.locator('tbody tr').count()
    await page.getByRole('button', { name: /Add row/ }).click()
    assert.equal(await page.locator('tbody tr').count(), rowCount + 1)
    assert.equal(await page.locator('.easylab-paste-grid__address').innerText(), `A${rowCount + 1}`)

    await page.getByLabel('B5').fill('invalid')
    await page.getByLabel('B5').focus()

    const screenshot = process.env.EASYLAB_GRID_SCREENSHOT || path.join(os.tmpdir(), 'easylab-paste-grid-browser.png')
    await page.screenshot({ path: screenshot, fullPage: true })
    const paste = text => page.getByLabel('A2').evaluate((input, text) => {
      input.focus()
      const data = new DataTransfer()
      data.setData('text/plain', text)
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    }, text)
    const previous = await page.evaluate(() => window.lastValue)
    await paste('S1\t"unterminated\nS2\t2')
    assert.match(await page.locator('.easylab-paste-grid__issue').innerText(), /Paste cancelled/)
    assert.equal(await page.evaluate(() => window.lastValue), previous)
    await paste('S1\t"line one\nline two"\nS2\t2')
    assert.equal(await page.getByLabel('B2').inputValue(), 'line one\nline two')
    await page.getByLabel('B2').fill('line one\nline three')
    assert.match(await page.evaluate(() => window.lastValue), /"line one\nline three"/)
    assert.equal(errors.length, 0, errors.join('\n'))
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true)
    console.log(`Grid browser checks passed. Screenshot: ${screenshot}`)
  } finally {
    await browser.close()
    server.close()
  }
})().catch(error => {
  console.error(error)
  server.close()
  process.exitCode = 1
})
