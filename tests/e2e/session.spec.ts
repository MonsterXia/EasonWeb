import { test, expect, user, role, overview, reply, deferred, fillLogin } from './fixtures'
import type { Page } from '@playwright/test'

const toolbox = '/game/hypergryph/skland'
const other = {
  ...user,
  id: 456,
  username: 'Other Explorer',
  hypergryphAccount: { ...user.hypergryphAccount, userId: 456, updatedAt: 'v2' },
}
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const changed = '账号或绑定信息已变更'

test.beforeEach(async ({ context }) => {
  await context.route('**/api/user/current', (r) => reply(r, user))
  await context.route('**/api/game/hypergryph/account/games', (r) =>
    reply(r, [role(), role('fixture-b')]),
  )
  await context.route('**/api/game/hypergryph/account/overview?*', (r) =>
    reply(r, overview(new URL(r.request().url()).searchParams.get('uid')!)),
  )
})

test('a login in another tab closes an open confirmation and invalidates cached roles', async ({
  page,
  context,
}) => {
  const account = await context.newPage()
  await account.goto('/user')
  await button(account, '管理鹰角账号').click()
  await button(account, '解绑鹰角账号').click()
  await expect(button(account, '确认')).toBeVisible()
  await page.goto(toolbox)
  await expect(page.locator('.profile-facts')).toBeVisible()
  const login = await context.newPage()
  await login.route('**/api/user/login', async (r) => {
    await context.route('**/api/user/current', (current) => reply(current, other))
    await reply(r, null)
  })
  await login.goto('/login')
  await fillLogin(login)
  await button(login, '登录').click()
  await expect(login.getByText(other.username, { exact: true })).toBeVisible()
  for (const tab of [page, account]) await expect(tab.getByText(changed)).toBeVisible()
  await expect(account.getByRole('dialog')).toHaveCount(0)
  await expect(button(account, '确认')).toHaveCount(0)
  await expect(page.locator('.role-option, .profile-facts')).toHaveCount(0)
  await expect(button(page, '全部签到')).toHaveCount(0)
  await button(account, '刷新登录状态').click()
  await expect(account.getByText(other.username, { exact: true })).toBeVisible()
})

for (const action of ['解绑鹰角账号', '全部签到', '发送短信验证码', '更新鹰角登录', '退出登录']) {
  test(`silent identity change blocks ${action} even without a cross-tab notification`, async ({
    page,
  }) => {
    const writes: string[] = []
    page.on('request', (request) => {
      if (request.method() !== 'GET' && request.url().includes('/api/'))
        writes.push(request.method())
    })
    await page.goto(action === '全部签到' ? toolbox : '/user')
    if (action === '全部签到') await expect(page.locator('.profile-facts')).toBeVisible()
    else if (action !== '退出登录') await button(page, '管理鹰角账号').click()
    else await expect(button(page, action)).toBeVisible()
    if (action === '解绑鹰角账号') await button(page, action).click()
    if (action === '更新鹰角登录')
      await page.getByRole('textbox', { name: '短信验证码', exact: true }).fill('123456')
    const rebound = {
      ...user,
      hypergryphAccount: { ...user.hypergryphAccount, updatedAt: 'reconnected' },
    }
    await page.route('**/api/user/current', (r) =>
      reply(r, action === '全部签到' ? rebound : other),
    )
    await button(page, action === '解绑鹰角账号' ? '确认' : action).click()
    await expect(page.getByText(changed)).toBeVisible()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    expect(writes).toEqual([])
  })
}

test('verified unlink refreshes this profile and clears other tabs without sharing identity data', async ({
  page,
  context,
}) => {
  await context.addInitScript(() => {
    Object.defineProperty(window, 'BroadcastChannel', { value: undefined })
  })
  const roles = await context.newPage()
  await roles.goto(toolbox)
  await expect(roles.locator('.profile-facts')).toBeVisible()
  let removed = false
  const requests: string[] = []
  await page.route('**/api/user/current', (r) => {
    requests.push('current')
    return reply(r, removed ? { ...user, hypergryphAccount: null } : user)
  })
  await page.route('**/api/game/hypergryph/account', (r) => {
    requests.push(r.request().method())
    removed = true
    return reply(r, null)
  })
  await page.goto('/user')
  await button(page, '管理鹰角账号').click()
  await button(page, '解绑鹰角账号').click()
  await button(page, '确认').click()
  await expect(page.locator('.connection-state')).toHaveText('未绑定')
  expect(requests).toEqual(['current', 'current', 'DELETE', 'current'])
  await expect(roles.getByText(changed)).toBeVisible()
  await expect(roles.locator('.profile-facts')).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('eason-session'))).toBeNull()
})

