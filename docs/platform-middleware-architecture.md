# 多平台中间层与服务适配层架构文档（一期）

> 状态：已实施（一期）  
> 目标：支撑微信小游戏（已上线联调）、Web 预览、以及二期计划接入的 **抖音小游戏（`bytedance`）**。  
> 原则：**业务与核心服务层零平台全局变量（`wx` / `tt` / `window`）、零平台名分支判断，统一通过 `Platform.caps` 能力矩阵与 `IServiceAdapter` 契约交互。**

---

## 1. 分层架构总览

```mermaid
flowchart LR
    UI["业务层 (GameController / Views)"] --> CORE["核心服务 (AdService / AudioManager / ParallaxController / GameState)"]
    UI --> PLAT["Platform 统一门面 (assets/scripts/platform/Platform.ts)"]
    CORE --> PLAT
    CORE --> API["ApiClient (assets/scripts/net/ApiClient.ts)"]
    API --> FACTORY["ServiceAdapterFactory"]
    PLAT --> WX["WechatPlatformAdapter (wx)"]
    PLAT --> WEB["WebPlatformAdapter (预览 / H5)"]
    PLAT -.->|"二期接入"| TT["BytedancePlatformAdapter (tt)"]
    FACTORY --> SVC_WX["WechatCloudServiceAdapter (CloudBase xhqb-api)"]
    FACTORY --> SVC_HTTP["HttpServiceAdapter (HTTPS RPC 通用契约)"]
    FACTORY --> SVC_MOCK["LocalMockServiceAdapter (LocalCloudMock)"]
```

- **运行模式开关**：日常开发默认 `online`，微信备案期发单机审核包可通过 [RuntimeConfig.ts](../assets/scripts/core/RuntimeConfig.ts) 一键切为 `standalone`（详见 [standalone-mode-design.md](./standalone-mode-design.md)）。

### 目录结构

- `assets/scripts/platform/`（纯 TypeScript，**零 `cc` 依赖**，可直接 `node --test` 单测）
  - `PlatformTypes.ts`：`PlatformId`、`PlatformCapabilities` 及全部能力子域标准类型
  - `PlatformConfig.ts`：分平台配置表（`appId`、广告位 ID、云环境 / HTTPS 网关、分享图、默认文案）
  - `IPlatformAdapter.ts`：按职责拆分的 9 个子域接口（避免上帝类）
  - `Platform.ts`：运行时平台探测工厂 + 动态代理门面 + 单测注入钩子（`setPlatformAdapter` / `resetPlatformAdapter`）
  - `adapters/BasePlatformAdapter.ts`：默认安全降级基类（含内存兜底存储）
  - `adapters/WechatPlatformAdapter.ts`：微信小游戏适配器（完整保留既有微信与鸿蒙兼容逻辑）
  - `adapters/WebPlatformAdapter.ts`：Web / 浏览器预览适配器
- `assets/scripts/net/`（纯 TypeScript，**零 `cc` 依赖**）
  - `ServiceContract.ts`：`IServiceAdapter`、`ServiceAction`、`ServiceEnvelope<T>`、`ServiceSession`、`HttpServiceConfig`
  - `ServiceAdapterFactory.ts`：按当前平台能力与配置自动路由后端适配器，支持单测注入
  - `adapters/WechatCloudServiceAdapter.ts`：微信云开发 `wx.cloud.callFunction('xhqb-api')` 适配器
  - `adapters/HttpServiceAdapter.ts`：通用 HTTPS 服务适配器（供抖音小游戏及独立后端使用）
  - `adapters/LocalMockServiceAdapter.ts`：本地预览 Mock 适配器（复用 `LocalCloudMock`）
  - `ApiClient.ts`：统一业务动作层（与具体云平台/传输协议彻底解耦）

---

## 2. `IPlatformAdapter` 子域与能力矩阵

### 2.1 九大子域职责

