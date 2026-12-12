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
    await canvas.tap({ position: { x: (bounds!.width * 1.5) / 7, y: (bounds!.height * 2.5) / 13 } })
    await expect(page.locator('.wallet')).toContainText('22')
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
