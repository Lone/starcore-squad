import {
    Button,
    Color,
    Graphics,
    Label,
    Layers,
    Node,
    Sprite,
    SpriteFrame,
    UITransform,
    Vec2,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { Colors, DESIGN_HEIGHT, DESIGN_WIDTH, FONT_FAMILY } from './Theme';
import { drawUIIcon, UIIconType } from './UIIcons';
import { UIKit, UISkinKey } from './UIKit';

export function createUINode(name: string, parent: Node, width = 0, height = 0): Node {
    const node = new Node(name);
    node.layer = Layers.Enum.UI_2D;
    const transform = node.addComponent(UITransform);
    if (width > 0 || height > 0) {
        transform.setContentSize(width, height);
    }
    parent.addChild(node);
    return node;
}

export function drawRoundRect(
    node: Node,
    width: number,
    height: number,
    radius: number,
    fillHex: string,
    strokeHex?: string,
    lineWidth = 2
): Graphics {
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    g.fillColor = new Color().fromHEX(fillHex);
    g.roundRect(-width / 2, -height / 2, width, height, radius);
    g.fill();
    if (strokeHex) {
        g.strokeColor = new Color().fromHEX(strokeHex);
        g.lineWidth = lineWidth;
        g.roundRect(-width / 2, -height / 2, width, height, radius);
        g.stroke();
    }
    return g;
}

/**
 * 统一附加全局通用背景（bg_common.jpg）与柔和半透明暗遮罩，供所有非专属背景页面及新建页面直接调用。
 * 严格隔离 Sprite 与 Graphics 于两个独立子节点，兼容 Cocos Creator 3.8 渲染规范。
 */
export function attachCommonPageBackground(
    parent: Node,
    fullWidth: number,
    fullHeight: number,
    bgSf: SpriteFrame | null,
    overlayAlpha = 148,
    namePrefix = 'CommonBg'
): { bgSprite: Sprite; overlayGfx: Graphics } {
    const bgScale = Math.max(fullWidth / DESIGN_WIDTH, fullHeight / DESIGN_HEIGHT);
    const bgNode = createUINode(
        `${namePrefix}_Img`,
        parent,
        Math.ceil(DESIGN_WIDTH * bgScale),
        Math.ceil(DESIGN_HEIGHT * bgScale)
    );
    const bgSprite = bgNode.addComponent(Sprite);
    bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;

    const overlayNode = createUINode(`${namePrefix}_Overlay`, parent, fullWidth, fullHeight);
    const overlayGfx = overlayNode.addComponent(Graphics);
    overlayGfx.clear();

    if (bgSf) {
        bgSprite.spriteFrame = bgSf;
        bgSprite.node.active = true;
        if (overlayAlpha > 0) {
            overlayGfx.fillColor = new Color(8, 16, 36, Math.max(0, Math.min(255, Math.round(overlayAlpha))));
            overlayGfx.rect(-fullWidth / 2, -fullHeight / 2, fullWidth, fullHeight);
            overlayGfx.fill();
        }
    } else {
        bgSprite.node.active = false;
        overlayGfx.fillColor = new Color().fromHEX('#0B1633');
        overlayGfx.rect(-fullWidth / 2, -fullHeight / 2, fullWidth, fullHeight);
        overlayGfx.fill();
    }

    return { bgSprite, overlayGfx };
}

export function createLabel(
    name: string,
    parent: Node,
    text: string,
    fontSize: number,
    colorHex: string,
    bold = false,
    width = 600,
    height = fontSize * 1.6,
    wrap = false
): Label {
    const node = createUINode(name, parent, width, height);
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = fontSize;
    label.lineHeight = Math.round(fontSize * 1.35);
    label.fontFamily = FONT_FAMILY;
    label.isBold = bold;
    label.color = new Color().fromHEX(colorHex);
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    if (wrap) {
        label.enableWrapText = true;
        label.overflow = Label.Overflow.CLAMP;
    } else {
        label.overflow = Label.Overflow.SHRINK;
    }
    return label;
}

export function createIconButton(
    name: string,
    parent: Node,
    width: number,
    height: number,
    bgHex: string,
    icon: UIIconType,
    iconColorHex: string,
    iconSize: number,
    onClick: () => void,
    strokeHex?: string,
    skin?: UISkinKey
): { node: Node; iconGfx: Graphics; setIcon: (next: UIIconType, nextColor?: string) => void } {
    const node = createUINode(name, parent, width, height);
    if (skin) {
        UIKit.attachSkin(node, skin, width, height, (fb) => {
            drawRoundRect(fb, width, height, Math.min(24, height / 2), bgHex, strokeHex, 2.5);
        });
    } else {
        drawRoundRect(node, width, height, Math.min(24, height / 2), bgHex, strokeHex, 2.5);
    }

    const iconAssetKey = UIKit.resolveIconAssetKey(icon);
    let iconGfx: Graphics;
    let iconCtrl: { node: Node; setKey: (nextKey: string, nextFallbackDraw?: (fallbackNode: Node) => void) => void } | null = null;
    let currentColor = iconColorHex;

    if (iconAssetKey) {
        iconCtrl = UIKit.bindIconControlled(node, `${name}_Icon`, iconAssetKey, iconSize + 4, (fb) => {
            const fg = fb.getComponent(Graphics) || fb.addComponent(Graphics);
            drawUIIcon(fg, icon, iconSize * 0.9, currentColor);
        });
        iconGfx = iconCtrl.node.getChildByName(`${name}_Icon_Fallback`)!.getComponent(Graphics)!;
    } else {
        const iconNode = createUINode(`${name}_Icon`, node, iconSize + 8, iconSize + 8);
        iconGfx = iconNode.addComponent(Graphics);
        drawUIIcon(iconGfx, icon, iconSize, currentColor);
    }

    const btn = node.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    btn.zoomScale = 0.92;
    node.on(Button.EventType.CLICK, () => {
        AudioManager.playClick();
        onClick();
    });

    return {
        node,
        iconGfx,
        setIcon: (next: UIIconType, nextColor?: string) => {
            if (nextColor) currentColor = nextColor;
            const nextKey = UIKit.resolveIconAssetKey(next);
            if (iconCtrl && nextKey) {
                iconCtrl.setKey(nextKey, (fb) => {
                    const fg = fb.getComponent(Graphics) || fb.addComponent(Graphics);
                    drawUIIcon(fg, next, iconSize * 0.9, currentColor);
                });
            } else {
                drawUIIcon(iconGfx, next, iconSize, currentColor);
            }
        },
    };
}

/**
 * 全站统一圆形功能按钮（与首页右侧「设置 / 榜单 / 故事」视觉一致）：
 * - 统一使用 `home_btn_round` 圆形贴图底座（未加载前以深蓝青环矢量圆兜底）
 * - 优先使用 `lobby/ui/icons/<iconKey>` 共用图标贴图（矢量 `fallbackIcon` 兜底）
 * - 可选底部带投影短文案（如「榜单」「设置」「故事」）
 */
export function createRoundActionButton(
    name: string,
    parent: Node,
    opts: {
        size?: number;
        iconKey?: string;
        fallbackIcon: UIIconType;
        iconColor: string;
        iconSize?: number;
        labelText?: string;
        onClick: () => void;
    }
): { node: Node; circleNode: Node; button: Button } {
    const size = opts.size ?? 68;
    const iconSize = opts.iconSize ?? Math.round(size * 0.56);
    const hasLabel = Boolean(opts.labelText);
    const wrapW = Math.max(size + 16, hasLabel ? 88 : size);
    const wrapH = hasLabel ? size + 42 : size + 6;

    const btnWrap = createUINode(name, parent, wrapW, wrapH);
    const circleNode = createUINode(`${name}Circle`, btnWrap, size, size);
    circleNode.setPosition(0, hasLabel ? 12 : 0);
    UIKit.attachSkin(circleNode, 'home_btn_round', size, size, (fb) => {
        const fg = fb.addComponent(Graphics);
        const r = size / 2;
        fg.fillColor = new Color(13, 23, 54, 236);
        fg.circle(0, 0, r);
        fg.fill();
        fg.strokeColor = new Color().fromHEX(Colors.secondary);
        fg.lineWidth = 2.4;
        fg.circle(0, 0, Math.max(1, r - 1.5));
        fg.stroke();
    });

    if (opts.iconKey) {
        UIKit.bindIcon(circleNode, `${name}Icon`, opts.iconKey, iconSize, (fb) => {
            const fg = fb.addComponent(Graphics);
            drawUIIcon(fg, opts.fallbackIcon, iconSize * 0.84, opts.iconColor);
        });
    } else {
        const iconNode = createUINode(`${name}Icon`, circleNode, iconSize + 4, iconSize + 4);
        const fg = iconNode.addComponent(Graphics);
        drawUIIcon(fg, opts.fallbackIcon, iconSize * 0.84, opts.iconColor);
    }

    if (opts.labelText) {
        const lbl = createLabel(`${name}Lbl`, btnWrap, opts.labelText, 20, '#F0F9FF', true, Math.max(82, wrapW - 4), 28);
        lbl.enableOutline = true;
        lbl.outlineColor = new Color(6, 14, 34, 240);
        lbl.outlineWidth = 2.6;
        lbl.enableShadow = true;
        lbl.shadowColor = new Color(6, 14, 34, 235);
        lbl.shadowOffset = new Vec2(0, -1.5);
        lbl.shadowBlur = 3;
        lbl.node.setPosition(0, -Math.round(size / 2) - 6);
    }

    const button = btnWrap.addComponent(Button);
    button.transition = Button.Transition.SCALE;
    button.zoomScale = 0.92;
    btnWrap.on(Button.EventType.CLICK, () => {
        AudioManager.playClick();
        opts.onClick();
    });

    return { node: btnWrap, circleNode, button };
}

function inferButtonSkin(bgHex: string): UISkinKey {
    const clean = (bgHex || '').replace('#', '').slice(0, 6);
    if (clean.length !== 6) return 'btn_secondary';
    const r = parseInt(clean.slice(0, 2), 16) / 255;
    const g = parseInt(clean.slice(2, 4), 16) / 255;
    const b = parseInt(clean.slice(4, 6), 16) / 255;
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return 'btn_secondary';

    const maxc = Math.max(r, g, b);
    const minc = Math.min(r, g, b);
    const d = maxc - minc;
    const s = maxc > 0.001 ? d / maxc : 0;
    const v = maxc;

    // 低饱和度或极暗灰蓝视为禁用/次要弱化按钮
    if (v < 0.28 || (s < 0.32 && b >= r * 0.95)) {
        return 'btn_disabled';
    }

    let hue = 0;
    if (d > 0.001) {
        if (maxc === r) hue = ((g - b) / d + (g < b ? 6 : 0)) * 60;
        else if (maxc === g) hue = ((b - r) / d + 2) * 60;
        else hue = ((r - g) / d + 4) * 60;
    }

    if (hue >= 18 && hue <= 62) return 'btn_primary';
    if (hue >= 115 && hue <= 178) return 'btn_success';
    if (hue >= 248 && hue <= 325) return 'btn_purple';
    return 'btn_secondary';
}

export function createButton(
    name: string,
    parent: Node,
    text: string,
    width: number,
    height: number,
    bgHex: string,
    textHex: string,
    fontSize: number,
    onClick: () => void,
    strokeHex?: string,
    skin?: UISkinKey,
    icon?: UIIconType,
    iconColorHex?: string
): { node: Node; label: Label; graphics: Graphics; setSkin?: (next: UISkinKey) => void; iconGfx?: Graphics } {
    const node = createUINode(name, parent, width, height);
    const effectiveSkin: UISkinKey = skin ?? inferButtonSkin(bgHex);
    const attached = UIKit.attachSkin(node, effectiveSkin, width, height, (fb) => {
        drawRoundRect(fb, width, height, Math.min(24, height / 2), bgHex, strokeHex, 3);
    });
    const graphics = attached.fallbackNode.getComponent(Graphics)!;
    const setSkin = attached.setSkin;

    let iconGfx: Graphics | undefined;
    let labelWidth = width - (width < 160 ? 32 : 40);
    let labelOffsetX = 0;
    let labelAlign = Label.HorizontalAlign.CENTER;

    if (icon) {
        const isMultiLine = text.includes('\n');
        const iconSize = isMultiLine
            ? Math.max(24, Math.min(38, Math.round(fontSize * 1.4)))
            : Math.max(22, Math.min(34, Math.round(fontSize * 1.24)));
        const gap = width < 140 ? 6 : width < 220 ? 8 : 10;
        const sidePad = width < 140 ? 18 : width < 220 ? 22 : 26;

        // 估算最长行文字宽度，让 [图标 + 间距 + 文字] 整体居中谐调并避开两侧斜切倒角
        const lines = text.split('\n');
        let estLineW = 0;
        for (const ln of lines) {
            let lw = 0;
            for (const ch of ln) {
                lw += ch.charCodeAt(0) < 128 ? fontSize * 0.58 : fontSize * 1.02;
            }
            if (lw > estLineW) estLineW = lw;
        }
        const maxTextW = Math.max(36, width - iconSize - gap - sidePad * 2);
        const clampedEstW = Math.min(maxTextW, Math.max(fontSize * 1.6, estLineW));
        const groupW = iconSize + gap + clampedEstW;

        const iconX = Math.max(-width / 2 + sidePad + iconSize / 2, -groupW / 2 + iconSize / 2);
        const iconAssetKey = UIKit.resolveIconAssetKey(icon);
        if (iconAssetKey) {
            const ctrl = UIKit.bindIconControlled(node, `${name}_Icon`, iconAssetKey, iconSize + 4, (fb) => {
                const fg = fb.getComponent(Graphics) || fb.addComponent(Graphics);
                drawUIIcon(fg, icon, iconSize * 0.88, iconColorHex || textHex);
            });
            ctrl.node.setPosition(iconX, 2);
            iconGfx = ctrl.node.getChildByName(`${name}_Icon_Fallback`)?.getComponent(Graphics) ?? undefined;
        } else {
            const iconNode = createUINode(`${name}_Icon`, node, iconSize + 8, iconSize + 8);
            iconNode.setPosition(iconX, 2);
            iconGfx = iconNode.addComponent(Graphics);
            drawUIIcon(iconGfx, icon, iconSize, iconColorHex || textHex);
        }

        const labelLeft = iconX + iconSize / 2 + gap;
        labelWidth = Math.max(40, width / 2 - sidePad - labelLeft);
        labelOffsetX = labelLeft + labelWidth / 2;
        labelAlign = Label.HorizontalAlign.LEFT;
    }

    const label = createLabel(`${name}_Label`, node, text, fontSize, textHex, true, labelWidth, height);
    label.horizontalAlign = labelAlign;
    const isLightText = (() => {
        const clean = (textHex || '#FFFFFF').replace('#', '').slice(0, 6);
        if (clean.length !== 6) return true;
        const lum =
            0.299 * parseInt(clean.slice(0, 2), 16) +
            0.587 * parseInt(clean.slice(2, 4), 16) +
            0.114 * parseInt(clean.slice(4, 6), 16);
        return lum > 110;
    })();
    if (isLightText) {
        label.enableShadow = true;
        label.shadowColor = new Color(6, 12, 28, 225);
        label.shadowOffset = new Vec2(0, -2);
        label.shadowBlur = 3;
    }
    label.node.setPosition(labelOffsetX, 2);

    const btn = node.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    btn.zoomScale = 0.94;
    node.on(Button.EventType.CLICK, () => {
        AudioManager.playClick();
        onClick();
    });
    return { node, label, graphics, setSkin, iconGfx };
}

/**
 * 全局统一发光圆形返回按钮（使用 lobby/starmap/btn_back_global.png，加载前矢量兜底）。
 * 所有页面的返回入口均复用此方法，便于后续统一替换视觉样式。
 */
export function createGlobalBackButton(
    name: string,
    parent: Node,
    onClick: () => void,
    size = 54
): Node {
    const node = createUINode(name, parent, size, size);
    UIKit.attachSkin(node, 'btn_back_global', size, size, (fb) => {
        const g = fb.addComponent(Graphics);
        g.fillColor = new Color(10, 32, 74, 240);
        g.circle(0, 0, size * 0.46);
        g.fill();
        g.strokeColor = new Color(110, 212, 255, 255);
        g.lineWidth = Math.max(2.5, size * 0.06);
        g.circle(0, 0, size * 0.46);
        g.stroke();
        const iconSize = Math.round(size * 0.48);
        const iconNode = createUINode(`${name}_FallbackIcon`, fb, iconSize + 6, iconSize + 6);
        drawUIIcon(iconNode.addComponent(Graphics), 'back', iconSize, '#F8FAFC');
    });

    const btn = node.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    btn.zoomScale = 0.92;
    node.on(Button.EventType.CLICK, () => {
        AudioManager.playClick();
        onClick();
    });
    return node;
}

export interface PageHeaderResult {
    node: Node;
    backButton: Node;
    homeButton?: Node;
    titleBar: Node;
    titleLabel: Label;
    setTitle: (text: string) => void;
}

/**
 * 全局统一顶栏组件：发光圆形返回按钮 + 斜切蓝金科幻标题底板（只换文字即可全项目复用）。
 * 当多层深页需要快捷回首页时，可传入 options.onHome，自动在标题栏右侧渲染圆形「首页」按钮。
 * 节点原点 (0, 0) 对齐返回按钮圆心，直接将返回值的 node 摆放到 (backCenterX, capsuleBarY) 即可。
 */
export function createGlobalPageHeader(
    name: string,
    parent: Node,
    title: string,
    onBack: () => void,
    options?: {
        backBtnSize?: number;
        titleHeight?: number;
        fontSize?: number;
        onHome?: () => void;
    }
): PageHeaderResult {
    const backBtnSize = options?.backBtnSize ?? 64;
    const titleH = options?.titleHeight ?? 58;
    const titleW = Math.round(titleH * (261 / 72));
    const fontSize = options?.fontSize ?? 28;
    const gapOffset = Math.round(backBtnSize * 0.25);

    const node = createUINode(name, parent, backBtnSize / 2 + gapOffset + titleW, Math.max(backBtnSize, titleH));

    // 标题底板置于返回按钮下层，让圆形返回按钮自然嵌入左侧内凹圆弧
    const titleBar = createUINode(`${name}_TitleBar`, node, titleW, titleH);
    titleBar.setPosition(gapOffset + titleW / 2, 0);
    UIKit.attachSkin(titleBar, 'starmap_title_bg', titleW, titleH, (fb) => {
        drawRoundRect(fb, titleW, titleH, 16, '#0E2450E6', Colors.secondary, 2.2);
    });

    // 系统字体加粗斜体 + 投影（不绑定 ASCII 子集字体，保证中文在微信/鸿蒙端正常渲染）
    const titleLabel = createLabel(
        `${name}_TitleText`,
        titleBar,
        title,
        fontSize,
        '#F8FAFC',
        true,
        titleW - 52,
        Math.round(titleH * 0.74)
    );
    titleLabel.isBold = true;
    titleLabel.isItalic = true;
    titleLabel.enableShadow = true;
    titleLabel.shadowColor = new Color(6, 18, 48, 240);
    titleLabel.shadowOffset = new Vec2(0, -2);
    titleLabel.shadowBlur = 4;
    titleLabel.node.setPosition(-Math.round(titleW * 0.067), 1);

    const backButton = createGlobalBackButton(`${name}_BackBtn`, node, onBack, backBtnSize);
    backButton.setPosition(0, 0);

    let homeButton: Node | undefined;
    if (options?.onHome) {
        const homeBtn = createIconButton(
            `${name}_HomeBtn`,
            node,
            50,
            50,
            '#0D1736E6',
            'home',
            Colors.secondary,
            24,
            options.onHome,
            Colors.secondary,
            'home_btn_round'
        );
        homeBtn.node.setPosition(gapOffset + titleW + 34, 0);
        homeButton = homeBtn.node;
    }

    return {
        node,
        backButton,
        homeButton,
        titleBar,
        titleLabel,
        setTitle: (text: string) => {
            if (titleLabel && titleLabel.isValid) {
                titleLabel.string = text;
            }
        },
    };
}

/**
 * 可复用场景区域名称铭牌（支持自定义文字与九宫格自适应宽度，任意地图场景均可摆放）。
 */
export function createRegionNameplate(
    name: string,
    parent: Node,
    text: string,
    options?: {
        minWidth?: number;
        height?: number;
        fontSize?: number;
    }
): { node: Node; label: Label; setText: (next: string) => void } {
    const height = options?.height ?? 44;
    const fontSize = options?.fontSize ?? 22;
    const minWidth = options?.minWidth ?? 164;
    const measure = (s: string): number => {
        let w = 0;
        for (const ch of s) {
            w += ch.charCodeAt(0) < 128 ? fontSize * 0.62 : fontSize * 1.05;
        }
        return Math.ceil(w);
    };
    const width = Math.max(minWidth, measure(text) + 72);

    const node = createUINode(name, parent, width, height);
    const attached = UIKit.attachSkin(node, 'region_nameplate', width, height, (fb) => {
        drawRoundRect(fb, width, height, 14, '#0A204AC8', '#6CD6FF', 2);
    });

    const label = createLabel(`${name}_Text`, node, text, fontSize, '#F0F9FF', true, width - 48, height - 4);
    label.enableShadow = true;
    label.shadowColor = new Color(4, 12, 30, 235);
    label.shadowOffset = new Vec2(0, -1.5);
    label.shadowBlur = 3;

    return {
        node,
        label,
        setText: (next: string) => {
            if (!label || !label.isValid) return;
            label.string = next;
            const nw = Math.max(minWidth, measure(next) + 72);
            node.getComponent(UITransform)?.setContentSize(nw, height);
            attached.spriteNode.getComponent(UITransform)?.setContentSize(nw, height);
            attached.fallbackNode.getComponent(UITransform)?.setContentSize(nw, height);
            label.node.getComponent(UITransform)?.setContentSize(nw - 48, height - 4);
        },
    };
}

/**
 * 统一柔和轻玻璃圆角卡片：
 * - 深空半透明磨砂底 + 柔和冷蓝/主题色细描边 + 顶部内缘 1.4px 玻璃反光丝
 */
export function drawSoftGlassCard(
    node: Node,
    width: number,
    height: number,
    opts?: {
        radius?: number;
        fillHex?: string;
        strokeHex?: string;
        lineWidth?: number;
        highlightAlpha?: number;
    }
): Graphics {
    const r = opts?.radius ?? 20;
    const fillHex = opts?.fillHex ?? '#0E1D42E6';
    const strokeHex = opts?.strokeHex ?? '#5B82C258';
    const lineWidth = opts?.lineWidth ?? 1.6;
    const highlightAlpha = opts?.highlightAlpha ?? 38;

    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    g.fillColor = new Color().fromHEX(fillHex);
    g.roundRect(-width / 2, -height / 2, width, height, r);
    g.fill();

    if (strokeHex) {
        g.strokeColor = new Color().fromHEX(strokeHex);
        g.lineWidth = lineWidth;
        g.roundRect(-width / 2, -height / 2, width, height, r);
        g.stroke();
    }

    if (highlightAlpha > 0 && width > r * 2 + 8) {
        g.strokeColor = new Color(255, 255, 255, highlightAlpha);
        g.lineWidth = 1.4;
        g.lineCap = Graphics.LineCap.ROUND;
        const inset = Math.max(r * 0.78, 12);
        const topY = height / 2 - 2.4;
        g.moveTo(-width / 2 + inset, topY);
        g.lineTo(width / 2 - inset, topY);
        g.stroke();
    }
    return g;
}

/**
 * 统一发光胶囊进度条：深空凹槽 + 圆润渐变/发光填充 + 顶部高光丝。
 */
export function drawGlowProgressBar(
    parent: Node,
    name: string,
    width: number,
    height: number,
    ratio: number,
    opts?: {
        fillHex?: string;
        trackHex?: string;
        strokeHex?: string;
    }
): Node {
    const r = Math.min(height / 2, 12);
    const trackNode = createUINode(name, parent, width, height);
    const g = trackNode.addComponent(Graphics);
    g.fillColor = new Color().fromHEX(opts?.trackHex ?? '#071128EE');
    g.roundRect(-width / 2, -height / 2, width, height, r);
    g.fill();
    g.strokeColor = new Color().fromHEX(opts?.strokeHex ?? '#38558A77');
    g.lineWidth = 1.2;
    g.roundRect(-width / 2, -height / 2, width, height, r);
    g.stroke();

    const clamped = Math.max(0, Math.min(1, ratio));
    if (clamped > 0.005) {
        const innerPad = 2;
        const maxFillW = Math.max(4, width - innerPad * 2);
        const fillW = Math.max(Math.min(maxFillW, height), Math.round(maxFillW * clamped));
        const fillH = Math.max(4, height - innerPad * 2);
        const fillR = fillH / 2;
        const fx = -width / 2 + innerPad;

        g.fillColor = new Color().fromHEX(opts?.fillHex ?? '#38BDF8');
        g.roundRect(fx, -fillH / 2, fillW, fillH, fillR);
        g.fill();

        if (fillW > fillR * 2) {
            g.strokeColor = new Color(255, 255, 255, 88);
            g.lineWidth = 1.5;
            g.lineCap = Graphics.LineCap.ROUND;
            g.moveTo(fx + fillR * 0.7, fillH / 2 - 2);
            g.lineTo(fx + fillW - fillR * 0.7, fillH / 2 - 2);
            g.stroke();
        }
    }
    return trackNode;
}

export interface BookmarkTabItem<T extends string = string> {
    key: T;
    label: string;
    badgeCount?: number;
}

export interface BookmarkTabPanelResult {
    container: Node;
    frameNode: Node;
    contentTopY: number;
    contentBottomY: number;
    contentHeight: number;
    contentCenterY: number;
    innerWidth: number;
}

/**
 * 统一「书签卡 + 无缝衔接玻璃内容承接框」组件（基地 / 任务 / 仓库 / 榜单共用）：
 * - 选中书签卡凸起 +8px，底部无缝融进下方内容承接框（顶缘发光边线在选中书签下方自动打通）
 * - 未选中书签卡略矮沉在发光边线之后，右上角支持悬浮珊瑚红圆角数字徽标
 * - 严格隔离 Sprite 与 Graphics 于独立子节点，兼容 Cocos Creator 3.8
 */
export function createBookmarkTabPanel<T extends string>(
    name: string,
    parent: Node,
    opts: {
        tabs: Array<BookmarkTabItem<T>>;
        activeKey: T;
        width?: number;
        panelTopY: number;
        panelBottomY: number;
        tabHeight?: number;
        gap?: number;
        onSelect: (key: T) => void;
    }
): BookmarkTabPanelResult {
    const width = opts.width ?? 684;
    const tabs = opts.tabs;
    const tabCount = Math.max(1, tabs.length);
    const tabHeight = opts.tabHeight ?? 62;
    const gap = opts.gap ?? 6;
    const slotW = (width - (tabCount - 1) * gap) / tabCount;
    const inactiveH = tabHeight - 6;
    const activeH = tabHeight + 2;
    const activeIdx = Math.max(0, tabs.findIndex((t) => t.key === opts.activeKey));

    // 内容框顶边紧贴未选中书签底边
    const contentTopY = opts.panelTopY - tabHeight;
    const contentBottomY = opts.panelBottomY;
    const contentHeight = Math.max(120, Math.floor(contentTopY - contentBottomY));
    const contentCenterY = Math.round((contentTopY + contentBottomY) / 2);

    const container = createUINode(name, parent, 0, 0);

    // 1) 下方玻璃内容承接框（含底缘与左右柔光描边 + 顶部非选中区极光青发光接缝线）
    const frameNode = createUINode(`${name}_Frame`, container, width, contentHeight);
    frameNode.setPosition(0, contentCenterY);
    const fg = frameNode.addComponent(Graphics);
    const br = 22;
    const hw = width / 2;
    const hh = contentHeight / 2;

    // 填底：平顶 + 大圆角底
    fg.fillColor = new Color(10, 22, 52, 208);
    fg.moveTo(-hw, hh);
    fg.lineTo(hw, hh);
    fg.lineTo(hw, -hh + br);
    fg.quadraticCurveTo(hw, -hh, hw - br, -hh);
    fg.lineTo(-hw + br, -hh);
    fg.quadraticCurveTo(-hw, -hh, -hw, -hh + br);
    fg.close();
    fg.fill();

    // 左右及底边柔和边框
    fg.strokeColor = new Color(84, 146, 226, 118);
    fg.lineWidth = 1.8;
    fg.moveTo(-hw, hh);
    fg.lineTo(-hw, -hh + br);
    fg.quadraticCurveTo(-hw, -hh, -hw + br, -hh);
    fg.lineTo(hw - br, -hh);
    fg.quadraticCurveTo(hw, -hh, hw, -hh + br);
    fg.lineTo(hw, hh);
    fg.stroke();

    // 顶部极光青发光边线（跳过选中书签下方区间，实现无缝融合）
    const activeLeftX = -hw + activeIdx * (slotW + gap);
    const activeRightX = activeLeftX + slotW;
    const seamSegs: Array<[number, number]> = [];
    if (activeLeftX > -hw + 2) seamSegs.push([-hw, activeLeftX + 5]);
    if (activeRightX < hw - 2) seamSegs.push([activeRightX - 5, hw]);

    fg.lineCap = Graphics.LineCap.ROUND;
    for (const [x0, x1] of seamSegs) {
        fg.strokeColor = new Color(56, 189, 248, 86);
        fg.lineWidth = 6;
        fg.moveTo(x0, hh);
        fg.lineTo(x1, hh);
        fg.stroke();
        fg.strokeColor = new Color(148, 232, 255, 220);
        fg.lineWidth = 2;
        fg.moveTo(x0, hh);
        fg.lineTo(x1, hh);
        fg.stroke();
    }

    // 2) 书签卡行（先绘制未选中，最后置顶绘制选中项以覆盖接缝）
    const renderOrder: number[] = [];
    tabs.forEach((_, idx) => {
        if (idx !== activeIdx) renderOrder.push(idx);
    });
    renderOrder.push(activeIdx);

    for (const idx of renderOrder) {
        const t = tabs[idx];
        const isActive = idx === activeIdx;
        const tabH = isActive ? activeH : inactiveH;
        const cx = -hw + slotW / 2 + idx * (slotW + gap);
        const cy = isActive ? contentTopY + tabH / 2 - 2 : contentTopY + tabH / 2;

        const tabNode = createUINode(`${name}_Tab_${t.key}`, container, slotW, tabH);
        tabNode.setPosition(cx, cy);

        const skinKey: UISkinKey = isActive ? 'tab_bookmark_active' : 'tab_bookmark_inactive';
        UIKit.attachSkin(tabNode, skinKey, slotW, tabH, (fb) => {
            const bg = fb.addComponent(Graphics);
            const thw = slotW / 2;
            const thh = tabH / 2;
            const tr = 20;
            bg.fillColor = new Color().fromHEX(isActive ? '#208CE8E8' : '#112248DD');
            bg.moveTo(-thw, -thh);
            bg.lineTo(-thw, thh - tr);
            bg.quadraticCurveTo(-thw, thh, -thw + tr, thh);
            bg.lineTo(thw - tr, thh);
            bg.quadraticCurveTo(thw, thh, thw, thh - tr);
            bg.lineTo(thw, -thh);
            bg.close();
            bg.fill();
            bg.strokeColor = new Color().fromHEX(isActive ? '#A5E8FF' : '#5884CC99');
            bg.lineWidth = isActive ? 2 : 1.4;
            bg.moveTo(-thw, -thh);
            bg.lineTo(-thw, thh - tr);
            bg.quadraticCurveTo(-thw, thh, -thw + tr, thh);
            bg.lineTo(thw - tr, thh);
            bg.quadraticCurveTo(thw, thh, thw, thh - tr);
            bg.lineTo(thw, -thh);
            bg.stroke();
        });

        const lbl = createLabel(
            `${name}_Lbl_${t.key}`,
            tabNode,
            t.label,
            isActive ? 22 : 20,
            isActive ? '#FFFFFF' : '#94A8CC',
            isActive,
            slotW - 24,
            tabH - 8
        );
        lbl.node.setPosition(0, isActive ? 2 : 0);
        if (isActive) {
            lbl.enableShadow = true;
            lbl.shadowColor = new Color(6, 26, 58, 220);
            lbl.shadowOffset = new Vec2(0, -1.5);
            lbl.shadowBlur = 3;
        }

        // 右上角悬浮珊瑚红圆角数字徽标
        const count = t.badgeCount ?? 0;
        if (count > 0) {
            const badgeText = count > 9 ? '9+' : `${count}`;
            const bw = badgeText.length > 1 ? 34 : 26;
            const bh = 26;
            const badge = createUINode(`${name}_Badge_${t.key}`, tabNode, bw, bh);
            badge.setPosition(slotW / 2 - 14, tabH / 2 - 6);
            const bdg = badge.addComponent(Graphics);
            bdg.fillColor = new Color(251, 113, 133, 92);
            bdg.roundRect(-bw / 2 - 3, -bh / 2 - 3, bw + 6, bh + 6, (bh + 6) / 2);
            bdg.fill();
            bdg.fillColor = new Color().fromHEX('#FB7185');
            bdg.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
            bdg.fill();
            bdg.strokeColor = new Color(255, 255, 255, 240);
            bdg.lineWidth = 2;
            bdg.roundRect(-bw / 2, -bh / 2, bw, bh, bh / 2);
            bdg.stroke();
            const bLbl = createLabel(`${name}_BadgeTxt_${t.key}`, badge, badgeText, 15, '#FFFFFF', true, bw - 4, bh - 2);
            UIKit.bindFont(bLbl, 'oxanium_bold');
        }

        const btn = tabNode.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.96;
        tabNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            if (!isActive) opts.onSelect(t.key);
        });
    }

    return {
        container,
        frameNode,
        contentTopY,
        contentBottomY,
        contentHeight,
        contentCenterY,
        innerWidth: width - 16,
    };
}
