import { createHash } from 'node:crypto'
import { writeFile } from 'node:fs/promises'
import type { Page, Request } from '@playwright/test'
import {
  test as app,
  expect,
  role,
  overview,
  reply,
  user,
  fillLogin,
} from '../../../tests/e2e/fixtures'

const toolkit = '/game/hypergryph/endfield'
const growth = toolkit + '?tool=growth'
const skland = '/game/hypergryph/skland'
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true })

// Keep the trace, and make each checkpoint readable without opening Trace Viewer.
const test = app.extend<{ capture: (label: string) => Promise<void> }>({
  capture: [
    async ({ page, context, baseURL }, use, info) => {
      const api: string[] = []
      const apiResponses: string[] = []
      const external = new Set<Request>()
      const responses: string[] = []
      const checkpoints: { label: string; path: string }[] = []
      context.on('request', (request) => {
        const url = new URL(request.url())
        if (url.origin !== baseURL) external.add(request)
        else if (url.pathname.startsWith('/api/')) api.push(request.method() + ' ' + url.pathname)
      })
      context.on('response', (response) => {
        const url = new URL(response.url())
        if (url.origin !== baseURL) responses.push(url.origin)
        else if (url.pathname.startsWith('/api/'))
          apiResponses.push(response.status() + ' ' + url.pathname)
      })
      const unverified = () =>
        [...external]
          .filter(
            (request) =>
              request.method() !== 'GET' ||
              request.resourceType() !== 'image' ||
              new URL(request.url()).origin !== 'https://bbs.hycdn.cn' ||
              !request.failure(),
          )
          .map((request) => new URL(request.url()).origin)
      try {
        await use(async (label) => {
          const url = new URL(page.url())
          checkpoints.push({ label, path: url.pathname + url.search })
          await page.screenshot({
            path: info.outputPath(label + '.png'),
            fullPage: true,
            animations: 'disabled',
          })
          await writeFile(
            info.outputPath(label + '.aria.txt'),
            await page.locator('body').ariaSnapshot(),
          )
        })
      } finally {
        const record = {
          journey: info.title,
          device: info.project.name,
          origin: baseURL,
          revision: process.env.EASONWEB_REVISION,
          build: process.env.EASONWEB_INDEX_SHA,
          checkpoints,
          api,
          apiResponses,
          externalAttempts: external.size,
          unverified: unverified(),
          externalResponses: responses,
        }
        await writeFile(info.outputPath('proof.json'), JSON.stringify(record, null, 2))
      }
      // The character picker requests official portraits. The shared fixture must
      // abort them, and no request to an external origin may receive a response.
      expect(responses, 'unexpected external responses').toEqual([])
      expect(unverified(), 'unexpected or unblocked external requests').toEqual([])
      if (!/@(shell|account|skland)/.test(info.title)) expect(api, 'offline journey').toEqual([])
    },
    { auto: true },
  ],
})

test.beforeEach(async ({ request, page, baseURL }) => {
  // Check ownership and content before executing any page scripts.
  const owner = process.env.EASONWEB_PREVIEW
  const html = await request.get('/', { maxRedirects: 0 })
  expect(owner).toBeTruthy()
  expect(html.status()).toBe(200)
  expect(html.headers()['x-eason-verify']).toBe(owner)
  const digest = createHash('sha256')
    .update(await html.body())
    .digest('hex')
  expect(digest).toBe(process.env.EASONWEB_INDEX_SHA)
  const home = await page.goto('/')
  expect(home?.headers()['x-eason-verify']).toBe(owner)
  await expect(page.getByRole('navigation', { name: '主导航' })).toBeVisible()
  await page.getByRole('link', { name: /探索游戏工具/ }).click({ trial: true, timeout: 5000 })
  await expect(page).toHaveTitle(/Eason Space.*让热爱自由生长/)
  console.log('[doctor] ready', baseURL, 'index', digest.slice(0, 12))
})

test('@doctor home is interactive on this build', async ({ capture }) => {
  await capture('home')
})

