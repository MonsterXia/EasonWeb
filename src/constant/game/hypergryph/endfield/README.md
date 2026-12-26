# 终末地计算器共享资源

截至 **2026-12-11**，国服「穿越甚大蘑境与你相逢」已开放的条目共 35 名干员、86 把武器和 14 个能量淤积点。两个计算器共用 40 种养成材料和三组经验折算规则。游戏表版本为 `1.7.2@12286495-6`。

本次新增祀、明河、小刻，新增玉中身、悠久传承、唤月、聚合工业、甜美交易、突击流星，以及「祀的画」「旧水坝」两个淤积点。米米诺和明日之星的领取活动从 12 月 16 日开始。实装时间见[丹青渡公告](https://endfield.hypergryph.com/news/6094)和[蘑境版本公告](https://endfield.hypergryph.com/news/5979)。

## 统一入口（2026-10-07）

- `catalog.json` 是唯一运行时事实数据文件：干员、武器、材料、淤积点和经验折算规则。
- 每把武器只保存一份稳定 `id`、中英文名称、稀有度、武器类型和养成消耗；基质主／副／技能词条放在同条记录的 `essence` 中。`essenceOrder` 保留基质列表原有顺序。
- `index.ts` 提供类型、`endfieldData`、`weaponById` 和基质数据投影。`weapons.ts` 保留原匹配契约及兼容导出，不再维护另一套事实记录。
- 两个页面从 `src/common/endfieldResources.ts` 获取数据和素材引用。配图使用稳定武器 ID，不再用中文名连接两个数据表。图片仍共用 `src/assets/skland/` 及其 `sources.json`，不复制图片、不打包为 Base64；干员头像原有官方 CDN 来源和失败回退保持不变。
- `sources.json` 集中保存基质、养成和经验折算的来源；`catalog.sha256` 校验合并文件，`growth.original*Sha256` 仅记录合并前文件的历史哈希。低阶材料名称只保存在 `materials`，折算规则通过材料 ID 引用。
- 养成导入器按 `growth.files` 校验实际读取的每个 CEP 文件的 SHA-256。准备来源时保留原始字节，避免 Git 自动转换换行。更新固定版本时同步核对提交、文件清单和成长表哈希。
- 生产构建只打包一份内容相同的等级表。原始目录保留每个目标的完整数据，`tests/endfield-resources.test.js` 比较生产模块和原始数据的全部字段。
- 已移除 `growth.json`、`growth-experience.json`、`growth-sources.json`，避免双份维护。养成规则及导入命令见 [GROWTH.md](GROWTH.md)。

## 来源与范围

- [官方「雪凇幽梦」版本更新说明](https://endfield.hypergryph.com/news/2653)（2026-09-02）：确认寒夜幽影、苦难的尽头、点心时刻及雪松林等已公布内容。官方公告用于核对实装范围，不提供完整的三词条和掉落池。
- [终末地一图流](https://github.com/Arknights-yituliu/ef-frontend-v1/tree/587a9caa3b064de0fdae8e45e11ea3040ef58eb9)：`custom/core/weapons.json` 提供武器星级、类型与基质词条 ID；`custom/core/items.json` 提供国服正式名称；`custom/core/energyAlluviums.json` 提供淤积点掉落池；`i18n/locales/zh-CN-weapons.json` 提供词条与地区中文名。
- [CEP 终末地规划器](https://github.com/cmyyx/cep/tree/8aa3fd44ac417a9234f98d5ee020f95db63d3938)：用 `src/data/weapons.ts` 和 `src/data/dungeons.ts` 交叉核对全部 86 把武器的三词条、14 个淤积点的附加属性与技能池；技能专名来自 `src/generated/i18n/wikiData/zh-CN.json` 的 `weapon|武器ID|skill|技能ID|name`。两个项目可能共享游戏数据来源，因此交叉一致不等于独立的游戏内验证。

[sources.json](sources.json) 记录固定提交、提交日期及下载文件的 SHA-256。采集的是游戏名称、属性及掉落池等事实数据，未引入上游计算器算法或组件。游戏内容权利归鹰角网络及相关权利人；上游项目分别标注 GPL-3.0、AGPL-3.0，复用其程序代码时须另行遵循对应许可。

## 2026-10-04 历史修正

- 新增 15 把武器：狼之绯、点心时刻、遥望、幻想苦痛、赤缨、灯火使命、曜夜的首演、镀红祝福、黄金时代、孤舟、四二式·肃阵、雾中微光、联结点、寒夜幽影、苦难的尽头。
- 新增首墩、试验园区、藏剑谷、应龙关、北部禁区、雪松林，去除重复的源石研究园；按来源修正武陵城、清波寨的技能掉落池。
- 修正不知归、佩科5、O.B.J.迅极、作品：众生、作品：蚀迹等名称，以及逐鳞意、规行矩止、余辉未消等技能专名。
- 武器和地区统一使用基质词条：攻击提升、法术伤害提升、源石技艺提升、终结技充能效率提升。白夜新星旧数据的“原始技艺强度提升”为错字。
- `attribute2: null` 仍表示三星武器无附加属性限制。`weaponMatchesRegion` 直接比较同一套规范词条，显示翻译不参与计算。

## 后续维护

1. 先查看官方版本公告，核对已实装武器与地区；不要仅因解包表出现某条目就假定其已开放。
2. 选定上游提交，以固定 SHA 的 raw URL 下载上述文件。更新 `catalog.json` 前，逐项比较武器名称、类型、星级、三词条和地区掉落池，不从相似名称推测属性。
3. 基础属性池为五项：敏捷、力量、意志、智识、主能力提升。淤积点使用上游能量点组的词条池；这里不计算不同探索等级的掉落概率或材料收益。
4. 同步维护 `sources.json` 的对应来源版本、日期、计数、提交和哈希，以及 `catalog.sha256`，以及本说明。新增词条须检查中英文 `src/i18n/games.ts`。
5. 运行 `node --test tests/endfield-materials.test.js`、`npm test` 和 `npm run build`；检查新增武器可选择，添加、去重、删除和地区推荐正常。计数断言对应此快照，下次增补时按核实后的清单更新。
