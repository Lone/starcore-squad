import {
    Button,
    Color,
    Graphics,
    Label,
    Node,
    Sprite,
    SpriteFrame,
    UIOpacity,
    UITransform,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { BundleLoader } from '../core/BundleLoader';
import {
    resolveLockedSlotBadgeState,
    resolveQueueLayoutTier,
    type HudBadgeState,
} from '../core/GameplayHudHelper';
import { MAX_DOCK_SLOTS } from '../data/GameTypes';
import { Colors } from '../ui/Theme';
import { createLabel, createUINode } from '../ui/UIHelper';
import { UIKit } from '../ui/UIKit';
import { DispatchedBotEvent, TransportBoard } from './TransportBoard';

export type GameplayUIKey =
    | 'board_ship_composite'
    | 'crystal_tile_base'
    | 'crystal_tile_specular'
    | 'robot_body_base'
    | 'robot_armor_mask'
    | 'blind_box_cube'
    | 'panel_glass_blue'
    | 'slot_cell_bg'
    | 'slot_glow_ring'
    | 'icon_slot_lock'
    | 'badge_count_circle'
    | 'badge_count_rim'
    | 'prop_btn_bg'
    | 'prop_badge_orange'
    | 'icon_prop_undo'
    | 'icon_prop_shuffle'
    | 'icon_prop_expand'
    | 'icon_prop_magnet'
    | 'icon_prop_speed'
    | 'icon_prop_speed_1x'
    | 'icon_prop_speed_2x'
    | 'icon_prop_speed_3x';

const GAMEPLAY_UI_KEYS: GameplayUIKey[] = [
    'board_ship_composite',
    'crystal_tile_base',
    'crystal_tile_specular',
    'robot_body_base',
    'robot_armor_mask',
    'blind_box_cube',
    'panel_glass_blue',
    'slot_cell_bg',
    'slot_glow_ring',
    'icon_slot_lock',
    'badge_count_circle',
    'badge_count_rim',
    'prop_btn_bg',
    'prop_badge_orange',
    'icon_prop_undo',
    'icon_prop_shuffle',
    'icon_prop_expand',
    'icon_prop_magnet',
    'icon_prop_speed',
    'icon_prop_speed_1x',
    'icon_prop_speed_2x',
    'icon_prop_speed_3x',
];

const SLICED_INSETS: Partial<Record<GameplayUIKey, [number, number, number, number]>> = {
    panel_glass_blue: [32, 32, 32, 32],
    slot_cell_bg: [24, 24, 24, 24],
    prop_btn_bg: [24, 24, 24, 24],
};

// Source metrics matching board_ship_composite.png (700 x 620, exact 1:1 inner square)
export const BOARD_SHIP_SRC_W = 700;
export const BOARD_SHIP_SRC_H = 620;
export const BOARD_INNER_SRC_X = 50;
export const BOARD_INNER_SRC_Y = 26;
export const BOARD_INNER_SRC_SIZE = 515;
export const BOARD_FRAME_SRC_LEFT = 17;
export const BOARD_FRAME_SRC_RIGHT = 596;
export const BOARD_FRAME_SRC_W = 580;
export const BOARD_FRAME_SRC_CENTER_X = 306.5;
export const BOARD_FRAME_SRC_TOP = 4;
export const BOARD_FRAME_SRC_BOTTOM = 617;
export const BOARD_FRAME_SRC_H = 614;
export const BOARD_SHIP_DOOR_SRC_X = 588;
export const BOARD_SHIP_DOOR_SRC_Y = 531;
export const BOARD_TROUGH_SRC_Y = 576;

export interface GameplayLayoutMetrics {
    panelW: number;
    slotsH: number;
    slotsCenterY: number;
    slotW: number;
    slotH: number;
    slotCentersX: number[];
    queueH: number;
    queueCenterY: number;
    queueCardW: number;
    queueCardH: number;
    queueCentersX: number[];
    queueRowYs: number[];
    queueRobotSizes: number[];
    queueDepthPillY: number;
    depthPillH: number;
    boardScale: number;
    boardShipW: number;
    boardShipH: number;
    boardShipCenterX: number;
    boardShipCenterY: number;
    innerCenterX: number;
    innerCenterY: number;
    innerSize: number;
    shipDoorWorld: { x: number; y: number };
    troughY: number;
    propBtnW: number;
    propBtnH: number;
    propGap: number;
    propY: number;
    propPositionsX: number[];
    hintY: number;
}

interface DualCrystalNode {
    root: Node;
    baseSprite: Sprite;
    specSprite: Sprite;
    tf: UITransform;
    baseTf: UITransform;
    specTf: UITransform;
}

interface DualRobotNode {
    root: Node;
    bodySprite: Sprite;
    armorSprite: Sprite;
    bodyTf: UITransform;
    armorTf: UITransform;
    carryRoot: Node;
    carryBase: Sprite;
    carrySpec: Sprite;
    carryBaseTf: UITransform;
    carrySpecTf: UITransform;
}

interface SlotView {
    root: Node;
    bgSprite: Sprite;
    glowSprite: Sprite;
    robot: DualRobotNode;
    lockSprite: Sprite;
    lockBadgeNode: Node;
    lockBadgeSprite: Sprite;
    lockBadgePillGfx: Graphics;
    lockBadgeLabel: Label;
    lockBadgeVideoGfx: Graphics;
    ringGfx: Graphics;
    label: Label;
    button: Button;
}

interface QueueStackItemView {
    root: Node;
    opacity: UIOpacity;
    discGfx: Graphics;
    robot: DualRobotNode;
    blindSprite: Sprite;
    blindTf: UITransform;
    badgeRoot: Node;
    badgeFill: Sprite;
    badgeRim: Sprite;
    badgeLabel: Label;
    badgeTf: UITransform;
    badgeFillTf: UITransform;
    badgeRimTf: UITransform;
    badgeLabelTf: UITransform;
}

interface QueueView {
    root: Node;
    items: QueueStackItemView[];
    waitRoot: Node;
    depthPillGfx: Graphics;
    depthLabel: Label;
    button: Button;
}

interface ActiveJump {
    dockBotId: number;
    slotIndex: number;
    colorHex: string;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    elapsed: number;
    duration: number;
}

interface JumpPoolNode {
    root: Node;
    discGfx: Graphics;
    robot: DualRobotNode;
}

export interface RightPropBtnHandle {
    node: Node;
    badgeNode: Node;
    badgeTf: UITransform;
    badgeSprite: Sprite;
    badgePillGfx: Graphics;
    badgeLabel: Label;
    badgeVideoGfx: Graphics;
    ringGfx: Graphics;
    iconSprite: Sprite;
}

function drawBadgeVideoPill(g: Graphics, w: number, h: number): void {
    g.clear();
    const hw = w / 2;
    const hh = h / 2;
    const r = hh;
    g.fillColor = new Color(124, 45, 18, 175);
    g.roundRect(-hw, -hh - 1.5, w, h, r);
    g.fill();
    g.fillColor = new Color(234, 88, 12, 255);
    g.roundRect(-hw, -hh, w, h, r);
    g.fill();
    g.strokeColor = new Color(254, 215, 170, 245);
    g.lineWidth = 1.8;
    g.roundRect(-hw, -hh, w, h, r);
    g.stroke();
}

function drawBadgePlayTriangle(g: Graphics, size: number, colorHex = '#FFFFFF'): void {
    g.clear();
    const s = size * 0.5;
    const col = safeColor(colorHex);
    const ox = size * 0.08; // 视觉居中微右偏
    g.fillColor = col;
    g.strokeColor = new Color(124, 45, 18, 220);
    g.lineWidth = 1.6;
    g.lineJoin = Graphics.LineJoin.ROUND;
    g.moveTo(-s * 0.62 + ox, s * 0.78);
    g.lineTo(s * 0.82 + ox, 0);
    g.lineTo(-s * 0.62 + ox, -s * 0.78);
    g.close();
    g.fill();
    g.stroke();
}

function safeColor(hex: string): Color {
    try {
        return new Color().fromHEX(hex || '#38BDF8');
    } catch {
        return new Color(56, 189, 248, 255);
    }
}

function isLightColor(hex: string): boolean {
    const c = safeColor(hex);
    return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255 >= 0.62;
}

function drawColorDisc(
    g: Graphics,
    size: number,
    colorHex: string,
    mystery: boolean,
    isFront: boolean,
    pulseAlpha = 0
): void {
    g.clear();
    const r = size * (isFront ? 0.52 : 0.50);

    // Subtle soft ground shadow on bright silver runway
    g.fillColor = new Color(15, 23, 42, isFront ? 58 : 42);
    g.ellipse(0, -r * 0.24, r * 0.96, r * 0.80);
    g.fill();

    if (mystery) {
        g.fillColor = new Color(30, 36, 52, 240);
        g.circle(0, 0, r);
        g.fill();
        g.strokeColor = new Color(251, 191, 36, 250);
        g.lineWidth = isFront ? 3.5 : 2.2;
        g.circle(0, 0, r);
        g.stroke();
    } else {
        const col = safeColor(colorHex);
        col.a = 255;
        g.fillColor = col;
        g.circle(0, 0, r);
        g.fill();

        const light = isLightColor(colorHex);
        g.strokeColor = light ? new Color(30, 41, 59, 235) : new Color(255, 255, 255, 245);
        g.lineWidth = isFront ? 3.5 : 2.2;
        g.circle(0, 0, r);
        g.stroke();
    }

    if (isFront && pulseAlpha > 0) {
        g.strokeColor = new Color(253, 224, 71, Math.round(pulseAlpha));
        g.lineWidth = 3.2;
        g.circle(0, 0, r + 5.5);
        g.stroke();
    }
}

export class GameplayVisualView {
    public readonly layout: GameplayLayoutMetrics;

    private frames = new Map<GameplayUIKey, SpriteFrame>();
    private ready = false;
    private loadingPromise: Promise<boolean> | null = null;

    private parent: Node;
    private boardShipSprite: Sprite;
    private gridOverlayGfx: Graphics;
    private crystalLayer: Node;
    private runnerLayer: Node;
    private fxOverlayGfx: Graphics;
    private slotsRoot: Node;
    private slotsBgSprite: Sprite;
    private queueRoot: Node;
    private queueLaneGfx: Graphics;
    private queueLinksGfx: Graphics;
    private jumpLayer: Node;

    private crystalPool: DualCrystalNode[] = [];
    private runnerPool: DualRobotNode[] = [];
    private jumpPool: JumpPoolNode[] = [];
    private slotViews: SlotView[] = [];
    private queueViews: QueueView[] = [];
    private activeJumps: ActiveJump[] = [];
    private colAdvanceTimers: number[] = [-1, -1, -1, -1];
    private colRevealMystery: boolean[] = [false, false, false, false];
    private slotBounceTimers: number[] = new Array(MAX_DOCK_SLOTS).fill(0);
    private propIconBindings: Array<{ key: GameplayUIKey; sprite: Sprite }> = [];
    private propBgBindings: Sprite[] = [];
    private propBadgeBindings: Sprite[] = [];

    private onSlotClick: (slotIdx: number) => void;
    private onQueueClick: (colIdx: number) => void;

    public static computeLayout(
        fullWidth: number,
        fullHeight: number,
        boardTopY: number,
        safeBottom: number
    ): GameplayLayoutMetrics {
        const panelW = Math.min(fullWidth - 32, 760);
        const tier = resolveQueueLayoutTier(fullHeight, safeBottom);
        const {
            queueH,
            slotsH,
            bottomPad,
            slotQueueGap,
            queueRobotSizes,
            queueRowYs,
            queueDepthPillY,
            depthPillH,
        } = tier;
        const queueCenterY = -fullHeight / 2 + bottomPad + queueH / 2;
        const slotsCenterY = queueCenterY + queueH / 2 + slotQueueGap + slotsH / 2;

        // 6 full-width slots dynamically sized to screen width (no title!)
        const slotPadX = 16;
        const slotGap = 8;
        const slotW = Math.floor((panelW - slotPadX * 2 - slotGap * (MAX_DOCK_SLOTS - 1)) / MAX_DOCK_SLOTS);
        const slotH = slotsH - 28;
        const slotSpan = slotW * MAX_DOCK_SLOTS + slotGap * (MAX_DOCK_SLOTS - 1);
        const slotStartX = -slotSpan / 2 + slotW / 2;
        const slotCentersX: number[] = [];
        for (let i = 0; i < MAX_DOCK_SLOTS; i++) {
            slotCentersX.push(slotStartX + i * (slotW + slotGap));
        }

        // 4 floating vertical-stack robot queue columns (no dark panel box, no titles)
        const qPadX = 10;
        const qGap = 10;
        const qCount = 4;
        const queueCardW = Math.floor((panelW - qPadX * 2 - qGap * (qCount - 1)) / qCount);
        const queueCardH = queueH - 8;
        const qSpan = queueCardW * qCount + qGap * (qCount - 1);
        const qStartX = -qSpan / 2 + queueCardW / 2;
        const queueCentersX: number[] = [];
        for (let i = 0; i < qCount; i++) {
            queueCentersX.push(qStartX + i * (queueCardW + qGap));
        }

        // 5 horizontal prop buttons above the board
        const propGap = 10;
        const propBtnW = Math.floor((panelW - propGap * 4) / 5);
        const propBtnH = 66;
        const propY = boardTopY - propBtnH / 2 - 4;
        const propSpan = propBtnW * 5 + propGap * 4;
        const propStartX = -propSpan / 2 + propBtnW / 2;
        const propPositionsX: number[] = [];
        for (let i = 0; i < 5; i++) {
            propPositionsX.push(propStartX + i * (propBtnW + propGap));
        }

        // Board + ship composite scaled so the board outer border fills screen width (ship may overflow right edge)
        const propBottomY = propY - propBtnH / 2 - 8;
        const slotsTopY = slotsCenterY + slotsH / 2 + 10;
        const availBoardH = Math.max(360, propBottomY - slotsTopY);
        const boardScale = Math.min(fullWidth / BOARD_FRAME_SRC_W, availBoardH / BOARD_FRAME_SRC_H);
        const boardShipW = BOARD_SHIP_SRC_W * boardScale;
        const boardShipH = BOARD_SHIP_SRC_H * boardScale;
        const boardShipCenterX = (BOARD_SHIP_SRC_W / 2 - BOARD_FRAME_SRC_CENTER_X) * boardScale;
        const frameCenterSrcY = (BOARD_FRAME_SRC_TOP + BOARD_FRAME_SRC_BOTTOM) / 2;
        const bandCenterY = (slotsTopY + propBottomY) / 2;
        const boardShipCenterY = bandCenterY - (BOARD_SHIP_SRC_H / 2 - frameCenterSrcY) * boardScale;

        const innerSize = BOARD_INNER_SRC_SIZE * boardScale;
        const innerCenterX =
            boardShipCenterX + (BOARD_INNER_SRC_X + BOARD_INNER_SRC_SIZE / 2 - BOARD_SHIP_SRC_W / 2) * boardScale;
        const innerCenterY =
            boardShipCenterY + (BOARD_SHIP_SRC_H / 2 - (BOARD_INNER_SRC_Y + BOARD_INNER_SRC_SIZE / 2)) * boardScale;

        const shipDoorWorld = {
            x: boardShipCenterX + (BOARD_SHIP_DOOR_SRC_X - BOARD_SHIP_SRC_W / 2) * boardScale,
            y: boardShipCenterY + (BOARD_SHIP_SRC_H / 2 - BOARD_SHIP_DOOR_SRC_Y) * boardScale,
        };
        const troughY = boardShipCenterY + (BOARD_SHIP_SRC_H / 2 - BOARD_TROUGH_SRC_Y) * boardScale;

        const hintY = slotsTopY + 18;

        return {
            panelW,
            slotsH,
            slotsCenterY,
            slotW,
            slotH,
            slotCentersX,
            queueH,
            queueCenterY,
            queueCardW,
            queueCardH,
            queueCentersX,
            queueRowYs,
            queueRobotSizes,
            queueDepthPillY,
            depthPillH,
            boardScale,
            boardShipW,
            boardShipH,
            boardShipCenterX,
            boardShipCenterY,
            innerCenterX,
            innerCenterY,
            innerSize,
            shipDoorWorld,
            troughY,
            propBtnW,
            propBtnH,
            propGap,
            propY,
            propPositionsX,
            hintY,
        };
    }

    constructor(
        parent: Node,
        fullWidth: number,
        fullHeight: number,
        layout: GameplayLayoutMetrics,
        onSlotClick: (slotIdx: number) => void,
        onQueueClick: (colIdx: number) => void
    ) {
        this.parent = parent;
        this.layout = layout;
        this.onSlotClick = onSlotClick;
        this.onQueueClick = onQueueClick;

        // Layer 1: Board + Recovery Ship composite sprite
        const boardShipNode = createUINode('BoardShipComposite', parent, layout.boardShipW, layout.boardShipH);
        boardShipNode.setPosition(layout.boardShipCenterX, layout.boardShipCenterY);
        this.boardShipSprite = boardShipNode.addComponent(Sprite);
        this.boardShipSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.boardShipSprite.trim = false;

        // Layer 2: Procedural dynamic grid lines (pure Graphics node — never mixed with Sprite)
        const gridNode = createUINode('BoardGridOverlayGfx', parent, fullWidth, fullHeight);
        this.gridOverlayGfx = gridNode.addComponent(Graphics);

        // Layer 3: Pooled 2-layer tintable crystal sprites
        this.crystalLayer = createUINode('CrystalPoolLayer', parent, fullWidth, fullHeight);

        // Layer 4: Pooled 2-layer tintable runner robot sprites
        this.runnerLayer = createUINode('RunnerPoolLayer', parent, fullWidth, fullHeight);

        // Layer 5: Ice frost & magnet beam overlay (pure Graphics node)
        const fxNode = createUINode('BoardFxOverlayGfx', parent, fullWidth, fullHeight);
        this.fxOverlayGfx = fxNode.addComponent(Graphics);

        // Layer 6: Full-width 6-slot dock bar (NO title)
        this.slotsRoot = createUINode('SlotsPanelV2', parent, layout.panelW, layout.slotsH);
        this.slotsRoot.setPosition(0, layout.slotsCenterY);
        const sBgNode = createUINode('SlotsBg', this.slotsRoot, layout.panelW, layout.slotsH);
        this.slotsBgSprite = sBgNode.addComponent(Sprite);
        this.slotsBgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.slotsBgSprite.type = Sprite.Type.SLICED;
        this.buildSlots();

        // Layer 7: Floating 4-column vertical robot queue directly on bright silver runway
        this.queueRoot = createUINode('QueuePanelV2', parent, layout.panelW, layout.queueH);
        this.queueRoot.setPosition(0, layout.queueCenterY);
        const qLaneNode = createUINode('QueueLaneGfx', this.queueRoot, layout.panelW, layout.queueH);
        this.queueLaneGfx = qLaneNode.addComponent(Graphics);
        this.buildQueues();
        const qLinksNode = createUINode('QueueLinksGfx', this.queueRoot, layout.panelW, layout.queueH);
        this.queueLinksGfx = qLinksNode.addComponent(Graphics);

        // Layer 8: Topmost flying jump-to-slot robots
        this.jumpLayer = createUINode('JumpAnimLayer', parent, fullWidth, fullHeight);

        // Start hidden until sprite frames finish loading so legacy fallback can show cleanly
        this.setVisible(false);
    }

    public getGridGfx(): Graphics {
        return this.gridOverlayGfx;
    }

    public getFxGfx(): Graphics {
        return this.fxOverlayGfx;
    }

    public isReady(): boolean {
        return this.ready;
    }

    public setVisible(visible: boolean): void {
        this.boardShipSprite.node.active = visible;
        this.gridOverlayGfx.node.active = visible;
        this.crystalLayer.active = visible;
        this.runnerLayer.active = visible;
        this.fxOverlayGfx.node.active = visible;
        this.slotsRoot.active = visible;
        this.queueRoot.active = visible;
        this.jumpLayer.active = visible;
    }

    public triggerDispatchAnim(
        dispatched: DispatchedBotEvent[],
        shiftedCols: number[],
        revealedMysteryCols: number[]
    ): void {
        const endY = this.layout.slotsCenterY + 8;
        const startY = this.layout.queueCenterY + this.layout.queueRowYs[0];
        for (const ev of dispatched) {
            this.activeJumps.push({
                dockBotId: ev.dockBotId,
                slotIndex: ev.slotIndex,
                colorHex: ev.colorHex,
                startX: this.layout.queueCentersX[ev.colIdx],
                startY,
                endX: this.layout.slotCentersX[ev.slotIndex],
                endY,
                elapsed: 0,
                duration: 0.22,
            });
        }
        for (const c of shiftedCols) {
            if (c >= 0 && c < this.colAdvanceTimers.length) {
                this.colAdvanceTimers[c] = 0;
                this.colRevealMystery[c] = revealedMysteryCols.indexOf(c) >= 0;
            }
        }
    }

    public stepAnimations(dt: number): boolean {
        let wasActive =
            this.activeJumps.length > 0 ||
            this.colAdvanceTimers.some((t) => t >= 0) ||
            this.slotBounceTimers.some((t) => t > 0);

        if (!wasActive) return false;

        if (this.activeJumps.length > 0) {
            const remaining: ActiveJump[] = [];
            for (const j of this.activeJumps) {
                j.elapsed += dt;
                if (j.elapsed >= j.duration) {
                    if (j.slotIndex >= 0 && j.slotIndex < this.slotBounceTimers.length) {
                        this.slotBounceTimers[j.slotIndex] = 0.14;
                    }
                } else {
                    remaining.push(j);
                }
            }
            this.activeJumps = remaining;
        }

        for (let c = 0; c < this.colAdvanceTimers.length; c++) {
            if (this.colAdvanceTimers[c] >= 0) {
                this.colAdvanceTimers[c] += dt;
                if (this.colAdvanceTimers[c] >= 0.18) {
                    this.colAdvanceTimers[c] = -1;
                    this.colRevealMystery[c] = false;
                }
            }
        }

        for (let i = 0; i < this.slotBounceTimers.length; i++) {
            if (this.slotBounceTimers[i] > 0) {
                this.slotBounceTimers[i] = Math.max(0, this.slotBounceTimers[i] - dt);
            }
        }

        return true;
    }

    public hasActiveAnimations(): boolean {
        return this.activeJumps.length > 0 || this.colAdvanceTimers.some((t) => t >= 0);
    }

    public clearAnimations(): void {
        this.activeJumps = [];
        this.colAdvanceTimers = [-1, -1, -1, -1];
        this.colRevealMystery = [false, false, false, false];
        this.slotBounceTimers = new Array(MAX_DOCK_SLOTS).fill(0);
        for (const jp of this.jumpPool) {
            jp.root.active = false;
        }
    }

    public async loadAssets(): Promise<boolean> {
        if (this.ready) return true;
        if (this.loadingPromise) return this.loadingPromise;

        this.loadingPromise = (async () => {
            await BundleLoader.loadBundle('gameplay').catch(() => null);
            const results = await Promise.all(
                GAMEPLAY_UI_KEYS.map(async (key) => {
                    const sf = await BundleLoader.loadSpriteFrame('gameplay', `ui/${key}`);
                    return { key, sf };
                })
            );
            let loadedCount = 0;
            for (const { key, sf } of results) {
                if (!sf) continue;
                const insets = SLICED_INSETS[key];
                if (insets) {
                    sf.insetLeft = insets[0];
                    sf.insetRight = insets[1];
                    sf.insetTop = insets[2];
                    sf.insetBottom = insets[3];
                }
                this.frames.set(key, sf);
                loadedCount += 1;
            }
            this.ready = loadedCount >= 17 && this.frames.has('board_ship_composite') && this.frames.has('robot_body_base');
            if (this.ready) {
                this.applyStaticFrames();
            }
            return this.ready;
        })();

        const ok = await this.loadingPromise;
        if (!ok) this.loadingPromise = null;
        return ok;
    }

    public createRightPropButton(
        parent: Node,
        name: string,
        iconKey: GameplayUIKey,
        titleText: string,
        x: number,
        y: number,
        onClick: () => void
    ): RightPropBtnHandle {
        const w = this.layout.propBtnW;
        const h = this.layout.propBtnH;
        const node = createUINode(name, parent, w, h);
        node.setPosition(x, y);

        const bgNode = createUINode(`${name}_Bg`, node, w, h);
        const bgSprite = bgNode.addComponent(Sprite);
        bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        bgSprite.type = Sprite.Type.SLICED;
        const bgSf = this.frames.get('prop_btn_bg');
        if (bgSf) bgSprite.spriteFrame = bgSf;
        this.propBgBindings.push(bgSprite);

        const ringNode = createUINode(`${name}_Ring`, node, w + 14, h + 14);
        const ringGfx = ringNode.addComponent(Graphics);
        ringGfx.clear();

        const icSz = 40;
        const iconNode = createUINode(`${name}_Icon`, node, icSz, icSz);
        iconNode.setPosition(-Math.round(w * 0.22), 0);
        const iconSprite = iconNode.addComponent(Sprite);
        iconSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        iconSprite.trim = false;
        const icSf = this.frames.get(iconKey);
        if (icSf) iconSprite.spriteFrame = icSf;
        this.propIconBindings.push({ key: iconKey, sprite: iconSprite });

        const titleLbl = createLabel(
            `${name}_Title`,
            node,
            titleText,
            18,
            Colors.textMain,
            true,
            Math.round(w * 0.56),
            24
        );
        titleLbl.node.setPosition(Math.round(w * 0.16), 0);

        const badgeSz = 36;
        const badgeNode = createUINode(`${name}_Badge`, node, badgeSz, badgeSz);
        badgeNode.setPosition(w / 2 - 8, h / 2 - 6);
        const badgeTf = badgeNode.getComponent(UITransform)!;

        // 独立子节点存放圆形橙底 Sprite（与 Graphics 胶囊底严格分离）
        const badgeBgNode = createUINode(`${name}_BadgeBg`, badgeNode, badgeSz, badgeSz);
        const badgeSprite = badgeBgNode.addComponent(Sprite);
        badgeSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        const badgeSf = this.frames.get('prop_badge_orange');
        if (badgeSf) badgeSprite.spriteFrame = badgeSf;
        this.propBadgeBindings.push(badgeSprite);

        const badgePillNode = createUINode(`${name}_VideoPill`, badgeNode, 58, 28);
        const badgePillGfx = badgePillNode.addComponent(Graphics);
        drawBadgeVideoPill(badgePillGfx, 56, 26);
        badgePillNode.active = false;

        const badgeLabel = createLabel(
            `${name}_Count`,
            badgeNode,
            '',
            22,
            '#FFFFFF',
            true,
            badgeSz + 6,
            badgeSz
        );
        UIKit.bindFont(badgeLabel, 'rajdhani_bold');
        badgeLabel.enableOutline = true;
        badgeLabel.outlineColor = new Color(124, 45, 18, 235);
        badgeLabel.outlineWidth = 2.2;

        const badgeVideoNode = createUINode(`${name}_Video`, badgeNode, 20, 20);
        const badgeVideoGfx = badgeVideoNode.addComponent(Graphics);
        drawBadgePlayTriangle(badgeVideoGfx, 11);
        badgeVideoNode.active = false;

        const btn = node.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.92;
        node.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            onClick();
        });

        return { node, badgeNode, badgeTf, badgeSprite, badgePillGfx, badgeLabel, badgeVideoGfx, ringGfx, iconSprite };
    }

    public setPropIcon(handle: RightPropBtnHandle, iconKey: GameplayUIKey): void {
        const binding = this.propIconBindings.find((b) => b.sprite === handle.iconSprite);
        if (binding) {
            binding.key = iconKey;
        }
        const sf = this.frames.get(iconKey);
        if (sf && handle.iconSprite && handle.iconSprite.isValid) {
            handle.iconSprite.spriteFrame = sf;
        }
    }

    public setPropBadge(handle: RightPropBtnHandle, state: HudBadgeState): void {
        const w = this.layout.propBtnW;
        const h = this.layout.propBtnH;
        if (state.mode === 'video') {
            handle.badgeNode.setPosition(w / 2 - 18, h / 2 - 4);
            handle.badgeTf.setContentSize(56, 26);
            handle.badgeSprite.node.active = false;
            handle.badgePillGfx.node.active = true;
            drawBadgeVideoPill(handle.badgePillGfx, 56, 26);

            handle.badgeVideoGfx.node.active = true;
            handle.badgeVideoGfx.node.setPosition(-17, 0);
            drawBadgePlayTriangle(handle.badgeVideoGfx, 11);

            handle.badgeLabel.node.active = true;
            handle.badgeLabel.node.setPosition(7, 0);
            handle.badgeLabel.string = state.text || '广告';
            handle.badgeLabel.color = safeColor(state.colorHex);
            handle.badgeLabel.fontSize = 13;
            handle.badgeLabel.lineHeight = 16;
            handle.badgeLabel.outlineWidth = 2.0;
            return;
        }
        handle.badgeNode.setPosition(w / 2 - 8, h / 2 - 6);
        handle.badgeTf.setContentSize(36, 36);
        handle.badgePillGfx.node.active = false;
        handle.badgeSprite.node.active = true;
        handle.badgeVideoGfx.node.active = false;
        handle.badgeLabel.node.active = true;
        handle.badgeLabel.node.setPosition(0, 0);
        handle.badgeLabel.string = state.text;
        handle.badgeLabel.color = safeColor(state.colorHex);
        handle.badgeLabel.fontSize =
            state.text === '满' ? 18 : state.text.length >= 2 ? 19 : 22;
        handle.badgeLabel.lineHeight = 24;
        handle.badgeLabel.outlineWidth = 2.2;
    }

    private applyStaticFrames(): void {
        const bs = this.frames.get('board_ship_composite');
        if (bs) this.boardShipSprite.spriteFrame = bs;

        const pg = this.frames.get('panel_glass_blue');
        if (pg) {
            this.slotsBgSprite.spriteFrame = pg;
        }

        const sc = this.frames.get('slot_cell_bg');
        const gr = this.frames.get('slot_glow_ring');
        const lk = this.frames.get('icon_slot_lock');
        const rb = this.frames.get('robot_body_base');
        const rm = this.frames.get('robot_armor_mask');
        const cb = this.frames.get('crystal_tile_base');
        const cs = this.frames.get('crystal_tile_specular');

        for (const sv of this.slotViews) {
            if (sc) sv.bgSprite.spriteFrame = sc;
            if (gr) sv.glowSprite.spriteFrame = gr;
            if (lk) sv.lockSprite.spriteFrame = lk;
            if (rb) sv.robot.bodySprite.spriteFrame = rb;
            if (rm) sv.robot.armorSprite.spriteFrame = rm;
        }

        const bb = this.frames.get('blind_box_cube');
        const bcf = this.frames.get('badge_count_circle');
        const bcr = this.frames.get('badge_count_rim');

        for (const qv of this.queueViews) {
            for (const it of qv.items) {
                if (rb) it.robot.bodySprite.spriteFrame = rb;
                if (rm) it.robot.armorSprite.spriteFrame = rm;
                if (bb) it.blindSprite.spriteFrame = bb;
                if (bcf && it.badgeFill) it.badgeFill.spriteFrame = bcf;
                if (bcr && it.badgeRim) it.badgeRim.spriteFrame = bcr;
            }
        }
        for (const jp of this.jumpPool) {
            if (rb) jp.robot.bodySprite.spriteFrame = rb;
            if (rm) jp.robot.armorSprite.spriteFrame = rm;
        }

        const pbg = this.frames.get('prop_btn_bg');
        if (pbg) {
            for (const sp of this.propBgBindings) {
                if (sp && sp.isValid) sp.spriteFrame = pbg;
            }
        }
        const pbo = this.frames.get('prop_badge_orange');
        if (pbo) {
            for (const sp of this.propBadgeBindings) {
                if (sp && sp.isValid) sp.spriteFrame = pbo;
            }
        }
        for (const b of this.propIconBindings) {
            const sf = this.frames.get(b.key);
            if (sf && b.sprite && b.sprite.isValid) {
                b.sprite.spriteFrame = sf;
            }
        }

        for (const cn of this.crystalPool) {
            if (cb) cn.baseSprite.spriteFrame = cb;
            if (cs) cn.specSprite.spriteFrame = cs;
        }
        for (const rn of this.runnerPool) {
            if (rb) rn.bodySprite.spriteFrame = rb;
            if (rm) rn.armorSprite.spriteFrame = rm;
            if (cb) rn.carryBase.spriteFrame = cb;
            if (cs) rn.carrySpec.spriteFrame = cs;
        }
    }

    private createDualRobotNode(parent: Node, name: string, size: number): DualRobotNode {
        const root = createUINode(name, parent, size, size);

        const bodyNode = createUINode(`${name}_Body`, root, size, size);
        const bodySprite = bodyNode.addComponent(Sprite);
        bodySprite.sizeMode = Sprite.SizeMode.CUSTOM;
        bodySprite.trim = false;
        const rb = this.frames.get('robot_body_base');
        if (rb) bodySprite.spriteFrame = rb;

        const armorNode = createUINode(`${name}_Armor`, root, size, size);
        const armorSprite = armorNode.addComponent(Sprite);
        armorSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        armorSprite.trim = false;
        const rm = this.frames.get('robot_armor_mask');
        if (rm) armorSprite.spriteFrame = rm;

        const carrySz = Math.round(size * 0.44);
        const carryRoot = createUINode(`${name}_Carry`, root, carrySz, carrySz);
        carryRoot.setPosition(Math.round(size * 0.34), Math.round(size * 0.38));
        carryRoot.active = false;

        const cBaseNode = createUINode(`${name}_CarryBase`, carryRoot, carrySz, carrySz);
        const carryBase = cBaseNode.addComponent(Sprite);
        carryBase.sizeMode = Sprite.SizeMode.CUSTOM;
        carryBase.trim = false;
        const cb = this.frames.get('crystal_tile_base');
        if (cb) carryBase.spriteFrame = cb;

        const cSpecNode = createUINode(`${name}_CarrySpec`, carryRoot, carrySz, carrySz);
        const carrySpec = cSpecNode.addComponent(Sprite);
        carrySpec.sizeMode = Sprite.SizeMode.CUSTOM;
        carrySpec.trim = false;
        const cs = this.frames.get('crystal_tile_specular');
        if (cs) carrySpec.spriteFrame = cs;

        return {
            root,
            bodySprite,
            armorSprite,
            bodyTf: bodyNode.getComponent(UITransform)!,
            armorTf: armorNode.getComponent(UITransform)!,
            carryRoot,
            carryBase,
            carrySpec,
            carryBaseTf: cBaseNode.getComponent(UITransform)!,
            carrySpecTf: cSpecNode.getComponent(UITransform)!,
        };
    }

    private resizeDualRobot(r: DualRobotNode, size: number): void {
        r.root.getComponent(UITransform)!.setContentSize(size, size);
        r.bodyTf.setContentSize(size, size);
        r.armorTf.setContentSize(size, size);
        const carrySz = Math.max(14, Math.round(size * 0.44));
        r.carryRoot.setPosition(Math.round(size * 0.34), Math.round(size * 0.38));
        r.carryBaseTf.setContentSize(carrySz, carrySz);
        r.carrySpecTf.setContentSize(carrySz, carrySz);
    }

    private buildSlots(): void {
        const { slotW, slotH, slotCentersX } = this.layout;
        for (let i = 0; i < MAX_DOCK_SLOTS; i++) {
            const idx = i;
            const root = createUINode(`SlotV2_${i}`, this.slotsRoot, slotW, slotH);
            root.setPosition(slotCentersX[i], 0);

            const bgNode = createUINode(`SlotV2Bg_${i}`, root, slotW, slotH);
            const bgSprite = bgNode.addComponent(Sprite);
            bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            bgSprite.type = Sprite.Type.SLICED;

            const ringNode = createUINode(`SlotV2Ring_${i}`, root, slotW + 8, slotH + 8);
            const ringGfx = ringNode.addComponent(Graphics);

            const glowNode = createUINode(`SlotV2Glow_${i}`, root, Math.round(slotW * 0.86), 34);
            glowNode.setPosition(0, -12);
            const glowSprite = glowNode.addComponent(Sprite);
            glowSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            glowNode.active = false;

            const robotSize = Math.min(72, slotW - 22, slotH - 12);
            const robot = this.createDualRobotNode(root, `SlotV2Bot_${i}`, robotSize);
            robot.root.setPosition(0, 8);
            robot.root.active = false;

            const lockNode = createUINode(`SlotV2Lock_${i}`, root, 52, 52);
            lockNode.setPosition(0, 2);
            const lockSprite = lockNode.addComponent(Sprite);
            lockSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            lockNode.active = false;

            const lockBadgeSz = 30;
            const lockBadgeNode = createUINode(`SlotV2LockBadge_${i}`, root, lockBadgeSz, lockBadgeSz);
            lockBadgeNode.setPosition(slotW / 2 - 11, slotH / 2 - 11);

            const lockBadgeBgNode = createUINode(`SlotV2LockBadgeBg_${i}`, lockBadgeNode, lockBadgeSz, lockBadgeSz);
            const lockBadgeSprite = lockBadgeBgNode.addComponent(Sprite);
            lockBadgeSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            const lBadgeSf = this.frames.get('prop_badge_orange');
            if (lBadgeSf) lockBadgeSprite.spriteFrame = lBadgeSf;
            this.propBadgeBindings.push(lockBadgeSprite);

            const lockBadgePillNode = createUINode(`SlotV2LockPill_${i}`, lockBadgeNode, 52, 26);
            const lockBadgePillGfx = lockBadgePillNode.addComponent(Graphics);
            drawBadgeVideoPill(lockBadgePillGfx, 50, 24);
            lockBadgePillNode.active = false;

            const lockBadgeLabel = createLabel(
                `SlotV2LockCount_${i}`,
                lockBadgeNode,
                '',
                19,
                '#FFFFFF',
                true,
                lockBadgeSz + 10,
                lockBadgeSz
            );
            UIKit.bindFont(lockBadgeLabel, 'rajdhani_bold');
            lockBadgeLabel.enableOutline = true;
            lockBadgeLabel.outlineColor = new Color(124, 45, 18, 235);
            lockBadgeLabel.outlineWidth = 2.0;

            const lockBadgeVideoNode = createUINode(`SlotV2LockVideo_${i}`, lockBadgeNode, 18, 18);
            const lockBadgeVideoGfx = lockBadgeVideoNode.addComponent(Graphics);
            drawBadgePlayTriangle(lockBadgeVideoGfx, 10);
            lockBadgeVideoNode.active = false;
            lockBadgeNode.active = false;

            const label = createLabel(`SlotV2Lbl_${i}`, root, '', 14, Colors.textMain, true, slotW - 6, 22);
            label.node.setPosition(0, -Math.min(33, Math.round(slotH / 2) - 7));
            label.enableOutline = true;
            label.outlineColor = new Color(11, 18, 36, 235);
            label.outlineWidth = 2.4;
            UIKit.bindFont(label, 'rajdhani_bold');

            const button = root.addComponent(Button);
            button.transition = Button.Transition.SCALE;
            button.zoomScale = 0.94;
            root.on(Button.EventType.CLICK, () => this.onSlotClick(idx));

            this.slotViews.push({
                root,
                bgSprite,
                glowSprite,
                robot,
                lockSprite,
                lockBadgeNode,
                lockBadgeSprite,
                lockBadgePillGfx,
                lockBadgeLabel,
                lockBadgeVideoGfx,
                ringGfx,
                label,
                button,
            });
        }
    }

    private buildQueues(): void {
        const { queueCardW, queueH, queueCentersX, queueRowYs, queueRobotSizes, queueDepthPillY } = this.layout;
        const laneG = this.queueLaneGfx;
        laneG.clear();
        for (let col = 0; col < 4; col++) {
            const cx = queueCentersX[col];
            const lw = queueCardW - 6;
            const lh = queueH - 4;
            laneG.fillColor = new Color(255, 255, 255, 88);
            laneG.roundRect(cx - lw / 2, -lh / 2, lw, lh, 24);
            laneG.fill();
            laneG.strokeColor = new Color(148, 178, 214, 115);
            laneG.lineWidth = 1.5;
            laneG.roundRect(cx - lw / 2, -lh / 2, lw, lh, 24);
            laneG.stroke();
        }

        for (let col = 0; col < 4; col++) {
            const colIdx = col;
            const root = createUINode(`QueueV2_${col}`, this.queueRoot, queueCardW, queueH);
            root.setPosition(queueCentersX[col], 0);

            // Build back-to-front (depth 3 -> 0) so front robot always renders on top
            const items: QueueStackItemView[] = new Array(4);
            for (let d = 3; d >= 0; d--) {
                const sz = queueRobotSizes[d];
                const itemRoot = createUINode(`QueueV2Item_${col}_${d}`, root, sz + 20, sz + 20);
                itemRoot.setPosition(0, queueRowYs[d]);
                const opacity = itemRoot.addComponent(UIOpacity);

                const discNode = createUINode(`QueueV2Disc_${col}_${d}`, itemRoot, sz + 24, sz + 24);
                const discGfx = discNode.addComponent(Graphics);

                const robot = this.createDualRobotNode(itemRoot, `QueueV2Bot_${col}_${d}`, sz);
                robot.root.active = false;

                const blindSz = Math.round(sz * 0.90);
                const blindNode = createUINode(`QueueV2Blind_${col}_${d}`, itemRoot, blindSz, blindSz);
                const blindSprite = blindNode.addComponent(Sprite);
                blindSprite.sizeMode = Sprite.SizeMode.CUSTOM;
                blindNode.active = false;

                const bSz = d === 0 ? 38 : d === 1 ? 30 : d === 2 ? 26 : 24;
                const fontSz = d === 0 ? 20 : d === 1 ? 16 : d === 2 ? 15 : 14;
                const xFactor = d === 0 ? 0.42 : d === 1 ? 0.46 : d === 2 ? 0.50 : 0.54;
                const yFactor = d === 0 ? 0.22 : d === 1 ? 0.16 : d === 2 ? 0.14 : 0.12;
                const badgeRoot = createUINode(`QueueV2Badge_${col}_${d}`, itemRoot, bSz, bSz);
                badgeRoot.setPosition(Math.round(sz * xFactor), -Math.round(sz * yFactor));
                const badgeTf = badgeRoot.getComponent(UITransform)!;

                const bfNode = createUINode(`QueueV2BadgeFill_${col}_${d}`, badgeRoot, bSz, bSz);
                const badgeFill = bfNode.addComponent(Sprite);
                badgeFill.sizeMode = Sprite.SizeMode.CUSTOM;
                const badgeFillTf = bfNode.getComponent(UITransform)!;

                const brNode = createUINode(`QueueV2BadgeRim_${col}_${d}`, badgeRoot, bSz, bSz);
                const badgeRim = brNode.addComponent(Sprite);
                badgeRim.sizeMode = Sprite.SizeMode.CUSTOM;
                const badgeRimTf = brNode.getComponent(UITransform)!;

                const badgeLabel = createLabel(
                    `QueueV2BadgeTxt_${col}_${d}`,
                    badgeRoot,
                    '',
                    fontSz,
                    '#FFFFFF',
                    true,
                    bSz + 4,
                    bSz + 4
                );
                badgeLabel.lineHeight = fontSz + 2;
                const badgeLabelTf = badgeLabel.node.getComponent(UITransform)!;
                UIKit.bindFont(badgeLabel, 'rajdhani_bold');
                badgeRoot.active = false;

                itemRoot.active = false;
                items[d] = {
                    root: itemRoot,
                    opacity,
                    discGfx,
                    robot,
                    blindSprite,
                    blindTf: blindNode.getComponent(UITransform)!,
                    badgeRoot,
                    badgeFill,
                    badgeRim,
                    badgeLabel,
                    badgeTf,
                    badgeFillTf,
                    badgeRimTf,
                    badgeLabelTf,
                };
            }

            // Linked-pair wait pill centered at depth 0
            const waitRoot = createUINode(`QueueV2Wait_${col}`, root, 96, 36);
            waitRoot.setPosition(0, queueRowYs[0]);
            const waitGfxNode = createUINode(`QueueV2WaitBg_${col}`, waitRoot, 96, 36);
            const waitGfx = waitGfxNode.addComponent(Graphics);
            waitGfx.fillColor = new Color(15, 23, 42, 224);
            waitGfx.roundRect(-44, -15, 88, 30, 15);
            waitGfx.fill();
            waitGfx.strokeColor = new Color(251, 191, 36, 240);
            waitGfx.lineWidth = 2;
            waitGfx.roundRect(-44, -15, 88, 30, 15);
            waitGfx.stroke();
            createLabel(`QueueV2WaitTxt_${col}`, waitRoot, '待联动', 15, '#FDE047', true, 84, 24);
            waitRoot.active = false;

            // +N remaining depth pill at bottom of column
            const pillW = 68;
            const pillH = this.layout.depthPillH;
            const depthPillNode = createUINode(`QueueV2DepthPill_${col}`, root, pillW, pillH);
            depthPillNode.setPosition(0, queueDepthPillY);
            const depthPillGfx = depthPillNode.addComponent(Graphics);
            depthPillGfx.clear();

            const depthLabel = createLabel(`QueueV2Depth_${col}`, root, '', 18, '#FEF08A', true, pillW, pillH);
            depthLabel.lineHeight = 22;
            depthLabel.node.setPosition(0, queueDepthPillY);
            depthLabel.node.active = false;
            UIKit.bindFont(depthLabel, 'rajdhani_bold');

            const button = root.addComponent(Button);
            button.transition = Button.Transition.SCALE;
            button.zoomScale = 0.95;
            root.on(Button.EventType.CLICK, () => this.onQueueClick(colIdx));

            this.queueViews.push({
                root,
                items,
                waitRoot,
                depthPillGfx,
                depthLabel,
                button,
            });
        }
    }

    private ensureJumpPool(count: number): void {
        while (this.jumpPool.length < count) {
            const idx = this.jumpPool.length;
            const root = createUINode(`JumpBot_${idx}`, this.jumpLayer, 120, 120);
            const discNode = createUINode(`JumpBotDisc_${idx}`, root, 120, 120);
            const discGfx = discNode.addComponent(Graphics);
            const robot = this.createDualRobotNode(root, `JumpBotSprite_${idx}`, 86);
            root.active = false;
            this.jumpPool.push({ root, discGfx, robot });
        }
    }

    private ensureCrystalPool(count: number): void {
        const cb = this.frames.get('crystal_tile_base');
        const cs = this.frames.get('crystal_tile_specular');
        while (this.crystalPool.length < count) {
            const idx = this.crystalPool.length;
            const root = createUINode(`Crystal_${idx}`, this.crystalLayer, 40, 40);
            const baseNode = createUINode(`CrystalBase_${idx}`, root, 40, 40);
            const baseSprite = baseNode.addComponent(Sprite);
            baseSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            baseSprite.trim = false;
            if (cb) baseSprite.spriteFrame = cb;
            const specNode = createUINode(`CrystalSpec_${idx}`, root, 40, 40);
            const specSprite = specNode.addComponent(Sprite);
            specSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            specSprite.trim = false;
            if (cs) specSprite.spriteFrame = cs;
            root.active = false;
            this.crystalPool.push({
                root,
                baseSprite,
                specSprite,
                tf: root.getComponent(UITransform)!,
                baseTf: baseNode.getComponent(UITransform)!,
                specTf: specNode.getComponent(UITransform)!,
            });
        }
    }

    private ensureRunnerPool(count: number): void {
        while (this.runnerPool.length < count) {
            const idx = this.runnerPool.length;
            const r = this.createDualRobotNode(this.runnerLayer, `Runner_${idx}`, 36);
            r.root.active = false;
            this.runnerPool.push(r);
        }
    }

    /**
     * 非对局期间分帧预热晶核/小车/跳槽对象池，避免首次进入 16×16/18×18 大棋盘时单帧创建近千节点。
     */
    public prewarmPoolsStep(crystalTarget = 324, batchSize = 36): boolean {
        if (!this.ready) return false;
        if (this.crystalPool.length < crystalTarget) {
            this.ensureCrystalPool(Math.min(crystalTarget, this.crystalPool.length + batchSize));
            return false;
        }
        if (this.runnerPool.length < 12) {
            this.ensureRunnerPool(12);
            this.ensureJumpPool(4);
        }
        return true;
    }

    public sync(
        board: TransportBoard,
        magnetSelectMode: boolean,
        pulsePhase: number,
        isTutorial: boolean,
        extraStock: number
    ): void {
        if (!this.ready) return;
        this.setVisible(true);

        // 1. Dynamic grid lines + ice frost + magnet beams
        board.drawBoardOverlay(this.gridOverlayGfx, this.fxOverlayGfx);

        // 2. Pooled 2-layer tintable crystal tiles
        this.ensureCrystalPool(board.cells.length);
        const gemSize = Math.max(12, Math.round(board.cellSize * 0.94));
        for (let i = 0; i < this.crystalPool.length; i++) {
            const node = this.crystalPool[i];
            if (i >= board.cells.length) {
                node.root.active = false;
                continue;
            }
            const cell = board.cells[i];
            if (cell.state === 'removed') {
                node.root.active = false;
                continue;
            }
            node.root.active = true;
            const pos = board.getCellWorldPos(cell);
            node.root.setPosition(pos.x, pos.y);
            node.tf.setContentSize(gemSize, gemSize);
            node.baseTf.setContentSize(gemSize, gemSize);
            node.specTf.setContentSize(gemSize, gemSize);
            node.baseSprite.color = safeColor(cell.colorHex);
        }

        // 3. Pooled 2-layer tintable runner rovers
        this.ensureRunnerPool(board.runners.length);
        const rSize = Math.max(24, Math.round(board.cellSize * 0.92));
        for (let i = 0; i < this.runnerPool.length; i++) {
            const rn = this.runnerPool[i];
            if (i >= board.runners.length) {
                rn.root.active = false;
                continue;
            }
            const runner = board.runners[i];
            rn.root.active = true;
            rn.root.setPosition(runner.x, runner.y);
            this.resizeDualRobot(rn, rSize);
            const c = safeColor(runner.colorHex);
            rn.armorSprite.color = c;
            rn.carryRoot.active = runner.carrying;
            if (runner.carrying) {
                rn.carryBase.color = c;
            }
        }

        // 4. 6 Full-width slots (ZERO yellow link line between slots!)
        const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 7.5);
        const flyingIds = new Set<number>();
        for (const j of this.activeJumps) {
            flyingIds.add(j.dockBotId);
        }
        for (let i = 0; i < MAX_DOCK_SLOTS; i++) {
            const sv = this.slotViews[i];
            sv.ringGfx.clear();

            if (i >= board.maxSlots) {
                sv.glowSprite.node.active = false;
                sv.robot.root.active = false;
                sv.robot.root.setScale(1, 1, 1);
                sv.lockSprite.node.active = true;
                sv.label.node.active = false;

                const lBadge = resolveLockedSlotBadgeState(extraStock, isTutorial);
                sv.lockBadgeNode.active = lBadge.visible;
                if (lBadge.visible) {
                    const { slotW, slotH } = this.layout;
                    if (lBadge.mode === 'video') {
                        sv.lockBadgeNode.setPosition(slotW / 2 - 22, slotH / 2 - 10);
                        sv.lockBadgeSprite.node.active = false;
                        sv.lockBadgePillGfx.node.active = true;
                        drawBadgeVideoPill(sv.lockBadgePillGfx, 50, 24);
                        sv.lockBadgeVideoGfx.node.active = true;
                        sv.lockBadgeVideoGfx.node.setPosition(-15, 0);
                        drawBadgePlayTriangle(sv.lockBadgeVideoGfx, 10);
                        sv.lockBadgeLabel.node.active = true;
                        sv.lockBadgeLabel.node.setPosition(7, 0);
                        sv.lockBadgeLabel.string = lBadge.text || '广告';
                        sv.lockBadgeLabel.fontSize = 12;
                        sv.lockBadgeLabel.lineHeight = 14;
                    } else {
                        sv.lockBadgeNode.setPosition(slotW / 2 - 11, slotH / 2 - 11);
                        sv.lockBadgePillGfx.node.active = false;
                        sv.lockBadgeSprite.node.active = true;
                        sv.lockBadgeVideoGfx.node.active = false;
                        sv.lockBadgeLabel.node.active = true;
                        sv.lockBadgeLabel.node.setPosition(0, 0);
                        sv.lockBadgeLabel.string = lBadge.text;
                        sv.lockBadgeLabel.fontSize = lBadge.text.length >= 2 ? 17 : 19;
                        sv.lockBadgeLabel.lineHeight = 20;
                    }
                }
                sv.button.interactable = !isTutorial;
                continue;
            }

            sv.lockSprite.node.active = false;
            sv.lockBadgeNode.active = false;
            const docked = board.slots[i];
            if (docked) {
                const isFlying = flyingIds.has(docked.id);
                const isMagCandidate = magnetSelectMode && docked.dispatchLeft > 0 && !isFlying;
                const slotCol = safeColor(docked.colorHex);
                const hw = this.layout.slotW / 2 - 1;
                const hh = this.layout.slotH / 2 - 1;

                if (isFlying) {
                    sv.glowSprite.node.active = false;
                    sv.robot.root.active = false;
                    sv.label.node.active = false;
                    sv.button.interactable = false;
                    // Subtle landing target outline
                    sv.ringGfx.strokeColor = new Color(slotCol.r, slotCol.g, slotCol.b, 125);
                    sv.ringGfx.lineWidth = 2;
                    sv.ringGfx.roundRect(-hw, -hh, hw * 2, hh * 2, 16);
                    sv.ringGfx.stroke();
                    continue;
                }

                sv.glowSprite.node.active = true;
                sv.glowSprite.color = new Color(slotCol.r, slotCol.g, slotCol.b, 255);
                sv.glowSprite.node.setScale(1.0, 1.0, 1);
                sv.robot.root.active = true;
                sv.robot.armorSprite.color = slotCol;

                // Landing bounce squash-and-stretch
                const bt = this.slotBounceTimers[i];
                if (bt > 0) {
                    const u = 1 - bt / 0.14;
                    const wave = Math.sin(u * Math.PI);
                    sv.robot.root.setScale(1 + 0.16 * wave, 1 - 0.14 * wave, 1);
                } else {
                    sv.robot.root.setScale(1, 1, 1);
                }

                const lightSlot = isLightColor(docked.colorHex);
                sv.label.node.active = true;
                sv.label.string = `×${docked.remaining}`;
                sv.label.color = lightSlot ? safeColor('#0F172A') : safeColor('#FFFFFF');
                sv.label.outlineColor = lightSlot ? new Color(255, 255, 255, 235) : new Color(11, 18, 36, 240);
                sv.button.interactable = isMagCandidate;

                // Colored slot rounded backdrop + crisp frame (matches queue color discs)
                sv.ringGfx.fillColor = new Color(slotCol.r, slotCol.g, slotCol.b, 212);
                sv.ringGfx.roundRect(-hw + 2.5, -hh + 2.5, (hw - 2.5) * 2, (hh - 2.5) * 2, 13);
                sv.ringGfx.fill();

                if (isMagCandidate) {
                    sv.ringGfx.strokeColor = new Color(253, 224, 71, Math.round(180 + 75 * pulse));
                    sv.ringGfx.lineWidth = 3.5 + 1.2 * pulse;
                    sv.ringGfx.roundRect(-hw - 3, -hh - 3, (hw + 3) * 2, (hh + 3) * 2, 16);
                    sv.ringGfx.stroke();
                } else {
                    sv.ringGfx.strokeColor = lightSlot ? new Color(30, 41, 59, 235) : slotCol;
                    sv.ringGfx.lineWidth = 3.2;
                    sv.ringGfx.roundRect(-hw, -hh, hw * 2, hh * 2, 16);
                    sv.ringGfx.stroke();
                    if (!lightSlot) {
                        sv.ringGfx.strokeColor = new Color(255, 255, 255, 165);
                        sv.ringGfx.lineWidth = 1.4;
                        sv.ringGfx.roundRect(-hw + 2.5, -hh + 2.5, (hw - 2.5) * 2, (hh - 2.5) * 2, 13);
                        sv.ringGfx.stroke();
                    }
                }
            } else {
                sv.glowSprite.node.active = false;
                sv.robot.root.active = false;
                sv.robot.root.setScale(1, 1, 1);
                sv.label.node.active = false;
                sv.button.interactable = false;
            }
        }

        // 5. Floating 4-column vertical shrinking robot stacks (Option B)
        const { queueCentersX, queueRowYs, queueRobotSizes, queueDepthPillY } = this.layout;
        const emptySlots = board.slots.filter((s) => s === null).length;
        const liveYs: number[][] = [
            [queueRowYs[0], queueRowYs[1], queueRowYs[2], queueRowYs[3]],
            [queueRowYs[0], queueRowYs[1], queueRowYs[2], queueRowYs[3]],
            [queueRowYs[0], queueRowYs[1], queueRowYs[2], queueRowYs[3]],
            [queueRowYs[0], queueRowYs[1], queueRowYs[2], queueRowYs[3]],
        ];

        for (let colIdx = 0; colIdx < this.queueViews.length; colIdx++) {
            const qv = this.queueViews[colIdx];
            const q = board.queues[colIdx];
            qv.depthPillGfx.clear();

            if (!q || q.length === 0) {
                qv.root.active = false;
                continue;
            }
            qv.root.active = true;

            const advT = this.colAdvanceTimers[colIdx];
            const advancing = advT >= 0;
            const advU = advancing ? Math.min(1, advT / 0.18) : 1;
            const advEase = 1 - Math.pow(1 - advU, 3);
            const revealMys = advancing && this.colRevealMystery[colIdx];

            const front = q[0];
            if (!front) {
                qv.waitRoot.active = true;
                qv.button.interactable = false;
            } else {
                qv.waitRoot.active = false;
                qv.button.interactable = true;
            }

            const isLinkedFront = Boolean(front && front.linkId > 0);
            const partnerReady =
                isLinkedFront &&
                emptySlots >= 2 &&
                board.queues.some((other, oi) => oi !== colIdx && other[0] && other[0].linkId === front!.linkId);
            const canTapFront = Boolean(front && (isLinkedFront ? partnerReady : emptySlots >= 1));

            for (let d = 0; d < 4; d++) {
                const itView = qv.items[d];
                const item = q[d];
                if (!item) {
                    itView.root.active = false;
                    continue;
                }
                itView.root.active = true;

                let curY = queueRowYs[d];
                let curSize = queueRobotSizes[d];
                let curOp = 255;

                if (advancing) {
                    if (d < 3) {
                        const fromY = queueRowYs[d + 1];
                        const fromSize = queueRobotSizes[d + 1];
                        curY = fromY + (queueRowYs[d] - fromY) * advEase;
                        curSize = fromSize + (queueRobotSizes[d] - fromSize) * advEase;
                    } else {
                        const fromY = queueRowYs[3] - 26;
                        const fromSize = queueRobotSizes[3] * 0.55;
                        curY = fromY + (queueRowYs[3] - fromY) * advEase;
                        curSize = fromSize + (queueRobotSizes[3] - fromSize) * advEase;
                        curOp = Math.round(255 * advEase);
                    }
                }

                liveYs[colIdx][d] = curY;
                itView.root.setPosition(0, curY);
                itView.opacity.opacity = curOp;

                // Mystery horizontal flip-reveal when sliding into depth 0
                let showAsMystery = item.mystery;
                let flipScaleX = 1;
                if (d === 0 && revealMys) {
                    if (advU < 0.5) {
                        showAsMystery = true;
                        flipScaleX = Math.max(0.05, 1 - advU * 2);
                    } else {
                        showAsMystery = false;
                        flipScaleX = Math.max(0.05, (advU - 0.5) * 2);
                    }
                }
                itView.root.setScale(flipScaleX, 1, 1);

                const pulseAlpha = d === 0 && canTapFront ? 120 + 135 * pulse : 0;
                drawColorDisc(itView.discGfx, curSize, item.colorHex, showAsMystery, d === 0, pulseAlpha);

                if (showAsMystery) {
                    itView.robot.root.active = false;
                    itView.blindSprite.node.active = true;
                    const bSz = Math.round(curSize * 0.90);
                    itView.blindTf.setContentSize(bSz, bSz);
                    if (itView.badgeRoot) itView.badgeRoot.active = false;
                } else {
                    itView.blindSprite.node.active = false;
                    itView.robot.root.active = true;
                    this.resizeDualRobot(itView.robot, curSize);
                    itView.robot.armorSprite.color = safeColor(item.colorHex);

                    itView.badgeRoot.active = true;
                    const targetBSz = d === 0 ? 38 : d === 1 ? 30 : d === 2 ? 26 : 24;
                    const bSz = advancing
                        ? Math.max(20, Math.round(targetBSz * (curSize / Math.max(1, queueRobotSizes[d]))))
                        : targetBSz;
                    const fontSz = d === 0 ? 20 : d === 1 ? 16 : d === 2 ? 15 : 14;
                    const xFactor = d === 0 ? 0.42 : d === 1 ? 0.46 : d === 2 ? 0.50 : 0.54;
                    const yFactor = d === 0 ? 0.22 : d === 1 ? 0.16 : d === 2 ? 0.14 : 0.12;
                    itView.badgeRoot.setPosition(Math.round(curSize * xFactor), -Math.round(curSize * yFactor));
                    itView.badgeTf.setContentSize(bSz, bSz);
                    itView.badgeFillTf.setContentSize(bSz, bSz);
                    itView.badgeRimTf.setContentSize(bSz, bSz);
                    itView.badgeLabelTf.setContentSize(bSz + 4, bSz + 4);
                    itView.badgeLabel.fontSize = fontSz;
                    itView.badgeLabel.lineHeight = fontSz + 2;
                    itView.badgeFill.color = safeColor(item.colorHex);
                    const light = isLightColor(item.colorHex);
                    itView.badgeRim.color = safeColor(light ? '#1E293B' : '#FFFFFF');
                    itView.badgeLabel.string = `${item.capacity}`;
                    itView.badgeLabel.color = safeColor(light ? '#0F172A' : '#FFFFFF');
                }
            }

            // Show dark-slate +N pill at bottom of column when more than 4 items remain
            const extraCount = q.length > 4 ? q.slice(4).filter((it) => it !== null).length : 0;
            if (extraCount > 0) {
                const pw = 68;
                const ph = this.layout.depthPillH;
                qv.depthPillGfx.fillColor = new Color(11, 21, 44, 245);
                qv.depthPillGfx.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2);
                qv.depthPillGfx.fill();
                qv.depthPillGfx.strokeColor = new Color(147, 197, 253, 225);
                qv.depthPillGfx.lineWidth = 1.8;
                qv.depthPillGfx.roundRect(-pw / 2, -ph / 2, pw, ph, ph / 2);
                qv.depthPillGfx.stroke();
                qv.depthLabel.node.active = true;
                qv.depthLabel.node.setPosition(0, queueDepthPillY);
                qv.depthLabel.string = `+${extraCount}`;
            } else {
                qv.depthLabel.node.active = false;
            }
        }

        // 6. Golden energy chains + double-ring lock clasps between linked adjacent columns (live animated Y!)
        const lg = this.queueLinksGfx;
        lg.clear();
        for (let d = 0; d < 4; d++) {
            const discR = queueRobotSizes[d] * (d === 0 ? 0.52 : 0.50);
            for (let colIdx = 0; colIdx < board.queues.length - 1; colIdx++) {
                const a = board.queues[colIdx][d];
                const b = board.queues[colIdx + 1][d];
                if (!a || !b || a.linkId <= 0 || a.linkId !== b.linkId) continue;

                const ax = queueCentersX[colIdx] + discR * 0.72;
                const bx = queueCentersX[colIdx + 1] - discR * 0.72;
                const ay = liveYs[colIdx][d];
                const by = liveYs[colIdx + 1][d];
                const mx = (ax + bx) * 0.5;
                const my = (ay + by) * 0.5;

                lg.strokeColor = new Color(250, 204, 21, 245);
                lg.lineWidth = d === 0 ? 4.5 : 3.2;
                lg.moveTo(ax, ay);
                lg.lineTo(bx, by);
                lg.stroke();

                const cw = d === 0 ? 22 : 16;
                const ch = d === 0 ? 14 : 11;
                lg.fillColor = new Color(15, 23, 42, 255);
                lg.roundRect(mx - cw / 2, my - ch / 2, cw, ch, ch / 2);
                lg.fill();
                lg.strokeColor = new Color(253, 224, 71, 255);
                lg.lineWidth = d === 0 ? 2.2 : 1.6;
                lg.roundRect(mx - cw / 2, my - ch / 2, cw, ch, ch / 2);
                lg.stroke();
                lg.fillColor = new Color(253, 224, 71, 255);
                lg.circle(mx - cw * 0.22, my, d === 0 ? 2.2 : 1.6);
                lg.fill();
                lg.circle(mx + cw * 0.22, my, d === 0 ? 2.2 : 1.6);
                lg.fill();
            }
        }

        // 7. Parabolic jump-to-slot flying robots
        this.ensureJumpPool(this.activeJumps.length);
        const startSize = queueRobotSizes[0];
        const endSize = Math.min(72, this.layout.slotW - 22);
        const arcH = 85;
        for (let i = 0; i < this.jumpPool.length; i++) {
            const jp = this.jumpPool[i];
            if (i >= this.activeJumps.length) {
                jp.root.active = false;
                continue;
            }
            const j = this.activeJumps[i];
            jp.root.active = true;
            const u = Math.max(0, Math.min(1, j.elapsed / j.duration));
            const e = 1 - Math.pow(1 - u, 2.2);
            const x = j.startX + (j.endX - j.startX) * e;
            const baseLineY = j.startY + (j.endY - j.startY) * e;
            const y = baseLineY + 4 * arcH * u * (1 - u);
            const sz = Math.round(startSize + (endSize - startSize) * e);

            // Takeoff stretch -> landing prep
            const stretch = Math.sin(u * Math.PI);
            jp.root.setPosition(x, y);
            jp.root.setScale(1 - 0.10 * stretch, 1 + 0.14 * stretch, 1);

            drawColorDisc(jp.discGfx, sz, j.colorHex, false, true, 0);
            this.resizeDualRobot(jp.robot, sz);
            jp.robot.armorSprite.color = safeColor(j.colorHex);
        }
    }
}
