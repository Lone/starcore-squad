import {
    Button,
    Color,
    Graphics,
    Label,
    Node,
    Sprite,
    SpriteFrame,
    UITransform,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { BundleLoader } from '../core/BundleLoader';
import { MAX_DOCK_SLOTS } from '../data/GameTypes';
import { Colors } from '../ui/Theme';
import { createLabel, createUINode } from '../ui/UIHelper';
import { UIKit } from '../ui/UIKit';
import { TransportBoard } from './TransportBoard';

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
    | 'queue_card_normal'
    | 'queue_card_active'
    | 'icon_chain_badge'
    | 'badge_count_circle'
    | 'badge_count_rim'
    | 'queue_dot_color'
    | 'queue_dot_mystery'
    | 'prop_btn_bg'
    | 'prop_badge_orange'
    | 'icon_prop_undo'
    | 'icon_prop_shuffle'
    | 'icon_prop_expand'
    | 'icon_prop_magnet'
    | 'icon_prop_speed';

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
    'queue_card_normal',
    'queue_card_active',
    'icon_chain_badge',
    'badge_count_circle',
    'badge_count_rim',
    'queue_dot_color',
    'queue_dot_mystery',
    'prop_btn_bg',
    'prop_badge_orange',
    'icon_prop_undo',
    'icon_prop_shuffle',
    'icon_prop_expand',
    'icon_prop_magnet',
    'icon_prop_speed',
];

const SLICED_INSETS: Partial<Record<GameplayUIKey, [number, number, number, number]>> = {
    panel_glass_blue: [32, 32, 32, 32],
    slot_cell_bg: [24, 24, 24, 24],
    queue_card_normal: [24, 24, 24, 24],
    queue_card_active: [24, 24, 24, 24],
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
    ringGfx: Graphics;
    label: Label;
    button: Button;
}

interface QueueView {
    root: Node;
    cardSprite: Sprite;
    chainSprite: Sprite;
    robot: DualRobotNode;
    blindSprite: Sprite;
    badgeRoot: Node;
    badgeFill: Sprite;
    badgeRim: Sprite;
    badgeLabel: Label;
    waitLabel: Label;
    dots: Array<{ root: Node; sprite: Sprite }>;
    depthLabel: Label;
    button: Button;
}

export interface RightPropBtnHandle {
    node: Node;
    badgeLabel: Label;
    ringGfx: Graphics;
    iconSprite: Sprite;
}

