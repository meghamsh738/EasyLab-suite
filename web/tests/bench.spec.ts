import { expect, test } from '@playwright/test'

test('each illustrated tool has its own clickable space, including after a filter', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Start my work' }).click()
  const instruments = page.getByTestId('tool-bench').getByRole('button')

  async function checkInstruments(expected: number) {
    await expect(instruments).toHaveCount(expected)
    for (const button of await instruments.all()) {
      await button.scrollIntoViewIfNeeded()
      const hit = await button.evaluate(element => {
        const box = element.getBoundingClientRect()
        const target = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2)
        return target?.closest('button') === element
      })
      expect(hit, await button.getAttribute('aria-label') ?? 'Instrument').toBe(true)
    }
  }

  await checkInstruments(10)
  await page.getByRole('button', { name: 'Planning 2', exact: true }).click()
  await checkInstruments(2)
  await page.getByRole('searchbox').fill('dilution')
  await checkInstruments(1)
})

test('instrument feedback settles and reduced motion includes individual band and well details', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto('/')
  const instrument = page.getByTestId('bench-tool-cdna')
  await instrument.hover()
  await expect(instrument.locator('img')).not.toHaveCSS('animation-name', 'none')
  await expect.poll(() => instrument.evaluate(button =>
    button.getAnimations({ subtree: true }).filter(animation => animation.playState === 'running').length)).toBe(0)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  for (const id of ['gel-labeler', 'qpcr-planner']) {
    const button = page.getByTestId('bench-tool-' + id)
    await button.hover()
    await expect(button.locator('img')).toHaveCSS('animation-name', 'none')
    await expect(button.locator('i').first()).toHaveCSS('animation-name', 'none')
  }
})
