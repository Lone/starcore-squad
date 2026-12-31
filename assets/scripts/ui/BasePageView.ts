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
import { AudioManager } from '../core/AudioManager';
import {
    evaluateBuildingUpgrade,
    evaluateCraftStart,
    resolveMaterialGuide,
    type BaseGuideAction,
    type BaseRequirementEvaluation,
    type BaseRequirementSnapshot,
} from '../core/BaseRequirementHelper';
import { GameState } from '../core/GameState';
import { SceneId } from '../data/GameTypes';
import {
    BUILDING_SPEEDUP_CORES_PER_MINUTE,
    getBuildingDef,
    getItemDisplayName,
    getItemInventoryCap,
    getMaterialDef,
    getQualityColor,
    getRecipesByBuilding,
    V2_BUILDINGS,
} from '../data/V2Config';
import { ApiClient, ApiError } from '../net/ApiClient';
import { ServerClock } from '../net/ServerClock';
import { createMaterialIconNode } from './MaterialIconView';
import { Colors, DESIGN_HEIGHT, DESIGN_WIDTH } from './Theme';
import { drawUIIcon } from './UIIcons';
import {
    createBookmarkTabPanel,
    createButton,
    createGlobalPageHeader,
    createLabel,
    createUINode,
    drawGlowProgressBar,
    drawRoundRect,
    drawSoftGlassCard,
} from './UIHelper';
import { UIKit, type UISkinKey } from './UIKit';

export type BaseSubTab = 'buildings' | 'craft';

export interface BasePageCallbacks {
    onBack: () => void;
    onHome?: () => void;
    onTabChange?: (tab: BaseSubTab) => void;
    onShowToast: (msg: string, duration?: number) => void;
    onJumpToLevel: (sceneId: SceneId, level: number) => void;
    onShowRequirementModal: (evaluation: BaseRequirementEvaluation) => void;
    onExecuteGuideAction?: (action: BaseGuideAction) => void;
    onOpenSpaceEvent?: () => void;
    onOpenShieldCharge?: () => void;
    onStateChanged: () => void;
}

const RESERVED_BUILDINGS: Array<{ name: string; desc: string }> = [
    { name: '星际交易站', desc: '材料兑换与星际补给市场（后续版本开放）' },
    { name: '星际遗迹研究所', desc: '高级遗迹研究与图鉴收藏（后续版本开放）' },
    { name: '星际探索中心', desc: '无尽远征情报与高难挑战管理（后续版本开放）' },
    { name: '机甲整备库', desc: '机甲档案与涂装展示（后续版本开放）' },
];

/**
 * 星际基地独立全屏页（BaseLayer）
 * - 顶部：返回 + 标题 + 体力/晶核速览
 * - 页内子标签：「建筑建设」 / 「研究与工坊」
 */
export class BasePageView {
    private root: Node;
    private fullWidth: number;
    private fullHeight: number;
    private capsuleBarY: number;
    private safeBottom: number;
    private bgSf: SpriteFrame | null;
    private callbacks: BasePageCallbacks;

    private activeTab: BaseSubTab = 'buildings';
    private highlightBuildingId?: string;
    private tickTimer = 0;
    private busy = false;
    private queueCountdownRefs: Array<{
        finishMs: number;
        label: Label;
        claimBtnLabel: Label;
        claimBtnGfx?: Graphics;
        ready: boolean;
        onReadyStateChange?: () => void;
    }> = [];
    private buildingCountdownRefs: Array<{
        buildingId: string;
        buildingName: string;
        startedMs: number;
        finishMs: number;
        label: Label;
        progressFill?: Node;
        progressWidth: number;
        speedupBtnLabel?: Label;
        useCardMode: boolean;
        done: boolean;
    }> = [];
    private finishingBuilding = false;

    constructor(
        root: Node,
        fullWidth: number,
        fullHeight: number,
        capsuleBarY: number,
        safeBottom: number,
        bgSf: SpriteFrame | null,
        callbacks: BasePageCallbacks,
        initialTab: BaseSubTab = 'buildings',
        highlightBuildingId?: string
    ) {
        this.root = root;
        this.fullWidth = fullWidth;
        this.fullHeight = fullHeight;
        this.capsuleBarY = capsuleBarY;
        this.safeBottom = safeBottom;
        this.bgSf = bgSf;
        this.callbacks = callbacks;
        this.activeTab = initialTab;
        this.highlightBuildingId = highlightBuildingId;
        this.rebuild();
    }

    public setBackgroundSpriteFrame(sf: SpriteFrame | null): void {
        if (!sf) return;
        this.bgSf = sf;
        if (this.root.isValid && this.root.active) {
            this.rebuild();
        }
    }

    public setActiveTab(tab: BaseSubTab): void {
        if (this.activeTab === tab) return;
        this.activeTab = tab;
        this.rebuild();
    }

    public focusBuilding(buildingId: string): void {
        this.activeTab = 'buildings';
        this.highlightBuildingId = buildingId;
        this.callbacks.onTabChange?.('buildings');
        this.rebuild();
    }

    public triggerEnergyCoreClaim(): void {
        const gs = GameState.instance;
        const coreState = gs.getBuildingState('energy_core');
        const pendingCores = coreState?.pendingYield?.pendingCores || 0;
        const pendingPacks = coreState?.pendingYield?.pendingStaminaPacks || 0;
        const canClaim = pendingCores > 0 || pendingPacks > 0;
        if (!canClaim || this.busy) {
            if (!canClaim) this.callbacks.onShowToast('能源核心正在积蓄中，稍后再来领取');
            return;
        }
        this.busy = true;
        void ApiClient.claimBuilding('energy_core').then(async (res: any) => {
            await gs.refreshFromServer();
            this.callbacks.onStateChanged();
            const overflowCores = Number(res?.overflowConvertedCores) || 0;
            const packTxt = res.claimedStaminaPacks > 0 ? `、${res.claimedStaminaPacks} 小能量包` : '';
            const ovTxt = overflowCores > 0 ? `（满仓能量包折算 +${overflowCores} 晶核）` : '';
            this.callbacks.onShowToast(`已领取 ${res.claimedCores} 晶核${packTxt}${ovTxt}`, overflowCores > 0 ? 2.6 : 1.8);
            this.rebuild();
        }).catch((err: any) => {
            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
        }).finally(() => {
            this.busy = false;
        });
    }

