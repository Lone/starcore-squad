import {
    Color,
    EventTouch,
    Graphics,
    Label,
    Node,
    Sprite,
    SpriteFrame,
    UITransform,
    Vec2,
    view,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { BundleLoader } from '../core/BundleLoader';
import { GameState, ServerEndlessNodeStage } from '../core/GameState';
import { getCampaignLevel, PixelArtLevelDef } from '../data/PixelArtLibrary';
import { ServerClock } from '../net/ServerClock';
import { Platform } from '../platform/Platform';
import {
    clampMapCamera,
    computeMapScaleBounds,
    computePinchZoomTransform,
    computeWheelZoomTransform,
    screenToMapLocal,
} from './MapCameraMath';
import { Colors } from './Theme';
import { createButton, createGlobalPageHeader, createLabel, createRoundActionButton, createUINode, drawRoundRect } from './UIHelper';
import { UIKit } from './UIKit';

const ENDLESS_WORLD_W = 1350;
const ENDLESS_WORLD_H = 1850;

/**
 * 5 处错落崖台归一化坐标（对应 assets/bundles/map_endless/bg_0_{0,1}.jpg）
 * 槽位 0 固定放置在右上星门崖台，用于深渊裂隙高亮攻坚节点
 */
const ENDLESS_TERRACE_POS: Array<{ x: number; y: number; ambientHex: string }> = [
    { x: 0.82, y: 0.25, ambientHex: '#E879F9' }, // 右上星门崖台（深渊裂隙）
    { x: 0.22, y: 0.30, ambientHex: '#A855F7' }, // 左上紫晶碑崖台
    { x: 0.24, y: 0.51, ambientHex: '#22D3EE' }, // 左中青环星坛
    { x: 0.76, y: 0.52, ambientHex: '#38BDF8' }, // 右中蓝晶石台
    { x: 0.46, y: 0.80, ambientHex: '#818CF8' }, // 底部宽阔观星台
];

export interface EndlessMapCallbacks {
    onBack: () => void;
    onHome?: () => void;
    onOpenRank: () => void;
    onSelectStage: (stage: ServerEndlessNodeStage) => void;
    onRefresh: () => void;
    onNextRound: () => void;
}

interface EndlessNodeRuntime {
    stage: ServerEndlessNodeStage;
    x: number;
    y: number;
    size: number;
    node: Node;
    frameSprite: Sprite;
    frameFallback: Node;
    ringNode?: Node;
    taskBadgeNode?: Node;
}

/**
 * 「无尽裂隙」独立星域地图页
 * - 可拖拽 + 双指捏合缩放 + 鼠标滚轮缩放（共用 MapCameraMath）
 * - 5 处崖台节点全部直接开放可挑战，先看详情再确认入局
 * - 底部常驻「进度 / 定时刷新倒计时」与「广告增量刷新 / 全通免费开新一轮」按钮
 */
export class EndlessMapView {
    private readonly parent: Node;
    private readonly viewW: number;
    private readonly viewH: number;
    private readonly capsuleBarY: number;
    private readonly safeBottom: number;
    private readonly callbacks: EndlessMapCallbacks;
    private readonly highlightMaterialId?: string;

    private viewportNode!: Node;
    private mapContainer!: Node;
    private tileSprites: Array<{ row: number; sprite: Sprite }> = [];
    private nodeRuntimes: EndlessNodeRuntime[] = [];
    private countdownLabel: Label | null = null;
    private staminaLabel: Label | null = null;

    private readonly minScale: number;
    private readonly maxScale: number;
    private curScale: number;
    private camX = 0;
    private camY = 0;
    private dragging = false;
    private dragMoved = false;
    private dragStartUi = new Vec2();
    private lastTouchUi = new Vec2();
    private velX = 0;
    private velY = 0;
    private activeTouchId: number | null = null;
    private activeTouches = new Map<number, Vec2>();
    private multiTouchActive = false;
    private lastPinchDist = 0;
    private lastPinchMid = new Vec2();
    private pressedNode: EndlessNodeRuntime | null = null;
    private animTime = 0;
    private countdownTimer = 0;
    private disposed = false;

    constructor(
        parent: Node,
        viewW: number,
        viewH: number,
        capsuleBarY: number,
        safeBottom: number,
        callbacks: EndlessMapCallbacks,
        highlightMaterialId?: string
    ) {
        this.parent = parent;
        this.viewW = viewW;
        this.viewH = viewH;
        this.capsuleBarY = capsuleBarY;
        this.safeBottom = safeBottom;
        this.callbacks = callbacks;
        this.highlightMaterialId = highlightMaterialId;

        const bounds = computeMapScaleBounds(viewW, viewH, ENDLESS_WORLD_W, ENDLESS_WORLD_H);
        this.minScale = bounds.minScale;
        this.maxScale = bounds.maxScale;
        // 初次打开适度缩至能同时纵览大多数崖台（不露黑边）
        this.curScale = Math.max(this.minScale, Math.min(bounds.defaultScale, 0.78));

        this.build();
        void this.loadAssetsAsync();
    }

    private toLocal(nx: number, ny: number): { x: number; y: number } {
        return {
            x: (nx - 0.5) * ENDLESS_WORLD_W,
            y: (0.5 - ny) * ENDLESS_WORLD_H,
        };
    }

    private clampCamera(x: number, y: number, scale = this.curScale): { x: number; y: number } {
        return clampMapCamera(x, y, scale, this.viewW, this.viewH, ENDLESS_WORLD_W, ENDLESS_WORLD_H);
    }

    private build(): void {
        const gs = GameState.instance;
        const group = gs.getEndlessGroup();
        const stages = group?.stages || [];

        this.viewportNode = createUINode('EndlessViewport', this.parent, this.viewW, this.viewH);
        this.mapContainer = createUINode('EndlessMapContainer', this.viewportNode, ENDLESS_WORLD_W, ENDLESS_WORLD_H);
        this.mapContainer.setScale(this.curScale, this.curScale, 1);

        // 1) 背景 1×2 切片层
        const bgLayer = createUINode('EndlessBgTiles', this.mapContainer, ENDLESS_WORLD_W, ENDLESS_WORLD_H);
        const bgFb = bgLayer.addComponent(Graphics);
        bgFb.fillColor = new Color(16, 12, 42, 255);
        bgFb.rect(-ENDLESS_WORLD_W / 2, -ENDLESS_WORLD_H / 2, ENDLESS_WORLD_W, ENDLESS_WORLD_H);
        bgFb.fill();

        const tileH = Math.ceil(ENDLESS_WORLD_H / 2);
        for (let row = 0; row < 2; row++) {
            const tn = createUINode(`EndlessTile_0_${row}`, bgLayer, ENDLESS_WORLD_W + 1, tileH + 1);
            const cy = ENDLESS_WORLD_H / 2 - (row + 0.5) * tileH;
            tn.setPosition(0, cy);
            const sp = tn.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.trim = false;
            tn.active = false;
            this.tileSprites.push({ row, sprite: sp });
        }

        // 2) 5 处崖台节点层
        const nodesLayer = createUINode('EndlessNodesLayer', this.mapContainer, ENDLESS_WORLD_W, ENDLESS_WORLD_H);
        for (const st of stages) {
            const coord = ENDLESS_TERRACE_POS[st.slotIndex] || ENDLESS_TERRACE_POS[0];
            const pos = this.toLocal(coord.x, coord.y);
            const isAbyss = st.tier === 'nightmare';
            const size = isAbyss ? 156 : 132;
            const tierColor = isAbyss ? '#E879F9' : st.tier === 'hard' ? '#F59E0B' : '#38BDF8';
            const tierText = isAbyss ? '深渊' : st.tier === 'hard' ? '困难' : '普通';

            const holder = createUINode(`EndlessNode_${st.slotIndex}`, nodesLayer, size, size);
            holder.setPosition(pos.x, pos.y);

            // 地面光环
            const glowNode = createUINode(`Glow_${st.slotIndex}`, holder, size * 1.45, size * 1.45);
            const gg = glowNode.addComponent(Graphics);
            const glowCol = new Color().fromHEX(st.cleared ? '#34D399' : coord.ambientHex);
            glowCol.a = st.cleared ? 55 : isAbyss ? 105 : 78;
            gg.fillColor = glowCol;
            gg.circle(0, 0, size * 0.62);
            gg.fill();

            let ringNode: Node | undefined;
            if (!st.cleared && isAbyss) {
                ringNode = createUINode(`AbyssRing_${st.slotIndex}`, holder, size * 1.5, size * 1.5);
                const rg = ringNode.addComponent(Graphics);
                rg.strokeColor = new Color(240, 171, 252, 210);
                rg.lineWidth = 3.2;
                for (let k = 0; k < 4; k++) {
                    const a0 = k * (Math.PI / 2) + 0.16;
                    rg.arc(0, 0, size * 0.64, a0, a0 + 0.95, false);
                }
                rg.stroke();
            }

            // 节点框矢量兜底
            const frameFallback = createUINode(`FrameFb_${st.slotIndex}`, holder, size, size);
            drawRoundRect(
                frameFallback,
                size * 0.88,
                size * 0.88,
                22,
                st.cleared ? '#064E3BF0' : '#161B44F2',
                st.cleared ? '#34D399' : tierColor,
                isAbyss ? 4 : 3
            );

            // 复用星环天区节点框贴图
            const frameNode = createUINode(`FrameSp_${st.slotIndex}`, holder, size, size);
            const frameSprite = frameNode.addComponent(Sprite);
            frameSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            frameSprite.trim = false;
            frameNode.active = false;

            // 中央像素画缩略图
            const pattern = getCampaignLevel(st.patternLevel);
            const artNode = createUINode(`Art_${st.slotIndex}`, holder, size * 0.48, size * 0.48);
            artNode.setPosition(0, 2);
            this.drawPixelArt(artNode.addComponent(Graphics), pattern, size * 0.42, st.cleared);

            // 底部「难度 · 槽位」标签胶囊
            const pillW = Math.round(size * 0.96);
            const pill = createUINode(`Tag_${st.slotIndex}`, holder, pillW, 30);
            pill.setPosition(0, -size * 0.56);
            drawRoundRect(pill, pillW, 30, 15, '#090F28F2', st.cleared ? '#34D399' : tierColor, 1.8);
            createLabel(
                `TagTxt_${st.slotIndex}`,
                pill,
                st.cleared ? '已征服 ✓' : `${tierText} · ${st.initialSlots}槽`,
                16,
                st.cleared ? '#6EE7B7' : '#F8FAFC',
                true,
                pillW - 10,
                24
            );

            // 任务/目标高亮角标
            const matchesHighlight = Boolean(
                !st.cleared
                && this.highlightMaterialId
                && st.drops.some((d) => d.materialId === this.highlightMaterialId)
            );
            const isTask = !st.cleared && (matchesHighlight || st.drops.some((d) => d.isTaskTarget));
            let taskBadgeNode: Node | undefined;
            if (isTask) {
                taskBadgeNode = createUINode(`TaskBadge_${st.slotIndex}`, holder, 74, 28);
                taskBadgeNode.setPosition(size * 0.34, size * 0.46);
                drawRoundRect(taskBadgeNode, 74, 28, 14, '#7C2D12F5', '#FDE047', 2);
                createLabel(
                    `TaskTxt_${st.slotIndex}`,
                    taskBadgeNode,
                    matchesHighlight ? '目标' : '任务',
                    15,
                    '#FEF08A',
                    true,
                    66,
                    22
                );
            }

            const rt: EndlessNodeRuntime = {
                stage: st,
                x: pos.x,
                y: pos.y,
                size,
                node: holder,
                frameSprite,
                frameFallback,
                ringNode,
                taskBadgeNode,
            };
            this.nodeRuntimes.push(rt);

            holder.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
                e.preventSwallow = true;
                const all = typeof e.getAllTouches === 'function' ? e.getAllTouches() : null;
                if (all && all.length > 1) return;
                if (!all && (this.activeTouchId !== null || this.activeTouches.size > 0)) return;
                this.pressedNode = rt;
                rt.node.setScale(0.92, 0.92, 1);
            });
        }

        // 默认镜头居中稍微偏上，突出漩涡与 5 座崖台
        const initCam = this.clampCamera(0, -40, this.curScale);
        this.camX = initCam.x;
        this.camY = initCam.y;
        this.mapContainer.setPosition(this.camX, this.camY);

        this.bindTouchHandlers();
        this.buildHud();
    }

    private buildHud(): void {
        const gs = GameState.instance;
        const group = gs.getEndlessGroup();
        const clearedCount = group ? group.stages.filter((s) => s.cleared).length : 0;
        const allCleared = Boolean(group?.allCleared);

        // 顶部统一返回标题栏
        createGlobalPageHeader('EndlessHeader', this.parent, '无尽裂隙', this.callbacks.onBack, {
            onHome: this.callbacks.onHome,
        }).node.setPosition(-this.viewW / 2 + 56, this.capsuleBarY);

        // 顶部第二行紧凑状态栏（避免遮挡微信右上角胶囊）
        const infoY = this.capsuleBarY - 64;
        const statPill = createUINode('EndlessStatPill', this.parent, 352, 44);
        statPill.setPosition(-108, infoY);
        drawRoundRect(statPill, 352, 44, 22, '#0D1736E8', '#A855F7', 1.6);
        createLabel(
            'EndlessStatTxt',
            statPill,
            `第 ${group?.roundIndex ?? 1} 轮 · 累计征服 ${gs.save.endlessBestWave} 裂隙`,
            18,
            '#E9D5FF',
            true,
            332,
            30
        );

        const stamPill = createUINode('EndlessStamPill', this.parent, 156, 44);
        stamPill.setPosition(156, infoY);
        drawRoundRect(stamPill, 156, 44, 22, '#0D1736E8', '#38BDF8', 1.6);
        this.staminaLabel = createLabel(
            'EndlessStamTxt',
            stamPill,
            `能量 ${gs.getLiveStamina()}`,
            18,
            '#7DD3FC',
            true,
            138,
            30
        );

        if (Platform.caps.friendRank !== 'none') {
            const rankBtn = createRoundActionButton('EndlessRankBtn', this.parent, {
                size: 68,
                iconKey: 'icon_rank',
                fallbackIcon: 'trophy',
                iconColor: '#FDE047',
                labelText: '榜单',
                onClick: this.callbacks.onOpenRank,
            });
            rankBtn.node.setPosition(this.viewW / 2 - 54, infoY - 82);
        }

        // 底部控制条：左侧进度 + 每日 0 点倒计时；右侧「开启新一轮（免费）」或「刷新挑战」
        const barH = 112;
        const barW = Math.min(this.viewW - 32, 680);
        const barY = -this.viewH / 2 + Math.max(20, this.safeBottom) + barH / 2 + 12;
        const bar = createUINode('EndlessBottomBar', this.parent, barW, barH);
        bar.setPosition(0, barY);
        drawRoundRect(bar, barW, barH, 24, '#0D1638F2', allCleared ? '#FDE047' : '#A855F7', 2.2);

        const progLb = createLabel(
            'EndlessProgressLbl',
            bar,
            allCleared ? '本轮 5 关已全通！' : `本轮进度：${clearedCount} / 5`,
            24,
            allCleared ? '#FDE047' : '#F8FAFC',
            true,
            340,
            34
        );
        progLb.horizontalAlign = Label.HorizontalAlign.LEFT;
        progLb.node.setPosition(-140, 20);

        this.countdownLabel = createLabel(
            'EndlessCountdownLbl',
            bar,
            '每日 00:00 自动刷新',
            17,
            '#CBD5E1',
            false,
            360,
            26
        );
        this.countdownLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.countdownLabel.node.setPosition(-130, -22);
        this.refreshCountdownText();

        if (allCleared) {
            createButton(
                'EndlessNextRoundBtn',
                bar,
                '开启新一轮',
                220,
                66,
                Colors.primary,
                Colors.textMain,
                22,
                this.callbacks.onNextRound,
                '#FFD08A',
                'btn_primary',
                'play'
            ).node.setPosition(barW / 2 - 134, 0);
        } else {
            const freeRemaining = Math.max(0, Number(group?.freeRefreshRemaining ?? 0));
            const adQuota = gs.checkAdQuota('endless_refresh');
            const isUnlimitedAd = adQuota.dailyLimit <= 0;
            const isExhausted = freeRemaining <= 0 && !isUnlimitedAd && adQuota.remaining <= 0;
            const btnW = 220;
            const btnH = 66;
            const refreshBtn = createButton(
                'EndlessRefreshBtn',
                bar,
                isExhausted ? '今日已满' : '刷新挑战',
                btnW,
                btnH,
                isExhausted ? Colors.slotEmpty : '#4C1D95',
                '#F8FAFC',
                21,
                this.callbacks.onRefresh,
                isExhausted ? Colors.cardBorder : '#E879F9',
                isExhausted ? 'btn_disabled' : 'btn_purple',
                'replay'
            );
            refreshBtn.node.setPosition(barW / 2 - 134, 0);

            // 参照局内道具角标样式（36×36，右上角偏移 (btnW/2 - 8, btnH/2 - 6)）
            const badgeSz = 36;
            const badgeNode = createUINode('EndlessRefreshBadge', refreshBtn.node, badgeSz, badgeSz);
            badgeNode.setPosition(btnW / 2 - 8, btnH / 2 - 6);

            const bgGfxNode = createUINode('EndlessRefreshBadgeBgGfx', badgeNode, badgeSz, badgeSz);
            const bgGfx = bgGfxNode.addComponent(Graphics);
            bgGfx.clear();
            const r = 16.5;
            if (isExhausted) {
                bgGfx.fillColor = new Color(71, 85, 105, 255);
                bgGfx.circle(0, 0, r);
                bgGfx.fill();
                bgGfx.strokeColor = new Color(148, 163, 184, 255);
                bgGfx.lineWidth = 2.6;
                bgGfx.circle(0, 0, r);
                bgGfx.stroke();
            } else {
                bgGfx.fillColor = new Color(249, 115, 22, 255);
                bgGfx.circle(0, 0, r);
                bgGfx.fill();
                bgGfx.strokeColor = new Color(253, 230, 138, 220);
                bgGfx.lineWidth = 2.2;
                bgGfx.arc(0, 0, r - 4.2, Math.PI * 0.3, Math.PI * 0.85, false);
                bgGfx.stroke();
                bgGfx.strokeColor = new Color(255, 255, 255, 255);
                bgGfx.lineWidth = 2.8;
                bgGfx.circle(0, 0, r);
                bgGfx.stroke();

                const bgSprNode = createUINode('EndlessRefreshBadgeBgSpr', badgeNode, badgeSz, badgeSz);
                const bgSpr = bgSprNode.addComponent(Sprite);
                bgSpr.sizeMode = Sprite.SizeMode.CUSTOM;
                void BundleLoader.loadSpriteFrame('gameplay', 'ui/prop_badge_orange')
                    .then((sf) => {
                        if (sf && bgSpr.isValid && bgSpr.node.isValid) {
                            bgSpr.spriteFrame = sf;
                            if (bgGfxNode.isValid) bgGfxNode.active = false;
                        }
                    })
                    .catch(() => {});
            }

            if (freeRemaining > 0) {
                const countLbl = createLabel(
                    'EndlessRefreshBadgeCount',
                    badgeNode,
                    String(freeRemaining),
                    22,
                    '#FFFFFF',
                    true,
                    badgeSz + 6,
                    badgeSz
                );
                UIKit.bindFont(countLbl, 'rajdhani_bold');
                countLbl.enableOutline = true;
                countLbl.outlineColor = new Color(124, 45, 18, 235);
                countLbl.outlineWidth = 2.2;
            } else if (isUnlimitedAd || adQuota.remaining > 0) {
                const videoNode = createUINode('EndlessRefreshBadgeVideo', badgeNode, badgeSz, badgeSz);
                const vg = videoNode.addComponent(Graphics);
                const s = 16 * 0.5;
                const ox = 16 * 0.08;
                vg.clear();
                vg.fillColor = new Color(255, 255, 255, 255);
                vg.strokeColor = new Color(124, 45, 18, 220);
                vg.lineWidth = 1.6;
                vg.lineJoin = Graphics.LineJoin.ROUND;
                vg.moveTo(-s * 0.62 + ox, s * 0.78);
                vg.lineTo(s * 0.82 + ox, 0);
                vg.lineTo(-s * 0.62 + ox, -s * 0.78);
                vg.close();
                vg.fill();
                vg.stroke();
            } else {
                const countLbl = createLabel(
                    'EndlessRefreshBadgeCount',
                    badgeNode,
                    '0',
                    20,
                    '#E2E8F0',
                    true,
                    badgeSz + 6,
                    badgeSz
                );
                UIKit.bindFont(countLbl, 'rajdhani_bold');
            }
        }
    }

    private refreshCountdownText(): void {
        if (!this.countdownLabel || !this.countdownLabel.isValid) return;
        const group = GameState.instance.getEndlessGroup();
        if (!group?.nextAutoRefreshAt) {
            this.countdownLabel.string = '每日 00:00 自动刷新';
            return;
        }
        const remSec = Math.max(0, Math.floor((Date.parse(group.nextAutoRefreshAt) - ServerClock.nowMs()) / 1000));
        this.countdownLabel.string = `自动刷新倒计时：${ServerClock.formatCountdown(remSec)}`;
    }

    private drawPixelArt(g: Graphics, pattern: PixelArtLevelDef, drawSize: number, cleared: boolean): void {
        const rows = pattern.grid.length;
        const cols = pattern.grid[0]?.length || 1;
        const cell = drawSize / Math.max(rows, cols);
        const startX = -(cols * cell) / 2;
        const startY = (rows * cell) / 2;
        const bgId = pattern.bgColorId ?? 0;

        for (let r = 0; r < rows; r++) {
            const line = pattern.grid[r];
            for (let c = 0; c < cols; c++) {
                const cid = parseInt(line[c], 36);
                if (cid === bgId) continue;
                const hex = pattern.palette[cid] || '#38BDF8';
                const col = new Color().fromHEX(hex);
                if (cleared) col.a = 190;
                g.fillColor = col;
                g.rect(startX + c * cell, startY - (r + 1) * cell, cell + 0.4, cell + 0.4);
                g.fill();
            }
        }
    }

    private cancelPressedNode(): void {
        if (this.pressedNode && this.pressedNode.node.isValid) {
            this.pressedNode.node.setScale(1, 1, 1);
        }
        this.pressedNode = null;
    }

    private bindTouchHandlers(): void {
        this.viewportNode.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            const id = e.getID();
            const loc = e.getUILocation();
            const all = typeof e.getAllTouches === 'function' ? e.getAllTouches() : null;
            if (all && all.length === 1 && all[0].getID() === id) {
                this.activeTouches.clear();
                this.activeTouchId = null;
                this.multiTouchActive = false;
                this.lastPinchDist = 0;
            }
            this.activeTouches.set(id, new Vec2(loc.x, loc.y));

            if (this.activeTouchId === null) {
                this.activeTouchId = id;
                this.multiTouchActive = this.activeTouches.size > 1;
                this.dragging = true;
                this.dragMoved = this.multiTouchActive;
                this.velX = 0;
                this.velY = 0;
                this.dragStartUi.set(loc);
                this.lastTouchUi.set(loc);
                if (this.multiTouchActive) this.cancelPressedNode();
            } else if (id !== this.activeTouchId) {
                this.multiTouchActive = true;
                this.dragMoved = true;
                this.velX = 0;
                this.velY = 0;
                this.cancelPressedNode();
                if (this.activeTouches.size >= 2) {
                    const pts = Array.from(this.activeTouches.values());
                    this.lastPinchDist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
                    this.lastPinchMid.set((pts[0].x + pts[1].x) * 0.5, (pts[0].y + pts[1].y) * 0.5);
                }
            }
        });

        this.viewportNode.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            const id = e.getID();
            const loc = e.getUILocation();
            const stored = this.activeTouches.get(id);
            if (stored) stored.set(loc.x, loc.y);
            else this.activeTouches.set(id, new Vec2(loc.x, loc.y));

            if (this.activeTouches.size >= 2) {
                const pts = Array.from(this.activeTouches.values());
                const nextDist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
                const nextMidX = (pts[0].x + pts[1].x) * 0.5;
                const nextMidY = (pts[0].y + pts[1].y) * 0.5;
                if (this.lastPinchDist > 0) {
                    const vis = view.getVisibleSize();
                    const tr = computePinchZoomTransform({
                        camX: this.camX,
                        camY: this.camY,
                        curScale: this.curScale,
                        minScale: this.minScale,
                        maxScale: this.maxScale,
                        prevDist: this.lastPinchDist,
                        nextDist,
                        prevMidX: this.lastPinchMid.x,
                        prevMidY: this.lastPinchMid.y,
                        nextMidX,
                        nextMidY,
                        visW: vis.width,
                        visH: vis.height,
                        viewW: this.viewW,
                        viewH: this.viewH,
                        worldW: ENDLESS_WORLD_W,
                        worldH: ENDLESS_WORLD_H,
                    });
                    this.curScale = tr.scale;
                    this.camX = tr.x;
                    this.camY = tr.y;
                    this.mapContainer.setScale(this.curScale, this.curScale, 1);
                    this.mapContainer.setPosition(this.camX, this.camY);
                }
                this.lastPinchDist = nextDist;
                this.lastPinchMid.set(nextMidX, nextMidY);
                this.dragMoved = true;
                this.velX = 0;
                this.velY = 0;
                return;
            }

            if (!this.dragging || id !== this.activeTouchId) return;
            const dx = loc.x - this.lastTouchUi.x;
            const dy = loc.y - this.lastTouchUi.y;
            this.lastTouchUi.set(loc);

            if (!this.dragMoved && Math.hypot(loc.x - this.dragStartUi.x, loc.y - this.dragStartUi.y) > 14) {
                this.dragMoved = true;
                this.cancelPressedNode();
            }
            if (this.dragMoved) {
                const clamped = this.clampCamera(this.camX + dx, this.camY + dy);
                this.camX = clamped.x;
                this.camY = clamped.y;
                this.mapContainer.setPosition(this.camX, this.camY);
                this.velX = this.velX * 0.45 + dx * 32;
                this.velY = this.velY * 0.45 + dy * 32;
            }
        });

        const finishTouch = (e: EventTouch, isCancel: boolean) => {
            const id = e.getID();
            this.activeTouches.delete(id);
            if (this.activeTouches.size < 2) this.lastPinchDist = 0;

            if (id !== this.activeTouchId) {
                if (this.activeTouches.size === 0) {
                    this.activeTouchId = null;
                    this.dragging = false;
                    this.multiTouchActive = false;
                    this.cancelPressedNode();
                }
                return;
            }

            if (this.activeTouches.size > 0) {
                const nextEntry = this.activeTouches.entries().next().value as [number, Vec2];
                this.activeTouchId = nextEntry[0];
                this.lastTouchUi.set(nextEntry[1]);
                this.dragStartUi.set(nextEntry[1]);
                this.dragMoved = true;
                this.velX = 0;
                this.velY = 0;
                this.cancelPressedNode();
                return;
            }

            const wasMulti = this.multiTouchActive;
            this.activeTouchId = null;
            this.multiTouchActive = false;
            this.dragging = false;
            const tapped = this.pressedNode;
            this.cancelPressedNode();
            if (wasMulti || isCancel || this.dragMoved) {
                if (wasMulti) {
                    this.velX = 0;
                    this.velY = 0;
                }
                return;
            }
            this.velX = 0;
            this.velY = 0;
            if (tapped) {
                AudioManager.playClick();
                this.callbacks.onSelectStage(tapped.stage);
            } else {
                const loc = e.getUILocation();
                const vis = view.getVisibleSize();
                const pt = screenToMapLocal(loc.x, loc.y, vis.width, vis.height, this.camX, this.camY, this.curScale);
                for (const rt of this.nodeRuntimes) {
                    if (Math.hypot(pt.x - rt.x, pt.y - rt.y) <= rt.size * 0.62) {
                        AudioManager.playClick();
                        this.callbacks.onSelectStage(rt.stage);
                        break;
                    }
                }
            }
        };
        this.viewportNode.on(Node.EventType.TOUCH_END, (e: EventTouch) => finishTouch(e, false));
        this.viewportNode.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => finishTouch(e, true));

        this.viewportNode.on(Node.EventType.MOUSE_WHEEL, (e: any) => {
            const scrollY = typeof e.getScrollY === 'function' ? e.getScrollY() : 0;
            if (!scrollY) return;
            const loc = typeof e.getUILocation === 'function' ? e.getUILocation() : { x: 0, y: 0 };
            const vis = view.getVisibleSize();
            const factor = scrollY > 0 ? 1.1 : 1 / 1.1;
            const tr = computeWheelZoomTransform({
                camX: this.camX,
                camY: this.camY,
                curScale: this.curScale,
                factor,
                anchorX: loc.x,
                anchorY: loc.y,
                visW: vis.width,
                visH: vis.height,
                minScale: this.minScale,
                maxScale: this.maxScale,
                viewW: this.viewW,
                viewH: this.viewH,
                worldW: ENDLESS_WORLD_W,
                worldH: ENDLESS_WORLD_H,
            });
            this.curScale = tr.scale;
            this.camX = tr.x;
            this.camY = tr.y;
            this.velX = 0;
            this.velY = 0;
            this.mapContainer.setScale(this.curScale, this.curScale, 1);
            this.mapContainer.setPosition(this.camX, this.camY);
        });
    }

    private async loadAssetsAsync(): Promise<void> {
        const tileTasks = this.tileSprites.map(async (entry) => {
            const sf = await BundleLoader.loadSpriteFrame('map_endless', `bg_0_${entry.row}`);
            if (!this.disposed && sf && entry.sprite.isValid) {
                entry.sprite.spriteFrame = sf;
                entry.sprite.node.active = true;
            }
        });
        const frameTasks = [
            BundleLoader.loadSpriteFrame('map_cyber', 'node_active'),
            BundleLoader.loadSpriteFrame('map_cyber', 'node_cleared'),
        ];
        await Promise.all([
            ...tileTasks,
            Promise.all(frameTasks).then(([activeSf, clearedSf]: Array<SpriteFrame | null>) => {
                if (this.disposed) return;
                for (const rt of this.nodeRuntimes) {
                    const sf = rt.stage.cleared ? (clearedSf || activeSf) : activeSf;
                    if (sf && rt.frameSprite.isValid) {
                        rt.frameSprite.spriteFrame = sf;
                        rt.frameSprite.node.active = true;
                        rt.frameFallback.active = false;
                    }
                }
            }),
        ]);
    }

    public update(dt: number): void {
        if (this.disposed) return;
        const safeDt = Math.min(0.05, Math.max(0, dt));
        this.animTime += safeDt;

        if (!this.dragging && (Math.abs(this.velX) > 4 || Math.abs(this.velY) > 4)) {
            const clamped = this.clampCamera(this.camX + this.velX * safeDt, this.camY + this.velY * safeDt);
            if (Math.abs(clamped.x - (this.camX + this.velX * safeDt)) > 0.5) this.velX = 0;
            if (Math.abs(clamped.y - (this.camY + this.velY * safeDt)) > 0.5) this.velY = 0;
            this.camX = clamped.x;
            this.camY = clamped.y;
            this.mapContainer.setPosition(this.camX, this.camY);
            const damp = Math.exp(-6.5 * safeDt);
            this.velX *= damp;
            this.velY *= damp;
        }

        for (const rt of this.nodeRuntimes) {
            if (rt.ringNode && rt.ringNode.isValid) {
                rt.ringNode.angle = (this.animTime * 22) % 360;
            }
            if (rt.taskBadgeNode && rt.taskBadgeNode.isValid) {
                const s = 1 + Math.sin(this.animTime * 5) * 0.06;
                rt.taskBadgeNode.setScale(s, s, 1);
            }
        }

        this.countdownTimer += safeDt;
        if (this.countdownTimer >= 1.0) {
            this.countdownTimer = 0;
            this.refreshCountdownText();
            if (this.staminaLabel && this.staminaLabel.isValid) {
                this.staminaLabel.string = `能量 ${GameState.instance.getLiveStamina()}`;
            }
        }
    }

    public dispose(): void {
        this.disposed = true;
        this.pressedNode = null;
        this.activeTouches.clear();
        this.activeTouchId = null;
        this.multiTouchActive = false;
        this.dragging = false;
        this.tileSprites = [];
        this.nodeRuntimes = [];
    }
}
