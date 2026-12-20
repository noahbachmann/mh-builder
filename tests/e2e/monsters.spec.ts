import { expect, test, type Page } from '@playwright/test'
import { CHALLENGER_JEWEL, DEFENDER_GS_1, DEFENDER_GS_2, RIMEGUARD_HELM_A, id36 } from './helpers'

const GS2 = `1.${id36(DEFENDER_GS_2)}`
const cells = (page: Page, part: string) => page.getByTestId('damage-row').filter({ hasText: part }).getByTestId('damage-cell')

test('S opens the Monsters page; field guide, info and loot', async ({ page }) => {
  await page.goto('/')
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('s')
  await expect(page.getByTestId('view-monsters')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByTestId('monster-item').first()).toBeFocused()

  await page.getByTestId('monster-search').fill('rathal')
  await page.getByTestId('monster-item').filter({ hasText: /^Rathalos$/ }).click()
  await expect(page.getByTestId('monster-name')).toHaveText('Rathalos')
  await expect(page).toHaveURL(/view=monsters&m=rathalos/)
  await expect(page.getByTestId('physiology').locator('tbody tr').first().locator('td').filter({ hasText: /\d/ }).first()).toHaveText('65')
  await expect(page.getByTestId('physiology').locator('tbody tr').first().locator('td.weak')).toHaveText(['65', '70', '60'])

  // info: weaknesses + breakable parts
  await expect(page.getByTestId('weaknesses').locator('tr', { hasText: 'Dragon' }).locator('td')).toHaveAttribute('data-stars', '3')
  await expect(page.getByTestId('monster-parts')).toContainText('Tail')

  // loot: Q/E to the Loot tab, A/D through the ranks
  await page.locator('body').click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('q')
  await expect(page.getByTestId('mtab-loot')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('loot-rank-MR')).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('a')
  await expect(page.getByTestId('loot-rank-HR')).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByTestId('monster-loot')).toContainText('Rathalos Scale+')
  // source's "Hunt (Bronze)" is the bronze investigation box
  await expect(page.getByTestId('monster-loot')).toContainText('Investigation (Bronze)')
  await expect(page.getByTestId('monster-loot')).not.toContainText('Hunt (Bronze)')

  // equipment shortcut goes back
  await page.keyboard.press('1')
  await expect(page.getByTestId('view-equipment')).toHaveAttribute('aria-current', 'page')
  await expect(page).not.toHaveURL(/view=monsters/)
})

test('arrow down from the monster search walks the matches, up from the first goes back', async ({ page }) => {
  await page.goto('/?view=monsters')
  const search = page.getByTestId('monster-search')
  const items = page.getByTestId('monster-item')
  await search.fill('rath')
  await expect(items).toHaveCount(6)
  await search.press('ArrowDown')
  await expect(items.nth(0)).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(items.nth(1)).toBeFocused()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(search).toBeFocused()
  await search.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByTestId('monster-name')).toHaveText(await items.nth(0).locator('.name').innerText())
})