    private buildRequirementSnapshot(): BaseRequirementSnapshot {
        const gs = GameState.instance;
        const coreState = gs.getBuildingState('energy_core');
        return {
            dayKey: ServerClock.getDayKey(),
            // 与服务端 getTotalClearedLevels 口径一致：按实际通关不同关卡数计数
            clearedLevels: Object.keys(gs.save.levelStars).length,
            currentLevel: gs.save.currentLevel,
            cores: gs.cores,
            pendingEnergyCores: coreState?.pendingYield?.pendingCores || 0,
            claimableMissionCount: gs.redDots.claimableMissionCount || 0,
            getMaterialCount: (materialId) => gs.getMaterialCount(materialId),
            getItemCount: (itemType, itemId) => gs.getItemQuantity(itemType, itemId),
            getQueuedItemCount: (itemType, itemId) => {
                let total = 0;
                for (const bid of ['research_lab', 'supply_workshop']) {
                    const q = gs.getBuildingState(bid)?.craftQueue || [];
                    for (const entry of q) {
                        if (entry?.output?.itemType === itemType && entry?.output?.itemId === itemId) {
                            total += Number(entry.output.quantity) || 0;
                        }
                    }
                }
                return total;
            },
            isSceneUnlocked: (sceneId) => gs.isSceneUnlocked(sceneId),
            isLevelUnlocked: (level) => gs.isLevelUnlocked(level),
            getBuildingLevel: (buildingId) => gs.getBuildingState(buildingId)?.level ?? 0,
            isBuildingUpgrading: (buildingId) => gs.getBuildingState(buildingId)?.status === 'upgrading',
            getBuildingQueueInfo: (buildingId) => {
                const st = gs.getBuildingState(buildingId);
                const lv = st?.level ?? 0;
                const bDef = getBuildingDef(buildingId);
                const maxSlots = bDef?.levels.find((l) => l.level === lv)?.queueSlots ?? 1;
                return {
                    usedSlots: st?.craftQueue?.length ?? 0,
                    maxSlots,
                    readyCount: st?.readyCraftCount ?? 0,
                };
            },
            getDailyCraftUsed: (buildingId, recipeId) =>
                gs.getBuildingState(buildingId)?.dailyCraftCounts?.[recipeId] ?? 0,
        };
    }

    public dispose(): void {
        this.queueCountdownRefs = [];
        this.buildingCountdownRefs = [];
        this.busy = false;
        this.finishingBuilding = false;
    }

    private formatBuildDuration(seconds: number): string {
        const s = Math.max(0, Math.round(seconds));
        if (s < 60) return `${s}秒`;
        if (s % 3600 === 0) return `${s / 3600}小时`;
        if (s % 60 === 0) return `${s / 60}分钟`;
        const m = Math.floor(s / 60);
        const rem = s % 60;
        return `${m}分${rem}秒`;
    }

    public tick(dt: number): void {
        if (!this.root.isValid || !this.root.active) return;
        const hasRefs =
            (this.activeTab === 'craft' && this.queueCountdownRefs.length > 0)
            || (this.activeTab === 'buildings' && this.buildingCountdownRefs.length > 0);
        if (!hasRefs) return;
        this.tickTimer += dt;
        if (this.tickTimer < 1) return;
        this.tickTimer = 0;

        const nowMs = ServerClock.nowMs();
        if (this.activeTab === 'buildings') {
            let anyFinished = false;
            let finishedName = '';
            for (const ref of this.buildingCountdownRefs) {
                if (!ref.label.isValid) continue;
                const remSec = Math.max(0, Math.ceil((ref.finishMs - nowMs) / 1000));
                if (ref.progressFill && ref.progressFill.isValid) {
                    const totalMs = Math.max(1000, ref.finishMs - ref.startedMs);
                    const ratio = Math.max(0.02, Math.min(1, 1 - (ref.finishMs - nowMs) / totalMs));
                    const tf = ref.progressFill.getComponent(UITransform);
                    if (tf) {
                        const w = Math.max(8, Math.round(ref.progressWidth * ratio));
                        tf.setContentSize(w, tf.height);
                        ref.progressFill.setPosition(-ref.progressWidth / 2 + w / 2, 0);
                    }
                }
                if (remSec <= 0) {
                    ref.label.string = '施工已完成，正在同步…';
                    ref.label.color = new Color().fromHEX('#6EE7B7');
                    if (!ref.done) {
                        ref.done = true;
                        anyFinished = true;
                        finishedName = ref.buildingName;
                    }
                } else {
                    ref.label.string = `剩余 ${ServerClock.formatCountdown(remSec)}`;
                    if (!ref.useCardMode && ref.speedupBtnLabel && ref.speedupBtnLabel.isValid) {
                        const cost = Math.max(1, Math.ceil(remSec / 60)) * BUILDING_SPEEDUP_CORES_PER_MINUTE;
                        ref.speedupBtnLabel.string = `晶核加速\n${cost} 晶核`;
                    }
                }
            }
            if (anyFinished && !this.finishingBuilding) {
                this.finishingBuilding = true;
                void GameState.instance.refreshFromServer().then(() => {
                    this.callbacks.onStateChanged();
                    this.callbacks.onShowToast(finishedName ? `【${finishedName}】施工已完成！` : '建筑施工已完成！');
                    this.rebuild();
                }).finally(() => {
                    this.finishingBuilding = false;
                });
            }
            return;
        }

        let needsRebuild = false;
        for (const ref of this.queueCountdownRefs) {
            if (!ref.label.isValid) continue;
            const remSec = Math.max(0, Math.ceil((ref.finishMs - nowMs) / 1000));
            if (remSec <= 0) {
                ref.label.string = '已完成，可免费领取';
                ref.label.color = new Color().fromHEX('#6EE7B7');
                if (!ref.ready) {
                    ref.ready = true;
                    needsRebuild = true;
                }
            } else {
                ref.label.string = `剩余 ${ServerClock.formatCountdown(remSec)}`;
            }
        }
        if (needsRebuild) {
            this.rebuild();
        }
    }