test('@shell service recovery, preferences and navigation', async ({ page, capture }) => {
  let checks = 0
  await page.route('/api/', (r) => reply(r, null, ++checks === 1 ? 503 : 200))
  const check = button(page, '检查服务状态')
  await check.click()
  await expect(page.getByText('无法连接服务，请稍后重试。')).toBeVisible()
  await capture('health-error')
  await check.click()
  await expect(page.getByText('连接正常，服务运行中。')).toBeVisible()
  expect(checks).toBe(2)
  await capture('health-recovered')

  await page.getByRole('button', { name: /切换主题/ }).click()
  await page.getByRole('menuitem', { name: '深色模式' }).click()
  await page.getByRole('button', { name: /切换语言/ }).click()
  await page.getByRole('menuitem', { name: 'English' }).click()
  await expect(page).toHaveTitle(/Make room/)
  await page.reload()
  await expect(page.locator('html')).toHaveClass(/dark/)
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(link(page, 'My account')).toBeVisible()
  await capture('preferences-reloaded')
  await page.goto('/missing-page')
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible()
  await link(page, 'Back to home').click()
  await expect(page).toHaveURL('/')
  await expect(page).toHaveTitle(/Make room/)
})

async function mockSession(page: Page, initial: 'bound' | 'unbound') {
  let signedIn = false
  let bound = initial === 'bound'
  const writes: string[] = []
  page.on('request', (r) => {
    if (r.method() !== 'GET') writes.push(r.method() + ' ' + new URL(r.url()).pathname)
  })
  await page.route('/api/user/current', (r) => {
    if (!signedIn) return reply(r, null, 401)
    return reply(r, bound ? user : { ...user, hypergryphAccount: null })
  })
  await page.route('/api/user/login', (r) => {
    signedIn = true
    return reply(r, null)
  })
  await page.route('/api/user/logout', (r) => {
    signedIn = false
    return reply(r, null)
  })
  if (!bound) {
    const phone = user.hypergryphAccount.phone
    let sent = false
    await page.route('/api/game/hypergryph/account/sms', (r) => {
      sent = signedIn && r.request().postDataJSON()?.phone === phone
      return reply(r, null, sent ? 200 : 400)
    })
    await page.route('/api/game/hypergryph/account', (r) => {
      const data = r.request().postDataJSON()
      bound =
        signedIn && sent && data?.phone === phone && data.method === 'sms' && data.code === '123456'
      return reply(r, null, bound ? 200 : 400)
    })
  }
  return writes
}

test('@account user entry points, sign-in, cancel unlink and logout', async ({ page, capture }) => {
  const writes = await mockSession(page, 'bound')

  for (const name of [/进入我的空间/, /用户中心 · 我的账号/, /^用户中心$/]) {
    await page.getByRole('link', { name }).click()
    await expect(page).toHaveURL('/user')
    await expect(link(page, '登录账号')).toBeVisible()
    await link(page, 'Eason 首页').click()
  }
  await page.goto('/user')
  await link(page, '注册账号').click()
  await expect(page).toHaveURL('/register')
  await expect(button(page, '注册账号')).toBeVisible()
  await page.goBack()
  await link(page, '登录账号').click()
  await expect(page).toHaveURL('/login')
  await expect(page.getByRole('heading', { level: 2, name: /^登录/ })).toBeVisible()
  await link(page, '注册账号').click()
  await expect(page).toHaveURL(/\/register\?redirect=/)
  await expect(page.getByRole('heading', { level: 2, name: /^注册账号/ })).toBeVisible()
  await expect(page.getByRole('textbox', { name: '邮箱验证码' })).toBeVisible()
  await link(page, '返回登录').click()
  await link(page, '忘记密码').click()
  await expect(page).toHaveURL(/\/reset-password\?redirect=/)
  await expect(page.getByRole('heading', { level: 2, name: /^重置密码/ })).toBeVisible()
  await expect(page.getByRole('textbox', { name: '新密码', exact: true })).toBeVisible()
  await link(page, '返回登录').click()
  await capture('before-sign-in')
  await fillLogin(page)
  await button(page, '登录').click()
  await expect(page).toHaveURL('/user')
  await expect(page.getByText(user.username, { exact: true })).toBeVisible()
  await button(page, '管理鹰角账号').click()
  await button(page, '解绑鹰角账号').click()
  await expect(button(page, '确认')).toBeVisible()
  await capture('confirm-unlink')
  await button(page, '取消').click()
  await button(page, '关闭此对话框').click()
  await page.reload()
  await expect(page.locator('.connection-state')).toHaveText('已绑定')
  await capture('still-bound')
  await button(page, '退出登录').click()
  await expect(link(page, '登录账号')).toBeVisible()
  await page.reload()
  await expect(link(page, '登录账号')).toBeVisible()
  expect(writes).toEqual(['POST /api/user/login', 'POST /api/user/logout'])
  await capture('signed-out')
})

