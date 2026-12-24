import { chromium } from 'playwright'
import assert from 'node:assert/strict'

const preview = process.argv.includes('--preview')
const url = preview ? 'http://127.0.0.1:8136/' : 'http://127.0.0.1:8135/'
const browser = await chromium.launch()
const failures = []
try {
  await Promise.all([1440,1280,1001,1000,900,821,820,768,481,480,390,320].map(async width => {
    const mobile = width <= 820
    const page = await browser.newPage({
      viewport:{ width, height:844 }, isMobile:mobile, hasTouch:mobile,
      reducedMotion: width === 390 ? 'reduce' : 'no-preference'
    })
    page.setDefaultTimeout(3000)
    page.on('pageerror', err => failures.push(err.message))
    page.on('console', msg => { if (msg.type() === 'error') failures.push(msg.text()) })
    page.on('requestfailed', req => failures.push(req.url()))
    page.on('response', res => { if (res.status() >= 400) failures.push(res.url()) })
    await page.addInitScript(() => {
      window.shift = 0
      new PerformanceObserver(list => {
        for (const e of list.getEntries()) if (!e.hadRecentInput) window.shift += e.value
      }).observe({type:'layout-shift', buffered:true})
    })
    await page.goto(url)
    await page.evaluate(() => document.fonts.ready)
    assert(await page.evaluate(() => [...document.fonts].some(f => f.family.includes('mcrv font') && f.status === 'loaded')))
    const weights = await page.evaluate(() =>
      ['h1','.lead','.primary'].map(selector => getComputedStyle(document.querySelector(selector)).fontWeight))
    assert.deepEqual(weights, [width <= 480 ? '200' : '100','300','400'])
    // Check the actual glyphs drawn for Cyrillic, including ё.
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    const {root} = await cdp.send('DOM.getDocument')
    for (const selector of ['h1 .name','.lead','#skills article:last-of-type h3']) {
      const {nodeId} = await cdp.send('DOM.querySelector',{nodeId:root.nodeId,selector})
      const {fonts} = await cdp.send('CSS.getPlatformFontsForNode',{nodeId})
      assert(fonts.length && fonts.every(f => f.isCustomFont && /mcrv/i.test(f.familyName)), JSON.stringify(fonts))
    }
    await cdp.detach()
    const brokenWords = await page.evaluate(() => {
      const broken = []
      for (const el of document.querySelectorAll('h1 .name, h3')) {
        for (const match of el.textContent.matchAll(/[а-яё]+/giu)) {
          const range = new Range()
          range.setStart(el.firstChild,match.index)
          range.setEnd(el.firstChild,match.index + match[0].length)
          if (range.getClientRects().length > 1) broken.push(match[0])
        }
      }
      return broken
    })
    assert.deepEqual(brokenWords, [], 'Broken heading at ' + width)
    await page.waitForTimeout(260)
    assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).userSelect), 'none')
    if (width === 1440) {
      await page.evaluate(() => {
        window.blocked = []
        for (const type of ['contextmenu','selectstart','keydown']) {
          window.addEventListener(type, e => { if (e.defaultPrevented) window.blocked.push(e.code || type) })
        }
        document.querySelector('h1').dispatchEvent(new Event('selectstart',{bubbles:true,cancelable:true}))
      })
      await page.locator('h1').click({button:'right'})
      for (const key of ['F12','Control+Shift+KeyI','Meta+Alt+KeyJ','Control+Shift+KeyC','Meta+Alt+KeyK','KeyI']) await page.keyboard.press(key)
      assert.deepEqual(await page.evaluate(() => window.blocked), ['selectstart','contextmenu','F12','KeyI','KeyJ','KeyC','KeyK'])
      await page.reload()
    }
    const checkWidth = async () => assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width)
    await checkWidth()
    assert.equal(await page.evaluate(() => window.shift), 0)
    if (process.env.QA_SHOTS) await page.screenshot({path:process.env.QA_SHOTS + '/' + width + '.png',fullPage:true})
    if (width===390) assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), 'auto')
    if (width === 390 || width === 1440) {
      const reduced = width === 390
      const section = page.locator('#skills')
      await section.scrollIntoViewIfNeeded()
      await page.waitForSelector('#skills.appear')
      assert.equal(await section.evaluate(el => getComputedStyle(el).animationName), reduced ? 'none' : 'appear')
      await page.locator('#report summary').click()
      const button = page.locator('[data-range=week]')
      await button.scrollIntoViewIfNeeded()
      const rect = await button.boundingBox()
      await page.mouse.move(rect.x + rect.width/2, rect.y + rect.height/2)
      await page.mouse.down()
      await page.waitForTimeout(200)
      assert.equal(await button.evaluate(el => el.matches(':active')), true)
      assert.equal(await button.evaluate(el => getComputedStyle(el).transform === 'none'), reduced)
      await page.mouse.up()
      await page.reload()
    }
    await page.keyboard.press('Tab')
    assert.equal(await page.evaluate(() => document.activeElement.className),'skip')
    await page.keyboard.press("Enter")
    assert.equal(await page.evaluate(() => document.activeElement.id),"about")
    const menu = page.locator('#menu')
    assert.equal(await menu.isVisible(),mobile)
    if (mobile) {
      await menu.focus()
      await page.keyboard.press('Enter')
      await page.keyboard.press('Tab')
      assert.equal(await page.evaluate(() => document.activeElement.hash),'#about')
      await page.keyboard.press('Escape')
      assert.equal(await page.evaluate(() => document.activeElement.id),'menu')
    }
    for (const link of await page.locator('a[href^="#"]:not(.skip)').all()) {
      if (!await link.isVisible()) await menu.tap()
      const hash = await link.getAttribute('href')
      await link.click()
      await page.waitForURL(url+hash)
      await page.waitForFunction(selector => {
        const r = document.querySelector(selector).getBoundingClientRect()
        return r.top >= -1 && r.top < innerHeight
      },hash)
    }
    await page.locator('#theme').click()
    const dark = await page.locator('html').evaluate(el => el.classList.contains('dark'))
    await page.reload()
    assert.equal(await page.locator('html').evaluate(el => el.classList.contains('dark')),dark)
    if (process.env.QA_SHOTS && [390,1440].includes(width)) await page.screenshot({path:process.env.QA_SHOTS + '/' + width + '-dark.png',fullPage:true})
    await page.locator('#theme').click()
    await page.keyboard.press('Control+k')
    await page.locator('dialog input').fill('пустой результат')
    assert(await page.isVisible('#empty'))
    await page.keyboard.press('Escape')
    assert(!await page.isVisible('dialog'))
    await page.click('#find')
    await page.locator('dialog input').fill('отчет')
    await page.keyboard.press('ArrowDown')
    await page.keyboard.press('Enter')
    assert(await page.isVisible('#plot'))
    await page.click('#find')
    await page.locator('dialog input').fill('стек')
    await page.keyboard.press('Enter')
    assert(await page.isVisible('dl'))
    await page.click('#stack summary')
    assert(!await page.isVisible('dl'))
    await page.click('#stack summary')
    assert(await page.isVisible('dl'))
    await page.click('#site summary')
    assert(await page.isVisible('#site a'))
    await checkWidth()
    if (width === 390 || width === 1440) {
      await page.evaluate(fail => {
        Object.defineProperty(navigator,'clipboard',{value:{writeText:async value => {
          if (fail) throw new Error('Denied')
          window.copied = value
        }}})
      },width === 390)
      await page.click('#copy')
      assert.match(await page.textContent('#feedback'),width === 390 ? /Не удалось/ : /скопирован/)
      if (width === 1440) assert.equal(await page.evaluate(() => window.copied),'@pykpx')
    }
    const targets = await page.locator('a[target]').evaluateAll(els => els.map(el => el.href))
    assert.deepEqual(targets,['https://t.me/pykpx','https://github.com/zhanatkhanov/3h','https://t.me/pykpx','https://github.com/zhanatkhanov'])
    const month = page.locator('[data-range=month]')
    await month.click()
    assert.equal(await month.getAttribute('aria-pressed'),'true')
    assert.equal(await page.locator('polyline').evaluate(el => el.points.length),30)
    await page.locator('[data-range=week]').click()
    assert.equal(await page.locator('#total').innerText(),'128')
    await page.evaluate(() => {
      for(const selector of ['h1 .name','#contact a','h2']) document.querySelector(selector).textContent='Жанасыл'.repeat(14)+'@example.com'
    })
    await checkWidth()
    console.log(width, 'OK')
    await page.close()
  }))
  for (const [data,expected] of [['[]','Нет заявок'],['null','Ошибка данных']]) {
    const page = await browser.newPage()
    await page.route('**/main.js',async route => {
      const response = await route.fetch()
      await route.fulfill({response,body:(await response.text()).replace(/month: \[.*\]/,'month: '+data)})
    })
    await page.goto(url)
    await page.click('#report summary')
    await page.click('[data-range=month]')
    assert.equal(await page.textContent('#summary'),expected)
    assert(await page.isHidden('#plot'))
    await page.click('[data-range=week]')
    assert(await page.isVisible('#plot'))
    await page.close()
  }
  // Isolate the intentional violation from normal console checks.
  const probe = await browser.newPage()
  await probe.goto(url)
  assert.equal(await probe.evaluate(() => new Promise(resolve => {
    document.addEventListener('securitypolicyviolation', e => resolve(e.blockedURI), {once:true})
    const script = document.createElement('script')
    script.textContent = 'window.inlineRan = true'
    document.head.append(script)
    setTimeout(() => resolve('no violation'), 1000)
  })), 'inline')
  assert.equal(await probe.evaluate(() => window.inlineRan), undefined)
  await probe.close()
  const fallback = await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:700}})
  await fallback.goto(url)
  await fallback.click('#report summary')
  for (const selector of ['nav','h1','#plot','#contact a']) assert(await fallback.isVisible(selector))
  assert.deepEqual(failures,[])
  console.log('Fallback and report states OK')
} finally {
  await browser.close()
}
