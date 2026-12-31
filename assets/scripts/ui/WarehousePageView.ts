import {
    Button,
    Color,
    Graphics,
    Label,
    Mask,
    Node,
    ScrollView,
    Sprite,
    SpriteFrame,
    UITransform,
    Vec2,
} from 'cc';
import { AdService } from '../core/AdService';
import { AudioManager } from '../core/AudioManager';
import { BundleLoader } from '../core/BundleLoader';
import { GameState, InventoryPropKey } from '../core/GameState';
import { getSceneById, SceneId } from '../data/GameTypes';
import {
    COMMON_POOL_PITY_CURVE,
    getAdRule,
    getDropSignalHint,
    getItemInventoryCap,
    getMaterialDropLevels,
    getQualityColor,
    getQualityLabel,
    MAX_DROP_CHANCE,
    normalizeQuality,
    V2_BOOSTERS,
    V2_MATERIALS,
    V2_STAMINA_PACKS,
    type StaminaPackId,
} from '../data/V2Config';
import { ApiClient, ApiError } from '../net/ApiClient';
import { ServerClock } from '../net/ServerClock';
import { Platform } from '../platform/Platform';
import { createMaterialIconNode } from './MaterialIconView';
import { Colors } from './Theme';
import { drawUIIcon, type UIIconType } from './UIIcons';
import { attachCommonPageBackground, createButton, createGlobalPageHeader, createLabel, createUINode, drawRoundRect } from './UIHelper';

export type WarehouseSubTab = 'materials' | 'stamina' | 'props';

export interface WarehousePageCallbacks {
    onBack: () => void;
    onHome?: () => void;
    onTabChange?: (tab: WarehouseSubTab) => void;
    onSelectMaterial?: (materialId: string) => void;
    onShowToast: (msg: string, duration?: number) => void;
    onJumpToScene: (sceneId: SceneId, focusLevel?: number) => void;
    onGoEndless?: (materialId: string) => void;
    onOpenCodex: () => void;
    onStateChanged: () => void;
}

/**
 * 战略仓库独立全屏页（WarehouseLayer）
 * - 3 个页内子标签：「战略材料」 / 「体力与加速」 / 「道具与图鉴」
 */
export class WarehousePageView {
    private root: Node;
    private fullWidth: number;
    private fullHeight: number;
    private capsuleBarY: number;
    private safeBottom: number;
    private bgSf: SpriteFrame | null;
    private callbacks: WarehousePageCallbacks;

    private activeTab: WarehouseSubTab = 'materials';
    private qualityFilter: 'all' | 'common' | 'uncommon' | 'rare' | 'legendary' = 'all';
    private selectedMaterialId: string = V2_MATERIALS[0]?.id || '';
    private propIconCache = new Map<string, SpriteFrame>();
    private busy = false;

    constructor(
        root: Node,
        fullWidth: number,
        fullHeight: number,
        capsuleBarY: number,
        safeBottom: number,
        bgSf: SpriteFrame | null,
        callbacks: WarehousePageCallbacks,
        initialTab: WarehouseSubTab = 'materials',
        initialMaterialId?: string
    ) {
        this.root = root;
        this.fullWidth = fullWidth;
        this.fullHeight = fullHeight;
        this.capsuleBarY = capsuleBarY;
        this.safeBottom = safeBottom;
        this.bgSf = bgSf;
        this.callbacks = callbacks;
        this.activeTab = initialTab;
        if (initialMaterialId) {
            this.selectedMaterialId = initialMaterialId;
        }
        this.rebuild();
    }

    public setBackgroundSpriteFrame(sf: SpriteFrame | null): void {
        if (!sf) return;
        this.bgSf = sf;
        if (this.root.isValid && this.root.active) {
            this.rebuild();
        }
    }

    public setActiveTab(tab: WarehouseSubTab): void {
        if (this.activeTab === tab) return;
        this.activeTab = tab;
        this.rebuild();
    }

    public dispose(): void {
        this.busy = false;
    }

