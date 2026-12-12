import { test, expect } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
test('standalone game runs without the server and the first wave can be started', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(err.message))
  await page.goto(pathToFileURL(resolve('dist/Tidegrid.html')).href)
  const board = page.locator('canvas').first()
  await expect(board).toBeVisible()
  await page.locator('.tg-add-send').first().click()
  await expect(page.locator('.tg-queue-item')).toHaveCount(1)
  await page.locator('.tg-start-wave').first().click()
  await expect(page.getByText('Wave in progress')).toBeVisible()
  await expect(page.locator('.tg-wave-progress')).toBeVisible()
  expect(errors).toEqual([])
})
test('room link, two separate captains, shared clock and reload', async ({ browser }) => {
  const host = await browser.newPage(),
    guest = await browser.newPage()
  try {
    await host.goto('/')
    await host.locator('.tg-brand').click()
    await host.getByText('Create private room').first().click()
    await host.getByRole('dialog').locator('input').first().fill('Harbor')
    await host.locator('.tg-modal-primary').click()
    await expect(host.locator('.tg-lobby-strip')).toBeVisible()
    const code = (await host.locator('.tg-lobby-strip').innerText()).match(/\b[A-F0-9]{8}\b/)?.[0]
    expect(code).toBeTruthy()
    await guest.goto('/?join=' + code)
    await guest.getByRole('dialog').locator('input').first().fill('River')
    await guest.locator('.tg-modal-primary').click()
    await expect(guest.locator('.tg-lobby-strip')).toBeVisible()
    for (const p of [host, guest]) await p.locator('.tg-start-wave').first().click()
    await expect(host.locator('.tg-lobby-strip')).toHaveCount(0)
    await expect(guest.locator('.tg-lobby-strip')).toHaveCount(0)
    await guest.reload()
    await expect(guest.locator('.tg-player-chip')).toContainText('River')
    for (const p of [host, guest])
      await expect(p.locator('.tg-wave-progress')).toBeVisible({ timeout: 12000 })
  } finally {
    await host.close()
    await guest.close()
  }
})

test('mobile can place a Post and queue a Shoal, then pause and plan ahead', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    await page.goto('/')
    await page.locator('.tg-mobile-nav').getByText('BUILD').tap()
    await page.locator('.tg-tool-card').filter({ hasText: 'Post' }).tap()
    const canvas = page.locator('.tg-board-frame canvas')
    const bounds = await canvas.boundingBox()
    expect(bounds).toBeTruthy()
    await canvas.tap({ position: { x: (bounds!.width * 1.5) / 15, y: (bounds!.height * 2.5) / 25 } })
    await expect(page.locator('.wallet')).toContainText('24')
    await page.locator('.tg-mobile-nav').getByText('SEND').tap()
    await page.locator('.tg-add-send').first().tap()
    await expect(page.locator('.tg-queue-item')).toHaveCount(1)
    await page.locator('.tg-start-wave').first().tap()
    await page.getByRole('button', { name: 'Pause', exact: true }).tap()
    await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible()
    await page.getByText('NEXT ROUND', { exact: true }).first().tap()
    await expect(page.getByRole('heading', { name: 'Plan round 2' })).toBeVisible()
  } finally {
    await page.close()
  }
})

