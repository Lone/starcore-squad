import { Label, Layers, Node, Sprite, SpriteFrame, TTFFont, UITransform } from 'cc';
import { BundleLoader } from '../core/BundleLoader';
import type { UIIconType } from './UIIcons';

export type UIFontKey = 'oxanium_bold' | 'oxanium_semibold' | 'rajdhani_bold';

export const ALL_UI_ICON_KEYS: string[] = [
    // 6 retained cohesive 3D icons
    'icon_rank',
    'icon_settings',
    'icon_planet',
    'icon_supply',
    'icon_codex',
    'icon_core',
    // 16 newly unified 3D icons (incl. replaced icon_lock & icon_star)
    'icon_play',
    'icon_replay',
    'icon_revive',
    'icon_share',
    'icon_home',
    'icon_close',
    'icon_infinity',
    'icon_alert',
    'icon_shield',
    'icon_lock',
    'icon_star',
    'icon_energy',
    'icon_music',
    'icon_sound_on',
    'icon_sound_off',
    'icon_vibrate',
    'icon_help',
    'icon_base',
];

export const UI_ICON_TO_ASSET_KEY: Partial<Record<UIIconType, string>> = {
    home: 'icon_home',
    close: 'icon_close',
    play: 'icon_play',
    planet: 'icon_planet',
    infinity: 'icon_infinity',
    lock: 'icon_lock',
    replay: 'icon_replay',
    revive: 'icon_revive',
    speaker_on: 'icon_sound_on',
    speaker_off: 'icon_sound_off',
    settings: 'icon_settings',
    music: 'icon_music',
    vibrate: 'icon_vibrate',
    book: 'icon_codex',
    share: 'icon_share',
    bag: 'icon_supply',
    trophy: 'icon_rank',
    help: 'icon_help',
};

export type UISkinKey =
    | 'btn_primary'
    | 'btn_secondary'
    | 'btn_purple'
    | 'btn_success'
    | 'btn_disabled'
    | 'panel_modal'
    | 'pill_hud'
    | 'home_btn_round'
    | 'home_nav_bar'
    | 'home_progress_pill'
    | 'home_btn_start'
    | 'home_btn_endless'
    | 'btn_back_global'
    | 'starmap_title_bg'
    | 'starmap_badge_normal'
    | 'starmap_badge_selected'
    | 'starmap_bottom_panel'
    | 'starmap_btn_enter'
    | 'region_nameplate'
    | 'tab_bookmark_active'
    | 'tab_bookmark_inactive';

const SKIN_INSETS: Record<UISkinKey, [number, number, number, number]> = {
    btn_primary: [22, 22, 20, 24],
    btn_secondary: [22, 22, 20, 24],
    btn_success: [22, 22, 20, 24],
    btn_purple: [22, 22, 20, 24],
    btn_disabled: [22, 22, 20, 24],
    panel_modal: [52, 52, 52, 52],
    pill_hud: [28, 28, 15, 15],
    home_btn_round: [0, 0, 0, 0],
    home_nav_bar: [0, 0, 0, 0],
    home_progress_pill: [40, 40, 16, 16],
    home_btn_start: [0, 0, 0, 0],
    home_btn_endless: [0, 0, 0, 0],
    btn_back_global: [0, 0, 0, 0],
    starmap_title_bg: [0, 0, 0, 0],
    starmap_badge_normal: [26, 26, 24, 24],
    starmap_badge_selected: [26, 26, 24, 24],
    starmap_bottom_panel: [56, 56, 44, 44],
    starmap_btn_enter: [0, 0, 0, 0],
    region_nameplate: [36, 36, 14, 14],
    tab_bookmark_active: [30, 30, 30, 4],
    tab_bookmark_inactive: [30, 30, 30, 4],
};

function getSkinBundlePath(key: UISkinKey): string {
    if (key === 'btn_back_global' || key.startsWith('starmap_')) {
        return `starmap/${key}`;
    }
    return `ui/${key}`;
}

interface SkinTarget {
    skin: UISkinKey;
    sprite: Sprite;
    fallbackNode: Node;
}

interface FontTarget {
    key: UIFontKey;
    label: Label;
}

