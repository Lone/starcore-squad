import {
    Button,
    Color,
    EventTouch,
    Graphics,
    Label,
    Node,
    Sprite,
    SpriteFrame,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
    view,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { BundleLoader } from '../core/BundleLoader';
import { GameState } from '../core/GameState';
import { getCampaignLevel, PixelArtLevelDef } from '../data/PixelArtLibrary';
import { getLevelDropMaterials } from '../data/V2Config';
import { WorldMapSceneConfig } from '../data/WorldMapConfig';
import { ServerClock } from '../net/ServerClock';
import {
    clampMapCamera,
    computeMapScaleBounds,
    computePinchZoomTransform,
    computeWheelZoomTransform,
    screenToMapLocal,
} from './MapCameraMath';
import { createMaterialIconNode } from './MaterialIconView';
import { createGlobalPageHeader, createLabel, createRegionNameplate, createRoundActionButton, createUINode, drawRoundRect } from './UIHelper';
import { UIKit } from './UIKit';

export interface WorldMapCallbacks {
    onBack: () => void;
    onHome?: () => void;
    onEnterLevel: (level: number) => void;
    onLockedTap: (level: number) => void;
    onOpenMilestone?: () => void;
}

type NodeStateKind = 'locked' | 'active' | 'cleared';

interface LevelNodeRuntime {
    level: number;
    x: number;
    y: number;
    size: number;
    isBoss: boolean;
    state: NodeStateKind;
    unlocked: boolean;
    node: Node;
    frameSprite: Sprite;
    frameFallback: Node;
    haloNode?: Node;
    bossOuterRing?: Node;
    bossInnerRing?: Node;
    bossSparkleOpacity?: UIOpacity;
}

interface FrontierSegment {
    pts: Array<{ x: number; y: number }>;
    totalLen: number;
    cumLens: number[];
}

export class WorldMapView {
    private readonly parent: Node;
    private readonly config: WorldMapSceneConfig;
    private readonly callbacks: WorldMapCallbacks;
    private readonly viewW: number;
    private readonly viewH: number;
    private readonly capsuleBarY: number;
    private readonly safeBottom: number;

    private viewportNode!: Node;
    private mapContainer!: Node;
    private tileSprites: Array<{ col: number; row: number; sprite: Sprite }> = [];
    private nodeRuntimes: LevelNodeRuntime[] = [];
    private nodeMap = new Map<number, LevelNodeRuntime>();
    private routeAnimGfx: Graphics | null = null;
    private frontierSegments: FrontierSegment[] = [];

    private focusLevelId = 1;
    private camX = 0;
    private camY = 0;
    private targetCamX = 0;
    private targetCamY = 0;
    private focusing = false;
    private dragging = false;
    private dragMoved = false;
    private dragStartUi = new Vec2();
    private lastTouchUi = new Vec2();
    private velX = 0;
    private velY = 0;
    private animTime = 0;
    private disposed = false;
    private pressedNode: LevelNodeRuntime | null = null;
    private activeTouchId: number | null = null;
    private activeTouches = new Map<number, Vec2>();
    private multiTouchActive = false;
    private readonly minScale: number;
    private readonly defaultScale: number;
    private readonly maxScale: number;
    private curScale: number;
    private lastPinchDist = 0;
    private lastPinchMid = new Vec2();
    private readonly initialFocusLevel?: number;
    private focusGuideRing: { node: Node; opacity: UIOpacity; elapsed: number } | null = null;

    constructor(
        parent: Node,
        config: WorldMapSceneConfig,
        viewW: number,
        viewH: number,
        capsuleBarY: number,
        safeBottom: number,
        callbacks: WorldMapCallbacks,
        initialFocusLevel?: number
    ) {
        this.parent = parent;
        this.config = config;
        this.viewW = viewW;
        this.viewH = viewH;
        this.capsuleBarY = capsuleBarY;
        this.safeBottom = safeBottom;
        this.callbacks = callbacks;
        this.initialFocusLevel = initialFocusLevel;
        const bounds = computeMapScaleBounds(viewW, viewH, config.worldWidth, config.worldHeight);
        this.minScale = bounds.minScale;
        this.defaultScale = bounds.defaultScale;
        this.maxScale = bounds.maxScale;
        this.curScale = this.defaultScale;

        this.build();
        void this.loadAssetsAsync();
    }

    private toLocal(nx: number, ny: number): { x: number; y: number } {
        return {
            x: (nx - 0.5) * this.config.worldWidth,
            y: (0.5 - ny) * this.config.worldHeight,
        };
    }

    private clampCamera(x: number, y: number, scale = this.curScale): { x: number; y: number } {
        return clampMapCamera(x, y, scale, this.viewW, this.viewH, this.config.worldWidth, this.config.worldHeight);
    }

    private build(): void {
        const cfg = this.config;
        const gs = GameState.instance;

        this.viewportNode = createUINode('WorldMapViewport', this.parent, this.viewW, this.viewH);
        this.mapContainer = createUINode('WorldMapContainer', this.viewportNode, cfg.worldWidth, cfg.worldHeight);
        this.mapContainer.setScale(this.curScale, this.curScale, 1);

        // 1) 背景切片层（2×2 切块，+1px 消除 WebGL1 接缝）
        const bgLayer = createUINode('BgTilesLayer', this.mapContainer, cfg.worldWidth, cfg.worldHeight);
        const bgFallback = bgLayer.addComponent(Graphics);
        bgFallback.fillColor = new Color(11, 18, 40, 255);
        bgFallback.rect(-cfg.worldWidth / 2, -cfg.worldHeight / 2, cfg.worldWidth, cfg.worldHeight);
        bgFallback.fill();

        const tileW = Math.ceil(cfg.worldWidth / cfg.tileCols);
        const tileH = Math.ceil(cfg.worldHeight / cfg.tileRows);
        for (let row = 0; row < cfg.tileRows; row++) {
            for (let col = 0; col < cfg.tileCols; col++) {
                const tn = createUINode(`Tile_${col}_${row}`, bgLayer, tileW + 1, tileH + 1);
                const cx = -cfg.worldWidth / 2 + (col + 0.5) * tileW;
                const cy = cfg.worldHeight / 2 - (row + 0.5) * tileH;
                tn.setPosition(cx, cy);
                const sp = tn.addComponent(Sprite);
                sp.sizeMode = Sprite.SizeMode.CUSTOM;
                sp.trim = false;
                tn.active = false;
                this.tileSprites.push({ col, row, sprite: sp });
            }
        }

        // 确定本场景当前焦点关卡（首个已解锁未通关关卡，全通则聚焦最后一关）
        let focusLv = cfg.levels[0]?.level ?? 1;
        let foundFrontier = false;
        for (const lvCfg of cfg.levels) {
            if (gs.isLevelUnlocked(lvCfg.level) && !gs.isLevelCleared(lvCfg.level)) {
                focusLv = lvCfg.level;
                foundFrontier = true;
                break;
            }
        }
        if (!foundFrontier && cfg.levels.length > 0) {
            focusLv = cfg.levels[cfg.levels.length - 1].level;
        }
        if (this.initialFocusLevel !== undefined && cfg.levels.some((l) => l.level === this.initialFocusLevel)) {
            focusLv = this.initialFocusLevel;
        }
        this.focusLevelId = focusLv;

        // 2) 虚线发光能量路径层（随解锁状态金 → 青 → 暗灰蓝过渡）
        const routesNode = createUINode('RoutesStaticLayer', this.mapContainer, cfg.worldWidth, cfg.worldHeight);
        const rg = routesNode.addComponent(Graphics);
        rg.lineCap = Graphics.LineCap.ROUND;
        const lvMap = new Map<number, { x: number; y: number; level: number }>();
        for (const l of cfg.levels) {
            lvMap.set(l.level, l);
        }

        const routeWaypoints = cfg.routeWaypoints || {};
        const sortedLevels = cfg.levels.slice().sort((a, b) => a.level - b.level);
        for (let i = 0; i < sortedLevels.length - 1; i++) {
            const a = sortedLevels[i];
            const b = sortedLevels[i + 1];
            const pts: Array<{ x: number; y: number }> = [this.toLocal(a.x, a.y)];
            const wpKey = `${a.level}-${b.level}`;
            const wps = routeWaypoints[wpKey];
            if (wps) {
                for (const wp of wps) {
                    pts.push(this.toLocal(wp.x, wp.y));
                }
            }
            pts.push(this.toLocal(b.x, b.y));

            const aCleared = gs.isLevelCleared(a.level);
            const bCleared = gs.isLevelCleared(b.level);
            const isFrontier = b.level === focusLv && aCleared;

            if (aCleared && bCleared) {
                this.drawDashedGlowPolyline(rg, pts, new Color(253, 212, 72, 232), new Color(245, 158, 11, 86), 7, 18, 12);
            } else if (isFrontier) {
                this.drawDashedGlowPolyline(rg, pts, new Color(125, 224, 255, 248), new Color(56, 189, 248, 128), 8, 18, 10);
                this.frontierSegments.push(this.buildSegmentMeta(pts));
            } else {
                this.drawDashedGlowPolyline(rg, pts, new Color(128, 150, 182, 150), new Color(20, 34, 58, 68), 5, 14, 14);
            }
        }

        // 前沿路径动态流动光斑层
        const routeAnimNode = createUINode('RoutesAnimLayer', this.mapContainer, cfg.worldWidth, cfg.worldHeight);
        this.routeAnimGfx = routeAnimNode.addComponent(Graphics);

        // 3) 关卡节点层（统一三态框 + 像素画剪影/全彩 + 贴地阴影与地貌环境光 + Boss 双环特效）
        const regionMap = new Map<number, { ambientHex: string }>();
        const regions = cfg.regions || [];
        for (const r of regions) {
            regionMap.set(r.id, r);
        }

        const nodesLayer = createUINode('NodesLayer', this.mapContainer, cfg.worldWidth, cfg.worldHeight);
        const dropDayKey = ServerClock.getDayKey();
        for (const lvCfg of cfg.levels) {
            const lv = lvCfg.level;
            const pos = this.toLocal(lvCfg.x, lvCfg.y);
            const unlocked = gs.isLevelUnlocked(lv);
            const cleared = gs.isLevelCleared(lv);
            const stars = gs.getLevelStars(lv);
            const isActive = unlocked && !cleared;
            const state: NodeStateKind = cleared ? 'cleared' : isActive ? 'active' : 'locked';
            const isBoss = Boolean(lvCfg.isBoss);
            const size = Math.round(cfg.nodeSize * (isBoss ? cfg.bossScale : 1));
            const regHex =
                lvCfg.ambientHex ||
                (lvCfg.regionId !== undefined ? regionMap.get(lvCfg.regionId)?.ambientHex : undefined) ||
                cfg.defaultAmbientHex ||
                '#38BDF8';

            const holder = createUINode(`LvNode_${lv}`, nodesLayer, size, size);
            holder.setPosition(pos.x, pos.y);

            // 贴地软阴影 + 区域环境光反射（防止节点像贴纸悬浮）
            const groundFx = createUINode(`GroundFx_${lv}`, holder, size + 60, size + 60).addComponent(Graphics);
            const amb = new Color().fromHEX(regHex);
            groundFx.fillColor = new Color(0, 0, 0, 128);
            groundFx.ellipse(0, -size * 0.37, size * 0.46, size * 0.16);
            groundFx.fill();
            const ambAlpha = state === 'active' ? 105 : isBoss ? 88 : 58;
            groundFx.fillColor = state === 'active'
                ? new Color(56, 204, 255, ambAlpha)
                : new Color(amb.r, amb.g, amb.b, ambAlpha);
            groundFx.ellipse(0, -size * 0.34, size * 0.56, size * 0.22);
            groundFx.fill();

            let haloNode: Node | undefined;
            if (state === 'active' && !isBoss) {
                haloNode = createUINode(`ActiveHalo_${lv}`, holder, size + 56, size + 56);
                const hg = haloNode.addComponent(Graphics);
                hg.fillColor = new Color(56, 189, 248, 42);
                hg.circle(0, 0, size * 0.62);
                hg.fill();
                hg.strokeColor = new Color(125, 224, 255, 165);
                hg.lineWidth = 2.6;
                hg.circle(0, 0, size * 0.56);
                hg.stroke();
            }

            if (this.initialFocusLevel !== undefined && lv === this.initialFocusLevel) {
                const ring = createUINode(`FocusGuideRing_${lv}`, holder, size + 84, size + 84);
                const rGfx = ring.addComponent(Graphics);
                rGfx.strokeColor = new Color(253, 224, 71, 245);
                rGfx.lineWidth = 4.2;
                rGfx.circle(0, 0, size * 0.66);
                rGfx.stroke();
                rGfx.strokeColor = new Color(56, 189, 248, 220);
                rGfx.lineWidth = 2.4;
                rGfx.circle(0, 0, size * 0.74);
                rGfx.stroke();
                const op = ring.addComponent(UIOpacity);
                op.opacity = 255;
                this.focusGuideRing = { node: ring, opacity: op, elapsed: 0 };
            }

            // 攻坚关（Boss）：加大尺寸 + 双层反向环绕能量光点与星芒微粒（无圆环、无「攻坚」文字）
            let bossOuterRing: Node | undefined;
            let bossInnerRing: Node | undefined;
            let bossSparkleOpacity: UIOpacity | undefined;
            if (isBoss) {
                const primaryCol = state === 'cleared'
                    ? new Color(253, 212, 72, 235)
                    : state === 'active'
                        ? new Color(110, 224, 255, 240)
                        : new Color(192, 132, 252, 188);

                // 外层：5 颗错落半径的发光能量光点与渐隐尾迹微粒（无任何圆环弧线）
                bossOuterRing = createUINode(`BossOuterOrbs_${lv}`, holder, size + 96, size + 96);
                const og = bossOuterRing.addComponent(Graphics);
                const orbRadii = [0.58, 0.63, 0.56, 0.61, 0.59];
                for (let k = 0; k < 5; k++) {
                    const a = k * ((Math.PI * 2) / 5);
                    const r = size * orbRadii[k];
                    const ox = Math.cos(a) * r;
                    const oy = Math.sin(a) * r;

                    // 柔光外晕
                    og.fillColor = new Color(primaryCol.r, primaryCol.g, primaryCol.b, Math.round(primaryCol.a * 0.35));
                    og.circle(ox, oy, 8.5);
                    og.fill();
                    // 中层亮晕
                    og.fillColor = new Color(primaryCol.r, primaryCol.g, primaryCol.b, Math.round(primaryCol.a * 0.75));
                    og.circle(ox, oy, 4.8);
                    og.fill();
                    // 明亮暖白内核
                    og.fillColor = new Color(255, 253, 240, 245);
                    og.circle(ox, oy, 2.4);
                    og.fill();

                    // 两颗细小拖尾微粒，增强环绕动态感
                    const t1a = a - 0.14;
                    og.fillColor = new Color(primaryCol.r, primaryCol.g, primaryCol.b, Math.round(primaryCol.a * 0.45));
                    og.circle(Math.cos(t1a) * r, Math.sin(t1a) * r, 2.2);
                    og.fill();
                    const t2a = a - 0.25;
                    og.fillColor = new Color(primaryCol.r, primaryCol.g, primaryCol.b, Math.round(primaryCol.a * 0.22));
                    og.circle(Math.cos(t2a) * r, Math.sin(t2a) * r, 1.4);
                    og.fill();
                }

                // 内层：4 颗反向缓慢旋转的四角星芒光点（无圆环描边）
                bossInnerRing = createUINode(`BossInnerSparkles_${lv}`, holder, size + 72, size + 72);
                const ig = bossInnerRing.addComponent(Graphics);
                const innerR = size * 0.52;
                for (let k = 0; k < 4; k++) {
                    const a = k * (Math.PI / 2) + 0.35;
                    const dx = Math.cos(a) * innerR;
                    const dy = Math.sin(a) * innerR;
                    const dr = 4.4;
                    ig.fillColor = new Color(primaryCol.r, primaryCol.g, primaryCol.b, Math.round(primaryCol.a * 0.32));
                    ig.circle(dx, dy, 5.5);
                    ig.fill();
                    ig.fillColor = new Color(255, 248, 210, state === 'locked' ? 160 : 240);
                    ig.moveTo(dx, dy + dr);
                    ig.lineTo(dx + dr * 0.72, dy);
                    ig.lineTo(dx, dy - dr);
                    ig.lineTo(dx - dr * 0.72, dy);
                    ig.close();
                    ig.fill();
                }
                bossSparkleOpacity = bossInnerRing.addComponent(UIOpacity);
                bossSparkleOpacity.opacity = 205;
            }

            // 节点底框矢量兜底（资源加载完成前保持可读）
            const frameFallback = createUINode(`FrameFallback_${lv}`, holder, size, size);
            drawRoundRect(
                frameFallback,
                size * 0.86,
                size * 0.86,
                16,
                state === 'cleared' ? '#1E3A5FF0' : state === 'active' ? '#0C2C5CF0' : '#1E293BE8',
                state === 'cleared' ? '#FBBF24' : state === 'active' ? '#38BDF8' : '#64748B',
                isBoss ? 3.2 : 2.2
            );

            // 节点统一三态贴图
            const frameNode = createUINode(`FrameImg_${lv}`, holder, size, size);
            const frameSprite = frameNode.addComponent(Sprite);
            frameSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            frameSprite.trim = false;
            frameNode.active = false;

            // 中央 12×12 像素画（已通关全彩 / 进行中青蓝剪影 / 未解锁暗灰蓝剪影，均不加锁图标）
            const pattern = getCampaignLevel(lv);
            const artNode = createUINode(`PixelArt_${lv}`, holder, size * 0.44, size * 0.44);
            artNode.setPosition(0, -size * 0.015);
            this.drawPixelArt(artNode.addComponent(Graphics), pattern, size * 0.39, state);

            // 顶部六边形编号槽文字（纯数字绑定 Oxanium Bold）
            const numColor = state === 'cleared' ? '#FFFCE1' : state === 'active' ? '#DCF8FF' : '#C4D4E8';
            const numStr = lv < 10 ? `0${lv}` : `${lv}`;
            const numLbl = createLabel(
                `Num_${lv}`,
                holder,
                numStr,
                Math.round(size * 0.125),
                numColor,
                true,
                Math.round(size * 0.4),
                Math.round(size * 0.2)
            );
            numLbl.enableShadow = true;
            numLbl.shadowColor = new Color(4, 10, 24, 240);
            numLbl.shadowOffset = new Vec2(0, -1.5);
            numLbl.shadowBlur = 2;
            numLbl.node.setPosition(0, size * 0.345);
            UIKit.bindFont(numLbl, 'oxanium_bold');

            // 底部动态 3 星（仅已通关点亮对应星数，未点亮处露出框体自带空星槽）
            if (state === 'cleared' && stars > 0) {
                const starsNode = createUINode(`Stars_${lv}`, holder, size * 0.42, size * 0.18);
                starsNode.setPosition(0, -size * 0.352);
                const sg = starsNode.addComponent(Graphics);
                const r = size * 0.056;
                for (let s = 0; s < stars; s++) {
                    this.drawGoldStar(sg, (s - 1) * size * 0.105, 0, r);
                }
            }

            // 定向高阶材料掉落角标（右上角 32×32 品质框像素图，每日 0 点轮换，不遮挡关号与星级）
            const dropMats = getLevelDropMaterials(lv, dropDayKey);
            if (dropMats.length > 0) {
                const topMat = dropMats[0];
                const badgeSize = 32;
                const dropBadge = createMaterialIconNode(`DropBadge_${lv}`, holder, topMat.id, badgeSize, {
                    quality: topMat.quality,
                    frameRadius: badgeSize / 2,
                    borderWidth: 2,
                    bgHex: '#0A1633F2',
                });
                dropBadge.setPosition(size * 0.37, size * 0.33);
            }

            const rt: LevelNodeRuntime = {
                level: lv,
                x: pos.x,
                y: pos.y,
                size,
                isBoss,
                state,
                unlocked,
                node: holder,
                frameSprite,
                frameFallback,
                haloNode,
                bossOuterRing,
                bossInnerRing,
                bossSparkleOpacity,
            };
            this.nodeRuntimes.push(rt);
            this.nodeMap.set(lv, rt);

            // 直接挂在节点自身利用 Cocos 原生 UI 射线命中，并允许冒泡至 viewport 支持节点上起手拖动
            holder.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
                e.preventSwallow = true;
                const all = typeof e.getAllTouches === 'function' ? e.getAllTouches() : null;
                if (all && all.length > 1) return;
                if (!all && (this.activeTouchId !== null || this.activeTouches.size > 0)) return;
                this.pressedNode = rt;
                rt.node.setScale(0.92, 0.92, 1);
            });
        }

        // 4) 区域名称铭牌层（可选：支持 0 个或任意数量地标铭牌，位于地图世界坐标）
        if (regions.length > 0) {
            const labelsLayer = createUINode('RegionLabelsLayer', this.mapContainer, cfg.worldWidth, cfg.worldHeight);
            for (const reg of regions) {
                const lp = this.toLocal(reg.labelPos.x, reg.labelPos.y);
                const plate = createRegionNameplate(`Region_${reg.id}`, labelsLayer, reg.name, {
                    minWidth: 184,
                    height: 46,
                    fontSize: 23,
                });
                plate.node.setPosition(lp.x, lp.y);
            }
        }

        // 绑定四向拖动 + 点击防误触事件
        this.bindTouchHandlers();

        // 初始无动画居中聚焦至当前可挑战关卡
        this.focusLevel(this.focusLevelId, false);

        // 5) 极简 HUD：左上角统一返回+标题 + 右下角「定位当前关」悬浮按钮
        createGlobalPageHeader('WorldMapHeader', this.parent, cfg.title, this.callbacks.onBack, {
            onHome: this.callbacks.onHome,
        }).node.setPosition(-this.viewW / 2 + 56, this.capsuleBarY);

        this.buildLocateButton();
        this.buildMilestoneButton();
    }

    private milestoneDot: Node | null = null;

    private buildMilestoneButton(): void {
        if (!this.callbacks.onOpenMilestone) return;
        const btn = createRoundActionButton('WorldMapMilestoneBtn', this.parent, {
            size: 64,
            iconKey: 'icon_supply',
            fallbackIcon: 'bag',
            iconColor: '#FDE047',
            labelText: '宝箱',
            onClick: () => this.callbacks.onOpenMilestone?.(),
        });
        btn.node.setPosition(-this.viewW / 2 + 58, -this.viewH / 2 + this.safeBottom + 76);
        const dot = createUINode('WorldMapMilestoneDot', btn.node, 16, 16);
        dot.setPosition(26, 46);
        const dg = dot.addComponent(Graphics);
        dg.fillColor = new Color(251, 113, 133, 255);
        dg.circle(0, 0, 7.5);
        dg.fill();
        dg.strokeColor = new Color(255, 255, 255, 230);
        dg.lineWidth = 1.6;
        dg.circle(0, 0, 7.5);
        dg.stroke();
        this.milestoneDot = dot;
        dot.active = GameState.instance.hasClaimableSceneMilestone(this.config.sceneId);
    }

    public setMilestoneRedDot(active: boolean): void {
        if (this.milestoneDot && this.milestoneDot.isValid) {
            this.milestoneDot.active = active;
        }
    }

    private buildLocateButton(): void {
        const size = 68;
        const btnNode = createUINode('WorldMapLocateBtn', this.parent, size, size);
        btnNode.setPosition(this.viewW / 2 - 58, -this.viewH / 2 + this.safeBottom + 62);

        UIKit.attachSkin(btnNode, 'home_btn_round', size, size, (fb) => {
            const fg = fb.addComponent(Graphics);
            fg.fillColor = new Color(56, 189, 248, 66);
            fg.circle(0, 0, size * 0.54);
            fg.fill();
            fg.fillColor = new Color(10, 32, 74, 236);
            fg.circle(0, 0, size * 0.48);
            fg.fill();
            fg.strokeColor = new Color(108, 214, 255, 255);
            fg.lineWidth = 2.6;
            fg.circle(0, 0, size * 0.48);
            fg.stroke();
        });

        // 准星图标放在独立子节点（避免与 Sprite/Skin 混挂同一 Node）
        const iconNode = createUINode('WorldMapLocateIcon', btnNode, size, size);
        const g = iconNode.addComponent(Graphics);
        g.strokeColor = new Color(240, 249, 255, 255);
        g.lineWidth = 2.4;
        g.circle(0, 0, 12);
        g.stroke();
        g.fillColor = new Color(253, 224, 71, 255);
        g.circle(0, 0, 3.6);
        g.fill();
        g.moveTo(0, 9);
        g.lineTo(0, 18);
        g.moveTo(0, -9);
        g.lineTo(0, -18);
        g.moveTo(9, 0);
        g.lineTo(18, 0);
        g.moveTo(-9, 0);
        g.lineTo(-18, 0);
        g.stroke();

        const btn = btnNode.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.9;
        btnNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            this.focusLevel(this.focusLevelId, true);
        });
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

            // 异常丢失 TOUCH_END/CANCEL 后的兜底清理
            const all = typeof e.getAllTouches === 'function' ? e.getAllTouches() : null;
            if (all && all.length === 1 && all[0].getID() === id) {
                this.activeTouches.clear();
                this.activeTouchId = null;
                this.multiTouchActive = false;
            }

            this.activeTouches.set(id, new Vec2(loc.x, loc.y));

            if (this.activeTouchId === null) {
                this.activeTouchId = id;
                this.multiTouchActive = this.activeTouches.size > 1;
                this.dragging = true;
                this.dragMoved = this.multiTouchActive;
                this.focusing = false;
                this.velX = 0;
                this.velY = 0;
                this.dragStartUi.set(loc);
                this.lastTouchUi.set(loc);
                if (this.multiTouchActive) {
                    this.cancelPressedNode();
                }
            } else if (id !== this.activeTouchId) {
                // 第二指落下时进入双指缩放模式，记录初始双指距离与中点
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
            if (stored) {
                stored.set(loc.x, loc.y);
            } else {
                this.activeTouches.set(id, new Vec2(loc.x, loc.y));
            }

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
                        worldW: this.config.worldWidth,
                        worldH: this.config.worldHeight,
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

            if (!this.dragMoved) {
                const total = Math.hypot(loc.x - this.dragStartUi.x, loc.y - this.dragStartUi.y);
                if (total > 14) {
                    this.dragMoved = true;
                    this.cancelPressedNode();
                }
            }
            if (this.dragMoved) {
                const clamped = this.clampCamera(this.camX + dx, this.camY + dy);
                this.camX = clamped.x;
                this.camY = clamped.y;
                this.mapContainer.setPosition(this.camX, this.camY);
                if (this.activeTouches.size > 1) {
                    this.velX = 0;
                    this.velY = 0;
                } else {
                    this.velX = this.velX * 0.45 + dx * 32;
                    this.velY = this.velY * 0.45 + dy * 32;
                }
            }
        });

        const finishTouch = (e: EventTouch, isCancel: boolean) => {
            const id = e.getID();
            this.activeTouches.delete(id);

            if (this.activeTouches.size < 2) {
                this.lastPinchDist = 0;
            }

            if (id !== this.activeTouchId) {
                if (this.activeTouches.size === 0) {
                    this.activeTouchId = null;
                    this.dragging = false;
                    this.multiTouchActive = false;
                    this.cancelPressedNode();
                }
                return;
            }

            // 主触点抬起但仍有其他触点在屏幕上时，无缝交接给剩余触点并重设锚点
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

            const wasMultiTouch = this.multiTouchActive;
            this.activeTouchId = null;
            this.multiTouchActive = false;

            if (!this.dragging) {
                this.cancelPressedNode();
                return;
            }
            this.dragging = false;
            const tapped = this.pressedNode;
            this.cancelPressedNode();
            if (wasMultiTouch) {
                this.velX = 0;
                this.velY = 0;
                return;
            }
            if (!isCancel && !this.dragMoved) {
                this.velX = 0;
                this.velY = 0;
                if (tapped) {
                    this.triggerNodeTap(tapped);
                } else {
                    this.handleTap(e);
                }
            }
        };
        this.viewportNode.on(Node.EventType.TOUCH_END, (e: EventTouch) => finishTouch(e, false));
        this.viewportNode.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => finishTouch(e, true));

        // 桌面/浏览器预览支持鼠标滚轮缩放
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
                worldW: this.config.worldWidth,
                worldH: this.config.worldHeight,
            });
            this.curScale = tr.scale;
            this.camX = tr.x;
            this.camY = tr.y;
            this.focusing = false;
            this.velX = 0;
            this.velY = 0;
            this.mapContainer.setScale(this.curScale, this.curScale, 1);
            this.mapContainer.setPosition(this.camX, this.camY);
        });
    }

    private triggerNodeTap(hit: LevelNodeRuntime): void {
        AudioManager.playClick();
        if (hit.unlocked) {
            this.callbacks.onEnterLevel(hit.level);
        } else {
            this.callbacks.onLockedTap(hit.level);
        }
    }

    private handleTap(e: EventTouch): void {
        const loc = e.getUILocation();
        const vis = view.getVisibleSize();
        const pt = screenToMapLocal(loc.x, loc.y, vis.width, vis.height, this.camX, this.camY, this.curScale);
        const localX = pt.x;
        const localY = pt.y;

        let hit: LevelNodeRuntime | null = null;
        let bestDist = Infinity;
        for (const rt of this.nodeRuntimes) {
            const d = Math.hypot(localX - rt.x, localY - rt.y);
            if (d <= rt.size * 0.58 && d < bestDist) {
                bestDist = d;
                hit = rt;
            }
        }
        if (hit) {
            this.triggerNodeTap(hit);
        }
    }

    public focusLevel(level: number, animated: boolean): void {
        const rt = this.nodeMap.get(level);
        if (!rt) return;
        const clamped = this.clampCamera(-rt.x * this.curScale, -rt.y * this.curScale, this.curScale);
        if (!animated) {
            this.camX = clamped.x;
            this.camY = clamped.y;
            this.targetCamX = clamped.x;
            this.targetCamY = clamped.y;
            this.focusing = false;
            this.velX = 0;
            this.velY = 0;
            this.mapContainer.setPosition(this.camX, this.camY);
        } else {
            this.targetCamX = clamped.x;
            this.targetCamY = clamped.y;
            this.focusing = true;
            this.velX = 0;
            this.velY = 0;
        }
    }

    private async loadAssetsAsync(): Promise<void> {
        const cfg = this.config;
        const tilePromises = this.tileSprites.map(async (entry) => {
            const sf = await BundleLoader.loadSpriteFrame(
                cfg.bundleName,
                `${cfg.tilePrefix}_${entry.col}_${entry.row}`
            );
            return { entry, sf };
        });

        const skinBundle = cfg.nodeSkinBundle || cfg.bundleName;
        const [lockedSf, activeSf, clearedSf, tileResults] = await Promise.all([
            BundleLoader.loadSpriteFrame(skinBundle, cfg.nodeSkins.locked),
            BundleLoader.loadSpriteFrame(skinBundle, cfg.nodeSkins.active),
            BundleLoader.loadSpriteFrame(skinBundle, cfg.nodeSkins.cleared),
            Promise.all(tilePromises),
        ]);

        if (this.disposed) return;

        for (const { entry, sf } of tileResults) {
            if (sf && entry.sprite && entry.sprite.isValid) {
                entry.sprite.spriteFrame = sf;
                entry.sprite.node.active = true;
            }
        }

        const skinMap: Record<NodeStateKind, SpriteFrame | null> = {
            locked: lockedSf,
            active: activeSf,
            cleared: clearedSf,
        };
        for (const rt of this.nodeRuntimes) {
            const sf = skinMap[rt.state];
            if (sf && rt.frameSprite && rt.frameSprite.isValid) {
                rt.frameSprite.spriteFrame = sf;
                rt.frameSprite.node.active = true;
                if (rt.frameFallback && rt.frameFallback.isValid) {
                    rt.frameFallback.active = false;
                }
            }
        }
    }

    private buildSegmentMeta(pts: Array<{ x: number; y: number }>): FrontierSegment {
        const cumLens: number[] = [0];
        let total = 0;
        for (let i = 1; i < pts.length; i++) {
            total += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
            cumLens.push(total);
        }
        return { pts, totalLen: total, cumLens };
    }

    private sampleSegment(seg: FrontierSegment, dist: number): { x: number; y: number } {
        if (dist <= 0) return seg.pts[0];
        if (dist >= seg.totalLen) return seg.pts[seg.pts.length - 1];
        for (let i = 1; i < seg.cumLens.length; i++) {
            if (dist <= seg.cumLens[i]) {
                const segStart = seg.cumLens[i - 1];
                const span = Math.max(0.001, seg.cumLens[i] - segStart);
                const t = (dist - segStart) / span;
                const a = seg.pts[i - 1];
                const b = seg.pts[i];
                return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            }
        }
        return seg.pts[seg.pts.length - 1];
    }

    private drawDashedGlowPolyline(
        g: Graphics,
        pts: Array<{ x: number; y: number }>,
        coreCol: Color,
        glowCol: Color,
        width: number,
        dash: number,
        gap: number
    ): void {
        if (pts.length < 2) return;
        g.strokeColor = glowCol;
        g.lineWidth = width + 7;
        g.moveTo(pts[0].x, pts[0].y);
        for (let i = 1; i < pts.length; i++) {
            g.lineTo(pts[i].x, pts[i].y);
        }
        g.stroke();

        g.strokeColor = coreCol;
        g.lineWidth = width;
        for (let i = 0; i < pts.length - 1; i++) {
            const ax = pts[i].x;
            const ay = pts[i].y;
            const bx = pts[i + 1].x;
            const by = pts[i + 1].y;
            const len = Math.hypot(bx - ax, by - ay);
            if (len < 0.5) continue;
            const ux = (bx - ax) / len;
            const uy = (by - ay) / len;
            let pos = 0;
            while (pos < len) {
                const end = Math.min(len, pos + dash);
                g.moveTo(ax + ux * pos, ay + uy * pos);
                g.lineTo(ax + ux * end, ay + uy * end);
                pos += dash + gap;
            }
        }
        g.stroke();
    }

    private drawPixelArt(g: Graphics, pattern: PixelArtLevelDef, size: number, state: NodeStateKind): void {
        g.clear();
        const rows = pattern.grid.length;
        const cols = pattern.grid[0].length;
        const counts = new Map<string, number>();
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
                    const ch = pattern.grid[r][c];
                    counts.set(ch, (counts.get(ch) || 0) + 1);
                }
            }
        }
        let bgSym = '';
        let maxCnt = -1;
        counts.forEach((cnt, ch) => {
            if (cnt > maxCnt) {
                maxCnt = cnt;
                bgSym = ch;
            }
        });

        const cell = size / Math.max(rows, cols);
        const x0 = -size / 2;
        const y0 = size / 2;
        const pad = 0.25;

        for (let r = 0; r < rows; r++) {
            const rowStr = pattern.grid[r];
            for (let c = 0; c < cols; c++) {
                const ch = rowStr[c];
                if (ch === bgSym) continue;
                if (state === 'cleared') {
                    g.fillColor = new Color().fromHEX(pattern.palette[ch] || '#FFFFFF');
                } else if (state === 'active') {
                    g.fillColor = new Color(128, 224, 255, 235);
                } else {
                    g.fillColor = new Color(96, 120, 156, 200);
                }
                g.rect(x0 + c * cell, y0 - (r + 1) * cell, cell + pad, cell + pad);
                g.fill();
            }
        }
    }

    private drawGoldStar(g: Graphics, cx: number, cy: number, r: number): void {
        g.fillColor = new Color(255, 214, 56, 255);
        g.strokeColor = new Color(188, 112, 10, 255);
        g.lineWidth = 1.4;
        for (let i = 0; i < 10; i++) {
            const ang = Math.PI / 2 + (i * Math.PI) / 5;
            const rad = i % 2 === 0 ? r : r * 0.45;
            const px = cx + Math.cos(ang) * rad;
            const py = cy + Math.sin(ang) * rad;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
        g.close();
        g.fill();
        g.stroke();
    }

    public step(dt: number): void {
        if (this.disposed) return;
        const safeDt = Math.min(0.05, Math.max(0, dt));
        this.animTime += safeDt;

        // 镜头平滑聚焦与拖曳惯性
        if (this.focusing) {
            const k = 1 - Math.exp(-8.5 * safeDt);
            this.camX += (this.targetCamX - this.camX) * k;
            this.camY += (this.targetCamY - this.camY) * k;
            if (Math.hypot(this.targetCamX - this.camX, this.targetCamY - this.camY) < 1.0) {
                this.camX = this.targetCamX;
                this.camY = this.targetCamY;
                this.focusing = false;
            }
            this.mapContainer.setPosition(this.camX, this.camY);
        } else if (!this.dragging && (Math.abs(this.velX) > 4 || Math.abs(this.velY) > 4)) {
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

        // 前沿路径能量光珠流动
        if (this.routeAnimGfx && this.routeAnimGfx.isValid && this.frontierSegments.length > 0) {
            const g = this.routeAnimGfx;
            g.clear();
            for (const seg of this.frontierSegments) {
                if (seg.totalLen < 4) continue;
                for (let k = 0; k < 2; k++) {
                    const u = (this.animTime * 0.72 + k * 0.5) % 1;
                    const p = this.sampleSegment(seg, u * seg.totalLen);
                    const fade = Math.sin(u * Math.PI);
                    g.fillColor = new Color(125, 224, 255, Math.round(135 * fade));
                    g.circle(p.x, p.y, 11);
                    g.fill();
                    g.fillColor = new Color(255, 255, 255, Math.round(240 * fade));
                    g.circle(p.x, p.y, 4.2);
                    g.fill();
                }
            }
        }

        if (this.focusGuideRing && this.focusGuideRing.node.isValid) {
            this.focusGuideRing.elapsed += safeDt;
            const t = this.focusGuideRing.elapsed;
            if (t >= 3.5) {
                this.focusGuideRing.node.active = false;
                this.focusGuideRing = null;
            } else {
                const pulse = 1 + Math.sin(t * 6.0) * 0.08;
                this.focusGuideRing.node.setScale(pulse, pulse, 1);
                const fade = t > 2.4 ? Math.max(0, 1 - (t - 2.4) / 1.1) : 1;
                this.focusGuideRing.opacity.opacity = Math.round(255 * fade);
            }
        }

        // 当前关呼吸脉冲 + 攻坚关双层环绕光点反向旋转与星芒闪烁
        for (const rt of this.nodeRuntimes) {
            if (rt.haloNode && rt.haloNode.isValid) {
                const hs = 1 + Math.sin(this.animTime * 3.0) * 0.05;
                rt.haloNode.setScale(hs, hs, 1);
            }
            if (rt.state === 'active' && rt.node.isValid && rt !== this.pressedNode) {
                const ns = 1 + Math.sin(this.animTime * 3.0) * 0.024;
                rt.node.setScale(ns, ns, 1);
            }
            if (rt.isBoss) {
                if (rt.bossOuterRing && rt.bossOuterRing.isValid) {
                    rt.bossOuterRing.angle = (this.animTime * 26) % 360;
                }
                if (rt.bossInnerRing && rt.bossInnerRing.isValid) {
                    rt.bossInnerRing.angle = -(this.animTime * 38) % 360;
                }
                if (rt.bossSparkleOpacity && rt.bossSparkleOpacity.isValid) {
                    const p = (Math.sin(this.animTime * 2.4 + rt.level) + 1) * 0.5;
                    rt.bossSparkleOpacity.opacity = Math.round(150 + p * 105);
                }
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
        this.nodeMap.clear();
        this.frontierSegments = [];
        this.routeAnimGfx = null;
        this.focusGuideRing = null;
    }
}
