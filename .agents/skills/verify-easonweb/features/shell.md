# 首页、服务状态与显示偏好

访客可以从首页检查服务连接，切换语言与主题，并从无效地址回到首页。

## Sub-features

- `shell-health` 先显示服务失败，用户重试后显示成功。
- `shell-preferences` 选择深色和英文，重新载入后保留两项选择。
- `shell-return` 无效地址显示所选语言的恢复入口。

## How to get to it (user POV)

- 打开 `/`。其他页面的品牌“Eason 首页”和主导航“首页”也可返回，分别由 [账号](account.md) 和 [基质](essence.md) 路径点击。
- 首页下方有“检查服务状态”。页头提供“切换主题”和“切换语言”。
- 直接访问 `/missing-page` 可检查 404 的首页与终末地入口。终末地入口由 [基质](essence.md) 路径覆盖。

## Driving it with Playwright

Preconditions:

- 起始偏好为空，浏览器语言为简体中文。服务检查依次收到合成 503、200。

- **整条路径**　运行 `npm run test:e2e -- -c .agents/skills/verify-easonweb -g "@shell"`。
- **失败与重试**　点击“检查服务状态”，出现“无法连接服务，请稍后重试。”。再次点击，变为“连接正常，服务运行中。”。对照 `health-error`、`health-recovered` 和两次 `GET /api/`。
- **显示偏好**　在主题菜单选“深色模式”，语言菜单选“English”。重载后，`preferences-reloaded` 显示英文入口“My account”，页面语言为 `en`，根元素保留 `dark`。
- **返回首页**　访问无效路径，看到“Page not found”。点“Back to home”，回到 `/`，标题含“Make room”。
- **扩展回归**　运行 `npm run test:e2e -- tests/e2e/layout.spec.ts tests/e2e/navigation.spec.ts` 检查启动脚本失效、不同视口和导航恢复。

## Gotchas

- 初次服务失败是本路径的预期输入。第二次仍失败、未实际发起请求或请求数超过两次均应报错。
- 手机上控件可能只显示图标，按可访问名称查找。不要预写语言或主题偏好来替代菜单操作。