test('damage output: builds, wounded, state, motion value, weights', async ({ page }) => {
  // one saved build next to the current one
  await page.goto(`/?b=1.${id36(DEFENDER_GS_1)}`)
  await page.getByTestId('save-name').fill('Weak')
  await page.getByTestId('save').click()

  await page.goto(`/?view=monsters&m=barroth&b=${GS2}`)
  await expect(page.getByTestId('monster-name')).toHaveText('Barroth')
  await page.getByTestId('mtab-damage').click()
  await expect(page.getByTestId('damage-column')).toHaveCount(1)
  await page.getByTestId('damage-build').filter({ hasText: 'Weak' }).click()
  await expect(page.getByTestId('damage-column')).toHaveCount(2)

  // current build can be left out
  await page.getByTestId('damage-current').click()
  await expect(page.getByTestId('damage-column')).toHaveCount(1)
  await expect(page.getByTestId('damage-column')).toHaveText('Weak')
  await page.getByTestId('damage-build').filter({ hasText: 'Weak' }).click()
  await expect(page.getByTestId('damage-empty')).toBeVisible()
  await page.getByTestId('damage-build').filter({ hasText: 'Weak' }).click()
  await page.getByTestId('damage-current').click()
  await expect(page.getByTestId('damage-column')).toHaveCount(2)

  // current (GS II) beats the saved GS I everywhere
  const forearms = cells(page, 'Forearms')
  await expect(forearms.nth(0)).toHaveClass(/best/)
  const base = Number(await forearms.nth(0).textContent())

  // wounding a part raises its hitzone; the row keeps its height (no layout shift)
  const tail = cells(page, 'Tail').nth(0)
  const tailRow = page.getByTestId('damage-row').filter({ hasText: 'Tail' })
  const tailBase = Number(await tail.textContent())
  const height = (await tailRow.boundingBox())!.height
  await tailRow.getByTestId('toggle-wounded').click()
  await expect.poll(async () => Number(await tail.textContent())).toBeGreaterThan(tailBase)
  expect((await tailRow.boundingBox())!.height).toBe(height)

  // mud state: forearms 80 -> 35 cut
  await page.getByTestId('damage-output').getByTestId('mode-chip').filter({ hasText: 'Mud' }).click()
  await expect.poll(async () => Number(await forearms.nth(0).textContent())).toBeLessThan(base)
  await page.getByTestId('damage-output').getByTestId('mode-chip').filter({ hasText: 'Normal' }).click()

  // motion value scales raw
  await page.getByTestId('damage-mv').fill('50')
  await page.getByTestId('damage-mv').press('Enter')
  await expect.poll(async () => Number(await forearms.nth(0).textContent())).toBeCloseTo(base / 2, 0)

  // weights move the average: only forearms counted -> average = forearms
  const avg = page.getByTestId('damage-average').nth(0)
  for (const row of await page.getByTestId('damage-row').all()) {
    if ((await row.locator('th').textContent()) === 'Forearms') continue
    await row.getByTestId('weight-down').click()
  }
  await expect(avg).toHaveText((await forearms.nth(0).textContent())!)
})

test('damage output: conditional skills of the builds can be switched on and off', async ({ page }) => {
  // helm with Challenger Jewel 2 (Agitator 1) + Tenderizer Jewel 2 (Weakness Exploit 1)
  const code = `${GS2}_${id36(RIMEGUARD_HELM_A)}-${id36(CHALLENGER_JEWEL)}-${id36(61)}`
  await page.goto(`/?view=monsters&m=rathalos&b=${code}`)
  await page.getByTestId('mtab-damage').click()

  const skills = page.getByTestId('damage-skill')
  await expect(skills.locator('th')).toHaveText(['Weakness Exploit', 'Agitator', 'Coalescence'])
  const toggle = (name: string) => skills.filter({ hasText: name }).getByTestId('toggle-skill')
  // Weakness Exploit on by default (per part), situational skills off
  await expect(toggle('Weakness Exploit')).toHaveAttribute('aria-pressed', 'true')
  await expect(toggle('Agitator')).toHaveAttribute('aria-pressed', 'false')

  const head = cells(page, 'Head').nth(0)
  const base = Number(await head.textContent())
  await toggle('Agitator').click()
  await expect.poll(async () => Number(await head.textContent())).toBeGreaterThan(base)
  await toggle('Agitator').click()
  await toggle('Weakness Exploit').click()
  await expect.poll(async () => Number(await head.textContent())).toBeLessThan(base)
})

test('deep link restores monster, page and build', async ({ page }) => {
  await page.goto(`/?view=monsters&m=nergigante&b=${GS2}`)
  await expect(page.getByTestId('monster-name')).toHaveText('Nergigante')
  await page.getByTestId('mtab-damage').click()
  await expect(cells(page, 'Head').first()).not.toHaveText('—')
  // switching back keeps the build
  await page.getByTestId('view-equipment').click()
  await expect(page.getByTestId('slot-weapon').getByTestId('slot-item')).toHaveText('Defender Great Sword II')
})