    public rebuild(): void {
        if (!this.root.isValid) return;
        this.root.removeAllChildren();

        attachCommonPageBackground(this.root, this.fullWidth, this.fullHeight, this.bgSf, 156, 'WarehouseBg');

        createGlobalPageHeader('WarehousePageHeader', this.root, '战略仓库', () => this.callbacks.onBack(), {
            onHome: this.callbacks.onHome,
        }).node.setPosition(-this.fullWidth / 2 + 56, this.capsuleBarY);

        // 页内 3 子标签
        const tabY = this.capsuleBarY - 70;
        const tabs: Array<{ key: WarehouseSubTab; label: string }> = [
            { key: 'materials', label: '战略材料' },
            { key: 'stamina', label: '能量与加速' },
            { key: 'props', label: '道具与图鉴' },
        ];
        tabs.forEach((t, idx) => {
            const active = this.activeTab === t.key;
            createButton(
                `WhTab_${t.key}`,
                this.root,
                t.label,
                214,
                56,
                active ? '#064E3B' : '#0F1C3D',
                active ? '#6EE7B7' : Colors.textSub,
                21,
                () => {
                    if (this.activeTab !== t.key) {
                        this.activeTab = t.key;
                        this.callbacks.onTabChange?.(t.key);
                        this.rebuild();
                    }
                },
                active ? '#6EE7B7' : Colors.cardBorder
            ).node.setPosition((idx - 1) * 224, tabY);
        });

        const viewTop = tabY - 38;
        const viewBottom = -this.fullHeight / 2 + Math.max(20, this.safeBottom) + 12;

        if (this.activeTab === 'materials') {
            this.buildMaterialsTab(viewTop, viewBottom);
        } else if (this.activeTab === 'stamina') {
            this.buildStaminaTab(viewTop, viewBottom);
        } else {
            this.buildPropsTab(viewTop, viewBottom);
        }
    }

