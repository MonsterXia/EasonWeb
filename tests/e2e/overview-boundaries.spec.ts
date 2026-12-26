import { test, expect, reply, user, role, overview } from './fixtures'
// @ts-expect-error Shared synthetic fixtures.
import { warEchoesFixture } from '../fixtures/war-echoes.js'
// @ts-expect-error Shared synthetic fixtures.
import { developmentFixture } from '../fixtures/endfield-development.js'
import type { Page } from '@playwright/test'

const toolbox = '/game/hypergryph/skland'

async function showOverview(page: Page, data: object, appCode = 'endfield') {
  const account = { ...role(), appCode }
  await page.route('**/api/user/current', (r) => reply(r, user))
  await page.route('**/api/game/hypergryph/account/games', (r) => reply(r, [account]))
  await page.route('**/api/game/hypergryph/account/overview?*', (r) =>
    reply(r, { ...overview(), account, ...data }),
  )
  await page.goto(toolbox)
}
async function revealWar(page: Page) {
  const group = page.locator('[data-section=endfieldWarEchoes]')
  await group.locator(':scope > summary').click()
  await group.locator('.war-echoes > .reveal-button').click()
  return group
}

test('an out-of-range nested timestamp produces a recoverable overview error', async ({ page }) => {
  const warEchoes = warEchoesFixture()
  warEchoes.seasons[0].startAt = 1e13
  await showOverview(page, { warEchoes })
  await expect(page.getByText(/服务返回的资料格式异常/)).toBeVisible()
  await expect(page.locator('.war-echoes')).toHaveCount(0)
  await page.route('**/api/game/hypergryph/account/overview?*', (r) =>
    reply(r, {
      ...overview(),
      account: { ...role(), appCode: 'endfield' },
      warEchoes: warEchoesFixture(),
    }),
  )
  await page.getByRole('button', { name: '刷新角色资料', exact: true }).click()
  await expect(page.locator('.war-echoes')).toHaveCount(1)
})

test('war records require a successful challenge and positive duration', async ({ page }) => {
  const warEchoes = warEchoesFixture()
  const stages = warEchoes.seasons[0].weeks[1].stages
  stages[0].difficulties[0].isPassed = false
  stages[1].difficulties[0].record.durationSeconds = 0
  stages[2].difficulties[0].isPassed = null
  await showOverview(page, { warEchoes })
  const group = await revealWar(page)
  await expect(group.locator('.endfield-record-card')).toHaveCount(9)
  await expect(group.locator('.record-time,.record-date,.member-portrait')).toHaveCount(0)
  await expect(group.locator('.record-actions').first()).toBeVisible()
})

test('Endfield uses snapshot stamina and rejects non-CDN staff, officer and team portraits', async ({
  page,
}) => {
  const forbidden: string[] = []
  page.on('request', (r) => {
    if (r.url().startsWith('https://example.invalid/')) forbidden.push(r.url())
  })
  const warEchoes = warEchoesFixture()
  warEchoes.seasons[0].weeks[1].stages[0].difficulties[0].record.team[0].avatarUrl =
    'https://example.invalid/team.png'
  const regionalDevelopment = developmentFixture()
  regionalDevelopment.regions[0].settlements[0].officer.avatarUrl =
    'https://example.invalid/officer.png'
  const staff = [{ id: 'crew', name: 'Staff', avatarUrl: 'https://example.invalid/staff.png' }]
  await showOverview(page, {
    warEchoes,
    regionalDevelopment,
    metrics: [
      {
        key: 'stamina',
        group: 'daily',
        current: 10,
        total: 135,
        recovery: { value: 10, at: 1791000000 - 360, intervalSeconds: 360 },
      },
    ],
    sections: [
      {
        key: 'endfieldSpaceship',
        items: [
          {
            id: '0',
            name: 'Room',
            level: 1,
            status: 'working',
            current: 1,
            total: 3,
            completeAt: null,
            staff,
          },
        ],
      },
    ],
  })
  await expect(page.locator('[data-metric=stamina] strong')).toHaveText('10')
  const room = page.locator('[data-section=endfieldSpaceship]')
  await room.locator(':scope > summary').click()
  await expect(room.locator('.staff-member .operator-initial')).toBeVisible()
  const region = page.locator('[data-section=endfieldDomains]')
  await region.locator(':scope > summary').click()
  await region.locator('.reveal-button').first().click()
  await expect(region.locator('.officer .operator-initial').first()).toBeVisible()
  const group = await revealWar(page)
  await expect(group.locator('.member-portrait .operator-initial').first()).toBeVisible()
  await expect(page.locator('img[src^="https://example.invalid/"]')).toHaveCount(0)
  expect(forbidden).toEqual([])
})

test('unknown and known-empty rotations have different descriptions', async ({ page }) => {
  const warEchoes = warEchoesFixture()
  warEchoes.seasons[0].weeks = null
  warEchoes.seasons[1].weeks = []
  await showOverview(page, { warEchoes })
  const group = await revealWar(page)
  await expect(group.locator('.war-details')).toHaveText('未提供')
  await group.locator('.el-select__wrapper').click()
  await page.getByRole('option', { name: 'Historical season' }).click()
  await expect(group.locator('.war-details')).toHaveText('暂无轮换记录')
})

test('only the empty string marks a completed Arknights story', async ({ page }) => {
  await showOverview(page, { profile: { ...overview().profile, mainProgress: '   ' } }, 'arknights')
  await expect(page.locator('.story dd')).toHaveText('未提供')
})
test('new app codes retain their own label in the selector and in the overview', async ({
  page,
}) => {
  await showOverview(page, {}, 'other-game')
  await expect(page.locator('.role-game')).toHaveText('other-game')
  await expect(page.locator('.overview-header .role-meta')).toContainText('other-game')
})
