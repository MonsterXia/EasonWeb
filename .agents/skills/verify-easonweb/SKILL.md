---
name: verify-easonweb
description: 用 Playwright 驱动 EasonWeb 的 Vue 网页。验证桌面和手机上的首页偏好、登录与用户中心、终末地基质和养成计算、森空岛角色与签到，或复现交互问题并保留可复查证据时使用。
---

# EasonWeb 浏览器验证

从仓库根目录执行。先读 [功能地图](features/README.md)，按变更选择路径。这里验证真实前端和用户可见结果。独立的 CommonServerAPI、真实账号与线上部署另行验证。

## Launch

1. 检查 `git status --short --branch`、`node --version` 和 `package.json`。按 `.nvmrc` 使用 Node.js 24。新检出时用 `npm ci`，缺浏览器时用 `npx playwright install chromium`。
2. 默认将证据留在当前用户主目录下的 `easonweb-proofs`。若沙箱限制写入，先把 `EASONWEB_PROOF_DIR` 设为允许写入、能跨命令保存的仓库外绝对目录。避开随进程销毁的临时目录。
3. 先跑一次下方自检，或直接启动全部路径。每条路径操作前都会自动自检。

```sh
npm run test:e2e -- -c .agents/skills/verify-easonweb
```

命令设置 `VITE_API_BASE_URL=/api`，用项目 Vite 配置构建到独立临时目录，在 `http://localhost:4173` 启动仅提供静态文件的预览。浏览器使用全新上下文，初始语言为简体中文。计算器使用仓库目录，账号由 [合成夹具](../../../tests/e2e/fixtures.ts) 提供，无需准备数据库、迁移、用户数据或密钥。命令结束自动关闭。

端口 4173 为本技能和 `npm run test:e2e` 共用，禁止并行启动或接管已运行的服务。普通开发命令 `npm run dev -- --strictPort` 默认使用 5173，并可能代理到线上 API。不要在那里运行这些账号操作。

## Doctor

遇到异常先单独执行只读自检。它在自己的临时预览上读取首页，不提交表单或调用业务 API。

```sh
npm run test:e2e -- -c .agents/skills/verify-easonweb --project=desktop -g "@doctor"
```

核对 `[build]` 的 Git 版本与工作区。测试在执行页面脚本前检查本次预览的随机响应头和首页文件 SHA-256，再检查主导航和标题。Playwright 用 `trial` 模式确认“探索游戏工具”链接可点击，不实际跳转。看到 `[doctor] ready`、目标地址及摘要才可继续。端口占用、构建不符或首页未就绪时停止，先查本次日志。自检通过只证明入口可用。

## Drive

默认在桌面 Chromium 和 Pixel 7 模拟环境各跑一次。只测某条路径时运行地图给出的原命令，可加 `--project=desktop` 或 `--project=mobile` 限定设备。例如验证养成历史时运行

```sh
npm run test:e2e -- -c .agents/skills/verify-easonweb -g "@growth"
```

通过真实链接、表单、对话框、重载和后退驱动应用。只在 HTTP 边界提供合成响应。禁止注入组件状态、直接写入库存或历史、使用真实 Cookie 或向外部系统发送请求。缺少角色、选项或数据时报告失败和具体前提，不跳过入口或放宽断言。

## Evidence

从 `[proof]` 复制本次运行的完整路径。每次执行创建独立目录。保留命令、退出码、`[build]`、`[doctor]`、`[cleanup]` 和以下文件。

- `results.json` 给出用例、设备、结果与错误。检查命中目标用例，退出码为 0，未跳过或重试。
- 各用例目录的 `trace.zip` 记录操作、DOM 和网络。`proof.json` 记录构建摘要、页面地址、检查点、API 方法与响应状态。结合每个检查点同名的 `.png` 和 `.aria.txt` 比较动作前后。附上相应文件路径，不凭单张终态图判定。
- 对照地图检查副作用，包括重载后读到的偏好与计划、取消时未发出的请求，以及失败重试的角色范围。`unverified`、`externalResponses` 应为空，`[cleanup]` 应显示静态服务收到 0 次 API 请求。养成头像可能有被拦截的图片尝试，查看轨迹确认均失败。
- 证据含合成表单和本机路径，留在仓库外。报告区分已通过、失败、未覆盖的入口，以及真实上游未验证的部分。

## Cleanup

正常结束或断言失败时由 Playwright 关闭浏览器，再由本次 Vite 预览句柄关闭监听并删除自己的临时构建。需要中止时在原终端按一次 Ctrl+C，等待清理。禁止按进程名批量终止或删除其他运行的目录。

退出后另开命令，核对端口已释放、`[build]` 指向的临时目录已消失，并重新打开 `[proof]` 中的 `results.json` 和对应检查点。下列命令只短暂试绑本机端口。若冲突，先核实占用者，保留所有证据。

```sh
node -e "const s=require('node:net').createServer();s.listen(4173,'localhost',()=>s.close(()=>console.log('4173 free')))"
```

## Helpers

上述 `npm run test:e2e -- -c .agents/skills/verify-easonweb` 由 Playwright 加载 [专用配置](playwright.config.ts)，执行 [临时预览及清理](preview.ts) 和 [浏览器路径](journeys.spec.ts)。三个文件都由这条命令调用。若需回放，从仓库根目录运行 `npx --no-install playwright show-trace`，在本地查看器中打开相应用例的 `trace.zip`，查看后关闭查看器。

这组路径独立于仓库原回归集。按 [项目测试说明](../easonweb-development/references/testing.md) 补跑受影响的回归，单独执行 `npm run build` 做类型检查和生产构建。
