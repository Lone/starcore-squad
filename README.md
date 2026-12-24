# 星核奇兵 (StarCore Squad)

基于 **Cocos Creator 3.8.8** 开发的微信小游戏。玩家指挥履带机甲小队，从底部入口沿正交走廊搬运菱形星核，巧妙调度停机槽位并收集四大星区共 200 关像素画零件，以及高难「无尽裂隙」挑战。

## 目录结构

- `assets/` — 游戏场景、TypeScript 脚本与分包资源（`lobby` / `gameplay` / `audio`）
- `build-templates/wechatgame/` — 微信小游戏构建模板（自定义启动页、分享卡片、`MiniGameCommon` 插件合并配置）
- `settings/` — Cocos Creator 项目与引擎模块裁剪配置
- `docs/` — 产品策划、UI 规范、契约与概念参考（位于 `assets/` 之外，不影响构建与微信包体积）

## 游戏截图

| 首页 | 选关页（星区） | 探险图鉴 | 道具补给 |
| :---: | :---: | :---: | :---: |
| ![首页](docs/screenshots/01-home.png) | ![选关页](docs/screenshots/02-level-select.png) | ![探险图鉴](docs/screenshots/03-codex.png) | ![道具补给](docs/screenshots/04-supply.png) |

| 好友榜单 | 局内闯关 | 新手教学 |
| :---: | :---: | :---: |
| ![好友榜单](docs/screenshots/05-rank.png) | ![局内闯关](docs/screenshots/06-gameplay.png) | ![新手教学](docs/screenshots/07-tutorial.png) |

## 产品与设计文档

### 核心设计文档
- [GDD 游戏设计文档](docs/starcore-squad/gdd.md)
- [PRD 产品需求文档](docs/starcore-squad/prd.md)
- [交互逻辑与状态机](docs/starcore-squad/interaction.md)
- [UI 设计规范](docs/starcore-squad/spec.md)
- [开发计划](docs/starcore-squad/plan.md)
- [任务清单](docs/starcore-squad/tasks.md)
- [调研笔记](docs/starcore-squad/research.md)
- [快速开始](docs/starcore-squad/quickstart.md)

### 契约与资源元数据
- [style-contract.yaml](docs/starcore-squad/contracts/style-contract.yaml)
- [screen-contract.yaml](docs/starcore-squad/contracts/screen-contract.yaml)
- [component-contract.yaml](docs/starcore-squad/contracts/component-contract.yaml)
- [sprite-contract.yaml](docs/starcore-squad/contracts/sprite-contract.yaml)
- [atlas-contract.yaml](docs/starcore-squad/contracts/atlas-contract.yaml)
- [export-contract.yaml](docs/starcore-squad/contracts/export-contract.yaml)
- [asset-manifest.yaml](docs/starcore-squad/contracts/asset-manifest.yaml)
- [ui-components.yaml](docs/starcore-squad/mappings/ui-components.yaml)
- [sprite-manifest.yaml](docs/starcore-squad/assets/sprites/ui-components/items/sprite-manifest.yaml)
- [Cocos 图集清单](docs/starcore-squad/exports/cocos/ui-main.json)
- [通用图集清单](docs/starcore-squad/exports/generic/ui-main.json)
- [ui-main.json](docs/starcore-squad/assets/atlases/ui-main.json)

### 美术提示词与概念参考
- [bg-cyber.md](docs/starcore-squad/prompts/components/bg-cyber.md)
- [bg-lab.md](docs/starcore-squad/prompts/components/bg-lab.md)
- [ui-kit-sheet.md](docs/starcore-squad/prompts/components/ui-kit-sheet.md)
- [初稿概念图](docs/design-ref/initial-concept.jpg)
