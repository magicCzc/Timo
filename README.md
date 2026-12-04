# 苔米 Timo · 仓库总览

> 苔米 = 苔原上的苔藓球观察窗。slogan：`苔米住在苔原上，你来看它。`
> 单角色 · 观察型 · 零互动的 AI 虚拟生命产品。

本仓库按「内容」分分支，每个分支独立演进而非一个目录大杂烩：

| 分支 | 内容 | 说明 |
|---|---|---|
| `main` | 本 README + `outputs/` 设计文档 | 世界观《苔米圣经》、v0.3 改造设计文档、竞品调研、逐屏审计等全部产品/设计资产 |
| `timo-mp` | 微信小程序端（TypeScriptless/JS + 云开发） | 12 屏，v0.3 全量：61 帧/天排片引擎、dailyFeed AI 字幕云函数、匿名串门、合规三件套 |
| `timo-app` | Expo / React Native 端 | 与小程序端同构的 v0.3：排片引擎 TS 移植、砍屏、S02 时间轴、保存相册、Widget 骨架 |

## 分支演进基线

- 世界观红线唯一源头：`outputs/苔米圣经-v0.2.md`（main 分支）
- 每端改造的执行依据：`outputs/苔米v0.3-改造设计文档.md`（main 分支，含三波任务表 + 发布前待办清单）

## 明确不入库的内容

- `node_modules/`、构建产物、`.expo/`、`.selftest-build/` 等工具产物
- `generated-images/`、`generated-videos/`（生成过程素材，成品已复制进各端 `assets/`）
- 临时预览 / 截图 / 工作台目录
