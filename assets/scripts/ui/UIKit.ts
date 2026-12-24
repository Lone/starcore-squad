import { Layers, Node, Sprite, SpriteFrame, UITransform } from 'cc';
import { BundleLoader } from '../core/BundleLoader';

export type UISkinKey =
    | 'btn_primary'
    | 'btn_secondary'
    | 'btn_purple'
    | 'btn_success'
    | 'btn_disabled'
    | 'panel_modal'
    | 'pill_hud'
    | 'progress_track';

const SKIN_INSETS: Record<UISkinKey, [number, number, number, number]> = {
    btn_primary: [23, 23, 21, 21],
    btn_secondary: [23, 23, 21, 21],
    btn_success: [23, 23, 21, 21],
    btn_purple: [23, 23, 21, 21],
    btn_disabled: [23, 23, 21, 21],
    panel_modal: [28, 28, 28, 28],
    pill_hud: [28, 28, 15, 15],
    progress_track: [18, 18, 10, 10],
};

interface SkinTarget {
    skin: UISkinKey;
    sprite: Sprite;
    fallbackNode: Node;
}

class UIKitImpl {
    private frames = new Map<UISkinKey, SpriteFrame>();
    private targets: SkinTarget[] = [];
    private loaded = false;

    public async loadAll(): Promise<void> {
        const keys = Object.keys(SKIN_INSETS) as UISkinKey[];
        const results = await Promise.all(
            keys.map(async (key) => {
                const sf = await BundleLoader.loadSpriteFrame('lobby', `ui/${key}`);
                return { key, sf };
            })
        );

        for (const { key, sf } of results) {
            if (!sf) continue;
            const [left, right, top, bottom] = SKIN_INSETS[key];
            sf.insetLeft = left;
            sf.insetRight = right;
            sf.insetTop = top;
            sf.insetBottom = bottom;
            this.frames.set(key, sf);
        }

        this.loaded = this.frames.size > 0;
        this.refreshAllTargets();
    }

    public getFrame(key: UISkinKey): SpriteFrame | null {
        return this.frames.get(key) || null;
    }

    public isLoaded(): boolean {
        return this.loaded;
    }

    /**
     * 为任意 UI 容器挂载独立的九宫格背景节点 + 矢量兜底节点（严格置于最底层 siblingIndex 0）。
     * 绝不在同一 Node 上混挂 Sprite 与 Graphics，避免 Cocos 3.8 双 UIRenderer 冲突。
     */
    public attachSkin(
        parent: Node,
        skin: UISkinKey,
        width: number,
        height: number,
        fallbackDraw?: (fallbackNode: Node) => void
    ): { setSkin: (next: UISkinKey) => void; fallbackNode: Node; spriteNode: Node } {
        const fallbackNode = new Node('__SkinFallback');
        fallbackNode.layer = Layers.Enum.UI_2D;
        fallbackNode.addComponent(UITransform).setContentSize(width, height);
        parent.insertChild(fallbackNode, 0);
        if (fallbackDraw) {
            fallbackDraw(fallbackNode);
        }

        const spriteNode = new Node('__SkinSprite');
        spriteNode.layer = Layers.Enum.UI_2D;
        spriteNode.addComponent(UITransform).setContentSize(width, height);
        const sprite = spriteNode.addComponent(Sprite);
        sprite.type = Sprite.Type.SLICED;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        parent.insertChild(spriteNode, 0);

        const target: SkinTarget = { skin, sprite, fallbackNode };
        this.pruneTargets();
        this.targets.push(target);
        this.applyTarget(target);

        return {
            fallbackNode,
            spriteNode,
            setSkin: (next: UISkinKey) => {
                target.skin = next;
                this.applyTarget(target);
            },
        };
    }

    private applyTarget(target: SkinTarget): void {
        if (!target.sprite.isValid || !target.fallbackNode.isValid) return;
        const sf = this.frames.get(target.skin);
        if (sf) {
            target.sprite.spriteFrame = sf;
            target.sprite.node.active = true;
            target.fallbackNode.active = false;
        } else {
            target.sprite.node.active = false;
            target.fallbackNode.active = true;
        }
    }

    private refreshAllTargets(): void {
        this.pruneTargets();
        for (const t of this.targets) {
            this.applyTarget(t);
        }
    }

    private pruneTargets(): void {
        this.targets = this.targets.filter(
            (t) => t.sprite && t.sprite.isValid && t.fallbackNode && t.fallbackNode.isValid
        );
    }
}

export const UIKit = new UIKitImpl();