test('@essence find a shared farming plan and revise it', async ({ page, capture }) => {
  const chooser = page.getByRole('combobox', { name: '选择武器', exact: true })
  const add = button(page, '添加武器')
  for (const name of [/探索游戏工具/, /终末地 · 计算工具/, /^终末地$/]) {
    await page.getByRole('link', { name }).click()
    await expect(page).toHaveURL(toolkit)
    await expect(chooser).toBeVisible()
    await link(page, '首页').click()
  }
  await page.goto('/missing-page')
  await page.getByRole('main').getByRole('link', { name: '终末地' }).click()
  await expect(chooser).toBeVisible()
  for (const route of ['/game', '/game/hypergryph', toolkit]) {
    await page.goto(route)
    await expect(page).toHaveURL(toolkit)
    await expect(chooser).toBeVisible()
  }

  await expect(add).toBeDisabled()
  await capture('no-weapons')
  const options = page.locator('#' + (await chooser.getAttribute('aria-controls')))
  for (const name of ['仰止', '不知归', '熔铸火焰']) {
    await chooser.fill(name)
    await options.getByRole('option', { name, exact: true }).click()
    await add.click()
    await expect(button(page, '移除 ' + name)).toBeVisible()
  }
  await expect(page.locator('.coverage')).toContainText('2 / 3')
  await expect(page.locator('.ticket').last()).toContainText('夜幕')
  const hits = page.locator('.selected-weapon.is-recommended')
  await expect(hits).toHaveCount(2)
  await expect(hits.filter({ hasText: '不知归' })).toHaveCount(0)
  await capture('two-covered')
  await button(page, '移除 仰止').click()
  await button(page, '移除 熔铸火焰').click()
  await expect(page.locator('.coverage')).toContainText('1 / 1')
  await expect(page.locator('.ticket').last()).toContainText('流转')
  await expect(hits).toContainText('不知归')
  await capture('one-covered')
  await button(page, '移除 不知归').click()
  await expect(page.locator('.coverage, .ticket')).toHaveCount(0)
})

test('@growth calculate materials, restore a plan and clear history', async ({ page, capture }) => {
  await page.goto(toolkit)
  await link(page, '养成计算器').click()
  await expect(page).toHaveURL(growth)
  await button(page, '添加目标').click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('searchbox').fill('洁尔佩塔')
  await button(page, '选择 洁尔佩塔').click()
  await capture('target-draft')
  await button(page, '完成选择').click()
  const plan = page.getByRole('article', { name: '洁尔佩塔', exact: true })
  const basic = plan.getByRole('button', { name: '基础', exact: true })
  await basic.click()
  await button(page, '开始计算').click()
  const row = page.locator('[data-material="item_gold"]')
  const stock = row.getByRole('spinbutton')
  await expect(row.locator('td').first()).toHaveText('155,460')
  await expect(row.locator('td').last()).toHaveText('-155,460')
  await stock.fill('155460')
  await stock.blur()
  await expect(row.locator('td').last()).toHaveText('0')
  await capture('stock-covered')

  await link(page, '基质计算器').click()
  await expect(page).toHaveURL(toolkit)
  await link(page, '养成计算器').click()
  await expect(stock).toHaveValue('155460')
  await page.goto(growth)
  await page.getByText('最近查看 · 1', { exact: true }).click()
  await page
    .locator('.recent-list')
    .getByRole('button', { name: /洁尔佩塔/ })
    .click()
  await expect(basic).toHaveAttribute('aria-pressed', 'true')
  await expect(stock).toHaveValue('0')
  await expect(row.locator('td').last()).toHaveText('-155,460')
  await capture('history-restored')
  await button(page, '清空最近查看').click()
  await expect(page.locator('.recent-history')).toHaveCount(0)
  await page.reload()
  await expect(button(page, '添加目标')).toBeVisible()
  await expect(page.locator('.recent-history')).toHaveCount(0)
  await capture('history-cleared')
})