    public rebuild(): void {
        if (!this.root.isValid) return;
        this.queueCountdownRefs = [];
        this.buildingCountdownRefs = [];
        this.root.removeAllChildren();
        const gs = GameState.instance;

        // 全屏基地底图 + 深色对比遮罩
        const bgScale = Math.max(this.fullWidth / DESIGN_WIDTH, this.fullHeight / DESIGN_HEIGHT);
        const bgNode = createUINode('BaseBg', this.root, Math.ceil(DESIGN_WIDTH * bgScale), Math.ceil(DESIGN_HEIGHT * bgScale));
        if (this.bgSf) {
            const sp = bgNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.spriteFrame = this.bgSf;
        } else {
            drawRoundRect(bgNode, this.fullWidth, this.fullHeight, 0, '#0B1530');
        }
        const ovNode = createUINode('BaseBgOverlay', this.root, this.fullWidth, this.fullHeight);
        const ovG = ovNode.addComponent(Graphics);
        ovG.fillColor = new Color(8, 15, 36, 178);
        ovG.rect(-this.fullWidth / 2, -this.fullHeight / 2, this.fullWidth, this.fullHeight);
        ovG.fill();

        // 统一顶部返回头
        createGlobalPageHeader('BasePageHeader', this.root, '星际基地', () => this.callbacks.onBack(), {
            onHome: this.callbacks.onHome,
        }).node.setPosition(-this.fullWidth / 2 + 56, this.capsuleBarY);

        // 顶部柔和磨砂胶囊资源条（统一正式 3D 图标 icon_energy + icon_core）
        const resBarY = this.capsuleBarY - 68;
        const resBar = createUINode('BaseResBar', this.root, 672, 52);
        resBar.setPosition(0, resBarY);
        drawSoftGlassCard(resBar, 672, 52, {
            radius: 26,
            fillHex: '#091533DC',
            strokeHex: '#38BDF866',
            lineWidth: 1.5,
            highlightAlpha: 32,
        });
        UIKit.bindIcon(resBar, 'BaseResStamIcon', 'icon_energy', 30, (fb) => {
            drawUIIcon(fb.addComponent(Graphics), 'revive', 22, '#FDE047');
        }).setPosition(-228, 0);
        const sLbl = createLabel('BaseResStam', resBar, `${gs.getLiveStamina()} / ${gs.staminaMax}`, 22, '#FEF08A', true, 160, 34);
        sLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        sLbl.node.setPosition(-122, 0);
        UIKit.bindFont(sLbl, 'oxanium_semibold');

        UIKit.bindIcon(resBar, 'BaseResCoreIcon', 'icon_core', 30, (fb) => {
            drawUIIcon(fb.addComponent(Graphics), 'planet', 22, '#38BDF8');
        }).setPosition(88, 0);
        const cLbl = createLabel('BaseResCore', resBar, `${gs.cores}`, 22, '#E0F2FE', true, 160, 34);
        cLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        cLbl.node.setPosition(194, 0);
        UIKit.bindFont(cLbl, 'oxanium_semibold');

        // 统一书签卡 + 无缝玻璃内容承接框
        const readyCraftCount = (gs.getBuildingState('research_lab')?.readyCraftCount || 0)
            + (gs.getBuildingState('supply_workshop')?.readyCraftCount || 0);
        const tabPanel = createBookmarkTabPanel<BaseSubTab>('BaseBookmarkTabs', this.root, {
            tabs: [
                { key: 'buildings', label: '建筑建设' },
                { key: 'craft', label: '研究与工坊', badgeCount: readyCraftCount },
            ],
            activeKey: this.activeTab,
            width: 684,
            panelTopY: resBarY - 38,
            panelBottomY: -this.fullHeight / 2 + Math.max(20, this.safeBottom) + 10,
            onSelect: (key) => {
                if (this.activeTab !== key) {
                    this.activeTab = key;
                    this.callbacks.onTabChange?.(key);
                    this.rebuild();
                }
            },
        });

        // 滚动内容区（内嵌于书签内容承接框内）
        const viewW = tabPanel.innerWidth;
        const viewTop = tabPanel.contentTopY - 8;
        const viewBottom = tabPanel.contentBottomY + 12;
        const viewH = Math.max(360, Math.floor(viewTop - viewBottom));
        const viewCenterY = Math.round((viewTop + viewBottom) / 2);

        const scrollNode = createUINode('BaseScrollView', this.root, viewW, viewH);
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

        if (this.activeTab === 'buildings') {
            this.buildBuildingsContent(content, viewW, viewH, sv);
        } else {
            this.buildCraftContent(content, viewW, viewH);
        }
    }