interface IconTarget {
    key: string;
    sprite: Sprite;
    fallback: Node;
}

const FONT_KEYS: UIFontKey[] = ['oxanium_bold', 'oxanium_semibold', 'rajdhani_bold'];

class UIKitImpl {
    private frames = new Map<UISkinKey, SpriteFrame>();
    private fonts = new Map<UIFontKey, TTFFont>();
    private iconFrames = new Map<string, SpriteFrame>();
    private targets: SkinTarget[] = [];
    private fontTargets: FontTarget[] = [];
    private iconTargets: IconTarget[] = [];
    private loaded = false;

    public async loadSubset(keys: UISkinKey[], includeFonts = false): Promise<void> {
        const pendingKeys = keys.filter((k) => !this.frames.has(k));
        const pendingFonts = includeFonts ? FONT_KEYS.filter((k) => !this.fonts.has(k)) : [];
        if (pendingKeys.length === 0 && pendingFonts.length === 0) {
            return;
        }

        const [skinResults, fontResults] = await Promise.all([
            Promise.all(
                pendingKeys.map(async (key) => {
                    const sf = await BundleLoader.loadSpriteFrame('lobby', getSkinBundlePath(key));
                    return { key, sf };
                })
            ),
            Promise.all(
                pendingFonts.map(async (key) => {
                    const f = await BundleLoader.loadFont('lobby', `fonts/${key}`);
                    return { key, f };
                })
            ),
        ]);

        for (const { key, sf } of skinResults) {
            if (!sf) continue;
            const [left, right, top, bottom] = SKIN_INSETS[key];
            sf.insetLeft = left;
            sf.insetRight = right;
            sf.insetTop = top;
            sf.insetBottom = bottom;
            this.frames.set(key, sf);
        }

        for (const { key, f } of fontResults) {
            if (f) {
                this.fonts.set(key, f);
            }
        }

        this.loaded = this.frames.size > 0;
        this.refreshAllTargets();
        this.refreshAllFontTargets();
    }

    public async loadAll(): Promise<void> {
        return this.loadSubset(Object.keys(SKIN_INSETS) as UISkinKey[], true);
    }

    public getFrame(key: UISkinKey): SpriteFrame | null {
        return this.frames.get(key) || null;
    }

    public getFont(key: UIFontKey): TTFFont | null {
        return this.fonts.get(key) || null;
    }

    public registerIconFrame(key: string, sf: SpriteFrame | null | undefined): void {
        if (!key || !sf) return;
        this.iconFrames.set(key, sf);
        this.refreshIconTargets(key);
    }

    public getIconFrame(key: string): SpriteFrame | null {
        return this.iconFrames.get(key) || null;
    }

    public resolveIconAssetKey(icon: UIIconType): string | null {
        return UI_ICON_TO_ASSET_KEY[icon] ?? null;
    }

    public async preloadIcons(keys: string[] = ALL_UI_ICON_KEYS): Promise<void> {
        const missing = keys.filter((k) => !this.iconFrames.has(k));
        if (missing.length === 0) return;
        await Promise.all(
            missing.map(async (key) => {
                const sf = await BundleLoader.loadSpriteFrame('lobby', `ui/icons/${key}`).catch(() => null);
                if (sf) {
                    this.iconFrames.set(key, sf);
                }
            })
        );
        this.refreshIconTargets();
    }

    public async loadIcon(key: string): Promise<SpriteFrame | null> {
        const cached = this.iconFrames.get(key);
        if (cached) return cached;
        const sf = await BundleLoader.loadSpriteFrame('lobby', `ui/icons/${key}`).catch(() => null);
        if (sf) {
            this.registerIconFrame(key, sf);
        }
        return sf;
    }

    /**
     * 挂载全站共用图标节点（严格隔离 Sprite 与矢量兜底 Graphics 于两个独立子节点）
     */
    public bindIcon(
        parent: Node,
        name: string,
        iconKey: string,
        iconSize: number,
        fallbackDraw: (fallbackNode: Node) => void
    ): Node {
        return this.bindIconControlled(parent, name, iconKey, iconSize, fallbackDraw).node;
    }

