# 贡献指南 · Contributing

欢迎用中文或英文提交 Issue 和 PR。报告问题前请搜索已有讨论，并注明页面路径、浏览器、访问环境和复现步骤。计算器数据有误时，请附游戏版本、条目名称、预期数值及公开来源。[Issue 入口](https://github.com/MonsterXia/EasonWeb/issues/new/choose)

## 本地开发

按 `.nvmrc` 选择 Node.js 24，执行 `npm ci` 和 `npm run dev -- --strictPort`。开发代理默认连接线上 API。账号、短信、绑定与签到流程请使用合成测试数据；浏览器回归可复用 `tests/e2e/fixtures.ts`。[开发环境说明](README.md#快速开始)

## 提交变更

从 `main` 新建分支。PR 中说明改动原因、实际验证结果和未覆盖场景。新增界面文案请同时提供中文和英文，界面变更请核对窄屏、键盘交互及明暗主题。更新终末地计算器时，请一并核对共享数据、图片和来源哈希。[计算器维护说明](src/constant/game/hypergryph/endfield/README.md)

| 变更 | 本地验证 |
| --- | --- |
| 逻辑与数据 | `npm test` 和 `npm run build`（含类型检查） |
| 游戏图片与来源清单 | `npm run overview-assets:check` |
| 页面与交互 | 首次运行 `npx playwright install chromium`，再运行 `npm run test:e2e -- tests/e2e/<相关文件>.spec.ts`。完整浏览器回归使用 `npm run test:e2e` |
| 文档 | 检查链接、示例命令及 `git diff --check` |

合入前请查看最终提交的 CI 结果并处理审查对话。安全问题请走私密报告渠道。[安全政策](SECURITY.md) · [社区行为准则](CODE_OF_CONDUCT.md)