test('lab switches gates, advances one tick and replays a completed scenario', async ({ page }) => {
  await page.goto('/')
  await page.locator('.tg-brand').click()
  await page.getByText('Open channel lab').click()
  await page.getByText('Layout A').click()
  await page.getByRole('button', { name: 'EAST GATE', exact: true }).click()
  await page.locator('.tg-modal-primary').click()
  await page.getByRole('button', { name: 'STEP', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Resume', exact: true })).toBeVisible()
  for (let i = 0; i < 2; i++) await page.getByRole('button', { name: 'Change speed' }).click()
  await page.getByRole('button', { name: 'Resume', exact: true }).click()
  await expect(page.getByText('0 of 6 stopped')).toBeVisible({ timeout: 15000 })
  await page.getByText('REPLAY WAVE').click()
  await expect(page.getByText('Wave in progress')).toBeVisible()
})

test('Pages demo starts under the project path without room controls or a backend', async ({ page }) => {
  const sockets: string[] = []
  page.on('websocket', (socket) => sockets.push(socket.url()))
  await page.addInitScript(() => sessionStorage.setItem('tidegrid.room.v1', 'stale'))
  await page.route('**/Tidegrid/**', (route) =>
    route.fulfill({ path: resolve('dist/Tidegrid.html'), contentType: 'text/html' }),
  )
  await page.goto('/Tidegrid/?join=12345678')
  await page.locator('.tg-brand').click()
  await expect(page.getByText('Open channel lab')).toBeVisible()
  await expect(page.getByText(/Create private room|Join with invite/)).toHaveCount(0)
  await page.getByText('NEW PRACTICE MATCH').click()
  await page.locator('.tg-start-wave').first().click()
  await expect(page.getByText('Wave in progress')).toBeVisible()
  expect(sockets).toEqual([])
})

test('maze board switches layouts, previews fast drag, undoes a wall and rejects a sealed route', async ({
  page,
}) => {
  await page.goto(pathToFileURL(resolve('dist/Tidegrid.html')).href)
  const trip = page.locator('.tg-trip')
  await expect(trip).toContainText('52 tiles')
  await expect(trip).toContainText('+12s detour')
  for (const [size, layout, steps] of [
    ['7 × 13', 'Zigzag', 22],
    ['7 × 13', 'Classic', 14],
    ['15 × 25', 'Empty', 28],
  ] as const) {
    await page.locator('.tg-brand').click()
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: size, exact: true }).click()
    await dialog.getByRole('button', { name: layout, exact: true }).click()
    await dialog.getByText('NEW PRACTICE MATCH').click()
    await expect(trip).toContainText(steps + ' tiles')
  }
  await page.keyboard.press('4')
  const canvas = page.locator('.tg-board-frame canvas')
  const box = (await canvas.boundingBox())!
  const move = async (x: number, y: number) =>
    page.mouse.move(box.x + (box.width * (x + 0.5)) / 15, box.y + (box.height * (y + 0.5)) / 25)
  await move(0, 6)
  await page.mouse.down()
  await move(12, 6)
  await expect(trip).toContainText('+6s detour')
  await page.mouse.up()
  await expect(page.locator('.wallet')).toContainText('162')
  await page.keyboard.press('z')
  await expect(page.locator('.wallet')).toContainText('240')
  await move(0, 9)
  await page.mouse.down()
  await move(14, 9)
  await page.mouse.up()
  await expect(page.getByRole('alert')).toContainText('open path')
  await expect(page.locator('.wallet')).toContainText('240')
})

test('touch drag draws a contiguous wall from an empty board on mobile', async ({ browser }) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  })
  try {
    await page.goto(pathToFileURL(resolve('dist/Tidegrid.html')).href)
    await page.locator('.tg-brand').tap()
    await page.getByRole('button', { name: 'Empty', exact: true }).tap()
    await page.getByText('NEW PRACTICE MATCH').tap()
    await page.locator('.tg-mobile-nav').getByText('BUILD').tap()
    await page.locator('.tg-tool-card').filter({ hasText: 'Post' }).tap()
    const canvas = page.locator('.tg-board-frame canvas')
    const b = (await canvas.boundingBox())!
    const client = await page.context().newCDPSession(page)
    const point = (x: number) => ({ x: b.x + (b.width * (x + 0.5)) / 15, y: b.y + (b.height * 6.5) / 25 })
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] })
    await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(12)] })
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.locator('.wallet')).toContainText('162')
    await expect(page.locator('.tg-trip')).toContainText('40 tiles')
  } finally {
    await page.close()
  }
})

test('route and controls fit during planning and combat at common screen sizes', async ({ page }) => {
  await page.goto(pathToFileURL(resolve('dist/Tidegrid.html')).href)
  await page.evaluate(() => document.fonts.ready)
  await page.locator('.tg-opponent-chip').click()
  await expect(page.locator('.tg-rival-dock canvas')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('.tg-rival-dock')).toHaveCount(0)
  for (const live of [false, true]) {
    if (live) {
      await page.locator('.tg-start-wave').first().click()
      await page.getByRole('button', { name: 'Pause', exact: true }).click()
    }
    for (const [width, height] of [
      [360, 740],
      [390, 844],
      [768, 1024],
      [1024, 768],
      [1280, 720],
      [1440, 900],
    ]) {
      await page.setViewportSize({ width, height })
      const route = await page.locator('.tg-trip').boundingBox()
      const board = await page.locator('.tg-board-frame canvas').boundingBox()
      const nav = await page.locator('.tg-mobile-nav').boundingBox()
      expect(route!.y + route!.height).toBeLessThan(nav?.y ?? height)
      expect(board!.height).toBeGreaterThan(300)
      expect(Math.abs(board!.width / board!.height - 15 / 25)).toBeLessThan(0.005)
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width)
    }
  }
})