    public bindIconControlled(
        parent: Node,
        name: string,
        iconKey: string,
        iconSize: number,
        fallbackDraw: (fallbackNode: Node) => void
    ): { node: Node; setKey: (nextKey: string, nextFallbackDraw?: (fallbackNode: Node) => void) => void } {
        const holder = new Node(name);
        holder.layer = Layers.Enum.UI_2D;
        holder.addComponent(UITransform).setContentSize(iconSize + 4, iconSize + 4);
        parent.addChild(holder);

        const fallback = new Node(`${name}_Fallback`);
        fallback.layer = Layers.Enum.UI_2D;
        fallback.addComponent(UITransform).setContentSize(iconSize + 4, iconSize + 4);
        holder.addChild(fallback);
        fallbackDraw(fallback);

        const imgNode = new Node(`${name}_Img`);
        imgNode.layer = Layers.Enum.UI_2D;
        imgNode.addComponent(UITransform).setContentSize(iconSize, iconSize);
        const sprite = imgNode.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
        imgNode.active = false;
        holder.addChild(imgNode);

        const target: IconTarget = { key: iconKey, sprite, fallback };
        this.pruneIconTargets();
        this.iconTargets.push(target);
        this.applyIconTarget(target);
        if (!this.iconFrames.has(iconKey)) {
            void this.loadIcon(iconKey);
        }
        return {
            node: holder,
            setKey: (nextKey: string, nextFallbackDraw?: (fallbackNode: Node) => void) => {
                target.key = nextKey;
                if (nextFallbackDraw && fallback.isValid) {
                    nextFallbackDraw(fallback);
                }
                this.applyIconTarget(target);
                if (!this.iconFrames.has(nextKey)) {
                    void this.loadIcon(nextKey);
                }
            },
        };
    }

    /**
     * 为纯数字/符号 Label 绑定轻科幻静态 TTF 字体（加载完成前保持系统字体兜底）。
     * 注意：仅用于纯数字/ASCII/×/+/-等符号，切勿绑定含中文的 Label 以防缺字豆腐块。
     */
    public bindFont(label: Label, key: UIFontKey): void {
        if (!label || !label.isValid) return;
        this.pruneFontTargets();
        const target: FontTarget = { key, label };
        this.fontTargets.push(target);
        this.applyFontTarget(target);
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
    ): { setSkin: (next: UISkinKey) => void; fallbackNode: Node; spriteNode: Node; sprite: Sprite } {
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
            sprite,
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
            const [l, r, t, b] = SKIN_INSETS[target.skin];
            const isSimple = l === 0 && r === 0 && t === 0 && b === 0;
            target.sprite.type = isSimple ? Sprite.Type.SIMPLE : Sprite.Type.SLICED;
            target.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
            if (isSimple) {
                target.sprite.trim = false;
            }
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

    private applyFontTarget(target: FontTarget): void {
        if (!target.label || !target.label.isValid) return;
        const ttf = this.fonts.get(target.key);
        if (ttf) {
            target.label.font = ttf;
            target.label.useSystemFont = false;
            target.label.isBold = false;
        }
    }

    private refreshAllFontTargets(): void {
        this.pruneFontTargets();
        for (const t of this.fontTargets) {
            this.applyFontTarget(t);
        }
    }

    private pruneFontTargets(): void {
        this.fontTargets = this.fontTargets.filter((t) => t.label && t.label.isValid);
    }

    private applyIconTarget(target: IconTarget): void {
        if (!target.sprite || !target.sprite.isValid || !target.fallback || !target.fallback.isValid) return;
        const sf = this.iconFrames.get(target.key);
        if (sf) {
            target.sprite.spriteFrame = sf;
            target.sprite.node.active = true;
            target.fallback.active = false;
        } else {
            target.sprite.node.active = false;
            target.fallback.active = true;
        }
    }

    private refreshIconTargets(key?: string): void {
        this.pruneIconTargets();
        for (const t of this.iconTargets) {
            if (!key || t.key === key) {
                this.applyIconTarget(t);
            }
        }
    }

    private pruneIconTargets(): void {
        this.iconTargets = this.iconTargets.filter(
            (t) => t.sprite && t.sprite.isValid && t.fallback && t.fallback.isValid
        );
    }
}

export const UIKit = new UIKitImpl();