| 子域 | 核心方法 | 隔离的平台差异 |
| :--- | :--- | :--- |
| `system` | `getAppId`、`getSafeAreaInsets(designW, designH)`、`getLaunchOptions`、`getFirstScreenLogo`、`getBootProgressRange`、`onShow`、`onHide` | 微信胶囊按钮避让、首屏 Logo 衔接、启动参数、前后台生命周期 |
| `feedback` | `setVibrateEnabled`、`isVibrateEnabled`、`vibrate(style)` | 短震动 API 与开关 |
| `storage` | `getItem`、`setItem`、`removeItem` | `wx.getStorageSync` / `localStorage` / 内存兜底 |
| `ad` | `getUnitId`、`getAllPlacements`、`getOrCreateRewardedVideo(placement)` | 激励视频底层实例缓存、加载去重、失败重试、`1004` 错误码归一 |
| `share` | `enableShareMenu`、`shareMessage(payload)`、`shareToCommunity(payload)` | 菜单降级（鸿蒙兼容）、包内相对路径分享、游戏圈插件发帖 |
| `auth` | `login`、`checkProfileAuth`、`fetchUserProfile`、`mountProfileAuthTrigger`、`unmountProfileAuthTrigger`、`normalizeAvatarUrl`、`loadRemoteImage` | 临时登录 `code`、透明原生授权按钮与坐标换算、`qlogo.cn` 协议升级、`wx.createImage` |
| `rank` | `syncScore`、`getOpenDataContext`、`getSharedCanvas`、`postOpenDataMessage` | 开放数据域好友榜与云存储上报 |
| `sensor` | `startTiltInput(cb)`、`stopTiltInput` | 真机加速度计（含前后台自动启停）与 PC 鼠标指针视差 |
| `network` | `isCloudAvailable`、`initCloud`、`callCloudFunction`、`request` | 微信云函数通道与通用 HTTP 请求通道 |

### 2.2 能力矩阵（`Platform.caps`）与 UI 显隐策略

| 能力字段 | 微信小游戏 (`wechat`) | Web 预览 (`web_preview`) | 抖音小游戏 (`bytedance`, 二期预留) | UI 显隐/降级规则 |
| :--- | :--- | :--- | :--- | :--- |
| `share` | 动态检测 `wx.shareAppMessage` | `true` | `tt.shareAppMessage` | `false` 时隐藏结算「分享战绩/求助」按钮并居中保留「返回首页/重开本关」 |
| `communityPost` | 动态检测 `requirePlugin`（真机 `true`） | `false` | `false`（按需开启） | `false` 时隐藏「晒到游戏圈」入口，文案读取 `communityPostLabel` |
| `friendRank` | `'open_data'`（无则 `'none'`） | `'preview'` | 按二期方案（`'native'` / `'none'`） | `'none'` 时隐藏首页右侧「榜单」按钮并自动重排其余按钮；`'preview'` 展示本地自卡 |
| `nativeAuthOverlay` | 动态检测 `wx.createUserInfoButton` | `false` | `false` | 仅 `true` 时挂载透明原生授权按钮 |
| `interactiveProfileAuth` | 动态检测 `getUserProfile`/`getUserInfo` | `false` | 按平台授权 API | `false` 时隐藏榜单底栏「同步昵称」按钮 |
| `menuCapsule` | `true` | `false` | `true` | 统一通过 `system.getSafeAreaInsets` 返回对齐参数 |
| `rewardedAd` | 动态检测 `wx.createRewardedVideoAd` | `false` | `tt.createRewardedVideoAd` | `false` 时 `AdService.mockMode = true`，按钮显示「免费领」 |
| `vibrate` | 动态检测 `wx.vibrateShort` | `false` | `tt.vibrateShort` | `false` 时静默无操作 |
| `accelerometer` | 动态检测加速度计 API | `false` | `tt.startAccelerometer` | `ParallaxController` 自动切换加速度计 / 鼠标 / 静息呼吸 |
| `cloudFunction` | 动态检测 `wx.cloud` | `false` | `false` | `false` 时自动切换 `HttpServiceAdapter` 或 `LocalMockServiceAdapter` |
| `sidebarRevisit` | `false` | `false` | 二期按需开启 | 抖音侧边栏复访入口预留 |
| `screenRecord` | `false` | `false` | 二期按需开启 | 抖音对局录屏分享预留 |

> **人工审查约定**：专属功能默认由 `Platform.caps` 控制显隐，不支持的入口自动隐藏；每次构建新平台包时再结合平台审核规范做一次人工复核。

---

## 3. 服务适配层与跨平台后端契约（`IServiceAdapter`）

### 3.1 路由优先级（`ServiceAdapterFactory`）

1. 测试显式注入：`setServiceAdapter(adapter)`
2. 微信云开发：`Platform.caps.cloudFunction && Platform.network.isCloudAvailable()` → `WechatCloudServiceAdapter`
3. 独立 HTTPS 网关：`PLATFORM_CONFIGS[Platform.id].serviceBaseUrl` 非空 → `HttpServiceAdapter`
4. 预览兜底：`LocalMockServiceAdapter`（`LocalCloudMock`）

