# 《星河奇兵》单机版降级与上云迁移方案

> 状态：已实施（默认保持 `online` 模式开发，提交微信单机审核包前一键切换）  
> 适用场景：微信小游戏备案完成前先发布**单机版**，备案完成后无缝切回**联网版**并保留玩家进度。

---

## 1. 运行模式开关（一键切换）

统一入口：[RuntimeConfig.ts](../assets/scripts/core/RuntimeConfig.ts)

```ts
export const DEFAULT_RUNTIME_MODE: RuntimeMode = 'online';
```

- **日常开发与联调**：保持 `DEFAULT_RUNTIME_MODE = 'online'`（微信环境自动走 CloudBase `xhqb-api` + 开放数据域好友榜）。
- **提交微信审核单机版**：将 `DEFAULT_RUNTIME_MODE` 改为 `'standalone'` 后重新构建 `wechatgame` 即可。

---

## 2. 架构与隔离策略

```mermaid
flowchart LR
    UI["业务层 (零改动)"] --> API["ApiClient (不变)"]
    API --> FACTORY["ServiceAdapterFactory"]
    FACTORY -->|"mode = standalone"| LOCAL["LocalGameServiceAdapter"]
    FACTORY -->|"mode = online"| CLOUD["WechatCloudServiceAdapter / HttpServiceAdapter"]
    LOCAL --> ENGINE["LocalGameEngine (100% 同构状态机)"]
    ENGINE --> STORE["LocalSaveStore (双备份容灾 + 时钟水位线)"]
```

### 2.1 单机版微信能力矩阵（动态由 `WechatPlatformAdapter.caps` 控制）

| 能力项 | 单机版 (`standalone`) | 联网版 (`online`) | 说明 |
| :--- | :--- | :--- | :--- |
| 云开发 (`wx.cloud`) | **关闭**（`cloudFunction: false`） | 开启 | 单机模式强制拦截 `isCloudAvailable()` / `initCloud()`，零云函数请求 |
| 激励视频广告 | **保留真实接入** | 保留真实接入 | 微信流量主不依赖备案域名；每日限额与冷却由本地引擎权威校验 |
| 排行榜 | **仅展示自己**（`friendRank: 'self_only'`） | 开放数据域好友榜 | 单机模式不调用 `wx.setUserCloudStorage` 与开放数据域好友拉取，展示本人头像/昵称/最高战绩卡 |
| 分享 / 游戏圈 | 保留 | 保留 | 微信原生与插件能力 |
| 头像昵称授权 | 保留 | 保留 | 授权后写入本地存档 `doc.user` |

---

## 3. 全量数据与规则单机适配

[LocalGameEngine.ts](../assets/scripts/net/LocalGameEngine.ts) 已与云函数 `xhqb-api/engine.js` 保持 **100% 规则同构**，完整实现全部 14 个 `ServiceAction`：
- **体力与进关**：初始 30（随能源核心升级至 50）、6 分钟自然恢复、1~3 关首通免费、常规关 5 点（同步修正 `V2Config.ts` 默认 `levelCost` 为 `5`）、前序星域 **20 关全通**自动解锁下一星域（2026-12-30 起阈值 15→20，与 `GameTypes.ts` / 云函数 `config.js` 三端同值，广告主动解锁除外）、无尽模式校验、请求 `requestId` 幂等。
- **结算与掉落**：晶核基础/首通/表现分公式、超频模块（`1.2x` 晶核 + `+20%` 掉率）、9 材料 PRD 渐进保底、教学完成标记、建筑自动解锁。
- **基地与工坊**：中央能源核心离线产出（12 小时与仓储双封顶，含晶核与小型能量包）、4 栋建筑升级、11 条合成/制造配方、队列上限、每日限量、到期免费领与晶核加速领。
- **任务系统**：5 条建设任务 + 8 条每日任务池（按 `Asia/Shanghai` 日期刷新）、全部 7 类事件推进、星际通讯塔每日槽位（3→4→5）与奖励倍率（`1.0x~1.4x`）、完整物品发奖。
- **广告与配额**：`player/state` 回传当日 `adQuotas`；校验每日上限与冷却；支持 `consumeImmediately`、复活、无尽刷新、永久解锁星域/关卡（前置校验星域已解锁）。

---

## 4. 本地存档容灾与防篡改（`LocalSaveStore.ts`）

- **存储键**：主档 `xhqb_standalone_save_v2`，镜像备份 `xhqb_standalone_save_v2_bak`。
- **双备份自动恢复**：主档缺失或 JSON 解析失败时自动从备份恢复并重写主档。
- **单调时钟水位线**：记录 `meta.lastSeenTimeMs`，若设备时间回拨超过 60 秒则锁定在水位线时间，防止回拨时间刷每日次数或产生负倒计时。
- **体积修剪**（严控微信 1MB 单 Key 限制）：每次落盘自动清理已结算历史会话（仅保留最多 5 条 `playing`）、幂等日志仅保留最近 30 条、广告配额保留最近 3 天、旧日期的每日任务自动清理。

---

## 5. 备案完成后「单机 → 联网」无缝迁移预留

单机存档采用与云端 `players` 集合完全一致的文档结构，并预留元数据：

```ts
meta: {
  schemaVersion: 2,
  clientSaveId: string,
  lastSeenTimeMs: number,
  migratedToCloudAt: string | null,
}
```

二期备案完成后只需：
1. 云函数 `xhqb-api` 新增 `player/migrate` 动作（做数值合法性校验与高进度取优合并）。
2. 将 `DEFAULT_RUNTIME_MODE` 切回 `'online'`。
3. 客户端首次联网登录检测到未迁移的 `xhqb_standalone_save_v2` 时自动上报合并，成功后写入 `migratedToCloudAt`。

---

## 6. 提审打包前确认清单（每次发版必核）

> **重要提醒**：每次准备提交微信审核版本前，必须先确认本次发布目标：
- [ ] **单机版提审（备案完成前）**：确认 `RuntimeConfig.ts` 中 `DEFAULT_RUNTIME_MODE === 'standalone'`，再构建并验证模拟器零云函数请求、广告可用、榜单仅展示自己。
- [ ] **联网版提审（备案完成后）**：确认 `DEFAULT_RUNTIME_MODE === 'online'`，云函数 `xhqb-api` 已部署最新版本，验证登录/同步/好友榜正常。
