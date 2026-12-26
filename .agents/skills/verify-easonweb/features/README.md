# EasonWeb 验证地图

这是用户路径的维护入口。先按 [verify-easonweb](../SKILL.md) 准备环境，再打开对应文件。每个标签运行一条完整路径，断言和取证位于 [journeys.spec.ts](../journeys.spec.ts)。

## Baseline preconditions

- 从仓库根目录使用 Node.js 24、锁文件依赖和 Playwright Chromium。保留现有改动，确认本机 4173 没有被其他运行占用。
- 运行 `npm run test:e2e -- -c .agents/skills/verify-easonweb --project=desktop -g "@doctor"`。必须通过本次实例、首页摘要、主导航和工具入口检查。
- 每个用例独立启动空白浏览器上下文。默认中文，合成用户为 `Test Explorer`。工具数据来自仓库内共享目录，账号路径无需真实凭据或其他服务。每次命令自行构建和清理预览。

## Driving conventions

- 直接执行功能文件中“整条路径”的命令。标签加双引号，默认覆盖桌面和手机。若只跑一个设备，明确标出范围。
- 每个入口都要到达目标界面。按角色、按钮名、链接目标与材料行识别元素。路由直接访问、页面跳转和重载各有独立证据，不能互相代替。
- 功能文件中的“扩展回归”使用原项目的 `npm run test:e2e`，与本技能串行执行。它使用 `dist-e2e/` 和 `test-results/`，未执行时不要计入本次验证。

## Proof and skip reporting

- 保存路径标签、设备、版本、实际命令、退出码和 `[proof]` 位置。用 `results.json` 检查执行范围，结合轨迹里的操作、同名截图与无障碍快照确认变化。
- 对保存和删除操作重载复核。用 `proof.json` 与轨迹 Network 核对请求次数、响应和作用对象。模拟成功仅代表前端处理正确。
- 报告不满足的前提、失败步骤和未到达的入口。新发现的失败写入对应文件的 `Gotchas`，不要用其他入口的成功代替。清理仅删除本次服务和临时构建。

## Feature entry contract

每个文件保留用户视角的描述、子功能 ID、所有已知入口、可执行路径及可观察结果，最后记录易错点。界面调整时同时更新路径和断言。

## Features

| 路径 | 入口和关键结果 |
| --- | --- |
| [首页与偏好](shell.md) · `@shell` | 服务状态重试、语言与主题跨重载保留、404 返回首页 |
| [账号与用户中心](account.md) · `@account` | 首页与导航进入、认证表单、登录、取消解绑、退出 |
| [基质计算](essence.md) · `@essence` | 多个入口、共享刷取方案、覆盖高亮随选择变化 |
| [养成计算](growth.md) · `@growth` | 添加目标、折金票与库存、切换工具、恢复与清空记录 |
| [森空岛](skland.md) · `@skland` | 登录返回、用户中心互跳、切换角色、部分失败后定向重试 |