    private buildBuildingsContent(content: Node, viewW: number, viewH: number, sv?: ScrollView): void {
        const gs = GameState.instance;
        const snapshot = this.buildRequirementSnapshot();
        const cardW = 648;
        let yCursor = -12;
        let highlightOffsetY: number | null = null;

        // 1) 中央能源核心离线产出横幅
        const coreState = gs.getBuildingState('energy_core');
        const pendingCores = coreState?.pendingYield?.pendingCores || 0;
        const pendingPacks = coreState?.pendingYield?.pendingStaminaPacks || 0;
        const capped = Boolean(coreState?.pendingYield?.capped);
        const canClaim = pendingCores > 0 || pendingPacks > 0;

        const yieldH = 124;
        const yieldCard = createUINode('EnergyYieldCard', content, cardW, yieldH);
        yieldCard.setPosition(0, yCursor - yieldH / 2);
        drawSoftGlassCard(yieldCard, cardW, yieldH, {
            radius: 20,
            fillHex: canClaim ? '#152958F2' : '#0E1D42E6',
            strokeHex: canClaim ? '#FDE047AA' : '#5898E866',
            lineWidth: canClaim ? 2.2 : 1.6,
        });

        const yTitle = createLabel(
            'YieldTitle',
            yieldCard,
            `中央能源核心 · 离线产出${capped ? '（已达 12h 上限）' : ''}`,
            21,
            '#FDE047',
            true,
            436,
            30
        );
        yTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
        yTitle.node.setPosition(-90, 26);

        const ySub = createLabel(
            'YieldSub',
            yieldCard,
            (coreState?.level ?? 1) < 3
                ? `待领取：${pendingCores} 晶核（Lv.3 解锁离线能量包）`
                : `待领取：${pendingCores} 晶核  ·  ${pendingPacks} 小型能量包`,
            21,
            Colors.textMain,
            true,
            436,
            34
        );
        ySub.horizontalAlign = Label.HorizontalAlign.LEFT;
        ySub.node.setPosition(-90, -18);

        createButton(
            'ClaimEnergyYieldBtn',
            yieldCard,
            canClaim ? '领取产出' : '暂未积累',
            160,
            62,
            canClaim ? Colors.primary : Colors.slotEmpty,
            canClaim ? Colors.textMain : Colors.textSub,
            21,
            () => this.triggerEnergyCoreClaim(),
            canClaim ? '#FFD08A' : Colors.cardBorder,
            canClaim ? 'btn_primary' : 'btn_disabled'
        ).node.setPosition(224, 0);

        yCursor -= yieldH + 14;

        // 1.5) 基地防御护盾充能条（投入任意普通材料，每 1 个 +25%，满 100% 自动拦截危机转捷报）
        const shield = gs.getBaseShield();
        const shieldPct = Math.max(0, Math.min(100, Math.round((shield.charge / Math.max(1, shield.maxCharge)) * 100)));
        const shieldFull = shield.charge >= shield.maxCharge;
        const shieldH = 88;
        const shieldCard = createUINode('BaseShieldCard', content, cardW, shieldH);
        shieldCard.setPosition(0, yCursor - shieldH / 2);
        drawSoftGlassCard(shieldCard, cardW, shieldH, {
            radius: 18,
            fillHex: '#0E1D42E6',
            strokeHex: shieldFull ? '#FDE047AA' : '#38BDF877',
            lineWidth: shieldFull ? 2.0 : 1.5,
        });

        const sTitle = createLabel(
            'ShieldTitle',
            shieldCard,
            shieldFull ? '基地防御护盾 · 已就绪（自动拦截下次危机）' : `基地防御护盾 · ${shieldPct}%`,
            19,
            shieldFull ? '#FDE047' : '#7DD3FC',
            true,
            424,
            26
        );
        sTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
        sTitle.node.setPosition(-92, 18);

        drawGlowProgressBar(shieldCard, 'ShieldTrack', 412, 18, shieldPct / 100, {
            fillHex: shieldFull ? '#FACC15' : '#38BDF8',
        }).setPosition(-98, -16);

        createButton(
            'ShieldChargeBtn',
            shieldCard,
            shieldFull ? '已满 100%' : '护盾充能',
            156,
            56,
            shieldFull ? Colors.slotEmpty : Colors.secondary,
            Colors.textMain,
            19,
            () => {
                if (shieldFull) {
                    this.callbacks.onShowToast('基地护盾已充能至 100%，将自动拦截下次危机');
                } else {
                    this.callbacks.onOpenShieldCharge?.();
                }
            },
            shieldFull ? Colors.cardBorder : '#7DD3FC',
            shieldFull ? 'btn_disabled' : 'btn_secondary'
        ).node.setPosition(224, 0);

        yCursor -= shieldH + 14;

        // 2) 4 栋启用建筑完整卡片
        for (const def of V2_BUILDINGS) {
            const st = gs.getBuildingState(def.id);
            const lv = st?.level ?? 0;
            const locked = lv === 0 && st?.status === 'locked';
            const isMax = lv >= def.maxLevel;
            const nextCfg = def.levels.find((l) => l.level === lv + 1);
            const matCosts = nextCfg?.upgradeMaterials || [];

            const isHighlighted = Boolean(this.highlightBuildingId && this.highlightBuildingId === def.id);
            const isDamaged = gs.isBuildingDamaged(def.id);
            const finishIso = st?.upgradeFinishAt || st?.upgradeEndAt || null;
            const isUpgrading = Boolean(st?.status === 'upgrading' && finishIso);
            const targetLv = Number(st?.upgradeTargetLevel) || (lv + 1);
            const nowMs = ServerClock.nowMs();
            const finishMs = finishIso ? Date.parse(finishIso) : 0;
            const startedMs = st?.upgradeStartedAt ? Date.parse(st.upgradeStartedAt) : (finishMs - Math.max(60, Number(nextCfg?.buildDurationSeconds) || 60) * 1000);
            const remSec = isUpgrading ? Math.max(0, Math.ceil((finishMs - nowMs) / 1000)) : 0;
            const extraUpgradingH = isUpgrading ? 46 : 0;
            const baseCardH = matCosts.length > 0 && !isMax ? 228 + (Math.ceil(matCosts.length / 2) - 1) * 54 : 180;
            const cardH = isUpgrading ? 196 + extraUpgradingH : baseCardH;
            if (isHighlighted) {
                highlightOffsetY = Math.max(0, Math.abs(yCursor) - 20);
            }
            const card = createUINode(`BaseBld_${def.id}`, content, cardW, cardH);
            card.setPosition(0, yCursor - cardH / 2);
            drawSoftGlassCard(card, cardW, cardH, {
                radius: 20,
                fillHex: isDamaged ? '#2A1224F0' : isUpgrading ? '#102A4AF2' : isHighlighted ? '#152958F2' : locked ? '#0B152ECC' : '#0E1D42E6',
                strokeHex: isDamaged ? '#FB7185CC' : isUpgrading ? '#38BDF8CC' : isHighlighted ? '#FDE047CC' : locked ? '#47556966' : def.id === 'mother_matrix' ? '#D8B4FE88' : '#38BDF86E',
                lineWidth: isDamaged || isUpgrading || isHighlighted ? 2.6 : locked ? 1.3 : 1.7,
            });
            if (isDamaged) {
                const dmgTag = createUINode(`BldDmg_${def.id}`, card, 132, 28);
                dmgTag.setPosition(cardW / 2 - 80, cardH / 2 - 22);
                drawRoundRect(dmgTag, 132, 28, 10, '#881337', '#FB7185', 1.4);
                createLabel(`BldDmgTxt_${def.id}`, dmgTag, '⚠ 受损·抢修', 14, '#FFE4E6', true, 122, 22);
                const db = dmgTag.addComponent(Button);
                db.transition = Button.Transition.SCALE;
                db.zoomScale = 0.92;
                dmgTag.on(Button.EventType.CLICK, () => {
                    AudioManager.playClick();
                    this.callbacks.onOpenSpaceEvent?.();
                });
            } else if (isUpgrading) {
                const upgTag = createUINode(`BldUpgTag_${def.id}`, card, 144, 28);
                upgTag.setPosition(cardW / 2 - 86, cardH / 2 - 22);
                drawRoundRect(upgTag, 144, 28, 10, '#0C4A6E', '#38BDF8', 1.4);
                createLabel(`BldUpgTagTxt_${def.id}`, upgTag, `施工中 → Lv.${targetLv}`, 14, '#E0F2FE', true, 132, 22);
            } else if (isHighlighted) {
                const tag = createUINode(`BldTarget_${def.id}`, card, 68, 26);
                tag.setPosition(cardW / 2 - 48, cardH / 2 - 22);
                drawRoundRect(tag, 68, 26, 8, '#FACC15', '#FEF08A', 1.2);
                createLabel(`BldTargetTxt_${def.id}`, tag, '目标', 15, '#1E1B18', true, 60, 22);
            }

            const title = createLabel(
                `BldTitle_${def.id}`,
                card,
                `${def.name}  Lv.${lv}/${def.maxLevel}`,
                24,
                locked ? Colors.textSub : Colors.textMain,
                true,
                436,
                34
            );
            title.horizontalAlign = Label.HorizontalAlign.LEFT;
            title.node.setPosition(-96, cardH / 2 - 30);

            const desc = createLabel(
                `BldDesc_${def.id}`,
                card,
                locked ? def.unlockDescription : def.description,
                18,
                '#BAE6FD',
                false,
                444,
                50,
                true
            );
            desc.horizontalAlign = Label.HorizontalAlign.LEFT;
            desc.node.setPosition(-92, cardH / 2 - 78);

            // 下一级属性预告
            const curCfg = def.levels.find((l) => l.level === lv);
            const bonusText = this.formatBuildingEffect(def.id, curCfg, nextCfg);
            if (bonusText) {
                const effLbl = createLabel(`BldEff_${def.id}`, card, bonusText, 17, '#6EE7B7', true, 444, 28);
                effLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                effLbl.node.setPosition(-92, cardH / 2 - 122);
            }

            if (isUpgrading) {
                const barW = 416;
                const totalMs = Math.max(1000, finishMs - startedMs);
                const ratio = Math.max(0.02, Math.min(1, 1 - (finishMs - nowMs) / totalMs));
                const cdLbl = createLabel(
                    `BldCd_${def.id}`,
                    card,
                    remSec > 0 ? `剩余 ${ServerClock.formatCountdown(remSec)}` : '施工已完成，正在同步…',
                    18,
                    remSec > 0 ? '#7DD3FC' : '#6EE7B7',
                    true,
                    416,
                    26
                );
                cdLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                cdLbl.node.setPosition(-96, -cardH / 2 + 66);
                const track = drawGlowProgressBar(card, `BldProg_${def.id}`, barW, 18, ratio, {
                    fillHex: '#38BDF8',
                });
                track.setPosition(-96, -cardH / 2 + 34);
                const fillNode = track.getChildByName(`BldProg_${def.id}_Fill`) || undefined;

                const speedupCardCount = gs.getItemQuantity('booster', 'booster_build_speedup');
                const useCardMode = speedupCardCount > 0;
                const coreCost = Math.max(1, Math.ceil(remSec / 60)) * BUILDING_SPEEDUP_CORES_PER_MINUTE;
                const spdTxt = useCardMode ? `加速卡(${speedupCardCount})\n-30分钟` : `晶核加速\n${coreCost} 晶核`;
                const spdBtn = createButton(
                    `BldSpd_${def.id}`,
                    card,
                    spdTxt,
                    156,
                    74,
                    useCardMode ? Colors.success : Colors.secondary,
                    Colors.textMain,
                    18,
                    () => {
                        if (this.busy) return;
                        this.busy = true;
                        void ApiClient.speedupBuilding(
                            def.id,
                            useCardMode ? { useCard: true } : { speedupWithCores: true }
                        ).then(async (res: any) => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            if (res?.completed) {
                                this.callbacks.onShowToast(`${def.name} 已加速完工！`);
                            } else {
                                this.callbacks.onShowToast(`已使用加速卡，剩余 ${ServerClock.formatCountdown(res?.remainingSeconds || 0)}`);
                            }
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '加速失败');
                        }).finally(() => {
                            this.busy = false;
                        });
                    },
                    useCardMode ? '#6EE7B7' : '#7DD3FC',
                    useCardMode ? 'btn_success' : 'btn_secondary'
                );
                spdBtn.node.setPosition(232, -cardH / 2 + 64);
                const btnLblNode = spdBtn.node.getChildByName('Label');
                this.buildingCountdownRefs.push({
                    buildingId: def.id,
                    buildingName: def.name,
                    startedMs,
                    finishMs,
                    label: cdLbl,
                    progressFill: fillNode,
                    progressWidth: barW,
                    speedupBtnLabel: btnLblNode?.getComponent(Label) || undefined,
                    useCardMode,
                    done: remSec <= 0,
                });

                yCursor -= cardH + 12;
                continue;
            }

