import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync, mkdirSync, existsSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createRequire } from 'node:module'
const online = process.argv.includes('--online')
const capture = process.argv.includes('--capture')
const temporary = mkdtempSync(join(tmpdir(), 'vm-check-'))
const shots = []
const name = 'stripe-fulfillment-ledger'
const passed = []
let base = (process.env.PREVIEW_ORIGIN || 'https://ethanchen7vm.github.io') + '/' + name + '/'
const problems = new Set()
let child, browser
const test = (result, message) => {
  assert.ok(result, message)
  passed.push(message)
}
try {
  if (!online) {
    child = spawn(process.execPath, ['serve.mjs'], {
      env: { ...process.env, PORT: '0', DEMO_DB: join(temporary, 'check.sqlite') },
      stdio: ['ignore', 'pipe', 'inherit'],
    })
    base = await Promise.race([
      once(child.stdout, 'data').then(([x]) => String(x).trim()),
      once(child, 'exit').then(() => {
        throw Error('Preview unavailable')
      }),
    ])
  }
  const systemBrowser =
    process.env.CHROME_PATH ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    ].find((x) => existsSync(x))
  browser = await chromium.launch({ executablePath: systemBrowser, headless: true })
  const context = await browser.newContext({
    locale: 'en-US',
    viewport: { width: 1440, height: 900 },
    reducedMotion: 'reduce',
    acceptDownloads: true,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(online ? 30000 : 6500)
  page.on('pageerror', (error) => problems.add(error.message))
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().endsWith('/api'))
      problems.add(res.status() + ' ' + res.url())
  })
  const $ = (s) => page.locator(s)
  const click = (s) => $(s).click()
  const fill = (s, v) => $(s).fill(v)
  const txt = async (s) => (await $(s).innerText()).trim()
  const wait = async (s, part) =>
    page.waitForFunction(
      ([selector, text]) => document.querySelector(selector)?.textContent.includes(text),
      [s, part],
    )
  const visit = async (path = '') => {
    const response = await page.goto(base + path, { waitUntil: 'load' })
    assert.ok(response.ok(), String(response.status()) + ' ' + response.url())
    await $('h1').first().waitFor()
    await ready()
  }
  async function ready() {
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
    })
  }
  const viewport = async (width, height = width < 600 ? 844 : 900) => {
    await page.setViewportSize({ width, height })
    await ready()
  }
  const fit = async () => {
    const spill = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    assert.equal(
      spill,
      0,
      'Unexpected horizontal overflow at ' + page.viewportSize().width + 'px ' + page.url(),
    )
  }
  const shot = async (label) => {
    await ready()
    if (!capture) return
    mkdirSync('evidence', { recursive: true })
    await page.screenshot({
      path: 'evidence/' + label + '.png',
      fullPage: !(await $('dialog[open]').count()),
      animations: 'disabled',
      caret: 'hide',
    })
    shots.push(label)
  }
  const widths = [320, 360, 390, 430, 768, 1024, 1440]
  async function layout(label) {
    for (const w of widths) {
      await viewport(w)
      await fit()
    }
    test(true, label + ' · no page overflow at ' + widths.join(', ') + ' CSS px')
  }
  for (const simulation of online ? [true] : [true, false]) {
    const tag = simulation ? 'Browser simulation' : 'Local service'
    await visit(simulation ? '?preview=1' : '')
    await wait('#engine', tag)
    await $('#demo .card').first().waitFor()
    await layout(tag)
    if (simulation) await shot('overview')
    const image = async (name) => {
      if (simulation) await shot(name)
    }
    const mobile = async () => {
      await viewport(390)
      await fit()
      await image('mobile')
      await viewport(1440)
    }
    await click('#new')
    await $('#retry:enabled').waitFor()
    await image('order')
    await click('#fault')
    await wait('#note', 'rolled back')
    test((await txt('.number')) === '0', tag + ' · failure grants nothing')
    await image('before')
    await click('#retry')
    await wait('.number', '100')
    await image('grant')
    await click('#retry')
    await wait('#note', 'Already fulfilled')
    await click('#resend')
    await page.waitForFunction(
      () => document.querySelectorAll('.grid > .stack:first-child .entry').length === 2,
    )
    test((await txt('.number')) === '100', tag + ' · second ID still gives one credit grant')
    await image('after')
    const pending = page.waitForEvent('download')
    await click('#use')
    await pending
    await wait('.number', '99')
    await click('#retry')
    await wait('#note', 'Already fulfilled')
    test((await txt('.number')) === '99', tag + ' · retry after spend keeps balance')
    await image('spent')
    await mobile()
    test(
      (await $('.grid > .stack:last-child .entry').count()) === 2,
      tag + ' · a grant and a single debit explain the balance',
    )
    await click('#other')
    await wait('.number', '0')
    test((await txt('.number')) === '0', tag + ' · other account remains empty')

    await fit()
  }

  const expectedLocale = (await $('html').getAttribute('lang')) === 'ar' ? 'ar/' : ''
  assert.equal(
    await $('[data-study]').getAttribute('href'),
    'https://ethanchen7vm.github.io/ethanchen7vm/' + expectedLocale + name + '/',
  )
  assert.equal(
    await $('[data-repo]').getAttribute('href'),
    'https://github.com/ethanchen7vm/' + name,
  )
  await fit()

  assert.deepEqual([...problems], [])
  const report = {
    project: name,
    mode: online ? 'published preview' : 'local build',
    browser: 'Chromium ' + browser.version(),
    node: process.version,
    checks: passed,
  }
  if (capture && !online)
    writeFileSync(
      'evidence/checks.json',
      JSON.stringify({ ...report, captures: shots }, null, 2) + '\n',
    )
  console.log(JSON.stringify(report, null, 2))
} finally {
  await browser?.close()
  if (child && child.exitCode === null) {
    const closed = once(child, 'exit')
    child.kill()
    await closed
  }
  rmSync(temporary, { recursive: true, force: true })
}
