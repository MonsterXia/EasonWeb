# 认证与鹰角账号管理

用户从站内进入个人空间，在登录、注册和密码重置之间切换，登录后核对关联状态。取消解绑应保持原有绑定，退出后不再显示个人资料。

## Sub-features

- `account-entry` 从首页、页头、直达地址及森空岛进入账号页面。
- `account-forms` 登录、注册和重置模式各自展示正确的表单。
- `account-cancel` 取消解绑，重新载入仍显示已绑定。
- `account-logout` 退出并重载，恢复登录入口。

## How to get to it (user POV)

- 点击首页“进入我的空间”、工具卡“用户中心 · 我的账号”或页头“用户中心”，也可打开 `/user`。
- 未登录时可从用户中心进入“登录账号”或“注册账号”。登录页可选“注册账号”“忘记密码”，两种表单都能“返回登录”。对应路径为 `/login`、`/register`、`/reset-password`。
- 森空岛未登录时点“前往登录”，已连接时点“更新账号登录”。未绑定时可点“绑定鹰角账号”。跨页入口见 [森空岛](skland.md)。

## Driving it with Playwright

Preconditions:

- 初次读取用户返回 401。合成登录后用户为 `Test Explorer`，有一条鹰角绑定。使用仓库 `fillLogin` 的测试输入，不需要真实账号。

- **整条路径**　运行 `npm run test:e2e -- -c .agents/skills/verify-easonweb -g "@account"`。
- **逐个入口**　分别从三个站内入口进入 `/user`，每次看到“登录账号”，再用“Eason 首页”返回。直达用户中心，打开注册页再后退。
- **表单切换**　点“登录账号”，经“注册账号”看到邮箱验证码框，回到登录，再从“忘记密码”看到新密码框。核对 URL、二级标题与输入框。`before-sign-in` 是再次返回登录后的状态。
- **取消解绑**　登录并看到合成用户名。点“管理鹰角账号”及“解绑鹰角账号”，在 `confirm-unlink` 中确认有“确认”按钮。点“取消”并关闭对话框，重载后的 `still-bound` 必须显示“已绑定”。
- **退出复核**　点“退出登录”再重载。`signed-out` 必须恢复“登录账号”。非 GET 请求仅有一次登录和一次退出，没有解绑、短信或更新操作。
- **扩展回归**　运行 `npm run test:e2e -- tests/e2e/auth.spec.ts tests/e2e/session.spec.ts tests/e2e/dialog-actions.spec.ts` 检查注册与重置提交、跨标签换号、取消等待和确认解绑。

## Gotchas

- 标题末尾有装饰符号。通过路由、标题角色和字段组合区分模式，避免仅匹配整段文本。
- 本路径以取消为验收动作。缺少已绑定用户、没有确认框或发生 DELETE 都要报错。不得调用真实绑定服务补齐前提。
- 读到未登录状态时，核对 `proof.json` 中的 `/api/user/current` 及登录前后顺序。通用夹具对遗漏的 API 默认返回 401。