            // 材料需求芯片（点击缺口可直达对应掉落关卡）
            if (!isMax && matCosts.length > 0) {
                const chipRows = Math.ceil(matCosts.length / 2);
                let chipIdx = 0;
                for (const mc of matCosts) {
                    const chipRow = Math.floor(chipIdx / 2);
                    const chipX = -312 + (chipIdx % 2) * 222;
                    const chipY = -cardH / 2 + 36 + (chipRows - 1 - chipRow) * 54;
                    chipIdx += 1;
                    const matDef = getMaterialDef(mc.itemId);
                    const owned = gs.getMaterialCount(mc.itemId);
                    const enough = owned >= mc.quantity;
                    const chipW = 212;
                    const chip = createUINode(`MatChip_${def.id}_${mc.itemId}`, card, chipW, 44);
                    chip.setPosition(chipX + chipW / 2, chipY);
                    drawRoundRect(
                        chip,
                        chipW,
                        44,
                        10,
                        '#09132CF2',
                        enough ? '#34D399' : '#FB7185',
                        1.4
                    );
                    const mName = matDef?.name || mc.itemId;
                    createMaterialIconNode(`MatIcon_${def.id}_${mc.itemId}`, chip, mc.itemId, 30, {
                        quality: matDef?.quality,
                        frameRadius: 6,
                        borderWidth: 1.4,
                    }).setPosition(-chipW / 2 + 22, 0);
                    const chipLbl = createLabel(
                        `MatTxt_${mc.itemId}`,
                        chip,
                        `${mName} ${owned}/${mc.quantity}`,
                        15,
                        enough ? '#6EE7B7' : '#FDA4AF',
                        true,
                        chipW - 46,
                        28
                    );
                    chipLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                    chipLbl.node.setPosition(16, 0);
                    const btn = chip.addComponent(Button);
                    btn.transition = Button.Transition.SCALE;
                    btn.zoomScale = 0.94;
                    chip.on(Button.EventType.CLICK, () => {
                        AudioManager.playClick();
                        const guide = resolveMaterialGuide(snapshot, mc.itemId);
                        if (guide.action) {
                            if (this.callbacks.onExecuteGuideAction) {
                                this.callbacks.onExecuteGuideAction(guide.action);
                            } else if (guide.action.type === 'level') {
                                this.callbacks.onJumpToLevel(guide.action.sceneId, guide.action.level);
                            } else {
                                this.callbacks.onShowToast(guide.sourceHint);
                            }
                        } else {
                            this.callbacks.onShowToast(guide.sourceHint);
                        }
                    });
                }
            }