### 3.2 通用 HTTPS 服务契约（供抖音小游戏等非云开发后端实现）

各平台服务端只需实现以下 2 个接口即可零改动对接客户端 `HttpServiceAdapter`：

1. **登录换取令牌**：`POST {baseUrl}/auth/login`
   - 请求头：`Content-Type: application/json`、`X-Platform: <platformId>`（如 `bytedance`）
   - 请求体：`{ "platform": "bytedance", "code": "<平台临时登录凭证>" }`
   - 响应体：`{ "ok": true, "serverTime": "<ISOString>", "data": { "token": "<JWT/SessionToken>", "expiresAt": "<ISOString 或毫秒时间戳，可选>" } }`

2. **统一业务动作**：`POST {baseUrl}/rpc`
   - 请求头：`Content-Type: application/json`、`X-Platform: <platformId>`、`Authorization: Bearer <token>`
   - 请求体：`{ "action": "<ServiceAction>", "payload": { ... } }`
   - 响应体：`ServiceEnvelope<T>`
     - 成功：`{ "ok": true, "serverTime": "<ISOString>", "data": T }`
     - 失败：`{ "ok": false, "serverTime": "<ISOString>", "code": "<ERROR_CODE>", "message": "<中文提示>" }`
   - 令牌过期：返回 HTTP `401` 或 `code: "AUTH_EXPIRED"`，客户端会自动重新调用 `/auth/login` 并重试原请求 **一次**。

3. **必须支持的 `ServiceAction` 清单**：
   - `health`、`config/summary`
   - `player/state`、`player/profile`
   - `battle/start`、`battle/finish`
   - `base/building/upgrade`、`base/building/claim`
   - `base/craft/start`、`base/craft/claim`
   - `mission/track`、`mission/claim`
   - `item/use`、`ad/reward`

---

## 4. 微信与鸿蒙兼容性保留清单

从原 `WechatAdapter.ts` 与 `AdService.ts` 迁移时已 100% 保留：
- `wx.getWindowInfo` 降级 `wx.getSystemInfoSync` 与胶囊右安全区计算（支持动态 `designWidth`）
- `wx.showShareMenu` 不传 `withShareTicket`，`menus` 失败自动降级无参调用
- `wx.shareAppMessage` 包内相对路径 + `{ title }` 兜底
- `MiniGameCommon` 插件 `shareImageToGameCenter` + `USER_DATA_PATH` 文件复制 + 20s 超时 + `80082`/permission 不误判为用户取消
- `wx.createUserInfoButton` 透明授权按钮挂载/销毁与坐标转换（已收敛至适配器内部）
- `wx.createImage` + `qlogo.cn` HTTP→HTTPS 升级
- `wx.getOpenDataContext` / `wx.getSharedCanvas` / `wx.setUserCloudStorage`
- `wx.startAccelerometer` 监听 `onHide`/`onShow` 自动停启与完整 `off*` 清理
- 激励视频按 `adUnitId` 单例复用、单次事件绑定、加载去重、`show()` 失败重试一次、`errCode === 1004` 映射 `no_fill`、`isEnded || res === undefined` 判完播

---

## 5. 二期接入抖音小游戏清单

1. 新增 `assets/scripts/platform/adapters/BytedancePlatformAdapter.ts`（继承 `BasePlatformAdapter`，封装 `tt.*` API）。
2. 在 `Platform.ts` 的 `detectPlatformAdapter()` 中 `tt` 分支返回 `new BytedancePlatformAdapter()`。
3. 在 `PlatformConfig.ts` 的 `PLATFORM_CONFIGS.bytedance` 填入抖音 `appId`、`serviceBaseUrl` 与 3 个激励视频广告位 ID。
4. 抖音服务端按第 3.2 节契约实现 `/auth/login` 与 `/rpc`（业务状态机可直接复用 `xhqb-api/engine.js` 与 `config.js`）。
5. 按需在 `build-templates/bytedance/` 添加构建模板与分享素材，并在 `assets/bundles/*.meta` 补充 `bytedance-mini-game` 分包配置，人工审查专属功能显隐。

---

## 6. 交互响应与结算顺序

通关弹窗、对局回退与重开的「乐观 UI + 后台串行结算 + 顺序闸门」方案见 [ui-responsive-settle-tech-design.md](./ui-responsive-settle-tech-design.md)。核心约束：`battle/finish` 仍为服务端权威结算且必须由 `sessionId` 关联，仅把网络等待移出 UI 关键路径；下一局 `battle/start` 前经 `BattleSettleGate.waitPending()` 保证上一局结算先落地。
