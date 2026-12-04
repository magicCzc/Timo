# 苔米 Timo · 仓库总览

> 苔米 = 苔原上的苔藓球观察窗。slogan：`苔米住在苔原上，你来看它。`
> 单角色 · 观察型 · 零互动的 AI 虚拟生命产品。

本仓库按「内容」分分支，每个分支独立演进而非一个目录大杂烩。
**每个分支都是完整可用的仓库，各有自己的 README。**

| 分支 | 内容 | README |
|---|---|---|
| `main` | 本 README + `outputs/` 设计文档 | 本文件 |
| `timo-mp` | 微信小程序端（原生 JS + 云开发） | [timo-mp/README.md](https://github.com/magicCzc/Timo/blob/timo-mp/README.md) |
| `timo-app` | Expo / React Native 端（iOS / Android） | [timo-app/README.md](https://github.com/magicCzc/Timo/blob/timo-app/README.md) |

## 三者关系

```
main            世界观《苔米圣经》+ v0.3 改造设计文档 + 竞品调研 + 逐屏审计
  │                                                          （唯一执行依据）
  ├─ timo-mp    小程序端实现：61 帧/天排片引擎 · dailyFeed AI 字幕云函数
  │             匿名串门 · 合规三件套 · 16 屏
  └─ timo-app   Expo 端实现：同一套模型的 TS 移植 · Widget config plugin 骨架
                保存到相册 · 合规三件套 · 18 屏
```

两端是**同一产品的双交付**：共享世界观与数据契约，但代码与构建体系各自独立演进。
改一个功能要记得做两遍。

## 快速上手（按目的选分支）

| 你要做的事 | 去哪个分支 |
|---|---|
| 读世界观 / 产品定义 / 改造方案 | `main` → `outputs/` |
| 部署云函数、配数据库、接订阅消息 | `timo-mp` → `BACKEND.md` |
| 跑小程序端（微信开发者工具） | `timo-mp` → `timo-mp/README.md` |
| 跑 App 端（EAS 出 iOS 包） | `timo-app` → `timo-app/README.md` |
| 查美术规范 / 色板 | 两端各有一份 `DESIGN-SOWII.md` / `docs/DESIGN-SOWII.md` |

## 分支演进基线

- 世界观红线唯一源头：`outputs/苔米圣经-v0.2.md`（`main` 分支）
- 每端改造的执行依据：`outputs/苔米v0.3-改造设计文档.md`（`main` 分支，含三波任务表 + 发布前待办清单）

## 明确不入库的内容

- `node_modules/`、构建产物、`.expo/`、`.selftest-build/` 等工具产物
- `generated-images/`、`generated-videos/`（生成过程素材，成品已复制进各端 `assets/`）
- 临时预览 / 截图 / 工作台目录
- 根目录的 `app/`（v0.1 可交互 HTML 原型，已被两端正式实现取代，仅作历史留存）
