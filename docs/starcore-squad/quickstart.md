# 快速使用与复现指南（starcore-squad）

## 校验规范与资产契约
```powershell
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\validate_project.py" "d:\Lone\CrumbColony\specs\starcore-squad" --strict
```

## 资产产物位置
- **场景高清背景（720×1280，无文字/无 UI）**：
  - 母版 PNG：`specs/starcore-squad/assets/components/bg-cyber-default-v1.png`、`bg-lab-default-v1.png`
  - 微信分包运行时 JPG：`ant-app/assets/bundles/gameplay/bg_cyber.jpg`（69 KB）、`bg_lab.jpg`（83 KB）
- **无字透明九宫格 UI 组件包（8 件）**：
  - 透明母版雪碧图：`specs/starcore-squad/assets/sprites/ui-components/source-sheet.png`
  - 独立透明 PNG：`specs/starcore-squad/assets/sprites/ui-components/items/*.png`
  - 打包 ZIP：`specs/starcore-squad/packages/ui-components-png.zip`
  - 图集 Atlas：`specs/starcore-squad/assets/atlases/ui-main.png` + `ui-main.json`
  - 引擎清单：`specs/starcore-squad/exports/cocos/ui-main.json`、`exports/generic/ui-main.json`
  - 微信分包运行时九宫格贴图：`ant-app/assets/bundles/lobby/ui/*.png`（合计 139.8 KB）

## 重新切图、打包与导出
```powershell
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\split_sprite_sheet.py" "d:\Lone\CrumbColony\specs\starcore-squad\assets\sprites\ui-components\source-sheet.png" --output-dir "d:\Lone\CrumbColony\specs\starcore-squad\assets\sprites\ui-components\items" --zip "d:\Lone\CrumbColony\specs\starcore-squad\packages\ui-components-png.zip" --mode alpha --prefix ui-components --min-area 500 --mapping "d:\Lone\CrumbColony\specs\starcore-squad\mappings\ui-components.yaml" --force
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\build_sprite_atlas.py" "d:\Lone\CrumbColony\specs\starcore-squad" --force
python "d:\Lone\CrumbColony\tools\game-ui-design-workflow\scripts\export_engine_manifest.py" "d:\Lone\CrumbColony\specs\starcore-squad" --force
```

## Cocos 运行时说明
- 所有新增美术资源均放在微信分包 `assets/bundles/gameplay/` 与 `assets/bundles/lobby/ui/`，主包不增加任何贴图体积。
- `UIKit.ts` 使用独立 `__SkinSprite` 与 `__SkinFallback` 子节点挂接九宫格背景，避免同一节点混挂 `Sprite` 和 `Graphics`。