test('leaving during a slow identity check prevents the pending write', async ({ page }) => {
  let sent = 0
  const started = deferred(),
    finish = deferred()
  await page.route('**/api/game/hypergryph/account/check-in', (r) => {
    sent++
    return reply(r, { checkInResults: [], errorResults: [] })
  })
  await page.goto(toolbox)
  await expect(page.locator('.profile-facts')).toBeVisible()
  await page.route('**/api/user/current', async (r) => {
    started.resolve()
    await finish.promise
    await reply(r, user)
  })
  await button(page, '全部签到').click()
  await started.promise
  try {
    await page.getByRole('link', { name: 'Eason 首页' }).click()
    await expect(page).toHaveURL('/')
  } finally {
    finish.resolve()
  }
  await page.evaluate(() => navigator.locks.request('eason-session', () => {}))
  expect(sent).toBe(0)
})

test('an overview 401 clears all roles and prior check-in results until identity is reloaded', async ({
  page,
}) => {
  await page.route('**/api/game/hypergryph/account/check-in', (r) =>
    reply(r, { checkInResults: ['Fixture reward'], errorResults: [] }),
  )
  await page.goto(toolbox)
  await expect(page.locator('.profile-facts')).toBeVisible()
  await button(page, '全部签到').click()
  await expect(page.getByText('Fixture reward')).toBeVisible()
  await page.locator('.role-option').last().click()
  await expect(page.locator('.profile-facts')).toBeVisible()
  await page.route('**/api/game/hypergryph/account/overview?*', (r) => reply(r, null, 401), {
    times: 1,
  })
  await button(page, '刷新角色资料').click()
  await expect(page.getByText(/本站登录已失效/)).toBeVisible()
  await expect(page.locator('.profile-facts, .role-option, .check-in-results')).toHaveCount(0)
  await expect(button(page, '全部签到')).toHaveCount(0)
  await button(page, '刷新角色资料').click()
  await expect(page.locator('.profile-facts')).toBeVisible()
})

test('an acknowledged logout invalidates a new page mounted while logout was pending', async ({
  page,
}) => {
  const started = deferred(),
    finish = deferred()
  await page.route('**/api/user/logout', async (r) => {
    started.resolve()
    await finish.promise
    await reply(r, null)
  })
  await page.goto('/user')
  await button(page, '退出登录').click()
  await started.promise
  try {
    await page.locator(`.site-header nav a[href="${toolbox}"]`).click()
    await expect(page.locator('.profile-facts')).toBeVisible()
  } finally {
    finish.resolve()
  }
  await expect(page.getByRole('link', { name: '前往登录', exact: true })).toBeVisible()
  await expect(page.locator('.role-option, .profile-facts')).toHaveCount(0)
  await expect(button(page, '全部签到')).toHaveCount(0)
})

test('a check-in transport failure preserves previous rewards and distinguishes preflight failures', async ({
  page,
}) => {
  let posts = 0
  await page.route('**/api/game/hypergryph/account/check-in', (r) => {
    posts++
    return posts === 1
      ? reply(r, { checkInResults: ['Fixture reward'], errorResults: [] })
      : r.abort('timedout')
  })
  await page.goto(toolbox)
  await button(page, '全部签到').click()
  await expect(page.getByText('Fixture reward')).toBeVisible()
  await page.route('**/api/user/current', (r) => r.abort('timedout'), { times: 1 })
  await button(page, '全部签到').click()
  await expect(page.getByText(/服务暂时不可用/)).toBeVisible()
  expect(posts).toBe(1)
  await button(page, '全部签到').click()
  await expect(page.getByText(/领取结果暂未确认/)).toBeVisible()
  await expect(page.getByText('Fixture reward')).toBeVisible()
  expect(posts).toBe(2)
})
