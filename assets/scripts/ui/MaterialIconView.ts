import { Color, Graphics, Node } from 'cc';
import { getMaterialPixelArt, getWarehouseItemPixelArt, type MaterialPixelArtDef } from '../data/MaterialPixelArt';
import { getMaterialDef, getQualityColor, type MaterialQuality } from '../data/V2Config';
import { createLabel, createUINode } from './UIHelper';

export interface MaterialIconOptions {
    quality?: MaterialQuality;
    borderHex?: string;
    showFrame?: boolean;
    showGlow?: boolean;
    frameRadius?: number;
    bgHex?: string;
    borderWidth?: number;
    artPaddingRatio?: number;
    badgeText?: string;
    badgeColorHex?: string;
    badgeTextHex?: string;
    dimmed?: boolean;
}

function drawPixelArtGrid(
    g: Graphics,
    art: MaterialPixelArtDef | undefined,
    drawSize: number,
    dimmed = false
): void {
    g.clear();
    if (!art) {
        const half = drawSize * 0.34;
        g.fillColor = new Color().fromHEX('#94A3B8');
        g.moveTo(0, half);
        g.lineTo(half, 0);
        g.lineTo(0, -half);
        g.lineTo(-half, 0);
        g.close();
        g.fill();
        return;
    }

    const rows = art.grid.length;
    const cols = art.grid[0]?.length || 1;
    const cell = drawSize / Math.max(rows, cols);
    const startX = -(cols * cell) / 2;
    const startY = (rows * cell) / 2;
    const pad = Math.max(0.18, cell * 0.045);

    for (let r = 0; r < rows; r++) {
        const line = art.grid[r];
        for (let c = 0; c < cols; c++) {
            const ch = line[c];
            if (!ch || ch === '.') continue;
            const hex = art.palette[ch] || '#FFFFFF';
            const col = new Color().fromHEX(hex);
            if (dimmed) col.a = 150;
            g.fillColor = col;
            g.rect(startX + c * cell, startY - (r + 1) * cell, cell + pad, cell + pad);
            g.fill();
        }
    }
}

/**
 * 在指定 Graphics 上绘制 16×16 透明底材料像素画。
 * 调用方需保证该 Node 上无其他 Renderable 组件（Cocos 3.8 规范）。
 */
export function drawMaterialPixelArt(
    g: Graphics,
    materialId: string,
    drawSize: number,
    dimmed = false
): void {
    drawPixelArtGrid(g, getMaterialPixelArt(materialId) || getWarehouseItemPixelArt(materialId), drawSize, dimmed);
}

/**
 * 创建带品质光晕与圆角边框的通用材料像素图标节点。
 * 严格隔离 Graphics 与 Label 于独立子节点。
 */
export function createMaterialIconNode(
    name: string,
    parent: Node,
    materialId: string,
    size: number,
    options?: MaterialIconOptions
): Node {
    const def = getMaterialDef(materialId);
    const quality: MaterialQuality = options?.quality ?? def?.quality ?? 'common';
    const qColorHex = options?.borderHex ?? getQualityColor(quality);
    const qColor = new Color().fromHEX(qColorHex);
    const showFrame = options?.showFrame ?? true;
    const showGlow = options?.showGlow ?? false;
    const radius = options?.frameRadius ?? Math.max(6, Math.round(size * 0.2));
    const padRatio = options?.artPaddingRatio ?? (showFrame ? 0.14 : 0.02);
    const artSize = Math.max(12, Math.round(size * (1 - padRatio * 2)));

    const root = createUINode(name, parent, size, size);

    if (showGlow || showFrame) {
        const bgNode = createUINode(`${name}_Frame`, root, size + 16, size + 16);
        const bg = bgNode.addComponent(Graphics);
        const half = size / 2;
        if (showGlow) {
            bg.fillColor = new Color(qColor.r, qColor.g, qColor.b, 48);
            bg.roundRect(-half - 5, -half - 5, size + 10, size + 10, radius + 4);
            bg.fill();
        }
        if (showFrame) {
            bg.fillColor = new Color().fromHEX(options?.bgHex ?? '#0C1836EE');
            bg.roundRect(-half, -half, size, size, radius);
            bg.fill();
            bg.strokeColor = qColor;
            bg.lineWidth = options?.borderWidth ?? (size >= 60 ? 2.6 : 1.8);
            bg.roundRect(-half, -half, size, size, radius);
            bg.stroke();
        }
    }

    const artNode = createUINode(`${name}_Art`, root, artSize, artSize);
    drawMaterialPixelArt(artNode.addComponent(Graphics), materialId, artSize, Boolean(options?.dimmed));

    if (options?.badgeText) {
        const bText = options.badgeText;
        const bFont = Math.max(11, Math.min(16, Math.round(size * 0.24)));
        const bW = Math.max(Math.round(size * 0.44), Math.round(bText.length * bFont * 0.72 + 10));
        const bH = Math.max(18, bFont + 6);
        const bBgNode = createUINode(`${name}_Badge`, root, bW, bH);
        bBgNode.setPosition(size / 2 - bW * 0.4, -size / 2 + bH * 0.42);
        const bg = bBgNode.addComponent(Graphics);
        bg.fillColor = new Color().fromHEX(options.badgeColorHex ?? '#0F172AF0');
        bg.roundRect(-bW / 2, -bH / 2, bW, bH, bH / 2);
        bg.fill();
        bg.strokeColor = qColor;
        bg.lineWidth = 1.4;
        bg.roundRect(-bW / 2, -bH / 2, bW, bH, bH / 2);
        bg.stroke();
        createLabel(
            `${name}_BadgeTxt`,
            bBgNode,
            bText,
            bFont,
            options.badgeTextHex ?? '#FEF08A',
            true,
            bW - 4,
            bH - 2
        );
    }

    return root;
}