            // 右侧建造 / 升级按钮（三态：已满级置灰 / 可操作亮橙 / 条件不足提示态可点击弹窗引导）
            const evalRes = evaluateBuildingUpgrade(snapshot, def);
            const btnTxt = isMax
                ? '已满级'
                : evalRes.ready
                    ? `${lv === 0 ? '建造' : '升级'}\n${nextCfg?.upgradeCores ?? 0} 晶核`
                    : locked
                        ? '未解锁\n查看条件'
                        : `缺${evalRes.missingCount}项\n${nextCfg?.upgradeCores ?? 0} 晶核`;
            const btnBg = isMax ? Colors.slotEmpty : evalRes.ready ? Colors.primary : Colors.secondary;
            const btnTextHex = isMax ? Colors.textSub : Colors.textMain;
            const btnBorder = isMax ? Colors.cardBorder : evalRes.ready ? '#FFD08A' : '#7DD3FC';
            const btnSkin: UISkinKey = isMax ? 'btn_disabled' : evalRes.ready ? 'btn_primary' : 'btn_secondary';
            createButton(
                `BldUpg_${def.id}`,
                card,
                btnTxt,
                156,
                74,
                btnBg,
                btnTextHex,
                19,
                () => {
                    if (isMax) {
                        this.callbacks.onShowToast('已达到最高等级');
                        return;
                    }
                    if (!evalRes.ready) {
                        this.callbacks.onShowRequirementModal(evalRes);
                        return;
                    }
                    if (this.busy) return;
                    this.busy = true;
                    void ApiClient.upgradeBuilding(def.id).then(async (res: any) => {
                        await gs.refreshFromServer();
                        this.callbacks.onStateChanged();
                        if (res?.status === 'upgrading' && res?.durationSeconds > 0) {
                            this.callbacks.onShowToast(
                                `${def.name} 开始${lv === 0 ? '建造' : '升级'}（预计 ${this.formatBuildDuration(res.durationSeconds)}）`
                            );
                        } else {
                            this.callbacks.onShowToast(`${def.name} 已升至 Lv.${lv + 1}`);
                        }
                        this.rebuild();
                    }).catch((err: any) => {
                        this.callbacks.onShowToast(err instanceof ApiError ? err.message : '资源不足或未解锁');
                    }).finally(() => {
                        this.busy = false;
                    });
                },
                btnBorder,
                btnSkin
            ).node.setPosition(232, 16);

            if (!isMax && (nextCfg?.buildDurationSeconds ?? 0) > 0) {
                createLabel(
                    `BldDur_${def.id}`,
                    card,
                    `耗时 ${this.formatBuildDuration(nextCfg!.buildDurationSeconds!)}`,
                    15,
                    '#93C5FD',
                    false,
                    156,
                    22
                ).node.setPosition(232, -36);
            }