function safeColor(hex: string): Color {
    try {
        return new Color().fromHEX(hex || '#38BDF8');
    } catch {
        return new Color(56, 189, 248, 255);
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
    private queueBgSprite: Sprite;

    private crystalPool: DualCrystalNode[] = [];
    private runnerPool: DualRobotNode[] = [];
    private slotViews: SlotView[] = [];
    private queueViews: QueueView[] = [];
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
        const queueH = fullHeight >= 1380 ? 216 : 204;
        const slotsH = fullHeight >= 1380 ? 124 : 114;
        const bottomPad = Math.max(safeBottom, 24);
        const queueCenterY = -fullHeight / 2 + bottomPad + queueH / 2;
        const slotsCenterY = queueCenterY + queueH / 2 + 12 + slotsH / 2;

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

        // 4 full-width queue cards (no panel title, no column labels!)
        const qPadX = 16;
        const qGap = 10;
        const qCount = 4;
        const queueCardW = Math.floor((panelW - qPadX * 2 - qGap * (qCount - 1)) / qCount);
        const queueCardH = queueH - 24;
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

        // Layer 7: Full-width 4-column queue panel (NO panel title, NO column headers)
        this.queueRoot = createUINode('QueuePanelV2', parent, layout.panelW, layout.queueH);
        this.queueRoot.setPosition(0, layout.queueCenterY);
        const qBgNode = createUINode('QueueBg', this.queueRoot, layout.panelW, layout.queueH);
        this.queueBgSprite = qBgNode.addComponent(Sprite);
        this.queueBgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.queueBgSprite.type = Sprite.Type.SLICED;
        this.buildQueues();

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
            this.ready = loadedCount >= 20 && this.frames.has('board_ship_composite') && this.frames.has('robot_body_base');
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

        const badgeSz = 26;
        const badgeNode = createUINode(`${name}_Badge`, node, badgeSz, badgeSz);
        badgeNode.setPosition(w / 2 - 10, h / 2 - 8);
        const badgeSprite = badgeNode.addComponent(Sprite);
        badgeSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        const badgeSf = this.frames.get('prop_badge_orange');
        if (badgeSf) badgeSprite.spriteFrame = badgeSf;
        this.propBadgeBindings.push(badgeSprite);

        const badgeLabel = createLabel(
            `${name}_Count`,
            badgeNode,
            '',
            13,
            '#FFFFFF',
            true,
            badgeSz,
            badgeSz
        );
        UIKit.bindFont(badgeLabel, 'rajdhani_bold');

        const btn = node.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.92;
        node.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            onClick();
        });

        return { node, badgeLabel, ringGfx, iconSprite };
    }

    private applyStaticFrames(): void {
        const bs = this.frames.get('board_ship_composite');
        if (bs) this.boardShipSprite.spriteFrame = bs;

        const pg = this.frames.get('panel_glass_blue');
        if (pg) {
            this.slotsBgSprite.spriteFrame = pg;
            this.queueBgSprite.spriteFrame = pg;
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

        const qn = this.frames.get('queue_card_normal');
        const ch = this.frames.get('icon_chain_badge');
        const bb = this.frames.get('blind_box_cube');
        const bcf = this.frames.get('badge_count_circle');
        const bcr = this.frames.get('badge_count_rim');

        for (const qv of this.queueViews) {
            if (qn) qv.cardSprite.spriteFrame = qn;
            if (ch) qv.chainSprite.spriteFrame = ch;
            if (rb) qv.robot.bodySprite.spriteFrame = rb;
            if (rm) qv.robot.armorSprite.spriteFrame = rm;
            if (bb) qv.blindSprite.spriteFrame = bb;
            if (bcf) qv.badgeFill.spriteFrame = bcf;
            if (bcr) qv.badgeRim.spriteFrame = bcr;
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
        const cb = this.frames.get('crystal_tile_base');
        if (cb) carryBase.spriteFrame = cb;

        const cSpecNode = createUINode(`${name}_CarrySpec`, carryRoot, carrySz, carrySz);
        const carrySpec = cSpecNode.addComponent(Sprite);
        carrySpec.sizeMode = Sprite.SizeMode.CUSTOM;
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
            glowNode.setPosition(0, -18);
            const glowSprite = glowNode.addComponent(Sprite);
            glowSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            glowNode.active = false;

            const robotSize = Math.min(72, slotW - 22);
            const robot = this.createDualRobotNode(root, `SlotV2Bot_${i}`, robotSize);
            robot.root.setPosition(0, 8);
            robot.root.active = false;

            const lockNode = createUINode(`SlotV2Lock_${i}`, root, 50, 50);
            lockNode.setPosition(0, 6);
            const lockSprite = lockNode.addComponent(Sprite);
            lockSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            lockNode.active = false;

            const label = createLabel(`SlotV2Lbl_${i}`, root, '', 14, Colors.textMain, true, slotW - 6, 22);
            label.node.setPosition(0, -33);
            UIKit.bindFont(label, 'rajdhani_bold');

            const button = root.addComponent(Button);
            button.transition = Button.Transition.SCALE;
            button.zoomScale = 0.94;
            root.on(Button.EventType.CLICK, () => this.onSlotClick(idx));

            this.slotViews.push({ root, bgSprite, glowSprite, robot, lockSprite, ringGfx, label, button });
        }
    }

    private buildQueues(): void {
        const { queueCardW, queueCardH, queueCentersX } = this.layout;
        for (let col = 0; col < 4; col++) {
            const colIdx = col;
            const root = createUINode(`QueueV2_${col}`, this.queueRoot, queueCardW, queueCardH);
            root.setPosition(queueCentersX[col], 0);

            const cardNode = createUINode(`QueueV2Card_${col}`, root, queueCardW, queueCardH);
            const cardSprite = cardNode.addComponent(Sprite);
            cardSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            cardSprite.type = Sprite.Type.SLICED;

            const chainNode = createUINode(`QueueV2Chain_${col}`, root, 36, 36);
            chainNode.setPosition(queueCardW / 2 - 22, queueCardH / 2 - 22);
            const chainSprite = chainNode.addComponent(Sprite);
            chainSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            chainNode.active = false;

            const botSize = Math.min(110, queueCardW - 36);
            const robot = this.createDualRobotNode(root, `QueueV2Bot_${col}`, botSize);
            robot.root.setPosition(0, 22);

            const blindSize = Math.min(98, queueCardW - 44);
            const blindNode = createUINode(`QueueV2Blind_${col}`, root, blindSize, blindSize);
            blindNode.setPosition(0, 22);
            const blindSprite = blindNode.addComponent(Sprite);
            blindSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            blindNode.active = false;

            const badgeSize = 38;
            const badgeRoot = createUINode(`QueueV2Badge_${col}`, root, badgeSize, badgeSize);
            badgeRoot.setPosition(Math.round(queueCardW * 0.25), -14);
            const bfNode = createUINode(`QueueV2BadgeFill_${col}`, badgeRoot, badgeSize, badgeSize);
            const badgeFill = bfNode.addComponent(Sprite);
            badgeFill.sizeMode = Sprite.SizeMode.CUSTOM;
            const brNode = createUINode(`QueueV2BadgeRim_${col}`, badgeRoot, badgeSize, badgeSize);
            const badgeRim = brNode.addComponent(Sprite);
            badgeRim.sizeMode = Sprite.SizeMode.CUSTOM;
            const badgeLabel = createLabel(`QueueV2BadgeTxt_${col}`, badgeRoot, '', 20, '#FFFFFF', true, badgeSize, badgeSize);
            UIKit.bindFont(badgeLabel, 'rajdhani_bold');

            const waitLabel = createLabel(`QueueV2Wait_${col}`, root, '待联动', 16, '#FBBF24', true, queueCardW - 12, 26);
            waitLabel.node.setPosition(0, 18);
            waitLabel.node.active = false;

            // Horizontal row of 3 circular preview dots (NO mini robots, NO numbers on ?)
            const dots: Array<{ root: Node; sprite: Sprite }> = [];
            const dotSz = 32;
            const dotGap = 8;
            const dotStartX = -((3 - 1) * (dotSz + dotGap)) / 2;
            for (let d = 0; d < 3; d++) {
                const dNode = createUINode(`QueueV2Dot_${col}_${d}`, root, dotSz, dotSz);
                dNode.setPosition(dotStartX + d * (dotSz + dotGap), -queueCardH / 2 + 28);
                const dSp = dNode.addComponent(Sprite);
                dSp.sizeMode = Sprite.SizeMode.CUSTOM;
                dNode.active = false;
                dots.push({ root: dNode, sprite: dSp });
            }

            const depthLabel = createLabel(`QueueV2Depth_${col}`, root, '', 12, '#CBD5E1', true, 40, 18);
            depthLabel.node.setPosition(-queueCardW / 2 + 24, queueCardH / 2 - 18);
            depthLabel.node.active = false;
            UIKit.bindFont(depthLabel, 'rajdhani_bold');

            const button = root.addComponent(Button);
            button.transition = Button.Transition.SCALE;
            button.zoomScale = 0.94;
            root.on(Button.EventType.CLICK, () => this.onQueueClick(colIdx));

            this.queueViews.push({
                root,
                cardSprite,
                chainSprite,
                robot,
                blindSprite,
                badgeRoot,
                badgeFill,
                badgeRim,
                badgeLabel,
                waitLabel,
                dots,
                depthLabel,
                button,
            });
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
            if (cb) baseSprite.spriteFrame = cb;
            const specNode = createUINode(`CrystalSpec_${idx}`, root, 40, 40);
            const specSprite = specNode.addComponent(Sprite);
            specSprite.sizeMode = Sprite.SizeMode.CUSTOM;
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
        const gemSize = Math.max(12, Math.round(board.cellSize * 0.90));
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
        for (let i = 0; i < MAX_DOCK_SLOTS; i++) {
            const sv = this.slotViews[i];
            sv.ringGfx.clear();

            if (i >= board.maxSlots) {
                sv.glowSprite.node.active = false;
                sv.robot.root.active = false;
                sv.lockSprite.node.active = true;
                sv.label.node.active = !isTutorial;
                sv.label.string = extraStock > 0 ? '解锁' : '广告解锁';
                sv.label.color = safeColor(extraStock > 0 ? '#E9D5FF' : '#FDE047');
                sv.button.interactable = !isTutorial;
                continue;
            }

            sv.lockSprite.node.active = false;
            const docked = board.slots[i];
            if (docked) {
                const isMagCandidate = magnetSelectMode && docked.dispatchLeft > 0;
                sv.glowSprite.node.active = true;
                sv.glowSprite.color = safeColor(docked.colorHex);
                sv.robot.root.active = true;
                sv.robot.armorSprite.color = safeColor(docked.colorHex);
                sv.label.node.active = true;
                sv.label.string = `×${docked.remaining}`;
                sv.label.color = safeColor(Colors.textMain);
                sv.button.interactable = isMagCandidate;

                if (isMagCandidate) {
                    const hw = this.layout.slotW / 2 + 2;
                    const hh = this.layout.slotH / 2 + 2;
                    sv.ringGfx.strokeColor = new Color(253, 224, 71, Math.round(180 + 75 * pulse));
                    sv.ringGfx.lineWidth = 3.5 + 1.2 * pulse;
                    sv.ringGfx.roundRect(-hw, -hh, hw * 2, hh * 2, 16);
                    sv.ringGfx.stroke();
                }
            } else {
                sv.glowSprite.node.active = false;
                sv.robot.root.active = false;
                sv.label.node.active = false;
                sv.button.interactable = false;
            }
        }

        // 5. 4 Full-width queue columns (NO panel title, NO column headers!)
        const qNormal = this.frames.get('queue_card_normal');
        const qActive = this.frames.get('queue_card_active');
        const dotColorSf = this.frames.get('queue_dot_color');
        const dotMysSf = this.frames.get('queue_dot_mystery');
        const emptySlots = board.slots.filter((s) => s === null).length;

        for (let colIdx = 0; colIdx < this.queueViews.length; colIdx++) {
            const qv = this.queueViews[colIdx];
            const q = board.queues[colIdx];
            if (!q || q.length === 0) {
                qv.root.active = false;
                continue;
            }
            qv.root.active = true;

            const front = q[0];
            if (!front) {
                if (qNormal) qv.cardSprite.spriteFrame = qNormal;
                qv.chainSprite.node.active = false;
                qv.robot.root.active = false;
                qv.blindSprite.node.active = false;
                qv.badgeRoot.active = false;
                qv.waitLabel.node.active = true;
                qv.button.interactable = false;
            } else {
                qv.waitLabel.node.active = false;
                qv.button.interactable = true;
                const isLinked = front.linkId > 0;
                const partnerReady =
                    isLinked &&
                    emptySlots >= 2 &&
                    board.queues.some((other, oi) => oi !== colIdx && other[0] && other[0].linkId === front.linkId);
                const highlight = partnerReady || (!isLinked && emptySlots >= 1 && colIdx === 0);
                if (highlight && qActive) {
                    qv.cardSprite.spriteFrame = qActive;
                } else if (qNormal) {
                    qv.cardSprite.spriteFrame = qNormal;
                }
                qv.chainSprite.node.active = isLinked;

                if (front.mystery) {
                    qv.robot.root.active = false;
                    qv.blindSprite.node.active = true;
                    qv.badgeRoot.active = false;
                } else {
                    qv.blindSprite.node.active = false;
                    qv.robot.root.active = true;
                    qv.robot.armorSprite.color = safeColor(front.colorHex);
                    qv.badgeRoot.active = true;
                    qv.badgeFill.color = safeColor(front.colorHex);
                    qv.badgeLabel.string = `${front.capacity}`;
                }
            }

            // Bottom horizontal preview row (depths 1..3; ? dots strictly hide color AND count)
            for (let d = 0; d < 3; d++) {
                const dot = qv.dots[d];
                const sub = q[d + 1];
                if (!sub) {
                    dot.root.active = false;
                    continue;
                }
                dot.root.active = true;
                if (sub.mystery) {
                    if (dotMysSf) dot.sprite.spriteFrame = dotMysSf;
                    dot.sprite.color = new Color(255, 255, 255, 255);
                } else {
                    if (dotColorSf) dot.sprite.spriteFrame = dotColorSf;
                    dot.sprite.color = safeColor(sub.colorHex);
                }
            }

            // Show subtle +N if more than 4 total items remain in this column
            const extraCount = q.length > 4 ? q.slice(4).filter((it) => it !== null).length : 0;
            if (extraCount > 0) {
                qv.depthLabel.node.active = true;
                qv.depthLabel.string = `+${extraCount}`;
            } else {
                qv.depthLabel.node.active = false;
            }
        }
    }
}