    private buildMaterialsTab(viewTop: number, viewBottom: number): void {
        const gs = GameState.instance;

        // 顶部 5 枚品质筛选标签（全部 / 普通 / 精良 / 稀有 / 传说）
        const filterY = viewTop - 26;
        const filterDefs: Array<{ key: 'all' | 'common' | 'uncommon' | 'rare' | 'legendary'; label: string; color: string }> = [
            { key: 'all', label: '全部', color: '#E2E8F0' },
            { key: 'common', label: '普通', color: getQualityColor('common') },
            { key: 'uncommon', label: '精良', color: getQualityColor('uncommon') },
            { key: 'rare', label: '稀有', color: getQualityColor('rare') },
            { key: 'legendary', label: '传说', color: getQualityColor('legendary') },
        ];
        filterDefs.forEach((f, idx) => {
            const active = this.qualityFilter === f.key;
            createButton(
                `WhQFilter_${f.key}`,
                this.root,
                f.label,
                124,
                42,
                active ? '#1E3A5F' : '#0D1938',
                active ? f.color : Colors.textSub,
                18,
                () => {
                    if (this.qualityFilter !== f.key) {
                        this.qualityFilter = f.key;
                        const firstMatch = V2_MATERIALS.find((m) => f.key === 'all' || normalizeQuality(m.quality) === f.key);
                        if (firstMatch && !V2_MATERIALS.some((m) => m.id === this.selectedMaterialId && (f.key === 'all' || normalizeQuality(m.quality) === f.key))) {
                            this.selectedMaterialId = firstMatch.id;
                            this.callbacks.onSelectMaterial?.(firstMatch.id);
                        }
                        this.rebuild();
                    }
                },
                active ? f.color : Colors.cardBorder
            ).node.setPosition((idx - 2) * 134, filterY);
        });

        const filteredMats = V2_MATERIALS.filter(
            (m) => this.qualityFilter === 'all' || normalizeQuality(m.quality) === this.qualityFilter
        );

        const listTop = filterY - 30;
        const detailH = 258;
        const listBottom = viewBottom + detailH + 14;
        const viewW = 684;
        const viewH = Math.max(240, Math.floor(listTop - listBottom));
        const viewCenterY = Math.round((listTop + listBottom) / 2);

        const scrollNode = createUINode('WhMatScroll', this.root, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = true;
        sv.elastic = true;
        sv.inertia = true;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const content = createUINode('Content', vp, viewW, viewH);
        content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
        content.setPosition(0, viewH / 2);
        sv.content = content;

        const cols = 3;
        const cardW = 212;
        const cardH = 176;
        const gap = 12;
        filteredMats.forEach((mat, idx) => {
            const r = Math.floor(idx / cols);
            const c = idx % cols;
            const x = (c - 1) * (cardW + gap);
            const y = -14 - r * (cardH + gap) - cardH / 2;
            const qty = gs.getMaterialCount(mat.id);
            const qCol = getQualityColor(mat.quality);
            const selected = this.selectedMaterialId === mat.id;
            const normQ = normalizeQuality(mat.quality);

            const card = createUINode(`WhMat_${mat.id}`, content, cardW, cardH);
            card.setPosition(x, y);
            drawRoundRect(
                card,
                cardW,
                cardH,
                16,
                selected ? '#1B2E5CF5' : '#101E42EE',
                selected ? '#FDE047' : qty > 0 ? qCol : Colors.cardBorder,
                selected ? 3.0 : 1.6
            );

            createMaterialIconNode(`Icon_${mat.id}`, card, mat.id, 62, {
                quality: mat.quality,
                showGlow: selected || normQ === 'legendary',
                badgeText: qty > 0 ? `${qty}` : undefined,
                dimmed: qty <= 0,
            }).setPosition(0, 38);

            const qTagLbl = createLabel(`QTag_${mat.id}`, card, getQualityLabel(mat.quality), 13, qCol, true, 54, 20);
            qTagLbl.node.setPosition(-cardW / 2 + 34, cardH / 2 - 16);

            createLabel(`Name_${mat.id}`, card, mat.name, 19, Colors.textMain, true, cardW - 14, 26).node.setPosition(0, -14);
            createLabel(`Qty_${mat.id}`, card, `持有 ${qty}`, 16, qty > 0 ? '#FEF08A' : '#64748B', true, cardW - 14, 22).node.setPosition(0, -40);
            const todayLevels = getMaterialDropLevels(mat.id, ServerClock.getDayKey());
            const dropShort = mat.sourceEndless
                ? '无尽裂隙 · 不可合成'
                : mat.sourceAllCampaign
                    ? '所有主线关卡'
                    : todayLevels.length > 0
                        ? `今日第 ${todayLevels.slice(0, 2).join('/')}… 关`
                        : '每日 0 点轮换';
            createLabel(`Drop_${mat.id}`, card, dropShort, 14, mat.sourceEndless ? '#FACC15' : Colors.textSub, false, cardW - 14, 20).node.setPosition(0, -64);

            const btn = card.addComponent(Button);
            btn.transition = Button.Transition.SCALE;
            btn.zoomScale = 0.94;
            card.on(Button.EventType.CLICK, () => {
                AudioManager.playClick();
                this.selectedMaterialId = mat.id;
                this.callbacks.onSelectMaterial?.(mat.id);
                this.rebuild();
            });
        });

        const rows = Math.ceil(filteredMats.length / cols);
        content.getComponent(UITransform)!.setContentSize(viewW, Math.max(viewH, 28 + rows * (cardH + gap)));

        // 底部选中材料详情与保底面板
        const mat = filteredMats.find((m) => m.id === this.selectedMaterialId) || filteredMats[0] || V2_MATERIALS[0];
        if (!mat) return;
        const isEndlessMat = Boolean(mat.sourceEndless);
        const isCommonPool = Boolean(mat.sourceAllCampaign);
        const normQ = normalizeQuality(mat.quality);
        const todayLevels = getMaterialDropLevels(mat.id, ServerClock.getDayKey());
        const firstLv = todayLevels[0] || Math.max(1, gs.save.currentLevel);
        const firstSceneId = (mat.sourceScenes[0] || 'star_mine') as SceneId;
        const sceneNames = mat.sourceScenes.slice(0, 3).map((sid) => getSceneById(sid).name).join(' / ') + (mat.sourceScenes.length > 3 ? ' 等' : '');
        const missCount = isCommonPool ? gs.getCommonPoolPity() : gs.getMaterialPity(mat.id);
        const activeCurve = isCommonPool ? COMMON_POOL_PITY_CURVE : mat.pityCurve;
        const curveIdx = Math.min(activeCurve.length - 1, missCount);
        const effChance = Math.min(MAX_DROP_CHANCE, activeCurve[curveIdx] ?? 0.35);
        const signal = getDropSignalHint(effChance);
        const qCol = getQualityColor(mat.quality);

        const detail = createUINode('WhMatDetail', this.root, 668, detailH);
        detail.setPosition(0, viewBottom + detailH / 2);
        drawRoundRect(detail, 668, detailH, 20, '#102046F8', qCol, 2.2);

        createMaterialIconNode('DetailIcon', detail, mat.id, 88, {
            quality: mat.quality,
            showGlow: true,
        }).setPosition(-264, 52);

        const dTitle = createLabel('DetailTitle', detail, `${getQualityLabel(mat.quality)} · ${mat.name}（持有 ${gs.getMaterialCount(mat.id)}）`, 23, qCol, true, 504, 34);
        dTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
        dTitle.node.setPosition(52, 82);

        const dDesc = createLabel('DetailDesc', detail, mat.description, 17, Colors.textSub, false, 504, 56, true);
        dDesc.horizontalAlign = Label.HorizontalAlign.LEFT;
        dDesc.node.setPosition(52, 30);

        const srcText = isEndlessMat
            ? '出处：无尽裂隙专属掉落（传说材料 · 不可合成）'
            : isCommonPool
                ? '出处：所有主线关卡（1~200 关）共享底池随机掉落'
                : `今日出处（0 点刷新）：${sceneNames}（第 ${todayLevels.join('/')} 关）`;
        const dSrc = createLabel('DetailSrc', detail, srcText, 16, isEndlessMat ? '#FACC15' : '#BAE6FD', true, 464, 38, true);
        dSrc.horizontalAlign = Label.HorizontalAlign.LEFT;
        dSrc.node.setPosition(-80, -32);

        const pityText = isEndlessMat
            ? `裂隙探测：${signal.hintText}`
            : `探测状态：${signal.hintText}`;
        const dPity = createLabel(
            'DetailPity',
            detail,
            pityText,
            15,
            signal.colorHex,
            true,
            464,
            42,
            true
        );
        dPity.horizontalAlign = Label.HorizontalAlign.LEFT;
        dPity.node.setPosition(-80, -82);

        createButton(
            'WhGoFarmBtn',
            detail,
            isEndlessMat ? '前往裂隙' : isCommonPool ? '前往闯关' : '前往刷关',
            156,
            68,
            Colors.primary,
            Colors.textMain,
            21,
            () => {
                if (isEndlessMat && this.callbacks.onGoEndless) {
                    this.callbacks.onGoEndless(mat.id);
                } else if (isCommonPool) {
                    const lv = Math.max(1, gs.save.currentLevel);
                    const scIdx = Math.min(9, Math.floor((lv - 1) / 20));
                    const sceneIds: SceneId[] = [
                        'star_mine', 'cyber_city', 'deep_lab', 'star_fortress', 'luminous_nebula',
                        'binary_corridor', 'pulsar_abyss', 'lost_ruins', 'event_horizon', 'genesis_singularity',
                    ];
                    this.callbacks.onJumpToScene(sceneIds[scIdx] || 'star_mine', lv);
                } else {
                    const unlockLv = todayLevels.find((lv) => gs.isLevelUnlocked(lv)) ?? firstLv;
                    const scIdx = Math.min(9, Math.floor((unlockLv - 1) / 20));
                    const sceneIds: SceneId[] = [
                        'star_mine', 'cyber_city', 'deep_lab', 'star_fortress', 'luminous_nebula',
                        'binary_corridor', 'pulsar_abyss', 'lost_ruins', 'event_horizon', 'genesis_singularity',
                    ];
                    this.callbacks.onJumpToScene(sceneIds[scIdx] || firstSceneId, unlockLv);
                }
            },
            '#FFD08A',
            'btn_primary'
        ).node.setPosition(234, -56);
    }

    private buildStaminaTab(viewTop: number, viewBottom: number): void {
        const gs = GameState.instance;
        const viewW = 684;
        const viewH = Math.max(380, Math.floor(viewTop - viewBottom));
        const viewCenterY = Math.round((viewTop + viewBottom) / 2);

        const scrollNode = createUINode('WhStamScroll', this.root, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = true;
        sv.elastic = true;
        sv.inertia = true;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const content = createUINode('Content', vp, viewW, viewH);
        content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
        content.setPosition(0, viewH / 2);
        sv.content = content;

        const cardW = 660;
        let yCursor = -12;

        // 1) 当前能量状态
        const live = gs.getLiveStamina();
        const max = gs.staminaMax;
        const sec = gs.getNextStaminaRegenSec();
        const statusCard = createUINode('WhStamStatus', content, cardW, 118);
        statusCard.setPosition(0, yCursor - 59);
        drawRoundRect(statusCard, cardW, 118, 18, '#12244CF5', '#FDE047', 2);
        createLabel('StamLive', statusCard, `⚡ 当前能量 ${live} / ${max}`, 28, '#FDE047', true, 560, 40).node.setPosition(0, 20);
        createLabel(
            'StamRegen',
            statusCard,
            sec > 0 ? `下次自然恢复 +1：${ServerClock.formatCountdown(sec)}` : '当前能量已充沛，可随时挑战星域关卡',
            18,
            '#BAE6FD',
            false,
            580,
            28
        ).node.setPosition(0, -24);
        yCursor -= 132;

        // 2) 能量包（统一卡片高度 132 + 间距 14，左像素图标 + 中文字 + 右按钮）
        const packIds: StaminaPackId[] = ['stamina_pack_small', 'stamina_pack_medium'];
        for (const pid of packIds) {
            const def = V2_STAMINA_PACKS[pid];
            const cnt = gs.getStaminaPackCount(pid);
            const cap = getItemInventoryCap('stamina_pack', pid);
            const capTxt = cap !== null ? `${cnt}/${cap}${cnt >= cap ? ' · 已满' : ''}` : `${cnt}`;
            const accentHex = pid === 'stamina_pack_medium' ? '#38BDF8' : '#34D399';
            const card = createUINode(`WhPack_${pid}`, content, cardW, 132);
            card.setPosition(0, yCursor - 66);
            drawRoundRect(card, cardW, 132, 16, '#101E42F0', cnt > 0 ? accentHex : Colors.cardBorder, 1.8);

            createMaterialIconNode(`PackIcon_${pid}`, card, pid, 80, {
                borderHex: cnt > 0 ? accentHex : '#475569',
                showGlow: cnt > 0,
                frameRadius: 14,
                dimmed: cnt <= 0,
            }).setPosition(-272, 0);

            const tLbl = createLabel(`PT_${pid}`, card, `${def.name}（持有 ${capTxt}）`, 21, Colors.textMain, true, 360, 30);
            tLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            tLbl.node.setPosition(-36, 24);
            const dLbl = createLabel(`PD_${pid}`, card, def.description, 17, Colors.textSub, false, 360, 46, true);
            dLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            dLbl.node.setPosition(-36, -20);

            createButton(
                `UsePack_${pid}`,
                card,
                cnt > 0 ? `使用 +${def.staminaAmount}` : '暂无库存',
                156,
                60,
                cnt > 0 ? Colors.success : Colors.slotEmpty,
                Colors.textMain,
                20,
                () => {
                    if (cnt <= 0 || this.busy) {
                        if (cnt <= 0) this.callbacks.onShowToast('可通过能源核心离线产出或任务获取');
                        return;
                    }
                    this.busy = true;
                    void ApiClient.useItem(pid, 1).then(async (res) => {
                        await gs.refreshFromServer();
                        this.callbacks.onStateChanged();
                        this.callbacks.onShowToast(`已恢复 +${res.staminaGained} 能量`);
                        this.rebuild();
                    }).catch((err: any) => {
                        this.callbacks.onShowToast(err instanceof ApiError ? err.message : '使用失败');
                    }).finally(() => {
                        this.busy = false;
                    });
                },
                cnt > 0 ? '#6EE7B7' : Colors.cardBorder
            ).node.setPosition(230, 0);
            yCursor -= 146;
        }

        // 3) 激励视频恢复能量（动态读取配置）
        const quota = gs.checkAdQuota('stamina_refill');
        const adStamAmt = getAdRule('stamina_refill')?.staminaAmount ?? 10;
        const adCard = createUINode('WhAdStamina', content, cardW, 132);
        adCard.setPosition(0, yCursor - 66);
        drawRoundRect(adCard, cardW, 132, 16, '#1B2550F2', '#F59E0B', 2);

        createMaterialIconNode('AdStamIcon', adCard, 'stamina_refill', 80, {
            borderHex: '#F59E0B',
            showGlow: true,
            frameRadius: 14,
        }).setPosition(-272, 0);

        const at = createLabel('AdStamT', adCard, `紧急能量补给（今日余 ${quota.remaining}/${quota.dailyLimit}）`, 21, '#FDE047', true, 360, 30);
        at.horizontalAlign = Label.HorizontalAlign.LEFT;
        at.node.setPosition(-36, 24);
        const ad = createLabel('AdStamD', adCard, `完整观看激励视频后立即恢复 ${adStamAmt} 点能量。`, 17, Colors.textSub, false, 360, 46, true);
        ad.horizontalAlign = Label.HorizontalAlign.LEFT;
        ad.node.setPosition(-36, -20);
        createButton(
            'WhAdStamBtn',
            adCard,
            `${AdService.getActionTag()} +${adStamAmt}`,
            156,
            60,
            Colors.primary,
            Colors.textMain,
            21,
            () => {
                const q = gs.checkAdQuota('stamina_refill');
                if (!q.ok) {
                    this.callbacks.onShowToast(q.message || '今日次数已达上限');
                    return;
                }
                AdService.showRewardedAd(
                    'stamina_refill',
                    () => {
                        void ApiClient.claimAdReward({
                            adScene: 'stamina_refill',
                            requestId: ApiClient.genRequestId('ad_stam'),
                        }).then(async (res) => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            this.callbacks.onShowToast(`能量已恢复 +${res.grant?.staminaGained ?? adStamAmt}`);
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                        });
                    },
                    (reason) => {
                        if (reason) this.callbacks.onShowToast(reason);
                    }
                );
            },
            '#FFD08A',
            'btn_primary'
        ).node.setPosition(230, 0);
        yCursor -= 146;

        // 4) 工坊加速卡展示（超频模块已统一移至「道具与图鉴」页支持看广告领取）
        const boosterIds = ['booster_build_speedup'] as const;
        for (const bid of boosterIds) {
            const def = V2_BOOSTERS[bid];
            const cnt = gs.getBoosterCount(bid);
            const cap = getItemInventoryCap('booster', bid);
            const capTxt = cap !== null ? `${cnt}/${cap}${cnt >= cap ? ' · 已满' : ''}` : `${cnt}`;
            const card = createUINode(`WhBooster_${bid}`, content, cardW, 126);
            card.setPosition(0, yCursor - 63);
            drawRoundRect(card, cardW, 126, 16, '#0E1C3DED', '#38BDF8', 1.6);

            createMaterialIconNode(`BoosterIcon_${bid}`, card, bid, 80, {
                borderHex: '#38BDF8',
                showGlow: cnt > 0,
                frameRadius: 14,
                dimmed: cnt <= 0,
            }).setPosition(-272, 0);

            const bt = createLabel(`BT_${bid}`, card, `${def.name}（持有 ${capTxt}）`, 21, '#7DD3FC', true, 520, 30);
            bt.horizontalAlign = Label.HorizontalAlign.LEFT;
            bt.node.setPosition(44, 24);
            const bd = createLabel(`BD_${bid}`, card, def.description, 17, Colors.textSub, false, 520, 50, true);
            bd.horizontalAlign = Label.HorizontalAlign.LEFT;
            bd.node.setPosition(44, -20);
            yCursor -= 140;
        }

        content.getComponent(UITransform)!.setContentSize(viewW, Math.max(viewH, Math.abs(yCursor) + 20));
    }

    private buildPropsTab(viewTop: number, viewBottom: number): void {
        const gs = GameState.instance;
        const viewW = 684;
        const viewH = Math.max(380, Math.floor(viewTop - viewBottom));
        const viewCenterY = Math.round((viewTop + viewBottom) / 2);

        const scrollNode = createUINode('WhPropScroll', this.root, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = true;
        sv.elastic = true;
        sv.inertia = true;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const content = createUINode('Content', vp, viewW, viewH);
        content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
        content.setPosition(0, viewH / 2);
        sv.content = content;

        const propDefs: Array<{
            key: InventoryPropKey;
            adScene: 'prop_undo' | 'prop_shuffle' | 'prop_extra_slot' | 'prop_magnet';
            spritePath: string;
            fallbackIcon: UIIconType;
            title: string;
            desc: string;
            color: string;
        }> = [
            { key: 'undo', adScene: 'prop_undo', spritePath: 'ui/icon_prop_undo', fallbackIcon: 'undo', title: '回溯单元', desc: '撤销上一步派出操作，将机器人退回队列。', color: '#34D399' },
            { key: 'shuffle', adScene: 'prop_shuffle', spritePath: 'ui/icon_prop_shuffle', fallbackIcon: 'shuffle', title: '重排信标', desc: '打乱当前队列，将急需颜色调整至前排。', color: '#38BDF8' },
            { key: 'extra_slot', adScene: 'prop_extra_slot', spritePath: 'ui/icon_prop_expand', fallbackIcon: 'plus_slot', title: '扩容坞位', desc: '本局额外增加 1 个调度槽位。', color: '#C084FC' },
            { key: 'magnet', adScene: 'prop_magnet', spritePath: 'ui/icon_prop_magnet', fallbackIcon: 'magnet', title: '磁吸核心', desc: '直接吸走指定槽位机器人需要的同色晶核。', color: '#F59E0B' },
        ];

        const cardW = 660;
        let yCursor = -12;
        for (const d of propDefs) {
            const cnt = gs.getPropCount(d.key);
            const cap = getItemInventoryCap('prop', d.key);
            const isFull = cap !== null && cnt >= cap;
            const capTxt = cap !== null ? `${cnt}/${cap}${isFull ? '已满' : ''}` : `${cnt}`;
            const quota = gs.checkAdQuota(d.adScene);
            const card = createUINode(`WhProp_${d.key}`, content, cardW, 134);
            card.setPosition(0, yCursor - 67);
            drawRoundRect(card, cardW, 134, 16, '#101E42F0', d.color, 1.8);

            this.createFramedBundleIcon(`PropIcon_${d.key}`, card, 'gameplay', d.spritePath, d.fallbackIcon, d.color, 80, cnt > 0).setPosition(-272, 0);

            const pt = createLabel(`PTitle_${d.key}`, card, `${d.title}（${capTxt} · 余 ${quota.remaining}/${quota.dailyLimit}）`, 20, d.color, true, 360, 30);
            pt.horizontalAlign = Label.HorizontalAlign.LEFT;
            pt.node.setPosition(-36, 24);

            const pd = createLabel(`PDesc_${d.key}`, card, d.desc, 17, Colors.textSub, false, 360, 48, true);
            pd.horizontalAlign = Label.HorizontalAlign.LEFT;
            pd.node.setPosition(-36, -20);

            createButton(
                `WhClaim_${d.key}`,
                card,
                isFull ? '库存已满' : `${AdService.getActionTag()} +1`,
                152,
                60,
                isFull ? Colors.slotEmpty : Colors.primary,
                isFull ? Colors.textSub : Colors.textMain,
                20,
                () => {
                    if (isFull) {
                        this.callbacks.onShowToast(`【${d.title}】已达持有上限（${cap}），请先使用`);
                        return;
                    }
                    const q = gs.checkAdQuota(d.adScene);
                    if (!q.ok) {
                        this.callbacks.onShowToast(q.message || '今日领取次数已用完');
                        return;
                    }
                    AdService.showRewardedAd(
                        d.adScene,
                        () => {
                            void ApiClient.claimAdReward({
                                adScene: d.adScene,
                                requestId: ApiClient.genRequestId('ad_prop'),
                            }).then(async () => {
                                await gs.refreshFromServer();
                                this.callbacks.onStateChanged();
                                AudioManager.playProp();
                                Platform.feedback.vibrate('light');
                                this.callbacks.onShowToast(`已获得【${d.title}】×1`);
                                this.rebuild();
                            }).catch((err: any) => {
                                this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                            });
                        },
                        (reason) => {
                            if (reason) this.callbacks.onShowToast(reason);
                        }
                    );
                },
                isFull ? Colors.cardBorder : '#FFD08A',
                isFull ? 'btn_disabled' : 'btn_primary'
            ).node.setPosition(232, 0);

            yCursor -= 146;
        }

        // 超频模块广告领取卡（与局内第 5 格「超频」按钮联动）
        {
            const ocDef = V2_BOOSTERS.booster_overclock;
            const ocCnt = gs.getBoosterCount('booster_overclock');
            const ocCap = getItemInventoryCap('booster', 'booster_overclock');
            const ocFull = ocCap !== null && ocCnt >= ocCap;
            const ocCapTxt = ocCap !== null ? `${ocCnt}/${ocCap}${ocFull ? '已满' : ''}` : `${ocCnt}`;
            const ocQuota = gs.checkAdQuota('booster_overclock');
            const ocCard = createUINode('WhProp_booster_overclock', content, cardW, 134);
            ocCard.setPosition(0, yCursor - 67);
            drawRoundRect(ocCard, cardW, 134, 16, '#101E42F0', '#FDE047', 1.8);

            this.createFramedBundleIcon('PropIcon_booster_overclock', ocCard, 'gameplay', 'ui/icon_prop_speed_2x', 'speed_2', '#FDE047', 80, ocCnt > 0).setPosition(-272, 0);

            const ot = createLabel(
                'PTitle_booster_overclock',
                ocCard,
                `${ocDef.name}（${ocCapTxt} · 余 ${ocQuota.remaining}/${ocQuota.dailyLimit}）`,
                20,
                '#FDE047',
                true,
                360,
                30
            );
            ot.horizontalAlign = Label.HorizontalAlign.LEFT;
            ot.node.setPosition(-36, 24);

            const od = createLabel(
                'PDesc_booster_overclock',
                ocCard,
                ocDef.description,
                17,
                Colors.textSub,
                false,
                360,
                48,
                true
            );
            od.horizontalAlign = Label.HorizontalAlign.LEFT;
            od.node.setPosition(-36, -20);

            createButton(
                'WhClaim_booster_overclock',
                ocCard,
                ocFull ? '库存已满' : `${AdService.getActionTag()} +1`,
                152,
                60,
                ocFull ? Colors.slotEmpty : Colors.primary,
                ocFull ? Colors.textSub : Colors.textMain,
                20,
                () => {
                    if (ocFull) {
                        this.callbacks.onShowToast(`【${ocDef.name}】已达持有上限（${ocCap}），请先使用`);
                        return;
                    }
                    const q = gs.checkAdQuota('booster_overclock');
                    if (!q.ok) {
                        this.callbacks.onShowToast(q.message || '今日领取次数已用完');
                        return;
                    }
                    AdService.showRewardedAd(
                        'booster_overclock',
                        () => {
                            void ApiClient.claimAdReward({
                                adScene: 'booster_overclock',
                                requestId: ApiClient.genRequestId('ad_oc_wh'),
                            }).then(async () => {
                                await gs.refreshFromServer();
                                this.callbacks.onStateChanged();
                                AudioManager.playProp();
                                Platform.feedback.vibrate('light');
                                this.callbacks.onShowToast(`已获得【${ocDef.name}】×1`);
                                this.rebuild();
                            }).catch((err: any) => {
                                this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                            });
                        },
                        (reason) => {
                            if (reason) this.callbacks.onShowToast(reason);
                        }
                    );
                },
                ocFull ? Colors.cardBorder : '#FFD08A',
                ocFull ? 'btn_disabled' : 'btn_primary'
            ).node.setPosition(232, 0);

            yCursor -= 146;
        }

        // 探险图鉴入口卡
        const codexCard = createUINode('WhCodexEntry', content, cardW, 132);
        codexCard.setPosition(0, yCursor - 66);
        drawRoundRect(codexCard, cardW, 132, 18, '#0D2736F4', '#6EE7B7', 2.2);
        this.createFramedBundleIcon('CodexEntryIcon', codexCard, 'lobby', 'ui/icons/icon_codex', 'book', '#6EE7B7', 80, true).setPosition(-272, 0);
        const ct = createLabel('CodexT', codexCard, '探险图鉴与玩法百科', 22, '#6EE7B7', true, 360, 32);
        ct.horizontalAlign = Label.HorizontalAlign.LEFT;
        ct.node.setPosition(-36, 22);
        const cd = createLabel('CodexD', codexCard, '查看晶核、机器人机制、关卡规则与已探索档案。', 17, Colors.textSub, false, 360, 48, true);
        cd.horizontalAlign = Label.HorizontalAlign.LEFT;
        cd.node.setPosition(-36, -20);
        createButton(
            'OpenCodexFromWhBtn',
            codexCard,
            '打开图鉴',
            152,
            60,
            Colors.success,
            Colors.textMain,
            21,
            () => this.callbacks.onOpenCodex(),
            '#6EE7B7',
            'btn_success'
        ).node.setPosition(232, 0);
        yCursor -= 128;

        content.getComponent(UITransform)!.setContentSize(viewW, Math.max(viewH, Math.abs(yCursor) + 20));
    }

    /**
     * 复用项目中已设计的 SpriteFrame 图标（严格隔离 Frame/Fallback Graphics 与 Sprite 于独立子节点）
     */
    private createFramedBundleIcon(
        name: string,
        parent: Node,
        bundleName: 'gameplay' | 'lobby',
        assetPath: string,
        fallbackIcon: UIIconType,
        borderHex: string,
        size: number,
        showGlow: boolean
    ): Node {
        const root = createUINode(name, parent, size, size);
        const borderCol = new Color().fromHEX(borderHex);
        const radius = Math.max(6, Math.round(size * 0.18));

        const frameNode = createUINode(`${name}_Frame`, root, size + 16, size + 16);
        const fg = frameNode.addComponent(Graphics);
        const half = size / 2;
        if (showGlow) {
            fg.fillColor = new Color(borderCol.r, borderCol.g, borderCol.b, 48);
            fg.roundRect(-half - 5, -half - 5, size + 10, size + 10, radius + 4);
            fg.fill();
        }
        fg.fillColor = new Color().fromHEX('#0C1836EE');
        fg.roundRect(-half, -half, size, size, radius);
        fg.fill();
        fg.strokeColor = borderCol;
        fg.lineWidth = 2.4;
        fg.roundRect(-half, -half, size, size, radius);
        fg.stroke();

        const fallbackNode = createUINode(`${name}_Fallback`, root, size, size);
        drawUIIcon(fallbackNode.addComponent(Graphics), fallbackIcon, Math.round(size * 0.56), borderHex);

        const imgSize = Math.round(size * 0.74);
        const imgNode = createUINode(`${name}_Img`, root, imgSize, imgSize);
        const sp = imgNode.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.trim = false;
        imgNode.active = false;

        const cacheKey = `${bundleName}:${assetPath}`;
        const cached = this.propIconCache.get(cacheKey);
        if (cached) {
            sp.spriteFrame = cached;
            imgNode.active = true;
            fallbackNode.active = false;
        } else {
            void BundleLoader.loadSpriteFrame(bundleName, assetPath).then((sf) => {
                if (!sf) return;
                this.propIconCache.set(cacheKey, sf);
                if (sp.isValid && imgNode.isValid) {
                    sp.spriteFrame = sf;
                    imgNode.active = true;
                }
                if (fallbackNode.isValid) {
                    fallbackNode.active = false;
                }
            });
        }
        return root;
    }
}