test('@skland sign in, switch roles and retry just the failed check-in', async ({
  page,
  capture,
}) => {
  const first = role()
  const second = { ...role('fixture-b'), appCode: 'endfield', serverName: '测试区服' }
  const writes = await mockSession(page, 'unbound')
  const batches: unknown[] = []
  await page.route('/api/game/hypergryph/account/games', (r) => reply(r, [first, second]))
  await page.route('/api/game/hypergryph/account/overview?*', (r) => {
    const uid = new URL(r.request().url()).searchParams.get('uid')
    const account = [first, second].find((a) => a.uid === uid)
    if (!account) return reply(r, null, 404)
    return reply(r, { ...overview(account.uid), account })
  })
  await page.route('/api/game/hypergryph/account/check-in', (r) => {
    batches.push(r.request().postDataJSON())
    const row = {
      rewards: [],
      rewardsComplete: true,
      retryable: false,
      errorCode: null,
      upstreamCode: null,
    }
    const reward = { id: 'r', name: '合成玉', count: 80, type: 'daily' }
    const results =
      batches.length === 1
        ? [
            { ...row, account: first, status: 'success', rewards: [reward] },
            { ...row, account: second, status: 'failed', errorCode: 'timeout', retryable: true },
          ]
        : [{ ...row, account: second, status: 'already_checked_in' }]
    return reply(
      r,
      { results, checkInResults: [], errorResults: [] },
      results.length === 2 ? 207 : 200,
    )
  })

  await link(page, '森空岛').click()
  await expect(page).toHaveURL(skland)
  await link(page, '前往登录').click()
  await expect(page).toHaveURL(/\/login\?redirect=/)
  expect(new URL(page.url()).searchParams.get('redirect')).toBe(skland)
  await fillLogin(page)
  await button(page, '登录').click()
  await expect(page).toHaveURL(skland)
  await link(page, '绑定鹰角账号').click()
  await expect(page.locator('.connection-state')).toHaveText('未绑定')
  await button(page, '管理鹰角账号').click()
  await page.getByRole('textbox', { name: '鹰角手机号' }).fill(user.hypergryphAccount.phone)
  await button(page, '发送短信验证码').click()
  await expect(page.getByRole('button', { name: /秒后重发/ })).toBeDisabled()
  await page.getByRole('textbox', { name: '短信验证码', exact: true }).fill('123456')
  await button(page, '登录并绑定鹰角').click()
  await expect(page.locator('.connection-state')).toHaveText('已绑定')
  await page.reload()
  await expect(page.locator('.connection-state')).toHaveText('已绑定')
  await capture('connected')
  await link(page, '前往森空岛签到').click()
  await expect(page.locator('.profile-facts')).toBeVisible()
  await link(page, 'Eason 首页').click()
  await page.getByRole('link', { name: /森空岛 · 小工具/ }).click()
  await expect(page).toHaveURL(skland)
  await expect(page.locator('.role-option')).toHaveCount(2)
  await link(page, '更新账号登录').click()
  await expect(page).toHaveURL('/user')
  await link(page, '前往森空岛签到').click()
  await expect(page).toHaveURL(skland)
  await expect(page.locator('.role-option')).toHaveCount(2)
  await page.goto(skland)
  await expect(page.locator('.overview-header h2')).toHaveText('fixture-a')
  await page.getByRole('button', { name: /fixture-b/ }).click()
  await expect(page.locator('.overview-header h2')).toHaveText('fixture-b')
  await expect(page.locator('.profile-facts')).toBeVisible()
  await expect(button(page, '签到当前角色')).toBeEnabled()
  await capture('second-role')

  await button(page, '全部签到').click()
  const report = page.getByRole('region', { name: '签到结果' })
  await expect(report).toContainText('新签到 1 · 已签到 0 · 失败 1')
  await expect(report).toContainText('领取结果暂未确认')
  await capture('partial-result')
  await button(page, '重试此角色').click()
  await expect(report).toContainText('新签到 1 · 已签到 1 · 失败 0')
  await expect(report.getByText('合成玉', { exact: true })).toBeVisible()
  expect(writes).toEqual([
    'POST /api/user/login',
    'POST /api/game/hypergryph/account/sms',
    'POST /api/game/hypergryph/account',
    'POST /api/game/hypergryph/account/check-in',
    'POST /api/game/hypergryph/account/check-in',
  ])
  expect(batches).toEqual([
    null,
    { roles: [{ appCode: 'endfield', uid: 'fixture-b', gameId: '1' }] },
  ])
  await capture('retry-complete')
})