            yCursor -= cardH + 12;
        }

        // 3) 4 栋预留建筑预览区
        const headerLbl = createLabel('ReservedHeader', content, '—— 远期规划建筑 ——', 18, Colors.textSub, true, 440, 30);
        headerLbl.node.setPosition(0, yCursor - 20);
        yCursor -= 44;

        for (let i = 0; i < RESERVED_BUILDINGS.length; i += 2) {
            for (let j = 0; j < 2; j++) {
                const info = RESERVED_BUILDINGS[i + j];
                if (!info) continue;
                const rCard = createUINode(`ResBld_${i + j}`, content, 316, 98);
                rCard.setPosition((j === 0 ? -1 : 1) * 164, yCursor - 49);
                drawSoftGlassCard(rCard, 316, 98, {
                    radius: 16,
                    fillHex: '#0B152ECC',
                    strokeHex: '#47556955',
                    lineWidth: 1.2,
                    highlightAlpha: 18,
                });
                createLabel(`ResTitle_${i + j}`, rCard, info.name, 19, '#94A3B8', true, 290, 28).node.setPosition(0, 20);
                createLabel(`ResDesc_${i + j}`, rCard, info.desc, 15, '#64748B', false, 296, 40, true).node.setPosition(0, -18);
            }
            yCursor -= 110;
        }

        const totalH = Math.max(viewH, Math.abs(yCursor) + 24);
        content.getComponent(UITransform)!.setContentSize(viewW, totalH);
        if (sv && highlightOffsetY !== null && totalH > viewH) {
            sv.scrollToOffset(new Vec2(0, Math.min(totalH - viewH, highlightOffsetY)), 0.15);
        }
    }

    private formatBuildingEffect(buildingId: string, cur?: any, next?: any): string {
        if (buildingId === 'energy_core') {
            if (next) return `能量上限 ${cur?.staminaMax ?? 30} → ${next.staminaMax} · 产出 ${next.coresPerHour}/时`;
            return `能量上限 ${cur?.staminaMax ?? 50} · 产出 ${cur?.coresPerHour ?? 52}/时`;
        }
        if (buildingId === 'research_lab' || buildingId === 'supply_workshop') {
            if (next) return `队列 ${next.queueSlots} 槽 · 耗时 ×${Math.round((next.craftTimeMultiplier ?? 1) * 100)}%`;
            return `队列 ${cur?.queueSlots ?? 1} 槽 · 耗时 ×${Math.round((cur?.craftTimeMultiplier ?? 1) * 100)}%`;
        }
        if (buildingId === 'comms_tower') {
            if (next) return `每日槽位 ${next.dailyMissionSlots} · 奖励倍率 ×${next.missionRewardMultiplier}`;
            return `每日槽位 ${cur?.dailyMissionSlots ?? 3} · 奖励倍率 ×${cur?.missionRewardMultiplier ?? 1}`;
        }
        if (buildingId === 'mother_matrix') {
            const passive = [
                '',
                '护盾充能每个普通材料 +25% → +35%',
                '研究站/工坊制造耗时 -15%',
                '材料掉落概率 +5%（仍封顶 90%）',
                '每局免费回溯次数 2 → 3',
                '委托与通关晶核收益 +15%',
            ];
            if (next) return `下一阶（需通关 ${next.requiredClearedLevels} 关）：${passive[next.level] || ''}`;
            return '终局奇观已全部修复 · 母星重燃';
        }
        return '';
    }

    private buildCraftContent(content: Node, viewW: number, viewH: number): void {
        const gs = GameState.instance;
        const snapshot = this.buildRequirementSnapshot();
        const cardW = 648;
        let yCursor = -12;
        const nowMs = ServerClock.nowMs();

        // 1) 进行中队列
        const queueEntries: Array<{
            buildingId: 'research_lab' | 'supply_workshop';
            buildingName: string;
            entry: any;
        }> = [];
        for (const bid of ['research_lab', 'supply_workshop'] as const) {
            const st = gs.getBuildingState(bid);
            const bName = bid === 'research_lab' ? '能源研究站' : '战术补给工坊';
            for (const entry of st?.craftQueue || []) {
                queueEntries.push({ buildingId: bid, buildingName: bName, entry });
            }
        }

        const qTitle = createLabel('CraftQueueTitle', content, `生产队列（${queueEntries.length}）`, 21, '#FDE047', true, 640, 32);
        qTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
        qTitle.node.setPosition(0, yCursor - 16);
        yCursor -= 38;

        if (queueEntries.length === 0) {
            const emptyCard = createUINode('CraftQueueEmpty', content, cardW, 84);
            emptyCard.setPosition(0, yCursor - 42);
            drawSoftGlassCard(emptyCard, cardW, 84, {
                radius: 16,
                fillHex: '#0B152ECC',
                strokeHex: '#47556955',
                lineWidth: 1.2,
                highlightAlpha: 18,
            });
            createLabel('EmptyTxt', emptyCard, '当前暂无进行中的制造任务，从下方选择配方开始生产。', 18, Colors.textSub, false, 620, 44, true);
            yCursor -= 98;
        } else {
            for (const item of queueEntries) {
                const finishMs = Date.parse(item.entry.finishAt);
                const remSec = Math.max(0, Math.ceil((finishMs - nowMs) / 1000));
                const ready = remSec <= 0;
                const rowH = 108;
                const card = createUINode(`QEntry_${item.entry.id}`, content, cardW, rowH);
                card.setPosition(0, yCursor - rowH / 2);
                drawSoftGlassCard(card, cardW, rowH, {
                    radius: 18,
                    fillHex: ready ? '#122E44EE' : '#0E1D42E6',
                    strokeHex: ready ? '#6EE7B799' : '#38BDF86E',
                    lineWidth: ready ? 2.0 : 1.5,
                });

                const outName = getItemDisplayName(item.entry.output.itemType, item.entry.output.itemId);
                const tLbl = createLabel(
                    `QOut_${item.entry.id}`,
                    card,
                    `[${item.buildingName}] ${outName} ×${item.entry.output.quantity}`,
                    21,
                    Colors.textMain,
                    true,
                    430,
                    30
                );
                tLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                tLbl.node.setPosition(-96, 18);

                const cdLbl = createLabel(
                    `QCd_${item.entry.id}`,
                    card,
                    ready ? '已完成，可免费领取' : `剩余 ${ServerClock.formatCountdown(remSec)}`,
                    18,
                    ready ? '#6EE7B7' : '#93C5FD',
                    true,
                    430,
                    28
                );
                cdLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                cdLbl.node.setPosition(-96, -20);

                const btn = createButton(
                    `QClaim_${item.entry.id}`,
                    card,
                    ready ? '免费领取' : '晶核加速',
                    156,
                    58,
                    ready ? Colors.success : Colors.secondary,
                    Colors.textMain,
                    19,
                    () => {
                        if (this.busy) return;
                        this.busy = true;
                        const speedup = !ready;
                        void ApiClient.claimCraft(item.buildingId, item.entry.id, speedup).then(async () => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            this.callbacks.onShowToast(`已领取【${outName}】×${item.entry.output.quantity}`);
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                        }).finally(() => {
                            this.busy = false;
                        });
                    },
                    ready ? '#6EE7B7' : '#7DD3FC',
                    ready ? 'btn_success' : 'btn_secondary'
                );
                btn.node.setPosition(224, 0);

                this.queueCountdownRefs.push({
                    finishMs,
                    label: cdLbl,
                    claimBtnLabel: btn.label,
                    claimBtnGfx: btn.graphics,
                    ready,
                });
                yCursor -= rowH + 10;
            }
        }

        // 2) 配方分区（研究站细分 3 组：普通→精良 / 精良→稀有 / 普通直合稀有；工坊按强度顺位排序）
        const sections: Array<{ id: 'research_lab' | 'supply_workshop'; title: string; subtitle?: string }> = [
            { id: 'research_lab', title: '能源研究站 · 材料升阶合成', subtitle: '传说材料仅限无尽裂隙获取，不可合成' },
            { id: 'supply_workshop', title: '战术补给工坊 · 阶梯道具制造', subtitle: '难度顺位：超频 < 回溯 < 磁吸 < 扩槽 < 洗牌' },
        ];
        for (const sec of sections) {
            const bState = gs.getBuildingState(sec.id);
            const bLv = bState?.level ?? 0;
            yCursor -= 8;
            const sLbl = createLabel(
                `CraftSec_${sec.id}`,
                content,
                `${sec.title}（建筑 Lv.${bLv}）`,
                21,
                '#38BDF8',
                true,
                640,
                30
            );
            sLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            sLbl.node.setPosition(0, yCursor - 15);
            yCursor -= 32;
            if (sec.subtitle) {
                const subLbl = createLabel(`CraftSub_${sec.id}`, content, sec.subtitle, 15, '#94A3B8', false, 640, 22);
                subLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                subLbl.node.setPosition(0, yCursor - 11);
                yCursor -= 26;
            }

            const recipes = getRecipesByBuilding(sec.id);
            const renderRecipeCard = (r: (typeof recipes)[number]) => {
                const usedToday = bState?.dailyCraftCounts?.[r.id] ?? 0;
                const limitHit = r.dailyLimit > 0 && usedToday >= r.dailyLimit;
                const bLocked = bLv < r.minBuildingLevel;
                const outMat = r.output.itemType === 'material' ? getMaterialDef(r.output.itemId) : undefined;
                const primaryCostMatId = r.costMaterials[0]?.itemId;
                const accent = outMat ? getQualityColor(outMat.quality) : '#7DD3FC';

                const rowH = 142;
                const card = createUINode(`Recipe_${r.id}`, content, cardW, rowH);
                card.setPosition(0, yCursor - rowH / 2);
                drawSoftGlassCard(card, cardW, rowH, {
                    radius: 18,
                    fillHex: bLocked ? '#0B152ECC' : '#0E1D42E6',
                    strokeHex: bLocked ? '#47556955' : `${accent}88`,
                    lineWidth: bLocked ? 1.2 : 1.6,
                });

                const iconMatId = outMat ? outMat.id : primaryCostMatId;
                if (iconMatId) {
                    createMaterialIconNode(`RIcon_${r.id}`, card, iconMatId, 58, {
                        quality: outMat?.quality ?? getMaterialDef(iconMatId)?.quality,
                        showGlow: Boolean(outMat && outMat.quality === 'rare'),
                        dimmed: bLocked,
                    }).setPosition(-282, 0);
                }

                const textLeftOffset = iconMatId ? -58 : -90;
                const textW = iconMatId ? 380 : 444;

                const durMin = Math.max(1, Math.round(r.durationSeconds / 60));
                const outCap = getItemInventoryCap(r.output.itemType, r.output.itemId);
                const ownedOut = gs.getItemQuantity(r.output.itemType, r.output.itemId);
                const capTag = outCap !== null ? ` · 存 ${ownedOut}/${outCap}` : '';
                const limitTag = r.dailyLimit > 0 ? ` · 今日 ${usedToday}/${r.dailyLimit}` : '';
                const rTitle = createLabel(`RT_${r.id}`, card, `${r.name}（${durMin}分钟${capTag}${limitTag}）`, 18, bLocked ? Colors.textSub : accent, true, textW, 30);
                rTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
                rTitle.node.setPosition(textLeftOffset, 32);

                const costParts = [`${r.costCores} 晶核`];
                for (const cm of r.costMaterials) {
                    const owned = gs.getMaterialCount(cm.itemId);
                    costParts.push(`${getItemDisplayName(cm.itemType, cm.itemId)} ${owned}/${cm.quantity}`);
                }
                const costLbl = createLabel(`RC_${r.id}`, card, `消耗：${costParts.join(' · ')}`, 16, '#CBD5E1', false, textW, 56, true);
                costLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                costLbl.node.setPosition(textLeftOffset, -20);

                const evalRes = evaluateCraftStart(snapshot, r);
                const btnText = limitHit
                    ? '今日已满'
                    : evalRes.ready
                        ? '开始制造'
                        : bLocked
                            ? `需 Lv.${r.minBuildingLevel}`
                            : `缺${evalRes.missingCount}项`;
                const btnBg = limitHit ? Colors.slotEmpty : evalRes.ready ? Colors.primary : Colors.secondary;
                const btnTextHex = limitHit ? Colors.textSub : Colors.textMain;
                const btnBorder = limitHit ? Colors.cardBorder : evalRes.ready ? '#FFD08A' : '#7DD3FC';
                const btnSkin: UISkinKey = limitHit ? 'btn_disabled' : evalRes.ready ? 'btn_primary' : 'btn_secondary';
                createButton(
                    `StartCraft_${r.id}`,
                    card,
                    btnText,
                    154,
                    60,
                    btnBg,
                    btnTextHex,
                    18,
                    () => {
                        if (limitHit) {
                            this.callbacks.onShowToast('今日制造次数已达上限');
                            return;
                        }
                        if (!evalRes.ready) {
                            this.callbacks.onShowRequirementModal(evalRes);
                            return;
                        }
                        if (this.busy) return;
                        this.busy = true;
                        void ApiClient.startCraft(r.id).then(async () => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            this.callbacks.onShowToast(`已开始：${r.name}`);
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '无法开始制造');
                        }).finally(() => {
                            this.busy = false;
                        });
                    },
                    btnBorder,
                    btnSkin
                ).node.setPosition(232, 0);

                yCursor -= rowH + 10;
            };

            if (sec.id === 'research_lab') {
                const groups = [
                    { label: '普通 → 精良（研究站 Lv.1）', color: '#34D399', list: recipes.filter((r) => r.minBuildingLevel === 1) },
                    { label: '精良 → 稀有（研究站 Lv.2）', color: '#C084FC', list: recipes.filter((r) => r.minBuildingLevel === 2) },
                    { label: '普通直合稀有（研究站 Lv.3 · 10 合 1）', color: '#FDE047', list: recipes.filter((r) => r.minBuildingLevel >= 3) },
                ];
                for (const grp of groups) {
                    if (grp.list.length === 0) continue;
                    const gl = createLabel(`RGrp_${grp.label}`, content, grp.label, 17, grp.color, true, 640, 26);
                    gl.horizontalAlign = Label.HorizontalAlign.LEFT;
                    gl.node.setPosition(0, yCursor - 13);
                    yCursor -= 30;
                    for (const r of grp.list) renderRecipeCard(r);
                }
            } else {
                for (const r of recipes) renderRecipeCard(r);
            }
        }

        const totalH = Math.max(viewH, Math.abs(yCursor) + 24);
        content.getComponent(UITransform)!.setContentSize(viewW, totalH);
    }
}
