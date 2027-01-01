import {
    _decorator,
    assetManager,
    Button,
    Color,
    Component,
    Graphics,
    ImageAsset,
    Input,
    Label,
    Mask,
    Node,
    ResolutionPolicy,
    ScrollView,
    Sprite,
    SpriteFrame,
    Texture2D,
    Tween,
    tween,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
    view,
} from 'cc';
import { AdService } from '../core/AdService';
import { BattleSettleGate } from '../core/BattleSettleGate';
import { AudioManager } from '../core/AudioManager';
import {
    resolveCoresGuideAction,
    resolveMaterialGuide,
    type BaseGuideAction,
    type BaseRequirementEvaluation,
    type BaseRequirementSnapshot,
} from '../core/BaseRequirementHelper';
import { BundleLoader } from '../core/BundleLoader';
import {
    MECHANISM_GUIDE_STORAGE_KEY,
    parseSeenMechanismGuides,
    resolveMechanismGuideForStage,
    serializeSeenMechanismGuides,
    type MechanismGuideSpec,
} from '../core/MechanismGuideHelper';
import {
    getNextOverclockSpeed,
    getSpeedIconKey,
    resolveHomeVerticalLayout,
    resolveLockedSlotBadgeState,
    resolvePropBadgeState,
} from '../core/GameplayHudHelper';
import { GameState, InventoryPropKey, ServerEndlessNodeStage, ServerSpaceEventState } from '../core/GameState';
import { NavigationRouter, type RouteEntry } from '../core/NavigationRouter';
import { resolveSceneCompleteGuide, resolveUnlockFxWait, type SceneGuideDecision } from '../core/SceneGuideHelper';
import { ApiClient, ApiError } from '../net/ApiClient';
import { ServerClock } from '../net/ServerClock';
import {
    applyRemoteConfigSummary,
    COMMON_POOL_PITY_CURVE,
    getAdRule,
    getBuildingDef,
    getCampaignStaminaCost,
    getCommonMaterials,
    getDropSignalHint,
    getEndlessStaminaCost,
    getItemDisplayName,
    getItemInventoryCap,
    getLevelDropMaterials,
    getMaterialDef,
    getMaterialDropLevels,
    getQualityColor,
    getQualityLabel,
    getSceneClearRewards,
    MAX_DROP_CHANCE,
    SCENE_COMMON_BIAS,
    SCENE_MILESTONE_TIERS,
    getMotherMatrixPassives,
    getSceneMilestoneReward,
    V2_BOOSTERS,
    V2_BUILDINGS,
    V2_MATERIALS,
    V2_STAMINA_PACKS,
    V2_STAMINA_RULES,
    type StaminaPackId,
} from '../data/V2Config';
import { createMaterialIconNode } from '../ui/MaterialIconView';
import {
    ENDLESS_UNLOCK_LEVEL,
    getPartRepairLore,
    getSceneById,
    getSceneForLevel,
    LEVELS_PER_SCENE,
    MAX_DOCK_SLOTS,
    PlayMode,
    PropType,
    SceneId,
    SCENES,
    TOTAL_CAMPAIGN_LEVELS,
} from '../data/GameTypes';
import { getBossLargeArt } from '../data/LargeArtLibrary';
import { getCampaignLevel, PixelArtLevelDef } from '../data/PixelArtLibrary';
import {
    createCampaignStageStepper,
    createEndlessNodeStageStepper,
    createEventStageStepper,
    generateCampaignStage,
    generateEndlessNodeStage,
    generateEndlessStage,
    generateTutorialStage,
    getCampaignLevelSpec,
    prewarmCampaignStage,
    prewarmEndlessNodeStage,
    type GeneratedStage,
    type StagedGenerationHandle,
} from '../data/ResourceLevels';
import { getStarMapNode, STAR_MAP_NODES } from '../data/StarMapConfig';
import { Platform } from '../platform/Platform';
import { DEFAULT_COMMUNITY_CONTENT, SHARE_IMAGES } from '../platform/PlatformConfig';
import { Colors, DESIGN_HEIGHT, DESIGN_WIDTH, UITokens } from '../ui/Theme';
import { getWorldMapConfig } from '../data/WorldMapConfig';
import { ParallaxController } from '../ui/ParallaxController';
import {
    attachCommonPageBackground,
    createBookmarkTabPanel,
    createButton,
    createGlobalBackButton,
    createGlobalPageHeader,
    createIconButton,
    createLabel,
    createRoundActionButton,
    createUINode,
    drawRoundRect,
} from '../ui/UIHelper';
import { WorldMapView } from '../ui/WorldMapView';
import { EndlessMapView } from '../ui/EndlessMapView';
import { BasePageView, BaseSubTab } from '../ui/BasePageView';
import { MissionPageView, MissionSubTab } from '../ui/MissionPageView';
import { WarehousePageView, WarehouseSubTab } from '../ui/WarehousePageView';
import { drawUIIcon, UIIconType } from '../ui/UIIcons';
import { ALL_UI_ICON_KEYS, UIKit, UISkinKey } from '../ui/UIKit';
import { GameplayVisualView, type RightPropBtnHandle } from './GameplayVisualView';
import { TransportBoard } from './TransportBoard';

const { ccclass } = _decorator;

interface PendingStaminaEntry {
    requiredStamina: number;
    onReady: () => void;
}

interface PlaySession {
    mode: PlayMode;
    sceneId: SceneId;
    levelOrWave: number;
    endlessNodeId?: string;
    endlessNodeConfig?: ServerEndlessNodeStage;
    eventId?: string;
    eventType?: string;
    eventTitle?: string;
    spaceEvent?: ServerSpaceEventState;
    patternName: string;
    finished: boolean;
    stuckShown: boolean;
    usedPropCount: number;
    usedRevive: boolean;
    isTutorial?: boolean;
    sessionId?: string;
    sessionReadyPromise?: Promise<string | undefined>;
    staminaCost: number;
    overclockActive: boolean;
    seedOffset: number;
}

@ccclass('GameController')
export class GameController extends Component {
    private rootNode!: Node;
    private homeLayer!: Node;
    private baseLayer!: Node;
    private starMapLayer!: Node;
    private selectLayer!: Node;
    private endlessLayer!: Node;
    private missionLayer!: Node;
    private warehouseLayer!: Node;
    private codexLayer!: Node;
    private rankLayer!: Node;
    private playLayer!: Node;
    private modalLayer!: Node;
    private basePageView: BasePageView | null = null;
    private missionPageView: MissionPageView | null = null;
    private warehousePageView: WarehousePageView | null = null;
    private baseBgSf: SpriteFrame | null = null;
    private router = new NavigationRouter();
    private bootOverlayNode: Node | null = null;
    private bootOverlayOpacity: UIOpacity | null = null;
    private bootProgressGfx: Graphics | null = null;
    private bootLogoTex: Texture2D | null = null;
    private bootLogoSf: SpriteFrame | null = null;
    private bootProgress = 0;
    private bootTargetProgress = 0;
    private bootFadingOut = false;

    // 资源缓存
    private homeBgSf: SpriteFrame | null = null;
    private commonBgSf: SpriteFrame | null = null;
    private homeIconFrames: Record<string, SpriteFrame> = {};
    private homeIconBindings: Array<{ key: string; sprite: Sprite; fallback: Node }> = [];
    private mascotSf: SpriteFrame | null = null;

    // 首页元素
    private homeBgSprite!: Sprite;
    private homeBgOverlay!: Graphics;
    private homeTitleLogoNode!: Node;
    private homeTitleLogoSprite!: Sprite;
    private homeTitleFallbackNode!: Node;
    private homeMascotStageNode!: Node;
    private homeMascotStageBaseScale = 1;
    private homeMascotGlowNode!: Node;
    private homeMascotNode!: Node;
    private homeMascotSprite!: Sprite;
    private homeMascotBaseY = -10;
    private toastNode!: Node;
    private toastLabel!: Label;
    private toastTimer = 0;
    private homeStarsLabel!: Label;
    private homeCoresLabel!: Label;
    private homeStaminaRegenLabel!: Label;
    private homeStarGroupNode!: Node;
    private homeStaminaOpacity: UIOpacity | null = null;
    private homeStaminaIsFull = false;
    private homeCoreGroupNode!: Node;
    private homeTopResStartX = -270;
    private homeTopResY = 576;
    private homeTopResMaxX = 154;
    private homeAvatarSprite: Sprite | null = null;
    private homeAvatarFallbackNode: Node | null = null;
    private homeAvatarCenterX = 0;
    private homeAvatarCenterY = 0;
    private homeAvatarSize = 60;
    private homePlayCostLabel!: Label;
    private homeBaseRedDot!: Node;
    private homeMissionRedDot!: Node;
    private homeStarMapRedDot: Node | null = null;
    private starMapMilestoneDot: Node | null = null;
    private selectMilestoneDot: Node | null = null;
    private homeHudTickTimer = 0;
    private battleRequestPending = false;
    private eventBattleAttempt = 0;
    private settleGate = new BattleSettleGate();
    private crystalPoolPrewarmed = false;
    private crystalPoolTarget = 324;
    private prewarmTimerId: ReturnType<typeof setTimeout> | null = null;
    private activeWinPanel: Node | null = null;
    private winSettleToken = 0;
    private appShowUnsub: (() => void) | null = null;
    private rankSharedImg: ImageAsset | null = null;
    private rankSharedTex: Texture2D | null = null;
    private rankSharedSf: SpriteFrame | null = null;
    private rankSharedRefreshTimer = 0;
    private rankSharedViewW = 0;
    private rankSharedViewH = 0;
    private rankCanvasSprite: Sprite | null = null;
    private rankRetryElapsed = 0;
    private rankRetryStage = 0;
    private rankTouchLastY = 0;
    private homeLevelHintPillNode!: Node;
    private homeLevelHintSpriteNode!: Node;
    private homeLevelHintFallbackNode!: Node;
    private homeLevelPlanetNode!: Node;
    private homeLevelPrefixLabel!: Label;
    private homeLevelNumLabel!: Label;
    private homeLevelSuffixLabel!: Label;
    private homePlayVisualNode!: Node;
    private homePlayGlowNode!: Node;
    private homePlayGlowOpacity!: UIOpacity;
    private homePlayFxGfx!: Graphics;
    private homeEndlessSprite!: Sprite;
    private homeEndlessBtnGfx!: Graphics;

    // 星域选择页（宇宙星图）状态
    private starMapBgSf: SpriteFrame | null = null;
    private starMapPlanetFrames: Record<string, SpriteFrame> = {};
    private starMapSelectedId: SceneId = 'star_mine';
    private starMapSelectedUnlocked = true;
    private starMapParallax = new ParallaxController({
        maxTiltRange: 0.24,
        smoothLambda: 10.5,
        recenterLambda: 0.06,
        deadzone: 0.008,
    });
    private starMapBgImgNode: Node | null = null;
    private starMapAmbientNode: Node | null = null;
    private starMapMeteorNode: Node | null = null;
    private starMapMeteorGfx: Graphics | null = null;
    private starMapRouteParallaxNode: Node | null = null;
    private starMapAmbientGfx: Graphics | null = null;
    private starMapStars: Array<{ x: number; y: number; r: number; phase: number; speed: number; warm: boolean }> = [];
    private starMapMotes: Array<{ x: number; y: number; r: number; phase: number; vx: number; vy: number; cyan: boolean }> = [];
    private starMapRouteFxGfx: Graphics | null = null;
    private starMapRoutesData: Array<{
        p0: { x: number; y: number };
        c: { x: number; y: number };
        p2: { x: number; y: number };
        mid: { x: number; y: number };
        unlocked: boolean;
    }> = [];
    private starMapScrollView: ScrollView | null = null;
    private starMapContentNode: Node | null = null;
    private starMapViewH = 900;
    private starMapContentH = 900;
    private starMapFocusVy = 0;
    private starMapAutoSnapping = false;
    private starMapNodeRefs: Record<string, {
        holderNode: Node;
        holderOpacity: UIOpacity;
        holderBaseX: number;
        holderBaseY: number;
        depthFactor: number;
        planetNode: Node;
        badgeNode: Node;
        baseScale: number;
        baseY: number;
        floatPhase: number;
        floatSpeed: number;
        auraNode: Node;
        auraOpacity: UIOpacity;
        haloNode: Node;
        orbitRingNode: Node;
        badgeSetSkin: (next: UISkinKey) => void;
    }> = {};
    private starMapThumbBoxNode: Node | null = null;
    private starMapThumbGlowGfx: Graphics | null = null;
    private starMapThumbPopTimer = 0;
    private starMapBottomThumbSprite!: Sprite;
    private starMapBottomThumbFallback!: Node;
    private starMapBottomTitleLabel!: Label;
    private starMapBottomDescLabel!: Label;
    private starMapEnterBtnSprite!: Sprite;
    private starMapEnterBtnNode: Node | null = null;
    private starMapEnterBtnLabel: Label | null = null;
    private starMapEnterAdBadgeNode: Node | null = null;
    private starMapEnterGuideNode: Node | null = null;
    private starMapEnterGuideLabel: Label | null = null;
    private starMapEnterGuideOpacity: UIOpacity | null = null;
    private starMapEnterGuideTimer = 0;
    private starMapEnterGuideBaseY = 82;
    private starMapEnterGlowNode: Node | null = null;
    private starMapEnterGlowOpacity: UIOpacity | null = null;
    private starMapEnterFxGfx: Graphics | null = null;
    // 星域全通引导：通关弹窗跳星图后的一次性解锁动画（pending 消费后清空，防重播）
    private pendingStarMapUnlockFx: { sceneId: SceneId } | null = null;
    /**
     * 首通全通瞬间服务端尚未回包，isSceneUnlocked 仍为 false。
     * 此时先跳星图并聚焦，等权威状态确认解锁后再播完整三幕，避免「假装解锁」的视觉。
     * 超时或结算失败则按方案兜底分支播冷蓝引导脉冲。
     */
    private starMapUnlockFxWait: { sceneId: SceneId; token: number; elapsed: number } | null = null;
    private starMapUnlockFxWaitToken = 0;
    private starMapUnlockFx: {
        sceneId: SceneId;
        t: number;
        duration: number;
        unlocked: boolean;
        routeIdx: number;
        waveNode: Node | null;
        waveGfx: Graphics | null;
        floatNode: Node | null;
        floatOpacity: UIOpacity | null;
        sfxAwakenPlayed: boolean;
        sfxBadgePlayed: boolean;
        badgeSwapped: boolean;
        /** 弹跳基准缩放：启动时快照一次，逐帧绝对赋值，避免以上一帧为基数累乘放大 */
        baseScale: number;
    } | null = null;

    // 选关 / 图鉴 / 榜单页状态
    private selectedSceneId: SceneId = 'star_mine';
    private worldMapView: WorldMapView | null = null;
    private endlessMapView: EndlessMapView | null = null;
    private endlessRefreshPending = false;
    private homeEventAlertNode: Node | null = null;
    private homeEventPulseGfx: Graphics | null = null;
    private homeEventLabel: Label | null = null;
    private homeEventIconCtrl: { node: Node; setKey: (nextKey: string, nextFallbackDraw?: (fb: Node) => void) => void } | null = null;
    private autoShownEventIds = new Set<string>();
    private activeModalPanel: Node | null = null;
    private activeModalMask: Node | null = null;
    private selectContentNode!: Node;
    private codexTab: 'rules' | 'story' = 'rules';
    private rankTab: 'level' | 'stars' | 'endless' = 'level';
    private rankAvatarSf: SpriteFrame | null = null;
    private rankAvatarUrlLoaded = '';

    // 局内元素
    private playBgSprite!: Sprite;
    private playBgGraphics!: Graphics;
    private gameplayView: GameplayVisualView | null = null;
    private boardGraphics!: Graphics;
    private dockQueueGraphics!: Graphics;
    private playLoadingOverlay: Node | null = null;
    private playLoadingOpacity: UIOpacity | null = null;
    private playLoadingRingNode: Node | null = null;
    private playLoadingSubLabel: Label | null = null;
    private playLoadingTimeoutBox: Node | null = null;
    private playLoadingFadingOut = false;
    private pendingStageGen: {
        mode: PlayMode;
        levelOrWave: number;
        isTutorial: boolean;
        boosterId?: 'booster_overclock';
        endlessStage?: ServerEndlessNodeStage;
        spaceEvent?: ServerSpaceEventState;
        expectedCost: number;
        expectedSeedOffset: number;
        stepHandle: StagedGenerationHandle;
        elapsed: number;
        timedOut: boolean;
        recreate: () => StagedGenerationHandle;
    } | null = null;
    private playSubLabel!: Label;
    private playHintLabel!: Label;
    private playHintTimer = 0;
    private speedPropNode: Node | null = null;
    private speedBtnHandle: RightPropBtnHandle | null = null;
    private overclockActiveRing: Graphics | null = null;
    private overclockRequestPending = false;
    private undoBtnNode!: Node;
    private undoBtnHandle: RightPropBtnHandle | null = null;
    private magnetActiveRing!: Graphics;
    private tutorialPointerNode!: Node;
    private tutorialTipLabel!: Label;
    private speedMultiplier = 1;
    private magnetSelectMode = false;
    private slotLabels: Label[] = [];
    private slotHitButtons: Node[] = [];
    private queueFrontLabels: Label[] = [];
    private queueSubLabels: Label[][] = [];
    private queueDepthLabels: Label[] = [];
    private queueHitButtons: Node[] = [];
    private propButtons: Partial<Record<PropType, RightPropBtnHandle>> = {};

    private board = new TransportBoard();
    private session: PlaySession | null = null;
    private safeTop = 44;
    private safeBottom = 24;
    private capsuleCenterFromTop = 64;
    private capsuleRightMargin = 196;
    private fullWidth = DESIGN_WIDTH;
    private fullHeight = DESIGN_HEIGHT;
    private animTime = 0;

    private boardCenterX = 0;
    private boardCenterY = 140;
    private boardMaxW = 704;
    private boardMaxH = 704;
    private dockY = -280;
    private queueTopY = -368;

    protected onLoad(): void {
        view.setDesignResolutionSize(DESIGN_WIDTH, DESIGN_HEIGHT, ResolutionPolicy.FIXED_WIDTH);
        const vis = view.getVisibleSize();
        const visW = Math.floor(vis.width);
        const visH = Math.floor(vis.height);
        this.fullWidth = visW > 0 ? Math.max(DESIGN_WIDTH, visW) : DESIGN_WIDTH;
        this.fullHeight = visH > 0 ? Math.max(960, visH) : DESIGN_HEIGHT;

        Platform.share.enableShareMenu();
        const insets = Platform.system.getSafeAreaInsets(this.fullWidth, this.fullHeight);
        this.safeTop = insets.top;
        this.safeBottom = insets.bottom;
        this.capsuleCenterFromTop = insets.capsuleCenterFromTop;
        this.capsuleRightMargin = insets.capsuleRightMargin;

        this.rootNode = this.node;
        const rootTf = this.rootNode.getComponent(UITransform);
        if (rootTf) {
            rootTf.setContentSize(this.fullWidth, this.fullHeight);
        }
        const bgNode = createUINode('GlobalBg', this.rootNode, this.fullWidth, this.fullHeight);
        drawRoundRect(bgNode, this.fullWidth, this.fullHeight, 0, '#0D1B3E');

        AudioManager.init(this.rootNode);
        this.buildHomeLayer();
        this.homeLayer.active = false;
        this.baseLayer = createUINode('BaseLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.baseLayer.active = false;
        this.starMapLayer = createUINode('StarMapLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.starMapLayer.active = false;
        this.selectLayer = createUINode('LevelSelectLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.selectLayer.active = false;
        this.endlessLayer = createUINode('EndlessLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.endlessLayer.active = false;
        this.missionLayer = createUINode('MissionLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.missionLayer.active = false;
        this.warehouseLayer = createUINode('WarehouseLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.warehouseLayer.active = false;
        this.codexLayer = createUINode('CodexLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.codexLayer.active = false;
        this.rankLayer = createUINode('RankLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.rankLayer.active = false;
        this.buildPlayLayer();
        this.modalLayer = createUINode('ModalLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.modalLayer.active = false;
        this.buildBootOverlay();
        this.buildToastLayer();

        // 监听切回前台静默刷新服务端状态（体力、离线产出、红点）
        this.appShowUnsub = Platform.system.onShow(() => {
            if (!GameState.instance.onlineReady) return;
            void GameState.instance.refreshFromServer().then(() => {
                if (GameState.instance.phase === 'home') {
                    this.refreshHomeHUD();
                }
            }).catch(() => {
                // 静默忽略后台切回网络抖动
            });
        });

        void this.bootstrapAndLoadAssets();
    }

    private disposeBootLogoAssets(): void {
        if (this.bootLogoSf) {
            this.bootLogoSf.destroy();
            this.bootLogoSf = null;
        }
        if (this.bootLogoTex) {
            this.bootLogoTex.destroy();
            this.bootLogoTex = null;
        }
    }

    private buildBootOverlay(): void {
        const layer = createUINode('BootOverlayLayer', this.rootNode, this.fullWidth, this.fullHeight);
        drawRoundRect(layer, this.fullWidth, this.fullHeight, 0, '#0D1B3E');
        layer.on(Input.EventType.TOUCH_START, () => {
            // 吞掉启动过渡期间的误触点击
        });

        // 复用 first-screen.js 同位置同尺寸 Logo，避免 88%->100% 过渡期间 Logo 提前消失
        const logoNode = createUINode('BootLogo', layer, Math.round(this.fullWidth * 0.78), Math.round(this.fullHeight * 0.16));
        logoNode.setPosition(0, Math.round(this.fullHeight * 0.04));
        const logoSprite = logoNode.addComponent(Sprite);
        logoSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        logoSprite.trim = false;
        logoNode.active = false;

        const applyLogoSize = (imgW: number, imgH: number): void => {
            const imgAspect = imgW / Math.max(1, imgH);
            const canvasAspect = this.fullWidth / Math.max(1, this.fullHeight);
            let widthRatio = 0.78;
            let heightRatio = widthRatio * canvasAspect / imgAspect;
            if (heightRatio > 0.32) {
                heightRatio = 0.32;
                widthRatio = heightRatio * imgAspect / canvasAspect;
            }
            const tf = logoNode.getComponent(UITransform);
            if (tf) {
                tf.setContentSize(Math.round(widthRatio * this.fullWidth), Math.round(heightRatio * this.fullHeight));
            }
        };

        let attachedSync = false;
        try {
            const cachedImg = Platform.system.getFirstScreenLogo();
            if (cachedImg && cachedImg.width > 0 && cachedImg.height > 0) {
                const imgAsset = new ImageAsset(cachedImg);
                const tex = new Texture2D();
                tex.image = imgAsset;
                const sf = new SpriteFrame();
                sf.texture = tex;
                this.bootLogoTex = tex;
                this.bootLogoSf = sf;
                logoSprite.spriteFrame = sf;
                applyLogoSize(cachedImg.width, cachedImg.height);
                logoNode.active = true;
                attachedSync = true;
            }
        } catch {
            // 降级为异步加载大厅标题图
        }
        if (!attachedSync) {
            void BundleLoader.loadSpriteFrame('lobby', 'title_logo').then((sf) => {
                if (!sf || !logoSprite.isValid) return;
                logoSprite.spriteFrame = sf;
                const orig = sf.originalSize;
                applyLogoSize(orig.width, orig.height);
                logoNode.active = true;
            });
        }

        const barW = Math.round(this.fullWidth * 0.54);
        const barH = 8;
        const barNode = createUINode('BootProgressBar', layer, barW + 8, barH + 8);
        barNode.setPosition(0, Math.round(-this.fullHeight * 0.34));
        this.bootProgressGfx = barNode.addComponent(Graphics);

        this.bootOverlayNode = layer;
        this.bootOverlayOpacity = layer.addComponent(UIOpacity);
        this.bootOverlayOpacity.opacity = 255;
        const bootRange = Platform.system.getBootProgressRange();
        this.bootProgress = bootRange.initial;
        this.bootTargetProgress = bootRange.target;
        this.bootFadingOut = false;
        this.drawBootProgress(this.bootProgress);
    }

    private drawBootProgress(ratio: number): void {
        const g = this.bootProgressGfx;
        if (!g || !g.isValid) return;
        const r = Math.max(0, Math.min(1, ratio));
        const barW = Math.round(this.fullWidth * 0.54);
        const barH = 8;
        const halfW = barW / 2;
        const halfH = barH / 2;
        g.clear();
        g.fillColor = new Color(26, 48, 92, 255);
        g.rect(-halfW, -halfH, barW, barH);
        g.fill();
        if (r > 0.001) {
            g.fillColor = new Color(56, 189, 248, 255);
            g.rect(-halfW, -halfH, barW * r, barH);
            g.fill();
        }
    }

    private showNetworkRetryModal(message: string): void {
        const panelH = this.clampModalHeight(420);
        const panel = this.clearAndShowModal(540, panelH, '网络连接失败', Colors.danger, () => {
            this.closeModal();
            void this.bootstrapAndLoadAssets();
        });
        const box = createUINode('NetRetryBox', panel, 468, 136);
        box.setPosition(0, 22);
        drawRoundRect(box, 468, 136, 16, '#071024E8', '#334155', 1.6);
        createLabel(
            'NetRetryDesc',
            box,
            `${message || '无法连接游戏服务器'}\n请确认网络畅通后重试。`,
            20,
            Colors.textSub,
            false,
            428,
            104,
            true
        );
        createButton(
            'NetRetryBtn',
            panel,
            '重试连接',
            280,
            68,
            Colors.primary,
            Colors.textMain,
            24,
            () => {
                this.closeModal();
                void this.bootstrapAndLoadAssets();
            },
            '#FFD08A',
            'btn_primary',
            'replay'
        ).node.setPosition(0, -panelH / 2 + 72);
    }

    private async bootstrapAndLoadAssets(): Promise<void> {
        // 先完成联网登录与权威状态同步（未登录成功则显示重试弹窗）
        if (!GameState.instance.onlineReady) {
            try {
                const state = await ApiClient.ensureLogin();
                GameState.instance.applyServerState(state);
                void ApiClient.getConfigSummary().then((summary) => {
                    applyRemoteConfigSummary(summary);
                }).catch(() => {
                    // 使用本地镜像配置兜底
                });
                void Platform.auth.fetchUserProfile(false).then((prof) => {
                    if (prof) {
                        GameState.instance.setUserProfile(prof.nickName, prof.avatarUrl);
                        this.refreshHomeAvatar();
                    }
                });
            } catch (err: any) {
                if (this.bootOverlayNode && this.bootOverlayNode.isValid) {
                    this.bootOverlayNode.active = false;
                }
                this.showNetworkRetryModal(err instanceof ApiError ? err.message : '无法连接服务器');
                return;
            }
        }

        const needsTutorial = !GameState.instance.save.tutorialCompleted;
        const homeIconKeys = [
            'icon_settings',
            'icon_help',
            'icon_base',
            'icon_star',
            'icon_core',
            'icon_planet',
            'icon_codex',
            'icon_supply',
            'icon_rank',
        ];
        const homeSkinKeys: UISkinKey[] = [
            'home_btn_round',
            'home_progress_pill',
            'home_btn_start',
            'home_btn_endless',
            'home_nav_bar',
            'btn_primary',
            'btn_secondary',
            'btn_purple',
            'btn_success',
            'btn_disabled',
            'panel_modal',
            'pill_hud',
        ];

        // 阶段一：仅加载首页必需资源（带 4 秒兜底超时，防止弱网/异常阻塞启动）
        const phase1 = (async () => {
            await BundleLoader.loadBundle('lobby').catch(() => null);
            const [mascot, titleLogo, homeBg, baseBg, commonBg, ...restIcons] = await Promise.all([
                BundleLoader.loadSpriteFrame('lobby', 'mascot_robot'),
                BundleLoader.loadSpriteFrame('lobby', 'title_logo'),
                BundleLoader.loadSpriteFrame('lobby', 'bg_home'),
                BundleLoader.loadSpriteFrame('lobby', 'bg_base'),
                BundleLoader.loadSpriteFrame('lobby', 'bg_common'),
                ...homeIconKeys.map((k) => BundleLoader.loadSpriteFrame('lobby', `ui/icons/${k}`)),
                UIKit.loadSubset(homeSkinKeys, true),
            ]);

            homeIconKeys.forEach((k, idx) => {
                const sf = restIcons[idx] as SpriteFrame | null;
                if (sf) {
                    this.homeIconFrames[k] = sf;
                    UIKit.registerIconFrame(k, sf);
                }
            });
            this.refreshHomeIconBindings();

            if (mascot) {
                this.mascotSf = mascot;
                if (this.homeMascotSprite && this.homeMascotSprite.isValid) {
                    this.homeMascotSprite.spriteFrame = mascot;
                    const orig = mascot.originalSize;
                    // 主角与紧凑圆台一体居中展示，保持比例清晰
                    const sc = Math.min(470 / Math.max(1, orig.width), 440 / Math.max(1, orig.height));
                    const tf = this.homeMascotNode.getComponent(UITransform);
                    if (tf) {
                        tf.setContentSize(Math.round(orig.width * sc), Math.round(orig.height * sc));
                    }
                    this.homeMascotNode.active = true;
                }
            }
            if (titleLogo && this.homeTitleLogoSprite && this.homeTitleLogoSprite.isValid) {
                this.homeTitleLogoSprite.spriteFrame = titleLogo;
                const orig = titleLogo.originalSize;
                const scale = Math.min(540 / Math.max(1, orig.width), 210 / Math.max(1, orig.height));
                const tf = this.homeTitleLogoNode.getComponent(UITransform);
                if (tf) {
                    tf.setContentSize(Math.round(orig.width * scale), Math.round(orig.height * scale));
                }
                this.homeTitleLogoNode.active = true;
                if (this.homeTitleFallbackNode && this.homeTitleFallbackNode.isValid) {
                    this.homeTitleFallbackNode.active = false;
                }
            }
            if (homeBg) this.homeBgSf = homeBg;
            if (baseBg) this.baseBgSf = baseBg;
            if (commonBg) this.commonBgSf = commonBg;
            this.applyHomeBackground();
        })();

        const timeout = new Promise<void>((resolve) => {
            setTimeout(resolve, 4000);
        });
        await Promise.race([phase1, timeout]);

        if (needsTutorial) {
            this.startTutorialLevel();
        } else {
            this.showHome();
        }

        // 首屏进入后错峰静默预加载 3 个激励视频广告位
        AdService.preloadAll();

        this.bootProgress = 1;
        this.bootTargetProgress = 1;
        this.drawBootProgress(1);
        this.bootFadingOut = true;

        // 阶段二：后台静默预加载星域页、局内背景、音频与其余皮肤
        void this.loadSecondaryAssetsAsync();
    }

    private async loadSecondaryAssetsAsync(): Promise<void> {
        await BundleLoader.preloadAll();

        const planetKeys = STAR_MAP_NODES.map((n) => n.planetAssetKey);
        const [starMapBg, iconLock, commonBg, ...planetFrames] = await Promise.all([
            BundleLoader.loadSpriteFrame('lobby', 'starmap/bg_starmap'),
            BundleLoader.loadSpriteFrame('lobby', 'ui/icons/icon_lock'),
            this.commonBgSf ? Promise.resolve(this.commonBgSf) : BundleLoader.loadSpriteFrame('lobby', 'bg_common'),
            ...planetKeys.map((k) => BundleLoader.loadSpriteFrame('lobby', `starmap/${k}`)),
            UIKit.loadAll(),
            UIKit.preloadIcons(ALL_UI_ICON_KEYS),
            this.gameplayView ? this.gameplayView.loadAssets() : Promise.resolve(false),
        ]);

        if (iconLock) this.homeIconFrames['icon_lock'] = iconLock;
        planetKeys.forEach((k, idx) => {
            const sf = planetFrames[idx] as SpriteFrame | null;
            if (sf) this.starMapPlanetFrames[k] = sf;
        });
        if (starMapBg) this.starMapBgSf = starMapBg;
        if (commonBg) {
            this.commonBgSf = commonBg;
            this.missionPageView?.setBackgroundSpriteFrame(commonBg);
            this.warehousePageView?.setBackgroundSpriteFrame(commonBg);
        }

        if (GameState.instance.phase === 'starmap') {
            this.rebuildStarMapUI();
        }
        if (this.session) {
            this.applyGameplayUnifiedBg();
            if (GameState.instance.phase === 'playing') {
                this.redrawPlayScene();
            }
        }
    }

    private applyHomeBackground(): void {
        if (!this.homeBgOverlay || !this.homeBgOverlay.isValid) return;
        const sf = this.homeBgSf;
        const g = this.homeBgOverlay;
        g.clear();
        const hw = this.fullWidth / 2;
        const hh = this.fullHeight / 2;
        if (sf && this.homeBgSprite && this.homeBgSprite.isValid) {
            this.homeBgSprite.spriteFrame = sf;
            this.homeBgSprite.node.active = true;
            // 仅在顶栏 HUD 与底部按钮区做轻量暗渐变带，保持中景星际基地明亮通透
            g.fillColor = new Color(6, 13, 32, 92);
            g.rect(-hw, hh - 280, this.fullWidth, 280);
            g.fill();
            g.fillColor = new Color(6, 13, 32, 52);
            g.rect(-hw, hh - 360, this.fullWidth, 80);
            g.fill();
            g.fillColor = new Color(6, 13, 32, 104);
            g.rect(-hw, -hh, this.fullWidth, 340);
            g.fill();
            g.fillColor = new Color(6, 13, 32, 48);
            g.rect(-hw, -hh + 340, this.fullWidth, 90);
            g.fill();
        } else {
            if (this.homeBgSprite && this.homeBgSprite.isValid) {
                this.homeBgSprite.node.active = false;
            }
            g.fillColor = new Color().fromHEX(Colors.bg);
            g.rect(-hw, -hh, this.fullWidth, this.fullHeight);
            g.fill();
        }
    }

    private bindHomeIcon(
        parent: Node,
        name: string,
        iconKey: string,
        iconSize: number,
        fallbackType: UIIconType,
        fallbackColor: string,
        fallbackSecColor?: string
    ): Node {
        const holder = createUINode(name, parent, iconSize + 4, iconSize + 4);
        const fallback = createUINode(`${name}_Fallback`, holder, iconSize + 4, iconSize + 4);
        const fg = fallback.addComponent(Graphics);
        drawUIIcon(fg, fallbackType, iconSize * 0.84, fallbackColor, fallbackSecColor);

        const spriteNode = createUINode(`${name}_Img`, holder, iconSize, iconSize);
        const sprite = spriteNode.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.trim = false;
        spriteNode.active = false;

        this.homeIconBindings.push({ key: iconKey, sprite, fallback });
        const existed = this.homeIconFrames[iconKey];
        if (existed) {
            sprite.spriteFrame = existed;
            spriteNode.active = true;
            fallback.active = false;
        }
        return holder;
    }

    private refreshHomeIconBindings(): void {
        this.homeIconBindings = this.homeIconBindings.filter(
            (b) => b.sprite && b.sprite.isValid && b.fallback && b.fallback.isValid
        );
        for (const b of this.homeIconBindings) {
            const sf = this.homeIconFrames[b.key];
            if (sf) {
                b.sprite.spriteFrame = sf;
                b.sprite.node.active = true;
                b.fallback.active = false;
            }
        }
    }

    private drawHexButton(
        g: Graphics,
        w: number,
        h: number,
        chamfer: number,
        fillHex: string,
        strokeHex: string,
        lineWidth = 3
    ): void {
        g.clear();
        const hw = w / 2;
        const hh = h / 2;
        g.moveTo(-hw + chamfer, hh);
        g.lineTo(hw - chamfer, hh);
        g.lineTo(hw, 0);
        g.lineTo(hw - chamfer, -hh);
        g.lineTo(-hw + chamfer, -hh);
        g.lineTo(-hw, 0);
        g.close();
        g.fillColor = new Color().fromHEX(fillHex);
        g.fill();
        g.strokeColor = new Color().fromHEX(strokeHex);
        g.lineWidth = lineWidth;
        g.stroke();
    }

    private applyGameplayUnifiedBg(): void {
        if (!this.playBgGraphics || !this.playBgGraphics.isValid) return;
        const g = this.playBgGraphics;
        g.clear();
        if (this.commonBgSf && this.playBgSprite && this.playBgSprite.isValid) {
            this.playBgSprite.spriteFrame = this.commonBgSf;
            this.playBgSprite.node.active = true;
            // 仅在顶部导航文字区叠加极轻暗渐变，确保晴空背景通透同时白字可读
            const hw = this.fullWidth / 2;
            const hh = this.fullHeight / 2;
            g.fillColor = new Color(10, 22, 48, 86);
            g.rect(-hw, hh - 205, this.fullWidth, 205);
            g.fill();
        } else {
            if (this.playBgSprite && this.playBgSprite.isValid) {
                this.playBgSprite.node.active = false;
            }
            g.fillColor = new Color().fromHEX(Colors.bg);
            g.rect(-this.fullWidth / 2, -this.fullHeight / 2, this.fullWidth, this.fullHeight);
            g.fill();
        }
    }

    // =========================================================================
    // 1. 未来科技首页（HomeLayer — 基于星际基地冒险参考图分层重构）
    // =========================================================================

    private buildHomeLayer(): void {
        this.homeLayer = createUINode('HomeLayer', this.rootNode, this.fullWidth, this.fullHeight);
        this.homeIconBindings = [];

        const bgScale = Math.max(this.fullWidth / DESIGN_WIDTH, this.fullHeight / DESIGN_HEIGHT);
        const bgImg = createUINode('HomeBgImg', this.homeLayer, Math.ceil(DESIGN_WIDTH * bgScale), Math.ceil(DESIGN_HEIGHT * bgScale));
        this.homeBgSprite = bgImg.addComponent(Sprite);
        this.homeBgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        bgImg.active = false;

        const overlayNode = createUINode('HomeBgOverlay', this.homeLayer, this.fullWidth, this.fullHeight);
        this.homeBgOverlay = overlayNode.addComponent(Graphics);
        this.applyHomeBackground();

        // 与微信右上角胶囊按钮水平居中对齐，动态避让 capsuleRightMargin（无 + 号）
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const topLeftEdge = -this.fullWidth / 2 + 24;
        const topRightEdge = this.fullWidth / 2 - this.capsuleRightMargin - 10;
        const availTopW = Math.max(300, topRightEdge - topLeftEdge);

        const avatarSize = 78;
        const topGap = availTopW < 380 ? 12 : 16;
        this.homeAvatarSize = avatarSize;
        this.homeAvatarCenterX = topLeftEdge + avatarSize / 2;
        this.homeAvatarCenterY = capsuleBarY;

        // 左上角用户头像（圆形裁剪，未登录/未授权时显示默认指挥官占位图，点击可授权同步头像）
        const avatarBtnNode = createUINode('HomeAvatarBtn', this.homeLayer, avatarSize, avatarSize);
        avatarBtnNode.setPosition(this.homeAvatarCenterX, this.homeAvatarCenterY);
        UIKit.attachSkin(avatarBtnNode, 'home_btn_round', avatarSize, avatarSize, (fb) => {
            const fg = fb.addComponent(Graphics);
            fg.fillColor = new Color(13, 23, 54, 230);
            fg.circle(0, 0, avatarSize / 2);
            fg.fill();
            fg.strokeColor = new Color().fromHEX(Colors.secondary);
            fg.lineWidth = 2.8;
            fg.circle(0, 0, avatarSize / 2 - 1.5);
            fg.stroke();
        });
        const avatarMaskSize = 68;
        const avatarMaskNode = createUINode('HomeAvatarMask', avatarBtnNode, avatarMaskSize, avatarMaskSize);
        const avatarMask = avatarMaskNode.addComponent(Mask);
        avatarMask.type = Mask.Type.GRAPHICS_STENCIL;
        const maskGfx = avatarMaskNode.getComponent(Graphics) || avatarMaskNode.addComponent(Graphics);
        maskGfx.clear();
        maskGfx.fillColor = Color.WHITE;
        maskGfx.circle(0, 0, avatarMaskSize / 2);
        maskGfx.fill();

        const avatarFallback = createUINode('HomeAvatarFallback', avatarMaskNode, avatarMaskSize, avatarMaskSize);
        const afg = avatarFallback.addComponent(Graphics);
        afg.fillColor = new Color().fromHEX('#132652');
        afg.circle(0, 0, avatarMaskSize / 2);
        afg.fill();
        afg.fillColor = new Color().fromHEX('#7DD3FC');
        afg.circle(0, 9, 11);
        afg.fill();
        afg.roundRect(-18, -28, 36, 24, 12);
        afg.fill();
        this.homeAvatarFallbackNode = avatarFallback;

        const avatarSpriteNode = createUINode('HomeAvatarSprite', avatarMaskNode, avatarMaskSize, avatarMaskSize);
        const avatarSprite = avatarSpriteNode.addComponent(Sprite);
        avatarSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        avatarSpriteNode.active = false;
        this.homeAvatarSprite = avatarSprite;

        const avatarRingNode = createUINode('HomeAvatarRing', avatarBtnNode, avatarSize, avatarSize);
        const arg = avatarRingNode.addComponent(Graphics);
        arg.strokeColor = new Color().fromHEX('#38BDF8');
        arg.lineWidth = 2.5;
        arg.circle(0, 0, avatarMaskSize / 2 + 1);
        arg.stroke();

        const aBtn = avatarBtnNode.addComponent(Button);
        aBtn.transition = Button.Transition.SCALE;
        aBtn.zoomScale = 0.92;
        avatarBtnNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            const gs = GameState.instance;
            if (!gs.save.userProfile?.avatarUrl && Platform.caps.interactiveProfileAuth) {
                void Platform.auth.fetchUserProfile(true).then((res) => {
                    if (res) {
                        gs.setUserProfile(res.nickName, res.avatarUrl);
                        this.refreshHomeAvatar();
                        this.showToast(`已同步头像：${res.nickName}`);
                    } else {
                        this.showToast(`指挥官：${gs.save.userProfile?.nickName || '星河队长'}`);
                    }
                });
            } else {
                this.showToast(`指挥官：${gs.save.userProfile?.nickName || '星河队长'}`);
            }
        });

        // 无边框顶栏资源展示：⚡体力（点击补给） + 晶核（使用 Oxanium SemiBold，放大号角）
        this.homeTopResStartX = topLeftEdge + avatarSize + topGap;
        this.homeTopResY = capsuleBarY;
        this.homeTopResMaxX = topRightEdge;

        this.homeStarGroupNode = createUINode('StaminaChip', this.homeLayer, 184, 54);
        this.homeStarGroupNode.setPosition(this.homeTopResStartX, capsuleBarY);
        this.homeStaminaOpacity = this.homeStarGroupNode.addComponent(UIOpacity);
        this.homeStaminaOpacity.opacity = 255;
        const staminaIconHolder = createUINode('StaminaIconHolder', this.homeStarGroupNode, 38, 40);
        staminaIconHolder.setPosition(18, 2);
        const staminaGlyph = createLabel('StaminaGlyph', staminaIconHolder, '⚡', 32, '#FDE047', true, 38, 40);
        staminaGlyph.overflow = Label.Overflow.NONE;
        this.homeStarsLabel = createLabel('StaminaNum', this.homeStarGroupNode, '30', 30, '#FDE047', true, 140, 42);
        this.homeStarsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.homeStarsLabel.overflow = Label.Overflow.NONE;
        this.homeStarsLabel.enableShadow = true;
        this.homeStarsLabel.shadowColor = new Color(6, 14, 34, 235);
        this.homeStarsLabel.shadowOffset = new Vec2(0, -2);
        this.homeStarsLabel.shadowBlur = 3;
        this.homeStarsLabel.node.getComponent(UITransform)?.setAnchorPoint(new Vec2(0, 0.5));
        this.homeStarsLabel.node.setPosition(40, 0);
        UIKit.bindFont(this.homeStarsLabel, 'oxanium_semibold');
        this.homeStaminaRegenLabel = createLabel('StaminaRegen', this.homeStarGroupNode, '', 15, '#93C5FD', false, 130, 22);
        this.homeStaminaRegenLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.homeStaminaRegenLabel.overflow = Label.Overflow.NONE;
        this.homeStaminaRegenLabel.node.getComponent(UITransform)?.setAnchorPoint(new Vec2(0, 0.5));
        this.homeStaminaRegenLabel.node.setPosition(41, -18);
        this.homeStaminaRegenLabel.node.active = false;
        const stamBtn = this.homeStarGroupNode.addComponent(Button);
        stamBtn.transition = Button.Transition.SCALE;
        stamBtn.zoomScale = 0.94;
        this.homeStarGroupNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            this.showStaminaRefillModal();
        });

        this.homeCoreGroupNode = createUINode('CoreChip', this.homeLayer, 160, 50);
        this.homeCoreGroupNode.setPosition(this.homeTopResStartX + 154, capsuleBarY);
        const coreIconNode = this.bindHomeIcon(this.homeCoreGroupNode, 'CoreIcon', 'icon_core', 38, 'planet', Colors.secondary);
        coreIconNode.setPosition(19, 0);
        this.homeCoresLabel = createLabel('CoreNum', this.homeCoreGroupNode, '0', 30, '#E0F2FE', true, 140, 42);
        this.homeCoresLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.homeCoresLabel.overflow = Label.Overflow.NONE;
        this.homeCoresLabel.enableShadow = true;
        this.homeCoresLabel.shadowColor = new Color(6, 14, 34, 235);
        this.homeCoresLabel.shadowOffset = new Vec2(0, -2);
        this.homeCoresLabel.shadowBlur = 3;
        this.homeCoresLabel.node.getComponent(UITransform)?.setAnchorPoint(new Vec2(0, 0.5));
        this.homeCoresLabel.node.setPosition(44, 0);
        UIKit.bindFont(this.homeCoresLabel, 'oxanium_semibold');

        this.layoutHomeTopResources();

        // 右侧垂直居中轻挂件栏（设置 / 榜单 / 故事，放大图标与按钮）
        const sideX = this.fullWidth / 2 - 54;
        const sideCenterY = 10;
        const sidePitch = 108;
        const buildSideBtn = (
            name: string,
            yPos: number,
            iconKey: string,
            fallbackIcon: UIIconType,
            iconColor: string,
            labelText: string,
            onClick: () => void
        ): void => {
            createRoundActionButton(name, this.homeLayer, {
                size: 68,
                iconKey,
                fallbackIcon,
                iconColor,
                labelText,
                onClick,
            }).node.setPosition(sideX, yPos);
        };

        if (Platform.caps.friendRank !== 'none') {
            buildSideBtn('HomeSettingsBtn', sideCenterY + sidePitch, 'icon_settings', 'settings', Colors.secondary, '设置', () => {
                this.showSettingsModal();
            });
            buildSideBtn('HomeRankSideBtn', sideCenterY, 'icon_rank', 'trophy', '#FDE047', '榜单', () => {
                this.showRank();
            });
            buildSideBtn('HomeStorySideBtn', sideCenterY - sidePitch, 'icon_codex', 'book', '#7DD3FC', '图鉴', () => {
                this.showCodex('rules');
            });
        } else {
            buildSideBtn('HomeSettingsBtn', sideCenterY + Math.round(sidePitch * 0.52), 'icon_settings', 'settings', Colors.secondary, '设置', () => {
                this.showSettingsModal();
            });
            buildSideBtn('HomeStorySideBtn', sideCenterY - Math.round(sidePitch * 0.52), 'icon_codex', 'book', '#7DD3FC', '图鉴', () => {
                this.showCodex('rules');
            });
        }

        // 首页悬挂危机警报 / 护盾捷报按钮（仅在存在活跃事件时显示，点击随时弹出统一危机弹窗）
        const alertY = Math.min(
            Math.round(capsuleBarY - 122),
            sideCenterY + sidePitch * (Platform.caps.friendRank !== 'none' ? 2 : 1.5)
        );
        const alertWrap = createUINode('HomeEventAlertBtn', this.homeLayer, 88, 98);
        alertWrap.setPosition(sideX, alertY);
        const pulseNode = createUINode('HomeEventPulseGfx', alertWrap, 100, 100);
        pulseNode.setPosition(0, 12);
        this.homeEventPulseGfx = pulseNode.addComponent(Graphics);
        const alertCircle = createUINode('HomeEventCircle', alertWrap, 68, 68);
        alertCircle.setPosition(0, 12);
        UIKit.attachSkin(alertCircle, 'home_btn_round', 68, 68, (fb) => {
            const fg = fb.addComponent(Graphics);
            fg.fillColor = new Color(68, 16, 36, 240);
            fg.circle(0, 0, 34);
            fg.fill();
            fg.strokeColor = new Color().fromHEX('#FB7185');
            fg.lineWidth = 2.6;
            fg.circle(0, 0, 32.5);
            fg.stroke();
        });
        this.homeEventIconCtrl = UIKit.bindIconControlled(alertCircle, 'HomeEventIcon', 'icon_alert', 42, (fb) => {
            const ig = fb.getComponent(Graphics) || fb.addComponent(Graphics);
            ig.clear();
            ig.fillColor = new Color().fromHEX('#FB7185');
            ig.strokeColor = new Color().fromHEX('#FFE4E6');
            ig.lineWidth = 2.2;
            ig.moveTo(0, 14);
            ig.lineTo(14, -12);
            ig.lineTo(-14, -12);
            ig.close();
            ig.fill();
            ig.stroke();
            ig.fillColor = new Color(255, 255, 255, 255);
            ig.roundRect(-2, -3, 4, 9, 2);
            ig.fill();
            ig.circle(0, -7, 2.2);
            ig.fill();
        });
        this.homeEventLabel = createLabel('HomeEventLbl', alertWrap, '警报', 18, '#FFE4E6', true, 78, 24);
        this.homeEventLabel.enableShadow = true;
        this.homeEventLabel.shadowColor = new Color(6, 14, 34, 235);
        this.homeEventLabel.shadowOffset = new Vec2(0, -1.5);
        this.homeEventLabel.shadowBlur = 3;
        this.homeEventLabel.node.setPosition(0, -34);
        const alertBtn = alertWrap.addComponent(Button);
        alertBtn.transition = Button.Transition.SCALE;
        alertBtn.zoomScale = 0.92;
        alertWrap.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            this.showSpaceEventModal();
        });
        alertWrap.active = false;
        this.homeEventAlertNode = alertWrap;

        // 计算垂直布局（兼容超矮屏、VOL-AL00 短宽屏、16:9 与 20:9 长屏；高度不足时优先压缩中央机器人舞台以保障底部 Tab 完整展示）
        const topSafe = Math.max(UITokens.safeArea.topMin, this.safeTop);
        const homeSafeBottom = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
        const homeLayout = resolveHomeVerticalLayout({
            fullHeight: this.fullHeight,
            capsuleBarY,
            topSafe,
            homeSafeBottom,
        });
        const { titleY, sloganY, navContentH, navArchH, endlessY, playY, hintY } = homeLayout;
        const endlessW = 476;
        const endlessH = 113;
        const playW = 488;
        const playH = 142;
        const hintH = 52;

        // 主标题 Logo（优先显示 3D title_logo.png，未加载前文字兜底）
        this.homeTitleFallbackNode = createUINode('HomeTitleFallback', this.homeLayer, 560, 120);
        this.homeTitleFallbackNode.setPosition(0, titleY);
        createLabel('BrandTitle', this.homeTitleFallbackNode, '星河奇兵', UITokens.fontSize.title, Colors.textMain, true, 540, 96);

        this.homeTitleLogoNode = createUINode('HomeTitleLogo', this.homeLayer, 540, 210);
        this.homeTitleLogoNode.setPosition(0, titleY);
        this.homeTitleLogoSprite = this.homeTitleLogoNode.addComponent(Sprite);
        this.homeTitleLogoSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.homeTitleLogoSprite.trim = false;
        this.homeTitleLogoNode.active = false;

        // 独立运行时契约副标题行（两侧青色细线 + 保留原契约文案）
        const sloganRow = createUINode('HomeSloganRow', this.homeLayer, 640, 36);
        sloganRow.setPosition(0, sloganY);
        const slGfx = createUINode('SloganLines', sloganRow, 640, 12).addComponent(Graphics);
        slGfx.strokeColor = new Color(125, 211, 252, 200);
        slGfx.lineWidth = 2;
        slGfx.moveTo(-264, 0);
        slGfx.lineTo(-204, 0);
        slGfx.moveTo(204, 0);
        slGfx.lineTo(264, 0);
        slGfx.stroke();
        const sloganLbl = createLabel('BrandSlogan', sloganRow, '调度机甲小队，横扫深空晶核', 22, '#E2F1FF', true, 376, 34);
        sloganLbl.enableShadow = true;
        sloganLbl.shadowColor = new Color(6, 16, 40, 220);
        sloganLbl.shadowOffset = new Vec2(0, -1.5);
        sloganLbl.shadowBlur = 2;

        // 中央主角 + 紧凑机械圆台舞台（纯展示不可点击，按上下可用空间等比缩放，矮屏优先压缩自身保障底部 Tab）
        this.homeMascotBaseY = homeLayout.mascotBaseY;
        this.homeMascotStageBaseScale = homeLayout.mascotScale;

        this.homeMascotStageNode = createUINode('HomeMascotStage', this.homeLayer, 500, 468);
        this.homeMascotStageNode.setPosition(0, this.homeMascotBaseY);
        this.homeMascotStageNode.setScale(this.homeMascotStageBaseScale, this.homeMascotStageBaseScale, 1);

        // 舞台底部柔和青色脉冲光晕（衬托主角与圆台）
        this.homeMascotGlowNode = createUINode('MascotStageGlow', this.homeMascotStageNode, 520, 320);
        this.homeMascotGlowNode.setPosition(0, -24);
        const gg = this.homeMascotGlowNode.addComponent(Graphics);
        gg.fillColor = new Color(56, 189, 248, 26);
        gg.ellipse(0, -120, 232, 62);
        gg.fill();
        gg.fillColor = new Color(56, 189, 248, 22);
        gg.circle(0, 30, 178);
        gg.fill();
        gg.strokeColor = new Color(125, 211, 252, 72);
        gg.lineWidth = 2;
        gg.ellipse(0, -128, 224, 52);
        gg.stroke();

        this.homeMascotNode = createUINode('HomeMascot', this.homeMascotStageNode, 440, 412);
        this.homeMascotNode.setPosition(0, -6);
        this.homeMascotSprite = this.homeMascotNode.addComponent(Sprite);
        this.homeMascotSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.homeMascotSprite.trim = false;
        this.homeMascotNode.active = false;

        // 当前闯关进度胶囊（支持文字长度变化自动左右九宫格伸缩）
        const initPillW = 344;
        this.homeLevelHintPillNode = createUINode('LevelHintPill', this.homeLayer, initPillW, hintH);
        this.homeLevelHintPillNode.setPosition(0, hintY);
        const hintAttached = UIKit.attachSkin(this.homeLevelHintPillNode, 'home_progress_pill', initPillW, hintH, (fb) => {
            const fg = fb.addComponent(Graphics);
            this.drawHexButton(fg, initPillW, hintH, 24, '#0D1736E6', Colors.secondary, 2.2);
        });
        this.homeLevelHintSpriteNode = hintAttached.spriteNode;
        this.homeLevelHintFallbackNode = hintAttached.fallbackNode;
        this.homeLevelPlanetNode = this.bindHomeIcon(
            this.homeLevelHintPillNode,
            'LevelHintPlanet',
            'icon_planet',
            32,
            'planet',
            Colors.secondary,
            '#E0F2FE'
        );
        this.homeLevelPrefixLabel = createLabel('LevelHintPrefix', this.homeLevelHintPillNode, '星际矿场 · 第', 22, Colors.textMain, true, 160, 36);
        this.homeLevelPrefixLabel.overflow = Label.Overflow.NONE;
        this.homeLevelNumLabel = createLabel('LevelHintNum', this.homeLevelHintPillNode, '1', 26, '#FDE047', true, 72, 38);
        this.homeLevelNumLabel.overflow = Label.Overflow.NONE;
        this.homeLevelNumLabel.enableShadow = true;
        this.homeLevelNumLabel.shadowColor = new Color(6, 14, 34, 210);
        this.homeLevelNumLabel.shadowOffset = new Vec2(0, -1.5);
        this.homeLevelNumLabel.shadowBlur = 2;
        UIKit.bindFont(this.homeLevelNumLabel, 'oxanium_bold');
        this.homeLevelSuffixLabel = createLabel('LevelHintSuffix', this.homeLevelHintPillNode, '关', 22, '#FDE047', true, 36, 36);
        this.homeLevelSuffixLabel.overflow = Label.Overflow.NONE;
        const hintBtn = this.homeLevelHintPillNode.addComponent(Button);
        hintBtn.transition = Button.Transition.SCALE;
        hintBtn.zoomScale = 0.96;
        this.homeLevelHintPillNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            const tracked = GameState.instance.getTrackedMission();
            if (tracked) {
                this.onTrackedMissionPillClick(tracked);
            } else {
                const sc = getSceneForLevel(GameState.instance.save.currentLevel);
                this.showLevelSelect(sc.id);
            }
        });
        this.updateLevelHintPill(1);

        // 主行动按钮：开始闯关（原样切图 home_btn_start.png + 呼吸金晕 + 六边形内斜向扫光 + 边缘星闪）
        const playBtnNode = createUINode('HomePlayBtn', this.homeLayer, playW, playH);
        playBtnNode.setPosition(0, playY);

        // 内层视觉容器：分离待机呼吸缩放与 Button.Transition.SCALE 点击回弹，互不冲突
        this.homePlayVisualNode = createUINode('HomePlayVisual', playBtnNode, playW, playH);
        UIKit.attachSkin(this.homePlayVisualNode, 'home_btn_start', playW, playH, (fb) => {
            const fg = fb.addComponent(Graphics);
            this.drawHexButton(fg, playW, playH - 22, 48, Colors.primary, Colors.primaryHighlight, 3.5);
            const fbLbl = createLabel('HomePlayFallbackLabel', fb, '开始闯关', 34, Colors.textMain, true, 300, 56);
            fbLbl.node.setPosition(10, 0);
        });

        // 背后 3 层柔和暖金脉冲外光晕（置于 __SkinSprite 下方 siblingIndex 0）
        this.homePlayGlowNode = createUINode('HomePlayGlow', this.homePlayVisualNode, playW + 32, playH + 30);
        this.homePlayGlowNode.setSiblingIndex(0);
        this.homePlayGlowOpacity = this.homePlayGlowNode.addComponent(UIOpacity);
        this.homePlayGlowOpacity.opacity = 180;
        const pGlowGfx = this.homePlayGlowNode.addComponent(Graphics);
        const haloLayers: Array<[number, number, number, number]> = [
            [playW + 26, playH + 6, 60, 28],
            [playW + 10, playH - 8, 56, 46],
            [playW - 8, playH - 20, 50, 68],
        ];
        for (const [gw, gh, gc, ga] of haloLayers) {
            const hhw = gw / 2;
            const hhh = gh / 2;
            pGlowGfx.moveTo(-hhw + gc, hhh);
            pGlowGfx.lineTo(hhw - gc, hhh);
            pGlowGfx.lineTo(hhw, 0);
            pGlowGfx.lineTo(hhw - gc, -hhh);
            pGlowGfx.lineTo(-hhw + gc, -hhh);
            pGlowGfx.lineTo(-hhw, 0);
            pGlowGfx.close();
            pGlowGfx.fillColor = new Color(255, ga < 40 ? 168 : ga < 60 ? 198 : 232, ga < 40 ? 38 : ga < 60 ? 72 : 145, ga);
            pGlowGfx.fill();
        }

        // 前景光影层（精确裁剪至六边形内部，绝不溢出到背景）
        const playFxNode = createUINode('HomePlayFx', this.homePlayVisualNode, playW, playH);
        this.homePlayFxGfx = playFxNode.addComponent(Graphics);
        this.drawHomePlayLightFx(0);

        // 主按钮底部轻量体力消耗角标
        const costPill = createUINode('HomePlayCostPill', this.homePlayVisualNode, 118, 28);
        costPill.setPosition(0, -playH / 2 + 18);
        drawRoundRect(costPill, 118, 28, 14, '#0B132BE6', '#FDE047', 1.6);
        this.homePlayCostLabel = createLabel('HomePlayCostLbl', costPill, '新手免费', 14, '#FDE047', true, 108, 24);

        const pBtn = playBtnNode.addComponent(Button);
        pBtn.transition = Button.Transition.SCALE;
        pBtn.zoomScale = 0.95;
        playBtnNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            const gs = GameState.instance;
            // 按实际通关不同关卡总数判断是否 200 关全通（避免跳关打过 200 后首页无法继续主线）
            if (Object.keys(gs.save.levelStars).length >= TOTAL_CAMPAIGN_LEVELS) {
                this.showStarMap('genesis_singularity');
                return;
            }
            this.startCampaignLevel(gs.getMainlineLevel());
        });

        // 次行动按钮：无尽裂隙（原样切图 home_btn_endless.png，含漩涡/文字/双箭头，未解锁时启用灰度效果）
        const endlessNode = createUINode('OpenEndlessBtn', this.homeLayer, endlessW, endlessH);
        endlessNode.setPosition(0, endlessY);
        const endlessAttached = UIKit.attachSkin(endlessNode, 'home_btn_endless', endlessW, endlessH, (fb) => {
            fb.addComponent(Graphics);
            createLabel('EndlessFallbackLabel', fb, '无尽裂隙', 30, Colors.textMain, true, 260, 48);
        });
        this.homeEndlessBtnGfx = endlessAttached.fallbackNode.getComponent(Graphics)!;
        this.homeEndlessSprite = endlessAttached.sprite;
        const eb = endlessNode.addComponent(Button);
        eb.transition = Button.Transition.SCALE;
        eb.zoomScale = 0.95;
        endlessNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            this.onEndlessEntryClick();
        });

        // 底部一体化弧顶磨砂导航栏（覆盖 homeSafeBottom，无底部黑缝）
        const navBarH = navArchH + homeSafeBottom;
        const navBar = createUINode('HomeNavBar', this.homeLayer, this.fullWidth, navBarH);
        navBar.setPosition(0, -this.fullHeight / 2 + navBarH / 2);

        // 安全区底部延伸填充
        if (homeSafeBottom > 0) {
            const extNode = createUINode('HomeNavSafeExt', navBar, this.fullWidth, homeSafeBottom + 4);
            extNode.setPosition(0, -navBarH / 2 + (homeSafeBottom + 4) / 2);
            const eg = extNode.addComponent(Graphics);
            eg.fillColor = new Color(7, 16, 38, 242);
            eg.rect(-this.fullWidth / 2, -(homeSafeBottom + 4) / 2, this.fullWidth, homeSafeBottom + 4);
            eg.fill();
        }

        // 弧顶磨砂背景面板
        const navBgNode = createUINode('HomeNavBarBg', navBar, this.fullWidth, navArchH);
        navBgNode.setPosition(0, navBarH / 2 - navArchH / 2);
        UIKit.attachSkin(navBgNode, 'home_nav_bar', this.fullWidth, navArchH, (fb) => {
            const fg = fb.addComponent(Graphics);
            const hw = this.fullWidth / 2;
            const hh = navArchH / 2;
            fg.moveTo(-hw, -hh);
            fg.lineTo(-hw, hh - 56);
            fg.quadraticCurveTo(-hw, hh - 16, -hw + 76, hh - 16);
            fg.lineTo(hw - 76, hh - 16);
            fg.quadraticCurveTo(hw, hh - 16, hw, hh - 56);
            fg.lineTo(hw, -hh);
            fg.close();
            fg.fillColor = new Color(10, 22, 52, 238);
            fg.fill();
            fg.strokeColor = new Color().fromHEX(Colors.secondary);
            fg.lineWidth = 2.5;
            fg.stroke();
        });

        // 3 条青色半透明竖向分隔线 + 4 统一两字入口
        const colW = Math.min(180, this.fullWidth / 4);
        const navContentCenterY = -navBarH / 2 + homeSafeBottom + navContentH / 2;
        const divGfx = createUINode('HomeNavDividers', navBar, this.fullWidth, 72).addComponent(Graphics);
        divGfx.node.setPosition(0, navContentCenterY - 2);
        divGfx.strokeColor = new Color(56, 189, 248, 82);
        divGfx.lineWidth = 1.5;
        for (const sepIdx of [-1, 0, 1]) {
            const sx = sepIdx * colW;
            divGfx.moveTo(sx, -30);
            divGfx.lineTo(sx, 30);
        }
        divGfx.stroke();

        const navDefs: Array<{
            name: string;
            label: string;
            iconKey: string;
            fallbackIcon: UIIconType;
            color: string;
            activeBar?: boolean;
            redDotKey?: 'base' | 'mission' | 'starmap';
            onClick: () => void;
        }> = [
            {
                name: 'OpenBaseBtn',
                label: '基地',
                iconKey: 'icon_base',
                fallbackIcon: 'home',
                color: '#38BDF8',
                redDotKey: 'base',
                onClick: () => this.showBase(),
            },
            {
                name: 'OpenSelectBtn',
                label: '星域',
                iconKey: 'icon_planet',
                fallbackIcon: 'planet',
                color: '#38BDF8',
                activeBar: true,
                redDotKey: 'starmap',
                onClick: () => {
                    const curScene = getSceneForLevel(GameState.instance.save.currentLevel);
                    this.showStarMap(curScene.id);
                },
            },
            {
                name: 'OpenMissionBtn',
                label: '任务',
                iconKey: 'icon_star',
                fallbackIcon: 'book',
                color: '#38BDF8',
                redDotKey: 'mission',
                onClick: () => this.showMission(),
            },
            {
                name: 'OpenWarehouseBtn',
                label: '仓库',
                iconKey: 'icon_supply',
                fallbackIcon: 'bag',
                color: '#38BDF8',
                onClick: () => this.showWarehouse(),
            },
        ];

        navDefs.forEach((def, idx) => {
            const nx = (idx - 1.5) * colW;
            const cell = createUINode(def.name, navBar, colW, 102);
            cell.setPosition(nx, navContentCenterY);
            const iconHolder = this.bindHomeIcon(cell, `${def.name}_Icon`, def.iconKey, 46, def.fallbackIcon, def.color, '#E0F2FE');
            iconHolder.setPosition(0, 14);
            if (def.redDotKey) {
                const dot = createUINode(`${def.name}_RedDot`, cell, 16, 16);
                dot.setPosition(24, 30);
                const dg = dot.addComponent(Graphics);
                dg.fillColor = new Color().fromHEX('#FB7185');
                dg.circle(0, 0, 7.5);
                dg.fill();
                dg.strokeColor = new Color(255, 255, 255, 230);
                dg.lineWidth = 1.6;
                dg.circle(0, 0, 7.5);
                dg.stroke();
                dot.active = false;
                if (def.redDotKey === 'base') this.homeBaseRedDot = dot;
                if (def.redDotKey === 'mission') this.homeMissionRedDot = dot;
                if (def.redDotKey === 'starmap') this.homeStarMapRedDot = dot;
            }
            createLabel(`${def.name}_Label`, cell, def.label, 22, Colors.textMain, true, colW - 12, 28).node.setPosition(0, -25);
            if (def.activeBar) {
                const barNode = createUINode(`${def.name}_Accent`, cell, 64, 10);
                barNode.setPosition(0, -45);
                const bg = barNode.addComponent(Graphics);
                bg.fillColor = new Color(255, 138, 30, 88);
                bg.roundRect(-34, -4, 68, 8, 4);
                bg.fill();
                bg.fillColor = new Color().fromHEX(Colors.primary);
                bg.roundRect(-29, -2, 58, 4, 2);
                bg.fill();
            }
            const btn = cell.addComponent(Button);
            btn.transition = Button.Transition.SCALE;
            btn.zoomScale = 0.92;
            cell.on(Button.EventType.CLICK, () => {
                AudioManager.playClick();
                def.onClick();
            });
        });
    }

    private disposeWorldMapView(): void {
        if (this.worldMapView) {
            this.worldMapView.dispose();
            this.worldMapView = null;
        }
    }

    private disposeEndlessMapView(): void {
        if (this.endlessMapView) {
            this.endlessMapView.dispose();
            this.endlessMapView = null;
        }
    }

    private disposeRankSharedCanvas(sendClear = true): void {
        if (sendClear && Platform.rank.getOpenDataContext()) {
            Platform.rank.postOpenDataMessage({ type: 'clear' });
        }
        this.rankCanvasSprite = null;
        if (this.rankSharedSf) {
            this.rankSharedSf.destroy();
            this.rankSharedSf = null;
        }
        if (this.rankSharedTex) {
            this.rankSharedTex.destroy();
            this.rankSharedTex = null;
        }
        if (this.rankSharedImg) {
            this.rankSharedImg.destroy();
            this.rankSharedImg = null;
        }
        this.rankSharedViewW = 0;
        this.rankSharedViewH = 0;
    }

    private uploadRankSharedCanvas(): void {
        const sc = Platform.rank.getSharedCanvas();
        if (!sc || !this.rankSharedTex || !this.rankSharedTex.isValid || !this.rankSharedImg) return;
        const scW = Math.max(1, sc.width || this.rankSharedViewW || 620);
        const scH = Math.max(1, sc.height || this.rankSharedViewH || 640);
        try {
            // 严禁在尺寸未变时调用 Texture2D.reset()：Cocos 3.8.8 下 reset() 会重建 _gfxTexture
            // 但不更新 _textureHash / batcher2D DescriptorSet 缓存，导致 Sprite 一直采样首帧空白纹理。
            this.rankSharedImg.reset(sc);
            if (this.rankSharedTex.width !== scW || this.rankSharedTex.height !== scH) {
                const oldTex = this.rankSharedTex;
                const nextTex = new Texture2D();
                nextTex.image = this.rankSharedImg;
                if (nextTex.width !== scW || nextTex.height !== scH) {
                    nextTex.create(scW, scH);
                }
                this.rankSharedTex = nextTex;
                if (this.rankSharedSf && this.rankSharedSf.isValid) {
                    this.rankSharedSf.texture = nextTex;
                    this.rankSharedSf.packable = false;
                }
                oldTex.destroy();
            }
            this.rankSharedTex.uploadData(sc);
            if (this.rankCanvasSprite && this.rankCanvasSprite.isValid) {
                this.rankCanvasSprite.markForUpdateRenderData();
            }
        } catch (err) {
            try { console.warn('[RANK]UPLOAD_FAIL', err); } catch { /* ignore */ }
        }
    }

    protected onDestroy(): void {
        if (this.prewarmTimerId !== null) {
            clearTimeout(this.prewarmTimerId);
            this.prewarmTimerId = null;
        }
        if (this.appShowUnsub) {
            this.appShowUnsub();
            this.appShowUnsub = null;
        }
        Platform.auth.unmountProfileAuthTrigger();
        this.disposeBootLogoAssets();
        this.disposeRankSharedCanvas();
        this.starMapParallax.stop();
        this.disposeWorldMapView();
        this.disposeEndlessMapView();
        this.basePageView?.dispose();
        this.basePageView = null;
        this.missionPageView?.dispose();
        this.missionPageView = null;
        this.warehousePageView?.dispose();
        this.warehousePageView = null;
    }

    private hideAllLayers(): void {
        Platform.auth.unmountProfileAuthTrigger();
        this.disposeRankSharedCanvas();
        this.starMapParallax.stop();
        this.disposeWorldMapView();
        this.disposeEndlessMapView();
        this.homeLayer.active = false;
        this.baseLayer.active = false;
        this.starMapLayer.active = false;
        this.selectLayer.active = false;
        this.endlessLayer.active = false;
        this.missionLayer.active = false;
        this.warehouseLayer.active = false;
        this.codexLayer.active = false;
        this.rankLayer.active = false;
        this.playLayer.active = false;
    }

    private getQuickHomeHandler(): (() => void) | undefined {
        return this.router.needsQuickHome() ? () => this.navigateHome() : undefined;
    }

    private navigateHome(): void {
        this.router.resetToHome();
        this.renderCurrentRoute();
    }

    private navigateTo(route: RouteEntry): void {
        this.router.push(route);
        this.renderCurrentRoute();
    }

    private navigateReplace(route: RouteEntry): void {
        this.router.replace(route);
        this.renderCurrentRoute();
    }

    private navigateBack(): void {
        this.router.back();
        this.renderCurrentRoute();
    }

    private renderCurrentRoute(): void {
        const entry = this.router.current();
        switch (entry.page) {
            case 'home':
                this.renderHome();
                break;
            case 'base':
                this.renderBase(entry.tab ?? 'buildings', entry.highlightBuildingId);
                break;
            case 'starmap':
                this.renderStarMap(entry.focusSceneId as SceneId | undefined);
                break;
            case 'select':
                this.renderLevelSelect(entry.sceneId as SceneId, entry.focusLevel);
                break;
            case 'endless':
                this.renderEndless(entry.highlightMaterialId);
                break;
            case 'mission':
                this.renderMission(entry.tab ?? this.resolveDefaultMissionTab());
                break;
            case 'warehouse':
                this.renderWarehouse(entry.tab ?? 'materials', entry.selectedMaterialId);
                break;
            case 'codex':
                this.renderCodex();
                break;
            case 'rank':
                if (entry.tab) this.rankTab = entry.tab;
                this.renderRank();
                break;
            case 'play':
                if (entry.isTutorial) {
                    this.startTutorialLevel();
                } else if (entry.mode === 'endless') {
                    this.startEndlessWave(entry.levelOrWave);
                } else {
                    this.startCampaignLevel(entry.levelOrWave);
                }
                break;
        }
    }

    private showBase(initialTab: BaseSubTab = 'buildings', highlightBuildingId?: string): void {
        this.navigateTo({ page: 'base', tab: initialTab, highlightBuildingId });
    }

    private renderBase(initialTab: BaseSubTab = 'buildings', highlightBuildingId?: string): void {
        GameState.instance.phase = 'base';
        this.session = null;
        this.hideAllLayers();
        this.baseLayer.active = true;
        this.closeModal();
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const safeBottom = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
        this.basePageView?.dispose();
        this.basePageView = new BasePageView(
            this.baseLayer,
            this.fullWidth,
            this.fullHeight,
            capsuleBarY,
            safeBottom,
            this.baseBgSf,
            {
                onBack: () => this.navigateBack(),
                onHome: this.getQuickHomeHandler(),
                onTabChange: (tab) => this.router.updateCurrent({ tab }),
                onShowToast: (msg, dur) => this.showToast(msg, dur),
                onJumpToLevel: (sceneId, level) => this.showLevelSelect(sceneId, level),
                onShowRequirementModal: (evaluation) => this.showBaseRequirementModal(evaluation),
                onExecuteGuideAction: (action) => this.executeBaseGuideAction(action),
                onOpenSpaceEvent: () => this.showSpaceEventModal(),
                onOpenShieldCharge: () => this.showBaseShieldChargeModal(),
                onStateChanged: () => this.refreshHomeHUD(),
            },
            initialTab,
            highlightBuildingId
        );
        if (!this.baseBgSf) {
            void BundleLoader.loadSpriteFrame('lobby', 'bg_base').then((sf) => {
                if (sf) {
                    this.baseBgSf = sf;
                    this.basePageView?.setBackgroundSpriteFrame(sf);
                }
            });
        }
    }

    private jumpToMainlineLevelSelect(): void {
        const gs = GameState.instance;
        const lv = gs.getMainlineLevel();
        const sc = getSceneForLevel(lv);
        this.showLevelSelect(sc.id, lv);
    }

    private jumpToSceneGuide(sceneId: SceneId, level?: number): void {
        const gs = GameState.instance;
        if (!gs.isSceneUnlocked(sceneId)) {
            this.showStarMap(sceneId);
            return;
        }
        if (typeof level === 'number') {
            this.showLevelSelect(sceneId, level);
        } else {
            this.showLevelSelect(sceneId);
        }
    }

    private executeBaseGuideAction(action: BaseGuideAction): void {
        this.closeModal();
        switch (action.type) {
            case 'level':
                this.jumpToSceneGuide(action.sceneId, action.level);
                break;
            case 'scene':
                this.jumpToSceneGuide(action.sceneId);
                break;
            case 'mainline':
                this.jumpToMainlineLevelSelect();
                break;
            case 'starmap':
                this.showStarMap(action.sceneId);
                break;
            case 'endless':
                this.onEndlessEntryClick(action.materialId);
                break;
            case 'mission':
                this.showMission();
                break;
            case 'base_building':
                if (GameState.instance.phase === 'base' && this.basePageView) {
                    this.basePageView.focusBuilding(action.buildingId);
                    this.router.updateCurrent({ tab: 'buildings', highlightBuildingId: action.buildingId });
                } else {
                    this.showBase('buildings', action.buildingId);
                }
                break;
            case 'base_craft':
                if (GameState.instance.phase === 'base' && this.basePageView) {
                    this.basePageView.setActiveTab('craft');
                    this.router.updateCurrent({ tab: 'craft' });
                } else {
                    this.showBase('craft');
                }
                break;
            case 'claim_energy_core':
                this.basePageView?.triggerEnergyCoreClaim();
                break;
        }
    }

    private showBaseRequirementModal(evaluation: BaseRequirementEvaluation): void {
        if (evaluation.toastOnly) {
            this.showToast(evaluation.toastOnly);
            return;
        }
        const items = evaluation.items;
        const panelW = 616;
        const rowW = panelW - 48;
        const rowH = 96;
        const rowGap = 10;
        const contentRawH = items.length * rowH + Math.max(0, items.length - 1) * rowGap;
        const headerH = 144; // 标题 + 副标题
        const footerH = 114; // 底部确认按钮
        const maxModalH = this.clampModalHeight(GameController.MODAL_MAX_HEIGHT);
        const maxListH = Math.max(180, Math.min(540, maxModalH - headerH - footerH));
        const useScroll = contentRawH > maxListH;
        const listH = Math.min(contentRawH, maxListH);
        const panelH = this.clampModalHeight(headerH + listH + footerH);

        const panel = this.clearAndShowModal(panelW, panelH, evaluation.modalTitle, Colors.warning);
        const summaryLbl = createLabel(
            'BaseReqSummary',
            panel,
            evaluation.summary,
            19,
            '#BAE6FD',
            false,
            panelW - 60,
            34
        );
        summaryLbl.node.setPosition(0, panelH / 2 - 108);

        const bodyTop = panelH / 2 - headerH;
        const bodyBottom = -panelH / 2 + footerH;
        const listCenterY = (bodyTop + bodyBottom) / 2;
        const listTopY = listCenterY + listH / 2;

        let listParent: Node;
        if (useScroll) {
            const scrollNode = createUINode('BaseReqScroll', panel, rowW, listH);
            scrollNode.setPosition(0, listCenterY);
            const sv = scrollNode.addComponent(ScrollView);
            sv.horizontal = false;
            sv.vertical = true;
            sv.elastic = true;
            sv.inertia = true;

            const vp = createUINode('Viewport', scrollNode, rowW, listH);
            vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

            const content = createUINode('Content', vp, rowW, contentRawH);
            content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
            content.setPosition(0, listH / 2);
            sv.content = content;
            listParent = content;
        } else {
            const box = createUINode('BaseReqList', panel, rowW, listH);
            box.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
            box.setPosition(0, listTopY);
            listParent = box;
        }

        items.forEach((item, idx) => {
            const row = createUINode(`BaseReqItem_${item.key}`, listParent, rowW, rowH);
            row.setPosition(0, -idx * (rowH + rowGap) - rowH / 2);
            const matId = item.key.startsWith('mat_') ? item.key.slice(4) : '';
            const hasMatIcon = Boolean(matId && getMaterialDef(matId));
            const iconOffset = hasMatIcon ? 56 : 0;

            if (item.met) {
                drawRoundRect(row, rowW, rowH, 14, '#0F2438DD', '#34D399', 1.2);
                if (hasMatIcon) {
                    createMaterialIconNode(`ReqIcon_${idx}`, row, matId, 44, {
                        quality: getMaterialDef(matId)?.quality,
                        frameRadius: 10,
                    }).setPosition(-rowW / 2 + 34, 0);
                }
                const tLbl = createLabel(`Title_${idx}`, row, `✓ ${item.title}`, 20, '#6EE7B7', true, rowW - 140 - iconOffset, 28);
                tLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                tLbl.node.setPosition(-54 + iconOffset / 2, 18);

                const dLbl = createLabel(`Detail_${idx}`, row, item.detail, 16, '#94A3B8', false, rowW - 140 - iconOffset, 38, true);
                dLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                dLbl.node.setPosition(-54 + iconOffset / 2, -18);

                const badge = createUINode(`Badge_${idx}`, row, 88, 34);
                badge.setPosition(rowW / 2 - 62, 0);
                drawRoundRect(badge, 88, 34, 10, '#064E3BCC', '#34D399', 1.2);
                createLabel(`BadgeTxt_${idx}`, badge, '已满足', 16, '#6EE7B7', true, 80, 26);
            } else {
                const hasAction = Boolean(item.action);
                const textW = (hasAction ? rowW - 182 : rowW - 40) - iconOffset;
                const textCenterX = (hasAction ? -70 : 0) + iconOffset / 2;

                drawRoundRect(row, rowW, rowH, 14, '#1A1935F0', '#FB7185', 1.6);
                if (hasMatIcon) {
                    createMaterialIconNode(`ReqIcon_${idx}`, row, matId, 44, {
                        quality: getMaterialDef(matId)?.quality,
                        frameRadius: 10,
                    }).setPosition(-rowW / 2 + 34, 0);
                }
                const tLbl = createLabel(`Title_${idx}`, row, `待补齐 · ${item.title}`, 20, '#FDE68A', true, textW, 28);
                tLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                tLbl.node.setPosition(textCenterX, 20);

                const dLbl = createLabel(`Detail_${idx}`, row, item.detail, 16, '#E2E8F0', false, textW, 44, true);
                dLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                dLbl.node.setPosition(textCenterX, -18);

                if (item.action) {
                    const act = item.action;
                    createButton(
                        `GuideBtn_${item.key}`,
                        row,
                        act.label,
                        132,
                        50,
                        Colors.primary,
                        Colors.textMain,
                        18,
                        () => this.executeBaseGuideAction(act),
                        '#FFD08A',
                        'btn_primary'
                    ).node.setPosition(rowW / 2 - 82, 0);
                }
            }
        });

        createButton(
            'BaseReqCloseBtn',
            panel,
            '我知道了',
            220,
            58,
            '#1E3A8A',
            Colors.textMain,
            21,
            () => this.closeModal(),
            '#38BDF8',
            'btn_secondary'
        ).node.setPosition(0, -panelH / 2 + 62);
    }

    private resolveDefaultMissionTab(): MissionSubTab {
        const st = GameState.instance.serverState;
        const list = st?.missions || [];
        const conList = list.filter((m) => m.category === 'construction');
        const dailyList = list.filter((m) => m.category === 'daily');
        const conClaimable = conList.some((m) => m.status === 'claimable');
        const allConDone = conList.length > 0 && conList.every((m) => m.status === 'claimed');
        const dailyClaimable =
            dailyList.some((m) => m.status === 'claimable') || st?.dailyBonus?.status === 'claimable';
        if (!conClaimable && (allConDone || dailyClaimable)) {
            return 'daily';
        }
        return 'construction';
    }

    private showMission(initialTab?: MissionSubTab): void {
        this.navigateTo({ page: 'mission', tab: initialTab ?? this.resolveDefaultMissionTab() });
    }

    private renderMission(initialTab: MissionSubTab = 'construction'): void {
        GameState.instance.phase = 'mission';
        this.session = null;
        this.hideAllLayers();
        this.missionLayer.active = true;
        this.closeModal();
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const safeBottom = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
        this.missionPageView?.dispose();
        this.missionPageView = new MissionPageView(
            this.missionLayer,
            this.fullWidth,
            this.fullHeight,
            capsuleBarY,
            safeBottom,
            this.commonBgSf,
            {
                onBack: () => this.navigateBack(),
                onHome: this.getQuickHomeHandler(),
                onTabChange: (tab) => this.router.updateCurrent({ tab }),
                onShowToast: (msg, dur) => this.showToast(msg, dur),
                onJumpMission: (m) => this.onTrackedMissionPillClick(m, true),
                onStateChanged: () => this.refreshHomeHUD(),
            },
            initialTab
        );
        if (!this.commonBgSf) {
            void BundleLoader.loadSpriteFrame('lobby', 'bg_common').then((sf) => {
                if (sf) {
                    this.commonBgSf = sf;
                    this.missionPageView?.setBackgroundSpriteFrame(sf);
                }
            });
        }
    }

    private showWarehouse(initialTab: WarehouseSubTab = 'materials'): void {
        this.navigateTo({ page: 'warehouse', tab: initialTab });
    }

    private renderWarehouse(initialTab: WarehouseSubTab = 'materials', selectedMaterialId?: string): void {
        GameState.instance.phase = 'warehouse';
        this.session = null;
        this.hideAllLayers();
        this.warehouseLayer.active = true;
        this.closeModal();
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const safeBottom = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
        this.warehousePageView?.dispose();
        this.warehousePageView = new WarehousePageView(
            this.warehouseLayer,
            this.fullWidth,
            this.fullHeight,
            capsuleBarY,
            safeBottom,
            this.commonBgSf,
            {
                onBack: () => this.navigateBack(),
                onHome: this.getQuickHomeHandler(),
                onTabChange: (tab) => this.router.updateCurrent({ tab }),
                onSelectMaterial: (matId) => this.router.updateCurrent({ selectedMaterialId: matId }),
                onShowToast: (msg, dur) => this.showToast(msg, dur),
                onJumpToScene: (sceneId, focusLevel) => {
                    if (GameState.instance.isSceneUnlocked(sceneId)) {
                        this.showLevelSelect(sceneId, focusLevel);
                    } else {
                        this.showStarMap(sceneId);
                    }
                },
                onGoEndless: (matId) => this.onEndlessEntryClick(matId),
                onOpenCodex: () => this.showCodex(),
                onStateChanged: () => this.refreshHomeHUD(),
            },
            initialTab,
            selectedMaterialId
        );
        if (!this.commonBgSf) {
            void BundleLoader.loadSpriteFrame('lobby', 'bg_common').then((sf) => {
                if (sf) {
                    this.commonBgSf = sf;
                    this.warehousePageView?.setBackgroundSpriteFrame(sf);
                }
            });
        }
    }

    private showHome(): void {
        this.navigateHome();
    }

    private scheduleStagePrewarm(task: () => void): void {
        if (this.prewarmTimerId !== null) {
            clearTimeout(this.prewarmTimerId);
        }
        this.prewarmTimerId = setTimeout(() => {
            this.prewarmTimerId = null;
            try {
                task();
            } catch {
                // 预生成失败不影响正常进关
            }
        }, 60);
    }

    private renderHome(): void {
        GameState.instance.phase = 'home';
        this.session = null;
        this.hideAllLayers();
        this.homeLayer.active = true;
        this.closeModal();
        this.refreshHomeHUD();
        const curLv = GameState.instance.getMainlineLevel();
        this.scheduleStagePrewarm(() => prewarmCampaignStage(curLv, GameState.instance.getLevelClearCount(curLv)));
        void this.checkHomeUserAuthAndAvatar();
        if (!this.tryShowDailyBriefingModal()) {
            const gs = GameState.instance;
            const dayKey = ServerClock.getDayKey();
            const gift = gs.getDailyLoginGift();
            if (gift && gift.dayKey === dayKey && Platform.storage.getItem('xhqb_daily_gift_toast_day') !== dayKey) {
                Platform.storage.setItem('xhqb_daily_gift_toast_day', dayKey);
                this.showToast(
                    gift.grantedQty > 0
                        ? `每日上线赠礼：超频模块 +${gift.grantedQty}`
                        : `每日上线赠礼：超频已满，折算 +${gift.overflowConvertedCores} 晶核`,
                    2.4
                );
            }
            const ev = gs.getSpaceEvent();
            if (ev && !this.autoShownEventIds.has(ev.id)) {
                this.autoShownEventIds.add(ev.id);
                this.showSpaceEventModal();
            }
        }
    }

    private syncHomeUserInfoButton(): void {
        const gs = GameState.instance;
        const needAuthBtn = gs.phase === 'home'
            && !this.modalLayer.active
            && Platform.caps.nativeAuthOverlay
            && !gs.save.userProfile?.avatarUrl;
        if (!needAuthBtn) {
            Platform.auth.unmountProfileAuthTrigger();
            return;
        }
        Platform.auth.mountProfileAuthTrigger(
            {
                centerX: this.homeAvatarCenterX,
                centerY: this.homeAvatarCenterY,
                width: this.homeAvatarSize,
                height: this.homeAvatarSize,
                fullWidth: this.fullWidth,
                fullHeight: this.fullHeight,
            },
            (prof) => {
                gs.setUserProfile(prof.nickName, prof.avatarUrl);
                this.refreshHomeAvatar();
                Platform.rank.syncScore({
                    maxLevel: gs.save.maxClearedLevel,
                    totalStars: gs.getTotalStars(),
                    totalCores: gs.cores,
                    bestWave: gs.save.endlessBestWave,
                });
                this.showToast(`已同步头像：${prof.nickName}`);
            },
            () => {
                this.showToast('未授权头像，可随时点击左上角头像重试');
            }
        );
    }

    private async checkHomeUserAuthAndAvatar(): Promise<void> {
        this.refreshHomeAvatar();
        if (!Platform.caps.nativeAuthOverlay) return;
        const auth = await Platform.auth.checkProfileAuth();
        if (auth.authorized && auth.profile && (auth.profile.avatarUrl || auth.profile.nickName)) {
            GameState.instance.setUserProfile(auth.profile.nickName, auth.profile.avatarUrl);
            Platform.auth.unmountProfileAuthTrigger();
            this.refreshHomeAvatar();
        } else {
            this.syncHomeUserInfoButton();
        }
    }

    private refreshHomeAvatar(): void {
        if (!this.homeAvatarSprite?.isValid || !this.homeAvatarFallbackNode?.isValid) return;
        const avatarUrl = GameState.instance.save.userProfile?.avatarUrl || '';
        if (avatarUrl) {
            this.tryLoadRankAvatar(avatarUrl, this.homeAvatarSprite, this.homeAvatarFallbackNode);
        } else {
            this.homeAvatarSprite.node.active = false;
            this.homeAvatarFallbackNode.active = true;
        }
    }

    private layoutHomeTopResources(): void {
        if (!this.homeStarGroupNode || !this.homeStarGroupNode.isValid) return;
        const starStr = this.homeStarsLabel.string || '30';
        const measureNum = (s: string, fs: number): number => {
            let w = 0;
            for (const ch of s) {
                w += ch === '/' ? fs * 0.48 : fs * 0.64;
            }
            return Math.ceil(w);
        };
        const starNumW = measureNum(starStr, 30);
        const coreNumW = measureNum(this.homeCoresLabel.string || '0', 30);
        this.homeStarGroupNode.setPosition(this.homeTopResStartX, this.homeTopResY);
        const desiredCoreX = this.homeTopResStartX + 44 + starNumW + 24;
        const maxCoreX = Math.max(this.homeTopResStartX + 44 + starNumW + 12, this.homeTopResMaxX - (44 + coreNumW));
        this.homeCoreGroupNode.setPosition(Math.min(desiredCoreX, maxCoreX), this.homeTopResY);
    }

    private updateLevelHintPill(level: number): void {
        if (!this.homeLevelHintPillNode || !this.homeLevelHintPillNode.isValid) return;
        const scene = getSceneForLevel(level);
        const prefixText = `${scene.name} · 第`;
        const numText = `${level}`;
        const suffixText = '关';
        this.homeLevelPrefixLabel.string = prefixText;
        this.homeLevelNumLabel.string = numText;
        this.homeLevelSuffixLabel.string = suffixText;

        // 按字符估算宽度并做九宫格左右伸缩（纯数字独立使用 Oxanium Bold）
        const measure = (s: string, fs: number): number => {
            let w = 0;
            for (const ch of s) {
                w += ch.charCodeAt(0) < 128 ? fs * 0.64 : fs * 1.02;
            }
            return Math.ceil(w);
        };
        const iconW = 32;
        const iconGap = 12;
        const prefixW = measure(prefixText, 22);
        const numW = measure(numText, 26);
        const suffixW = measure(suffixText, 22);
        const numGap = 4;
        const contentW = iconW + iconGap + prefixW + numGap + numW + numGap + suffixW;
        const pillW = Math.max(312, Math.min(540, contentW + 104));
        const pillH = 52;

        this.homeLevelHintPillNode.getComponent(UITransform)?.setContentSize(pillW, pillH);
        this.homeLevelHintSpriteNode.getComponent(UITransform)?.setContentSize(pillW, pillH);
        this.homeLevelHintFallbackNode.getComponent(UITransform)?.setContentSize(pillW, pillH);
        const fbGfx = this.homeLevelHintFallbackNode.getComponent(Graphics);
        if (fbGfx) {
            this.drawHexButton(fbGfx, pillW, pillH, 24, '#0D1736E6', Colors.secondary, 2.2);
        }

        const startX = -contentW / 2;
        this.homeLevelPlanetNode.setPosition(startX + iconW / 2, 0);
        const prefixX = startX + iconW + iconGap + prefixW / 2;
        this.homeLevelPrefixLabel.node.setPosition(prefixX, 0);
        const numX = startX + iconW + iconGap + prefixW + numGap + numW / 2;
        this.homeLevelNumLabel.node.setPosition(numX, 1);
        const suffixX = startX + iconW + iconGap + prefixW + numGap + numW + numGap + suffixW / 2;
        this.homeLevelSuffixLabel.node.setPosition(suffixX, 0);
    }

    private syncHomeStaminaDisplay(): boolean {
        const gs = GameState.instance;
        const liveStamina = gs.getLiveStamina();
        const staminaMax = gs.staminaMax;
        const nextText = `${liveStamina}`;
        const changed = this.homeStarsLabel.string !== nextText;
        this.homeStarsLabel.string = nextText;
        this.homeStaminaIsFull = liveStamina >= staminaMax;
        const regenSec = gs.getNextStaminaRegenSec();
        const showRegen = !this.homeStaminaIsFull && regenSec > 0;
        if (this.homeStaminaRegenLabel && this.homeStaminaRegenLabel.isValid) {
            this.homeStaminaRegenLabel.string = showRegen ? `+1 ${ServerClock.formatCountdown(regenSec)}` : '';
            this.homeStaminaRegenLabel.node.active = showRegen;
        }
        this.homeStarsLabel.node.setPosition(40, showRegen ? 6 : 0);
        return changed;
    }

    private refreshHomeHUD(): void {
        const gs = GameState.instance;
        const lv = gs.save.currentLevel;

        this.syncHomeStaminaDisplay();
        this.homeCoresLabel.string = `${gs.cores}`;
        this.refreshHomeAvatar();
        this.layoutHomeTopResources();

        // 顶部进度胶囊：优先展示追踪/可领取任务
        const tracked = gs.getTrackedMission();
        if (tracked) {
            this.updateTrackedMissionPill(tracked);
        } else {
            this.updateLevelHintPill(lv);
        }

        if (this.homePlayCostLabel && this.homePlayCostLabel.isValid) {
            const cost = this.getStageStaminaCost('campaign', lv, false);
            this.homePlayCostLabel.string = cost === 0 ? '新手免费' : `-${cost} 能量`;
        }
        if (this.homeBaseRedDot && this.homeBaseRedDot.isValid) {
            this.homeBaseRedDot.active = gs.redDots.base;
        }
        if (this.homeMissionRedDot && this.homeMissionRedDot.isValid) {
            this.homeMissionRedDot.active = gs.redDots.mission;
        }
        if (this.homeStarMapRedDot && this.homeStarMapRedDot.isValid) {
            this.homeStarMapRedDot.active = gs.hasClaimableSceneMilestone();
        }
        if (this.homeEventAlertNode && this.homeEventAlertNode.isValid) {
            const ev = gs.getSpaceEvent();
            this.homeEventAlertNode.active = Boolean(ev);
            if (ev) {
                const isShield = ev.shieldIntercepted;
                if (this.homeEventLabel && this.homeEventLabel.isValid) {
                    this.homeEventLabel.string = isShield ? '捷报' : '警报';
                    this.homeEventLabel.color = new Color().fromHEX(isShield ? '#FEF08A' : '#FFE4E6');
                }
                if (this.homeEventIconCtrl && this.homeEventIconCtrl.node.isValid) {
                    const iconKey = isShield ? 'icon_shield' : 'icon_alert';
                    this.homeEventIconCtrl.setKey(iconKey, (fb) => {
                        const ig = fb.getComponent(Graphics) || fb.addComponent(Graphics);
                        ig.clear();
                        if (isShield) {
                            ig.fillColor = new Color().fromHEX('#38BDF8');
                            ig.strokeColor = new Color().fromHEX('#FEF08A');
                            ig.lineWidth = 2.4;
                            ig.moveTo(0, 15);
                            ig.lineTo(13, 8);
                            ig.lineTo(11, -6);
                            ig.lineTo(0, -16);
                            ig.lineTo(-11, -6);
                            ig.lineTo(-13, 8);
                            ig.close();
                            ig.fill();
                            ig.stroke();
                        } else {
                            ig.fillColor = new Color().fromHEX('#FB7185');
                            ig.strokeColor = new Color().fromHEX('#FFE4E6');
                            ig.lineWidth = 2.2;
                            ig.moveTo(0, 15);
                            ig.lineTo(15, -12);
                            ig.lineTo(-15, -12);
                            ig.close();
                            ig.fill();
                            ig.stroke();
                            ig.fillColor = new Color(255, 255, 255, 255);
                            ig.roundRect(-2.2, -3, 4.4, 10, 2);
                            ig.fill();
                            ig.circle(0, -7.5, 2.3);
                            ig.fill();
                        }
                    });
                }
            }
        }

        if (this.homeEndlessSprite && this.homeEndlessSprite.isValid) {
            this.homeEndlessSprite.grayscale = false;
            this.homeEndlessSprite.color = Color.WHITE;
        }
        if (this.homeEndlessBtnGfx && this.homeEndlessBtnGfx.isValid) {
            this.drawHexButton(
                this.homeEndlessBtnGfx,
                476,
                92,
                38,
                '#4C1D95',
                Colors.purple,
                3
            );
        }
    }

    private updateTrackedMissionPill(mission: {
        missionId: string;
        progress: number;
        target: number;
        status: string;
        config: any;
    }): void {
        if (!this.homeLevelHintPillNode || !this.homeLevelHintPillNode.isValid) return;
        const isClaimable = mission.status === 'claimable';
        const title = String(mission.config?.title || '建设委托');
        const prefixText = isClaimable ? `可领奖 · ${title}` : `目标 · ${title}`;
        const numText = isClaimable ? '!' : `${mission.progress}/${mission.target}`;
        const suffixText = isClaimable ? '' : '';
        this.homeLevelPrefixLabel.string = prefixText;
        this.homeLevelNumLabel.string = numText;
        this.homeLevelSuffixLabel.string = suffixText;

        const measure = (s: string, fs: number): number => {
            let w = 0;
            for (const ch of s) {
                w += ch.charCodeAt(0) < 128 ? fs * 0.62 : fs * 1.02;
            }
            return Math.ceil(w);
        };
        const iconW = 32;
        const iconGap = 10;
        const prefixW = measure(prefixText, 20);
        const numW = measure(numText, 22);
        const numGap = 8;
        const contentW = iconW + iconGap + prefixW + numGap + numW;
        const pillW = Math.max(336, Math.min(580, contentW + 96));
        const pillH = 52;

        this.homeLevelHintPillNode.getComponent(UITransform)?.setContentSize(pillW, pillH);
        this.homeLevelHintSpriteNode.getComponent(UITransform)?.setContentSize(pillW, pillH);
        this.homeLevelHintFallbackNode.getComponent(UITransform)?.setContentSize(pillW, pillH);
        const fbGfx = this.homeLevelHintFallbackNode.getComponent(Graphics);
        if (fbGfx) {
            this.drawHexButton(fbGfx, pillW, pillH, 24, '#0D1736E6', isClaimable ? '#FDE047' : Colors.secondary, 2.2);
        }

        const startX = -contentW / 2;
        this.homeLevelPlanetNode.setPosition(startX + iconW / 2, 0);
        this.homeLevelPrefixLabel.node.setPosition(startX + iconW + iconGap + prefixW / 2, 0);
        this.homeLevelNumLabel.node.setPosition(startX + iconW + iconGap + prefixW + numGap + numW / 2, 1);
        this.homeLevelSuffixLabel.node.setPosition(pillW / 2, 0);
    }

    private onTrackedMissionPillClick(mission: any, forceJump = false): void {
        if (!forceJump && mission.status === 'claimable') {
            this.showMission(mission.category === 'daily' ? 'daily' : 'construction');
            return;
        }
        const jt = mission.config?.jumpTarget;
        if (!jt) {
            this.showMission(mission.category === 'daily' ? 'daily' : 'construction');
            return;
        }
        if (jt.view === 'base') {
            const craftBld = jt.buildingId === 'research_lab' || jt.buildingId === 'supply_workshop';
            const tab: BaseSubTab = craftBld && mission.config?.eventType === 'craft_item' ? 'craft' : 'buildings';
            this.showBase(tab, typeof jt.buildingId === 'string' ? jt.buildingId : undefined);
        } else if (jt.view === 'mainline') {
            this.jumpToMainlineLevelSelect();
        } else if (jt.view === 'scene' && jt.sceneId) {
            this.jumpToSceneGuide(jt.sceneId as SceneId);
        } else if (jt.view === 'select' && jt.sceneId) {
            this.jumpToSceneGuide(jt.sceneId as SceneId, typeof jt.level === 'number' ? jt.level : undefined);
        } else if (jt.view === 'quality_drop') {
            const q = String(jt.quality || 'uncommon');
            const dk = ServerClock.getDayKey();
            const gs = GameState.instance;
            let foundLv: number | undefined;
            for (const m of V2_MATERIALS) {
                if (!m.enabled || m.sourceEndless || m.quality !== q) continue;
                const lvs = getMaterialDropLevels(m.id, dk);
                for (const lv of lvs) {
                    if (gs.isLevelUnlocked(lv)) {
                        foundLv = lv;
                        break;
                    }
                }
                if (foundLv !== undefined) break;
            }
            if (foundLv !== undefined) {
                this.jumpToSceneGuide(getSceneForLevel(foundLv).id, foundLv);
            } else {
                this.jumpToMainlineLevelSelect();
            }
        } else if (jt.view === 'starmap') {
            this.showStarMap(getSceneForLevel(GameState.instance.getMainlineLevel()).id);
        } else if (jt.view === 'endless') {
            this.onEndlessEntryClick(typeof jt.materialId === 'string' ? jt.materialId : undefined);
        } else if (jt.view === 'warehouse') {
            this.showWarehouse('materials');
        } else {
            this.showMission(mission.category === 'daily' ? 'daily' : 'construction');
        }
    }

    private onEndlessEntryClick(highlightMaterialId?: string): void {
        const gs = GameState.instance;
        if (!gs.isEndlessUnlocked()) {
            const done = gs.getSceneClearedCount('star_mine');
            const panelH = this.clampModalHeight(420);
            const panel = this.clearAndShowModal(560, panelH, '无尽裂隙 · 尚未解锁', Colors.purple);
            createLabel(
                'EndlessLockDesc',
                panel,
                `完成第 1 个场景【星际矿场】全部 ${ENDLESS_UNLOCK_LEVEL} 关后开启高难无尽裂隙！\n\n当前进度：${done} / ${ENDLESS_UNLOCK_LEVEL} 关`,
                24,
                Colors.textSub,
                false,
                480,
                160,
                true
            ).node.setPosition(0, 24);
            createButton('GoMineBtn', panel, '前往星际矿场', 300, 74, Colors.primary, Colors.textMain, 26, () => {
                this.showLevelSelect('star_mine');
            }, '#FFD08A', 'btn_primary', 'play').node.setPosition(0, -panelH / 2 + 76);
            return;
        }
        this.showEndlessPage(highlightMaterialId);
    }

    private showEndlessPage(highlightMaterialId?: string): void {
        this.navigateTo({ page: 'endless', highlightMaterialId });
    }

    private renderEndless(highlightMaterialId?: string): void {
        GameState.instance.phase = 'endless';
        this.session = null;
        this.hideAllLayers();
        this.endlessLayer.active = true;
        this.endlessLayer.removeAllChildren();
        this.closeModal();

        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const safeBottom = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
        this.disposeEndlessMapView();
        this.endlessMapView = new EndlessMapView(
            this.endlessLayer,
            this.fullWidth,
            this.fullHeight,
            capsuleBarY,
            safeBottom,
            {
                onBack: () => this.navigateBack(),
                onHome: this.getQuickHomeHandler(),
                onOpenRank: () => {
                    this.rankTab = 'endless';
                    this.showRank();
                },
                onSelectStage: (stage) => this.showEndlessNodeDetailModal(stage),
                onRefresh: () => this.onEndlessRefresh(highlightMaterialId),
                onNextRound: () => this.onEndlessNextRound(highlightMaterialId),
            },
            highlightMaterialId
        );

        // 若本地尚未同步到 endlessGroup，拉取一次最新状态并原地重绘
        if (!GameState.instance.getEndlessGroup()) {
            void GameState.instance.refreshFromServer().then(() => {
                if (GameState.instance.phase === 'endless') {
                    this.renderEndless(highlightMaterialId);
                }
            }).catch(() => {});
        }
    }

    private showEndlessNodeDetailModal(stage: ServerEndlessNodeStage): void {
        if (!stage.cleared) {
            this.scheduleStagePrewarm(() => prewarmEndlessNodeStage(stage));
        }
        const tierTitle = stage.tier === 'nightmare' ? '深渊裂隙' : stage.tier === 'hard' ? '困难裂隙' : '普通裂隙';
        const tierColor = stage.tier === 'nightmare' ? '#E879F9' : stage.tier === 'hard' ? '#F59E0B' : '#38BDF8';
        const pattern = getCampaignLevel(stage.patternLevel);
        const dropCount = stage.drops.length;
        const panelH = this.clampModalHeight(Math.max(556, 484 + dropCount * 66));
        const panel = this.clearAndShowModal(576, panelH, `${tierTitle} · ${pattern.name}`, tierColor);

        // 顶部缩略图 + 规格参数
        this.createVictoryThumbnail('EndlessNodeThumb', panel, 118, pattern).setPosition(-182, panelH / 2 - 152);
        const mechParts: string[] = [];
        if (stage.mysteryRatio > 0) mechParts.push(`盲盒 ${Math.round(stage.mysteryRatio * 100)}%`);
        if (stage.iceRatio > 0) mechParts.push(`冰封 ${Math.round(stage.iceRatio * 100)}%`);
        if (stage.linkedPairs > 0) mechParts.push(`连体 ${stage.linkedPairs} 对`);

        const lowSlotDanger = stage.initialSlots <= 3;
        const specLb = createLabel(
            'EndlessSpecTxt',
            panel,
            `棋盘规格：${stage.gridSize}×${stage.gridSize} · 初始 ${stage.initialSlots} 槽${lowSlotDanger ? '（大幅面低槽高危）' : ''}\n机关词缀：${mechParts.join(' / ') || '无'}\n通关奖励：+${stage.rewardCores} 晶核（无复活+15）`,
            18,
            lowSlotDanger ? '#FDA4AF' : '#E2E8F0',
            false,
            344,
            106,
            true
        );
        specLb.horizontalAlign = Label.HorizontalAlign.LEFT;
        specLb.lineHeight = 30;
        specLb.node.setPosition(68, panelH / 2 - 152);

        // 掉落列表标题
        const listTopY = panelH / 2 - 238;
        const dtLb = createLabel('EndlessDropTitle', panel, '可能掉落（裂隙探测信号）', 20, '#FDE047', true, 520, 30);
        dtLb.horizontalAlign = Label.HorizontalAlign.LEFT;
        dtLb.node.setPosition(0, listTopY);

        let rowY = listTopY - 46;
        for (const d of stage.drops) {
            const qCol = getQualityColor(d.quality);
            const card = createUINode(`EDrop_${d.materialId}`, panel, 518, 60);
            card.setPosition(0, rowY);
            drawRoundRect(
                card,
                518,
                60,
                12,
                d.isTaskTarget ? '#3B1D06F2' : '#0F1C3DF2',
                d.isTaskTarget ? '#FDE047' : qCol,
                d.isTaskTarget ? 2.2 : 1.5
            );
            createMaterialIconNode(`EDropIcon_${d.materialId}`, card, d.materialId, 42, {
                quality: d.quality,
                showGlow: d.quality === 'legendary' || d.quality === 'epic',
                frameRadius: 10,
            }).setPosition(-226, 0);

            const nameTxt = `${getQualityLabel(d.quality)} · ${d.name}${d.isSpecial ? '（传说）' : ''}`;
            const nl = createLabel('DName', card, nameTxt, 17, qCol, true, 256, 28);
            nl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nl.node.setPosition(-68, 0);

            if (d.isTaskTarget) {
                const tb = createUINode('DTaskTag', card, 56, 24);
                tb.setPosition(84, 0);
                drawRoundRect(tb, 56, 24, 12, '#7C2D12', '#FDE047', 1.4);
                createLabel('DTxt', tb, '任务', 13, '#FEF08A', true, 50, 20);
            }

            const sig = getDropSignalHint(d.effectiveChance);
            const pl = createLabel(
                'DProb',
                card,
                sig.levelLabel,
                15,
                sig.colorHex,
                true,
                128,
                28
            );
            pl.horizontalAlign = Label.HorizontalAlign.RIGHT;
            pl.node.setPosition(180, 0);
            rowY -= 66;
        }

        const btnY = -panelH / 2 + 64;
        if (stage.cleared) {
            createLabel(
                'EndlessClearedTip',
                panel,
                '本轮已征服该裂隙，通关全部 5 关可免费开启新一轮',
                17,
                '#6EE7B7',
                true,
                500,
                28
            ).node.setPosition(0, btnY + 56);
            createButton('EndlessCloseBtn', panel, '返回地图', 280, 64, Colors.slotEmpty, Colors.textMain, 22, () => {
                this.closeModal();
            }, Colors.cardBorder, 'btn_disabled').node.setPosition(0, btnY);
        } else {
            createButton(
                'EndlessStartBtn',
                panel,
                `开始挑战（消耗 ${getEndlessStaminaCost(stage.tier)} 能量）`,
                360,
                68,
                Colors.primary,
                Colors.textMain,
                22,
                () => {
                    this.closeModal();
                    this.startEndlessNode(stage);
                },
                '#FFD08A',
                'btn_primary',
                'play'
            ).node.setPosition(0, btnY);
        }
    }

    private showCampaignLevelDetailModal(level: number): void {
        const gs = GameState.instance;
        const scene = getSceneForLevel(level);
        const spec = getCampaignLevelSpec(level);
        const pattern = getCampaignLevel(level);
        const rewards = getSceneClearRewards(scene.id, level);
        const unlocked = gs.isLevelUnlocked(level);
        const stars = gs.getLevelStars(level);
        const cleared = stars > 0;
        const clearCount = gs.getLevelClearCount(level);
        const isFirstClear = clearCount === 0;
        const isFreeFirstClear = level <= V2_STAMINA_RULES.freeMaxLevel && isFirstClear;

        if (!unlocked) {
            void AdService.preloadScene('unlock_level');
        } else {
            this.scheduleStagePrewarm(() => prewarmCampaignStage(level, clearCount));
        }

        const targetedDrops = getLevelDropMaterials(level, ServerClock.getDayKey());
        const commonMats = getCommonMaterials();
        const biasCat = SCENE_COMMON_BIAS[scene.id];
        const biasMat = commonMats.find((m) => m.category === biasCat) || commonMats[0];
        const biasLabelMap: Record<string, string> = {
            energy: '能源',
            mechanical: '机械',
            crystal: '晶矿',
            circuit: '电路',
        };

        const activeDailyTargets = new Set<string>();
        const activeDailyQualities = new Set<string>();
        for (const m of gs.serverState?.missions || []) {
            if (m.category !== 'daily' || m.status !== 'active') continue;
            if (m.config?.eventType !== 'collect_material') continue;
            if (m.config.targetMaterialId) activeDailyTargets.add(m.config.targetMaterialId);
            if (m.config.targetQuality) activeDailyQualities.add(m.config.targetQuality);
        }

        const dropRows = (biasMat ? 1 : 0) + targetedDrops.length;
        const extraTipH = unlocked ? 0 : 34;
        const panelH = this.clampModalHeight(Math.max(536, 464 + dropRows * 64 + extraTipH));
        const accentColor = spec.isBoss ? '#F59E0B' : scene.accentHex;
        const title = `第 ${level} 关 · ${pattern.name}${spec.isBoss ? '（守关）' : ''}`;
        const panel = this.clearAndShowModal(576, panelH, title, accentColor);

        // 顶部缩略图 + 规格参数
        this.createVictoryThumbnail('CampaignNodeThumb', panel, 114, pattern).setPosition(-182, panelH / 2 - 150);
        const mechParts: string[] = [];
        if (spec.mysteryRatio > 0) mechParts.push(`盲盒 ${Math.round(spec.mysteryRatio * 100)}%`);
        if (spec.iceRatio > 0) mechParts.push(`冰封 ${Math.round(spec.iceRatio * 100)}%`);
        if (spec.linkedPairs > 0) mechParts.push(`连体 ${spec.linkedPairs} 对`);
        const ratingTxt = cleared ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : unlocked ? '尚未通关' : '未解锁';
        const firstBonusTxt = isFirstClear ? `（首通 +${rewards.firstClearBonusCores}）` : '';

        const specLb = createLabel(
            'CampaignSpecTxt',
            panel,
            `棋盘规格：${spec.gridSize}×${spec.gridSize} · 初始 ${spec.initialSlots} 槽\n机关词缀：${mechParts.join(' / ') || '无'}\n通关奖励：+${rewards.baseClearCores} 晶核${firstBonusTxt}\n历史评级：${ratingTxt}`,
            17,
            '#E2E8F0',
            false,
            344,
            116,
            true
        );
        specLb.horizontalAlign = Label.HorizontalAlign.LEFT;
        specLb.lineHeight = 28;
        specLb.node.setPosition(68, panelH / 2 - 150);

        // 掉落列表
        const listTopY = panelH / 2 - 236;
        const dtLb = createLabel('CampaignDropTitle', panel, '可能掉落（星域探测信号）', 20, '#FDE047', true, 520, 30);
        dtLb.horizontalAlign = Label.HorizontalAlign.LEFT;
        dtLb.node.setPosition(0, listTopY);

        let rowY = listTopY - 44;
        const renderDropRow = (
            rowKey: string,
            matId: string,
            quality: 'common' | 'uncommon' | 'rare' | 'legendary',
            displayName: string,
            effectiveChance: number,
            isTaskTarget: boolean
        ) => {
            const qCol = getQualityColor(quality);
            const card = createUINode(rowKey, panel, 518, 56);
            card.setPosition(0, rowY);
            drawRoundRect(
                card,
                518,
                56,
                12,
                isTaskTarget ? '#3B1D06F2' : '#0F1C3DF2',
                isTaskTarget ? '#FDE047' : qCol,
                isTaskTarget ? 2.2 : 1.5
            );
            createMaterialIconNode(`${rowKey}_Icon`, card, matId, 40, {
                quality,
                showGlow: quality === 'rare',
                frameRadius: 10,
            }).setPosition(-226, 0);

            const nl = createLabel(`${rowKey}_Name`, card, displayName, 17, qCol, true, 260, 26);
            nl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nl.node.setPosition(-66, 0);

            if (isTaskTarget) {
                const tb = createUINode(`${rowKey}_TaskTag`, card, 56, 24);
                tb.setPosition(86, 0);
                drawRoundRect(tb, 56, 24, 12, '#7C2D12', '#FDE047', 1.4);
                createLabel(`${rowKey}_TaskTxt`, tb, '任务', 13, '#FEF08A', true, 50, 20);
            }

            const sig = getDropSignalHint(effectiveChance);
            const pl = createLabel(`${rowKey}_Prob`, card, sig.levelLabel, 15, sig.colorHex, true, 124, 26);
            pl.horizontalAlign = Label.HorizontalAlign.RIGHT;
            pl.node.setPosition(182, 0);
            rowY -= 64;
        };

        if (biasMat) {
            const miss = gs.getCommonPoolPity();
            const curve = COMMON_POOL_PITY_CURVE;
            const effChance = Math.min(MAX_DROP_CHANCE, curve[Math.min(miss, curve.length - 1)]);
            const isTask = activeDailyQualities.has('common') || commonMats.some((m) => activeDailyTargets.has(m.id));
            renderDropRow(
                'CDrop_common_pool',
                biasMat.id,
                'common',
                `普通 · 基础材料（${biasLabelMap[biasCat] || '通用'}偏向）`,
                effChance,
                isTask
            );
        }

        for (const mat of targetedDrops) {
            const miss = gs.getMaterialPity(mat.id);
            const curve = mat.pityCurve;
            const tierBonus = scene.index >= 4 ? (mat.quality === 'rare' ? 0.1 : 0.05) : 0;
            const effChance = Math.min(MAX_DROP_CHANCE, curve[Math.min(miss, curve.length - 1)] + tierBonus);
            const qNorm = mat.quality === 'rare' ? 'rare' : mat.quality === 'uncommon' ? 'uncommon' : 'common';
            const isTask = activeDailyTargets.has(mat.id) || activeDailyQualities.has(mat.quality);
            renderDropRow(
                `CDrop_${mat.id}`,
                mat.id,
                qNorm,
                `${getQualityLabel(mat.quality)} · ${mat.name}`,
                effChance,
                isTask
            );
        }

        const btnY = -panelH / 2 + 66;
        if (unlocked) {
            const levelCost = getCampaignStaminaCost(level, clearCount);
            const btnLabel = isFreeFirstClear
                ? '开始挑战（免费首通）'
                : `开始挑战（消耗 ${levelCost} 能量）`;
            createButton(
                'CampaignStartBtn',
                panel,
                btnLabel,
                360,
                68,
                Colors.primary,
                Colors.textMain,
                22,
                () => {
                    this.closeModal();
                    this.startCampaignLevel(level);
                },
                '#FFD08A',
                'btn_primary',
                'play'
            ).node.setPosition(0, btnY);
        } else {
            const quota = gs.checkAdQuota('unlock_level');
            createLabel(
                'CampaignLockTip',
                panel,
                `常规解锁：通关第 ${Math.max(1, level - 1)} 关 · 看广告提前永久解锁（今日剩余 ${quota.remaining}/${quota.dailyLimit} 次）`,
                16,
                Colors.textSub,
                false,
                512,
                30
            ).node.setPosition(0, btnY + 52);
            createButton(
                'CampaignUnlockAdBtn',
                panel,
                `${AdService.getActionTag()}永久解锁第 ${level} 关`,
                360,
                66,
                Colors.primary,
                Colors.textMain,
                21,
                () => {
                    const q = gs.checkAdQuota('unlock_level');
                    if (!q.ok) {
                        this.showToast(q.message || '今日解锁次数已用完');
                        return;
                    }
                    AdService.showRewardedAd(
                        'unlock_level',
                        () => {
                            void ApiClient.claimAdReward({
                                adScene: 'unlock_level',
                                targetLevel: level,
                                requestId: ApiClient.genRequestId('ad_lv'),
                            }).then(async () => {
                                await gs.refreshFromServer();
                                this.closeModal();
                                this.rebuildLevelSelectUI(level);
                                this.showToast(`第 ${level} 关已永久解锁！`);
                            }).catch((err: any) => {
                                this.showToast(err instanceof ApiError ? err.message : '解锁失败');
                            });
                        },
                        (reason) => {
                            if (reason) this.showToast(reason);
                        }
                    );
                },
                '#FFD08A',
                'btn_primary',
                'play'
            ).node.setPosition(0, btnY);
        }
    }

    private onEndlessRefresh(highlightMaterialId?: string): void {
        if (this.endlessRefreshPending) return;
        const gs = GameState.instance;
        const group = gs.getEndlessGroup();
        if (group?.allCleared) {
            this.onEndlessNextRound(highlightMaterialId);
            return;
        }
        const freeRemaining = Math.max(0, Number(group?.freeRefreshRemaining ?? 0));
        if (freeRemaining > 0) {
            this.endlessRefreshPending = true;
            void ApiClient.refreshEndlessFree()
                .then(async (res) => {
                    await gs.refreshFromServer();
                    this.showToast(`已免费刷新 ${res?.refreshedCount ?? ''} 个未挑战裂隙`);
                    if (gs.phase === 'endless') this.renderEndless(highlightMaterialId);
                })
                .catch((err: any) => {
                    this.showToast(err instanceof ApiError ? err.message : '刷新失败');
                })
                .finally(() => {
                    this.endlessRefreshPending = false;
                });
            return;
        }
        const quota = gs.checkAdQuota('endless_refresh');
        if (!quota.ok) {
            this.showToast(quota.message || '今日刷新次数已用完');
            return;
        }
        this.endlessRefreshPending = true;
        AdService.showRewardedAd(
            'endless_refresh',
            () => {
                void ApiClient.claimAdReward({
                    adScene: 'endless_refresh',
                    requestId: ApiClient.genRequestId('ad_eref'),
                }).then(async (res) => {
                    await gs.refreshFromServer();
                    this.showToast(`已刷新 ${res?.grant?.refreshedCount ?? ''} 个未挑战裂隙`);
                    if (gs.phase === 'endless') this.renderEndless(highlightMaterialId);
                }).catch((err: any) => {
                    this.showToast(err instanceof ApiError ? err.message : '刷新失败');
                }).finally(() => {
                    this.endlessRefreshPending = false;
                });
            },
            (reason) => {
                this.endlessRefreshPending = false;
                if (reason) this.showToast(reason);
            }
        );
    }

    private onEndlessNextRound(highlightMaterialId?: string): void {
        if (this.endlessRefreshPending) return;
        this.endlessRefreshPending = true;
        void ApiClient.nextEndlessRound().then(async () => {
            await GameState.instance.refreshFromServer();
            this.showToast('已开启新一轮无尽裂隙！');
            if (GameState.instance.phase === 'endless') this.renderEndless(highlightMaterialId);
        }).catch((err: any) => {
            this.showToast(err instanceof ApiError ? err.message : '开启失败');
        }).finally(() => {
            this.endlessRefreshPending = false;
        });
    }

    // =========================================================================
    // 1B. 星域选择页（StarMapLayer：可扩展宇宙星图 + S 形跃迁航道）
    // =========================================================================

    private showStarMap(focusSceneId?: SceneId): void {
        const gs = GameState.instance;
        const fallbackId = getSceneForLevel(gs.save.currentLevel).id;
        this.navigateTo({ page: 'starmap', focusSceneId: focusSceneId || fallbackId });
    }

    private renderStarMap(focusSceneId?: SceneId): void {
        const gs = GameState.instance;
        const fallbackId = getSceneForLevel(gs.save.currentLevel).id;
        this.starMapSelectedId = focusSceneId || fallbackId;
        gs.phase = 'starmap';
        this.hideAllLayers();
        this.starMapLayer.active = true;
        this.closeModal();
        this.rebuildStarMapUI();
        this.starMapParallax.start();
    }

    private selectStarMapScene(sceneId: SceneId): void {
        const changed = this.starMapSelectedId !== sceneId;
        if (changed) {
            this.starMapThumbPopTimer = 0.2;
        }
        this.hideStarMapEnterGuide();
        this.starMapSelectedId = sceneId;
        this.refreshStarMapSelection();
        if (changed && this.starMapEnterBtnNode && this.starMapEnterBtnNode.isValid) {
            Tween.stopAllByTarget(this.starMapEnterBtnNode);
            this.starMapEnterBtnNode.setScale(1, 1, 1);
            tween(this.starMapEnterBtnNode)
                .to(0.09, { scale: new Vec3(1.06, 1.06, 1) })
                .to(0.09, { scale: new Vec3(1, 1, 1) })
                .start();
        }
    }

    private hideStarMapEnterGuide(): void {
        this.starMapEnterGuideTimer = 0;
        if (this.starMapEnterGuideNode && this.starMapEnterGuideNode.isValid) {
            this.starMapEnterGuideNode.active = false;
        }
    }

    private triggerStarMapEnterGuide(): void {
        const gs = GameState.instance;
        const prog = gs.getSceneUnlockProgress(this.starMapSelectedId);
        const blocked = gs.isSceneBlockaded(this.starMapSelectedId);
        if (this.starMapEnterGuideLabel && this.starMapEnterGuideLabel.isValid) {
            this.starMapEnterGuideLabel.string = !prog.unlocked
                ? '点这里看视频解锁 ↓'
                : blocked
                    ? '点这里解除封锁 ↓'
                    : '点这里进入星域 ↓';
        }
        if (this.starMapEnterGuideNode && this.starMapEnterGuideNode.isValid) {
            this.starMapEnterGuideNode.active = true;
            this.starMapEnterGuideNode.setPosition(
                this.starMapEnterGuideNode.position.x,
                this.starMapEnterGuideBaseY
            );
        }
        if (this.starMapEnterGuideOpacity && this.starMapEnterGuideOpacity.isValid) {
            this.starMapEnterGuideOpacity.opacity = 255;
        }
        this.starMapEnterGuideTimer = 2.4;
        if (this.starMapEnterBtnNode && this.starMapEnterBtnNode.isValid) {
            Tween.stopAllByTarget(this.starMapEnterBtnNode);
            this.starMapEnterBtnNode.setScale(1, 1, 1);
            tween(this.starMapEnterBtnNode)
                .to(0.10, { scale: new Vec3(1.12, 1.12, 1) })
                .to(0.09, { scale: new Vec3(0.95, 0.95, 1) })
                .to(0.09, { scale: new Vec3(1.06, 1.06, 1) })
                .to(0.08, { scale: new Vec3(1, 1, 1) })
                .start();
        }
    }

    private rebuildStarMapUI(): void {
        this.starMapUnlockFxWait = null;
        this.cleanupStarMapUnlockFx();
        this.starMapLayer.removeAllChildren();
        this.starMapNodeRefs = {};
        this.starMapRoutesData = [];
        this.starMapBgImgNode = null;
        this.starMapAmbientNode = null;
        this.starMapMeteorNode = null;
        this.starMapMeteorGfx = null;
        this.starMapRouteParallaxNode = null;
        this.starMapEnterBtnNode = null;
        this.starMapEnterBtnLabel = null;
        this.starMapEnterAdBadgeNode = null;
        this.starMapEnterGuideNode = null;
        this.starMapEnterGuideLabel = null;
        this.starMapEnterGuideOpacity = null;
        this.starMapEnterGuideTimer = 0;
        this.starMapAmbientGfx = null;
        this.starMapRouteFxGfx = null;
        this.starMapScrollView = null;
        this.starMapContentNode = null;
        this.starMapAutoSnapping = false;
        this.starMapThumbBoxNode = null;
        this.starMapThumbGlowGfx = null;
        this.starMapEnterGlowNode = null;
        this.starMapEnterGlowOpacity = null;
        this.starMapEnterFxGfx = null;
        this.starMapThumbPopTimer = 0;
        const gs = GameState.instance;

        // 背景（深空星云 + 螺旋星系 + 底部蓝星地平线；额外放大 1.22x 作为重力视差 Overscan 防露黑边）
        const bgScale = Math.max(this.fullWidth / DESIGN_WIDTH, this.fullHeight / DESIGN_HEIGHT) * 1.22;
        const bgImg = createUINode('StarMapBgImg', this.starMapLayer, Math.ceil(DESIGN_WIDTH * bgScale), Math.ceil(DESIGN_HEIGHT * bgScale));
        this.starMapBgImgNode = bgImg;
        const bgSp = bgImg.addComponent(Sprite);
        bgSp.sizeMode = Sprite.SizeMode.CUSTOM;
        const bgOv = createUINode('StarMapBgOverlay', this.starMapLayer, this.fullWidth, this.fullHeight).addComponent(Graphics);
        if (this.starMapBgSf) {
            bgSp.spriteFrame = this.starMapBgSf;
            bgImg.active = true;
            bgOv.clear();
            bgOv.node.active = false;
        } else {
            bgImg.active = false;
            bgOv.node.active = true;
            bgOv.fillColor = new Color().fromHEX(Colors.bg);
            bgOv.rect(-this.fullWidth / 2, -this.fullHeight / 2, this.fullWidth, this.fullHeight);
            bgOv.fill();
        }

        // 深空动态微星 + 飘浮星尘 + 偶发流星层（置于航道与星球之下，跟随中远景视差）
        const ambientNode = createUINode('StarMapAmbientFx', this.starMapLayer, this.fullWidth, this.fullHeight);
        this.starMapAmbientNode = ambientNode;
        this.starMapAmbientGfx = ambientNode.addComponent(Graphics);
        this.starMapStars = [];
        this.starMapMotes = [];
        const seedRand = (i: number, salt: number): number => {
            const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453123;
            return s - Math.floor(s);
        };
        for (let i = 0; i < 30; i++) {
            this.starMapStars.push({
                x: (seedRand(i, 1) - 0.5) * (this.fullWidth + 80),
                y: (seedRand(i, 2) - 0.5) * (this.fullHeight + 60),
                r: 1.4 + seedRand(i, 3) * 2.1,
                phase: seedRand(i, 4) * Math.PI * 2,
                speed: 1.8 + seedRand(i, 5) * 2.6,
                warm: seedRand(i, 6) > 0.72,
            });
        }
        for (let i = 0; i < 8; i++) {
            this.starMapMotes.push({
                x: (seedRand(i, 11) - 0.5) * this.fullWidth,
                y: (seedRand(i, 12) - 0.5) * this.fullHeight,
                r: 2.2 + seedRand(i, 13) * 2.8,
                phase: seedRand(i, 14) * Math.PI * 2,
                vx: (seedRand(i, 15) - 0.5) * 14,
                vy: 5 + seedRand(i, 16) * 10,
                cyan: i % 2 === 0,
            });
        }
        this.drawStarMapAmbientFx(this.animTime);

        // 独立流星层：严格位于背景星空之上、星域星球之下（中远景视差）
        const meteorNode = createUINode('StarMapMeteorFx', this.starMapLayer, this.fullWidth, this.fullHeight);
        this.starMapMeteorNode = meteorNode;
        this.starMapMeteorGfx = meteorNode.addComponent(Graphics);
        this.drawStarMapMeteorFx(this.animTime);

        // 顶栏（先计算坐标，稍后置于 StarMapScrollView 之上，让上方星域可以从屏幕顶端滑入）
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const headerComp = createGlobalPageHeader('StarMapHeader', this.starMapLayer, '星域探索', () => this.navigateBack(), {
            onHome: this.getQuickHomeHandler(),
        });
        headerComp.node.setPosition(-this.fullWidth / 2 + 56, capsuleBarY);

        // 底部固定星域信息面板（避让底部安全区）
        const safeBot = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
        const topSafe = Math.max(UITokens.safeArea.topMin, this.safeTop);
        const panelW = Math.min(684, this.fullWidth - 36);
        const panelH = 164;
        const bottomPanelY = -this.fullHeight / 2 + safeBot + panelH / 2 + 10;

        const botPanel = createUINode('StarMapBottomPanel', this.starMapLayer, panelW, panelH);
        botPanel.setPosition(0, bottomPanelY);
        UIKit.attachSkin(botPanel, 'starmap_bottom_panel', panelW, panelH, (fb) => {
            drawRoundRect(fb, panelW, panelH, 24, '#0B1C42EE', Colors.secondary, 2.6);
        });

        // 左侧星域缩略图（复用独立星球透明贴图 + 主题色柔光底座）
        const thumbBox = createUINode('StarMapThumbBox', botPanel, 128, 128);
        thumbBox.setPosition(-panelW / 2 + 80, 0);
        this.starMapThumbBoxNode = thumbBox;
        this.starMapThumbGlowGfx = createUINode('StarMapThumbGlow', thumbBox, 136, 136).addComponent(Graphics);
        this.starMapBottomThumbFallback = createUINode('StarMapThumbFallback', thumbBox, 88, 88);
        const tfg = this.starMapBottomThumbFallback.addComponent(Graphics);
        tfg.fillColor = new Color(56, 189, 248, 85);
        tfg.circle(0, 0, 38);
        tfg.fill();
        const thumbImgNode = createUINode('StarMapThumbImg', thumbBox, 114, 114);
        this.starMapBottomThumbSprite = thumbImgNode.addComponent(Sprite);
        this.starMapBottomThumbSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        this.starMapBottomThumbSprite.trim = false;
        thumbImgNode.active = false;

        // 中间星域名称 + 2 行简介（左对齐）
        this.starMapBottomTitleLabel = createLabel('StarMapBottomTitle', botPanel, '', 26, Colors.textMain, true, 260, 36);
        this.starMapBottomTitleLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.starMapBottomTitleLabel.enableShadow = true;
        this.starMapBottomTitleLabel.shadowColor = new Color(4, 12, 30, 230);
        this.starMapBottomTitleLabel.shadowOffset = new Vec2(0, -1.5);
        this.starMapBottomTitleLabel.shadowBlur = 2;
        this.starMapBottomTitleLabel.node.setPosition(-panelW / 2 + 282, 28);

        this.starMapBottomDescLabel = createLabel('StarMapBottomDesc', botPanel, '', 17, Colors.textSub, false, 260, 56, true);
        this.starMapBottomDescLabel.lineHeight = 25;
        this.starMapBottomDescLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.starMapBottomDescLabel.verticalAlign = Label.VerticalAlign.TOP;
        this.starMapBottomDescLabel.node.setPosition(-panelW / 2 + 282, -24);

        // 右上悬浮「征服宝箱」入口（选中星域的 3 档星数里程碑）
        const msBtn = createRoundActionButton('StarMapMilestoneBtn', this.starMapLayer, {
            size: 64,
            iconKey: 'icon_supply',
            fallbackIcon: 'bag',
            iconColor: '#FDE047',
            labelText: '宝箱',
            onClick: () => this.showSceneMilestoneModal(this.starMapSelectedId),
        });
        msBtn.node.setPosition(this.fullWidth / 2 - 62, bottomPanelY + panelH / 2 + 66);
        this.starMapMilestoneDot = this.createMilestoneRedDot(msBtn.node, 26, 46);

        // 右侧竖向分割线
        const divNode = createUINode('StarMapBotDivider', botPanel, 4, 96);
        divNode.setPosition(panelW / 2 - 252, 0);
        const dg = divNode.addComponent(Graphics);
        dg.strokeColor = new Color(112, 200, 255, 110);
        dg.lineWidth = 2;
        dg.moveTo(0, -44);
        dg.lineTo(0, 44);
        dg.stroke();

        // 右侧主操作按钮（新圆润 btn_primary + 动态文案 + 未解锁视频角标 + 呼吸光晕与斜向流光）
        const enterW = 212;
        const enterH = 74;
        const enterX = panelW / 2 - 126;
        const enterNode = createUINode('EnterSectorBtn', botPanel, enterW, enterH);
        enterNode.setPosition(enterX, 0);
        this.starMapEnterBtnNode = enterNode;
        const enterAttached = UIKit.attachSkin(enterNode, 'btn_primary', enterW, enterH, (fb) => {
            drawRoundRect(fb, enterW, enterH, enterH / 2, Colors.primary, Colors.primaryHighlight, 2.5);
        });
        this.starMapEnterBtnSprite = enterAttached.sprite;

        const enterGlowNode = createUINode('StarMapEnterGlow', enterNode, enterW + 30, enterH + 28);
        const enterGlowGfx = enterGlowNode.addComponent(Graphics);
        enterGlowGfx.fillColor = new Color(255, 168, 42, 46);
        enterGlowGfx.roundRect(-(enterW + 14) / 2, -(enterH + 12) / 2, enterW + 14, enterH + 12, (enterH + 12) / 2);
        enterGlowGfx.fill();
        enterGlowGfx.strokeColor = new Color(253, 224, 71, 132);
        enterGlowGfx.lineWidth = 2.6;
        enterGlowGfx.roundRect(-(enterW + 14) / 2, -(enterH + 12) / 2, enterW + 14, enterH + 12, (enterH + 12) / 2);
        enterGlowGfx.stroke();
        enterGlowGfx.fillColor = new Color(251, 191, 36, 26);
        enterGlowGfx.roundRect(-(enterW + 24) / 2, -(enterH + 20) / 2, enterW + 24, enterH + 20, (enterH + 20) / 2);
        enterGlowGfx.fill();
        this.starMapEnterGlowOpacity = enterGlowNode.addComponent(UIOpacity);
        this.starMapEnterGlowOpacity.opacity = 165;
        enterGlowNode.setSiblingIndex(0);
        this.starMapEnterGlowNode = enterGlowNode;

        this.starMapEnterFxGfx = createUINode('StarMapEnterFx', enterNode, enterW, enterH).addComponent(Graphics);

        const enterLbl = createLabel('EnterBtnLabel', enterNode, '进入星域', 25, Colors.textMain, true, enterW - 34, 42);
        enterLbl.enableShadow = true;
        enterLbl.shadowColor = new Color(84, 34, 0, 220);
        enterLbl.shadowOffset = new Vec2(0, -1.8);
        enterLbl.shadowBlur = 3;
        enterLbl.node.setPosition(0, 2);
        this.starMapEnterBtnLabel = enterLbl;

        // 未解锁视频角标（与局内道具 / 无尽刷新按钮同款 36×36 橙色圆形播放角标）
        const adBadgeSz = 36;
        const adBadgeNode = createUINode('StarMapEnterAdBadge', enterNode, adBadgeSz, adBadgeSz);
        adBadgeNode.setPosition(enterW / 2 - 12, enterH / 2 - 6);
        const bgGfxNode = createUINode('StarMapAdBadgeBgGfx', adBadgeNode, adBadgeSz, adBadgeSz);
        const abg = bgGfxNode.addComponent(Graphics);
        abg.fillColor = new Color(245, 158, 11, 255);
        abg.circle(0, 0, adBadgeSz * 0.46);
        abg.fill();
        abg.strokeColor = new Color(254, 240, 138, 255);
        abg.lineWidth = 2;
        abg.circle(0, 0, adBadgeSz * 0.46);
        abg.stroke();

        const bgSprNode = createUINode('StarMapAdBadgeBgSpr', adBadgeNode, adBadgeSz, adBadgeSz);
        const bgSpr = bgSprNode.addComponent(Sprite);
        bgSpr.sizeMode = Sprite.SizeMode.CUSTOM;
        bgSpr.trim = false;
        bgSprNode.active = false;
        void BundleLoader.loadSpriteFrame('gameplay', 'ui/prop_badge_orange').then((sf) => {
            if (!sf || !bgSpr.isValid) return;
            bgSpr.spriteFrame = sf;
            bgSprNode.active = true;
            if (bgGfxNode.isValid) bgGfxNode.active = false;
        }).catch(() => {});

        const playIconNode = createUINode('StarMapAdBadgePlay', adBadgeNode, adBadgeSz, adBadgeSz);
        const pig = playIconNode.addComponent(Graphics);
        const tri = 13;
        pig.fillColor = new Color(255, 255, 255, 255);
        pig.moveTo(-tri * 0.34, tri * 0.46);
        pig.lineTo(tri * 0.50, 0);
        pig.lineTo(-tri * 0.34, -tri * 0.46);
        pig.close();
        pig.fill();
        adBadgeNode.active = false;
        this.starMapEnterAdBadgeNode = adBadgeNode;

        // 再次点击已选中星域时的悬浮跳动引导气泡
        this.starMapEnterGuideBaseY = enterH / 2 + 44;
        const guideNode = createUINode('StarMapEnterGuide', botPanel, 198, 54);
        guideNode.setPosition(enterX, this.starMapEnterGuideBaseY);
        const guideBg = createUINode('StarMapEnterGuideBg', guideNode, 198, 54).addComponent(Graphics);
        guideBg.fillColor = new Color(16, 37, 78, 245);
        guideBg.roundRect(-99, -16, 198, 40, 20);
        guideBg.fill();
        guideBg.strokeColor = new Color(253, 224, 71, 232);
        guideBg.lineWidth = 2;
        guideBg.roundRect(-99, -16, 198, 40, 20);
        guideBg.stroke();
        guideBg.fillColor = new Color(253, 224, 71, 232);
        guideBg.moveTo(-8, -15);
        guideBg.lineTo(8, -15);
        guideBg.lineTo(0, -26);
        guideBg.close();
        guideBg.fill();

        const guideLbl = createLabel('StarMapEnterGuideLbl', guideNode, '点这里进入星域 ↓', 17, '#FEF08A', true, 184, 30);
        guideLbl.node.setPosition(0, 4);
        this.starMapEnterGuideLabel = guideLbl;
        const guideOp = guideNode.addComponent(UIOpacity);
        guideOp.opacity = 255;
        this.starMapEnterGuideOpacity = guideOp;
        guideNode.active = false;
        this.starMapEnterGuideNode = guideNode;

        const enterBtn = enterNode.addComponent(Button);
        enterBtn.transition = Button.Transition.SCALE;
        enterBtn.zoomScale = 0.94;
        enterNode.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            this.hideStarMapEnterGuide();
            const prog = gs.getSceneUnlockProgress(this.starMapSelectedId);
            if (!prog.unlocked) {
                this.showUnlockSceneAdModal(this.starMapSelectedId);
                return;
            }
            if (gs.isSceneBlockaded(this.starMapSelectedId)) {
                this.showSpaceEventModal();
                return;
            }
            this.showLevelSelect(this.starMapSelectedId);
        });

        // 中央可扩展宇宙星图（自下而上远征航道，视口延伸至屏幕顶端，选中星球停靠视觉舒适区）
        const safeVisualTop = Math.min(capsuleBarY - 40, this.fullHeight / 2 - topSafe - 14);
        const mapTop = this.fullHeight / 2;
        const mapBottom = bottomPanelY + panelH / 2 + 8;
        const viewW = this.fullWidth;
        const viewH = Math.max(480, Math.floor(mapTop - mapBottom));
        const viewCenterY = Math.round((mapTop + mapBottom) / 2);
        const safeVisualH = Math.max(480, Math.floor(safeVisualTop - mapBottom));
        const safeVisualCenterY = Math.round((safeVisualTop + mapBottom) / 2);
        const nodeCount = STAR_MAP_NODES.length;
        const stepY = Math.round(Math.max(300, safeVisualH * 0.35));
        const padBottom = Math.round(viewH * 0.50);
        const padTop = Math.round(viewH * 0.52);
        const contentH = nodeCount > 4 ? padBottom + (nodeCount - 1) * stepY + padTop : viewH;
        this.starMapViewH = viewH;
        this.starMapContentH = contentH;
        this.starMapFocusVy = Math.round(safeVisualCenterY - viewCenterY + safeVisualH * 0.02);

        const needsScroll = contentH > viewH + 2;
        const scrollNode = createUINode('StarMapScrollView', this.starMapLayer, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = needsScroll;
        sv.elastic = true;
        sv.inertia = true;
        sv.brake = 0.62;
        this.starMapScrollView = sv;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        // 仅在真正需要滚动（5+ 星域）时挂载 Mask，避免微信真机 WebGL1 下模板裁剪引起上下明暗分界
        if (needsScroll) {
            vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        }

        const content = createUINode('Content', vp, viewW, contentH);
        content.setPosition(0, viewH / 2 - contentH / 2);
        sv.content = content;
        this.starMapContentNode = content;

        const nodePos = (idx: number): { x: number; y: number } => {
            const n = STAR_MAP_NODES[idx];
            return {
                x: (n.normX - 0.5) * viewW,
                y: nodeCount > 4
                    ? -contentH * 0.5 + padBottom + idx * stepY
                    : (n.normY - 0.5) * contentH,
            };
        };

        if (needsScroll) {
            scrollNode.on(ScrollView.EventType.SCROLL_BEGAN, () => {
                this.starMapAutoSnapping = false;
            });
            scrollNode.on(ScrollView.EventType.SCROLL_ENDED, () => {
                if (this.starMapAutoSnapping) {
                    this.starMapAutoSnapping = false;
                    return;
                }
                const cy = content.isValid ? content.position.y : 0;
                let closestId: SceneId = this.starMapSelectedId;
                let bestDist = Infinity;
                for (const cfg of STAR_MAP_NODES) {
                    const ref = this.starMapNodeRefs[cfg.sceneId];
                    if (!ref) continue;
                    const dist = Math.abs(cy + ref.holderBaseY - this.starMapFocusVy);
                    if (dist < bestDist) {
                        bestDist = dist;
                        closestId = cfg.sceneId;
                    }
                }
                if (closestId !== this.starMapSelectedId) {
                    this.selectStarMapScene(closestId);
                }
                if (bestDist > 6) {
                    this.scrollStarMapToScene(closestId, 0.22);
                }
            });
        }

        // 1) S 形发光跃迁航道 + 中点光球（独立视差层容器，随倾斜轻轻前景偏移）
        const routeParallaxNode = createUINode('StarMapRouteParallax', content, viewW, contentH);
        this.starMapRouteParallaxNode = routeParallaxNode;
        const routeNode = createUINode('StarMapRoutes', routeParallaxNode, viewW, contentH);
        const rg = routeNode.addComponent(Graphics);
        for (let i = 0; i < STAR_MAP_NODES.length - 1; i++) {
            const aCfg = STAR_MAP_NODES[i];
            const bCfg = STAR_MAP_NODES[i + 1];
            const p0 = nodePos(i);
            const p2 = nodePos(i + 1);
            const off = aCfg.routeControlOffset || { dx: 0.04, dy: 0.06 };
            const cx = (p0.x + p2.x) * 0.5 + off.dx * viewW;
            const cy = (p0.y + p2.y) * 0.5 + off.dy * safeVisualH;
            const unlockedTarget = gs.isSceneUnlocked(bCfg.sceneId);

            // 外层柔和光晕
            rg.strokeColor = unlockedTarget ? new Color(56, 189, 248, 92) : new Color(56, 189, 248, 42);
            rg.lineWidth = 10;
            rg.lineCap = Graphics.LineCap.ROUND;
            for (let s = 0; s <= 28; s++) {
                const t = s / 28;
                const u = 1 - t;
                const px = u * u * p0.x + 2 * u * t * cx + t * t * p2.x;
                const py = u * u * p0.y + 2 * u * t * cy + t * t * p2.y;
                if (s === 0) rg.moveTo(px, py);
                else rg.lineTo(px, py);
            }
            rg.stroke();

            // 内核亮线
            rg.strokeColor = unlockedTarget ? new Color(186, 230, 253, 210) : new Color(125, 211, 252, 95);
            rg.lineWidth = 3;
            for (let s = 0; s <= 28; s++) {
                const t = s / 28;
                const u = 1 - t;
                const px = u * u * p0.x + 2 * u * t * cx + t * t * p2.x;
                const py = u * u * p0.y + 2 * u * t * cy + t * t * p2.y;
                if (s === 0) rg.moveTo(px, py);
                else rg.lineTo(px, py);
            }
            rg.stroke();

            // 中点跃迁光球
            const mx = 0.25 * p0.x + 0.5 * cx + 0.25 * p2.x;
            const my = 0.25 * p0.y + 0.5 * cy + 0.25 * p2.y;
            rg.fillColor = unlockedTarget ? new Color(56, 189, 248, 120) : new Color(56, 189, 248, 56);
            rg.circle(mx, my, unlockedTarget ? 18 : 13);
            rg.fill();
            rg.fillColor = unlockedTarget ? new Color(224, 242, 254, 255) : new Color(148, 163, 184, 190);
            rg.circle(mx, my, unlockedTarget ? 6 : 4.5);
            rg.fill();

            this.starMapRoutesData.push({
                p0,
                c: { x: cx, y: cy },
                p2,
                mid: { x: mx, y: my },
                unlocked: unlockedTarget,
            });
        }

        // 动态航道流光 + 中点扩散涟漪层
        this.starMapRouteFxGfx = createUINode('StarMapRouteFx', routeParallaxNode, viewW, contentH).addComponent(Graphics);
        this.drawStarMapRouteFx(this.animTime);

        // 2) 各星域星球 + 铭牌节点
        const scaleFactor = Math.min(1, safeVisualH / 920);
        STAR_MAP_NODES.forEach((cfg, idx) => {
            const sc = getSceneById(cfg.sceneId);
            const pos = nodePos(idx);
            const prog = gs.getSceneUnlockProgress(cfg.sceneId);
            const stars = gs.getSceneStars(cfg.sceneId);
            const pSize = Math.round(cfg.planetSize * scaleFactor);

            const holder = createUINode(`StarNode_${cfg.sceneId}`, content, pSize + 40, pSize + 92);
            holder.setPosition(pos.x, pos.y);
            const holderOpacity = holder.addComponent(UIOpacity);
            holderOpacity.opacity = 255;

            // 星域主题色环境氛围光晕（未解锁淡化）
            const auraNode = createUINode(`StarAura_${cfg.sceneId}`, holder, pSize + 64, pSize + 64);
            auraNode.setPosition(0, 14);
            const ag = auraNode.addComponent(Graphics);
            const auraCol = new Color().fromHEX(sc.accentHex);
            ag.fillColor = new Color(auraCol.r, auraCol.g, auraCol.b, prog.unlocked ? 26 : 12);
            ag.circle(0, 0, pSize * 0.56);
            ag.fill();
            ag.fillColor = new Color(auraCol.r, auraCol.g, auraCol.b, prog.unlocked ? 38 : 16);
            ag.circle(0, 0, pSize * 0.38);
            ag.fill();
            const auraOpacity = auraNode.addComponent(UIOpacity);
            auraOpacity.opacity = prog.unlocked ? 205 : 130;

            // 选中态外围柔和脉冲光环
            const haloNode = createUINode(`StarHalo_${cfg.sceneId}`, holder, pSize + 56, pSize + 56);
            haloNode.setPosition(0, 14);
            const hg = haloNode.addComponent(Graphics);
            hg.fillColor = new Color(251, 191, 36, 22);
            hg.circle(0, 0, pSize * 0.51);
            hg.fill();
            hg.fillColor = new Color(251, 191, 36, 30);
            hg.circle(0, 0, pSize * 0.43);
            hg.fill();
            hg.strokeColor = new Color(253, 224, 71, 118);
            hg.lineWidth = 2.2;
            hg.circle(0, 0, pSize * 0.49);
            hg.stroke();
            haloNode.active = false;

            // 选中态缓慢旋转的科幻三段轨道标尺环 + 信标微光点
            const orbitRingNode = createUINode(`StarOrbitRing_${cfg.sceneId}`, holder, pSize + 72, pSize + 72);
            orbitRingNode.setPosition(0, 14);
            const og = orbitRingNode.addComponent(Graphics);
            const orbitR = pSize * 0.53;
            og.lineCap = Graphics.LineCap.ROUND;
            for (let k = 0; k < 3; k++) {
                const startA = k * (Math.PI * 2 / 3) + 0.16;
                const endA = startA + 1.18;
                og.strokeColor = new Color(125, 211, 252, 185);
                og.lineWidth = 2.4;
                og.arc(0, 0, orbitR, startA, endA, false);
                og.stroke();
                const dx = Math.cos(startA) * orbitR;
                const dy = Math.sin(startA) * orbitR;
                og.fillColor = new Color(253, 224, 71, 235);
                og.circle(dx, dy, 3.6);
                og.fill();
                og.fillColor = new Color(254, 240, 138, 95);
                og.circle(dx, dy, 7.2);
                og.fill();
            }
            orbitRingNode.active = false;

            // 星球主体（无锁遮挡，保留完整 3D 细节；未解锁略微降暗）
            const planetNode = createUINode(`Planet_${cfg.sceneId}`, holder, pSize, pSize);
            planetNode.setPosition(0, 14);
            const pSf = this.starMapPlanetFrames[cfg.planetAssetKey];
            if (pSf) {
                const ps = planetNode.addComponent(Sprite);
                ps.sizeMode = Sprite.SizeMode.CUSTOM;
                ps.trim = false;
                ps.spriteFrame = pSf;
                ps.color = prog.unlocked ? Color.WHITE : new Color(180, 196, 222, 232);
            } else {
                const pg = planetNode.addComponent(Graphics);
                const baseCol = new Color().fromHEX(sc.accentHex);
                pg.fillColor = new Color(baseCol.r, baseCol.g, baseCol.b, 56);
                pg.circle(0, 0, pSize * 0.42);
                pg.fill();
                pg.fillColor = new Color(baseCol.r, baseCol.g, baseCol.b, prog.unlocked ? 245 : 170);
                pg.circle(0, 0, pSize * 0.30);
                pg.fill();
                pg.fillColor = new Color(255, 255, 255, 110);
                pg.circle(-pSize * 0.08, pSize * 0.09, pSize * 0.11);
                pg.fill();
                pg.strokeColor = new Color(baseCol.r, baseCol.g, baseCol.b, 210);
                pg.lineWidth = 4;
                pg.ellipse(0, 0, pSize * 0.44, pSize * 0.14);
                pg.stroke();
            }

            // 底部铭牌（仅显示星数，不显示 18/50 或百分比；未解锁直接写明解锁条件）
            const badgeW = prog.unlocked ? 212 : 232;
            const badgeH = 74;
            const badgeNode = createUINode(`Badge_${cfg.sceneId}`, holder, badgeW, badgeH);
            badgeNode.setPosition(0, -pSize * 0.34);
            const badgeSkin = UIKit.attachSkin(
                badgeNode,
                cfg.sceneId === this.starMapSelectedId ? 'starmap_badge_selected' : 'starmap_badge_normal',
                badgeW,
                badgeH,
                (fb) => {
                    drawRoundRect(fb, badgeW, badgeH, 16, '#0F1D3EE8', Colors.secondary, 2.2);
                }
            );

            this.buildStarMapBadgeContent(badgeNode, cfg.sceneId, sc, prog, stars, badgeW);

            // 整块星球+铭牌可点击：首次点击选中并轻弹提示底部按钮；再次点击已选中星球则弹出动画引导
            const tapBtn = holder.addComponent(Button);
            tapBtn.transition = Button.Transition.SCALE;
            tapBtn.zoomScale = 0.96;
            holder.on(Button.EventType.CLICK, () => {
                AudioManager.playClick();
                if (this.starMapSelectedId === cfg.sceneId) {
                    this.triggerStarMapEnterGuide();
                    this.scrollStarMapToScene(cfg.sceneId, 0.24);
                } else {
                    this.selectStarMapScene(cfg.sceneId);
                    this.scrollStarMapToScene(cfg.sceneId, 0.32);
                }
            });

            this.starMapNodeRefs[cfg.sceneId] = {
                holderNode: holder,
                holderOpacity,
                holderBaseX: pos.x,
                holderBaseY: pos.y,
                depthFactor: cfg.depthFactor ?? 1.0,
                planetNode,
                badgeNode,
                baseScale: 1,
                baseY: 14,
                floatPhase: idx * 1.55,
                floatSpeed: 1.55 + (idx % 3) * 0.22,
                auraNode,
                auraOpacity,
                haloNode,
                orbitRingNode,
                badgeSetSkin: badgeSkin.setSkin,
            };
        });

        // 将固定顶栏、底部星域面板与宝箱按钮置顶于星图滚动视口之上，防止星球遮挡 UI 或不可点击
        const topIdx = this.starMapLayer.children.length - 1;
        headerComp.node.setSiblingIndex(topIdx);
        botPanel.setSiblingIndex(topIdx);
        msBtn.node.setSiblingIndex(topIdx);

        this.refreshStarMapSelection();
        this.scrollStarMapToScene(this.starMapSelectedId, 0);

        // 消费通关引导预约的一次性解锁动画（消费后立即清空，防止下次进星图重播）
        if (this.pendingStarMapUnlockFx) {
            const pending = this.pendingStarMapUnlockFx;
            this.pendingStarMapUnlockFx = null;
            if (GameState.instance.isSceneUnlocked(pending.sceneId)) {
                this.startStarMapUnlockFx(pending.sceneId);
            } else {
                // 权威回包未到：先聚焦滚动，等确认解锁再播；超时走兜底冷蓝脉冲
                this.selectStarMapScene(pending.sceneId);
                this.scrollStarMapToScene(pending.sceneId, 0.36);
                this.starMapUnlockFxWait = {
                    sceneId: pending.sceneId,
                    token: ++this.starMapUnlockFxWaitToken,
                    elapsed: 0,
                };
            }
        }
    }

    /** 启动星域解锁动画：聚焦目标星球并平滑滚动，2.2s 三幕（航道点亮/星球觉醒/铭牌翻转） */
    private startStarMapUnlockFx(sceneId: SceneId): void {
        this.cleanupStarMapUnlockFx();
        const ref = this.starMapNodeRefs[sceneId];
        if (!ref) return;
        const gs = GameState.instance;
        const unlocked = gs.isSceneUnlocked(sceneId);
        const cfgIdx = STAR_MAP_NODES.findIndex((n) => n.sceneId === sceneId);
        this.selectStarMapScene(sceneId);
        this.scrollStarMapToScene(sceneId, 0.36);

        const holder = ref.holderNode;
        const pSize = (holder.getComponent(UITransform)?.contentSize.width ?? 200) - 40;
        const waveNode = createUINode('StarMapUnlockWave', holder, pSize + 120, pSize + 120);
        waveNode.setPosition(0, ref.baseY);
        const waveGfx = waveNode.addComponent(Graphics);

        const sc = getSceneById(sceneId);
        const floatNode = createUINode('StarMapUnlockFloat', this.starMapLayer, 360, 56);
        const floatY = Math.min(this.fullHeight / 2 - 130, this.starMapFocusVy + 170);
        floatNode.setPosition(0, floatY);
        drawRoundRect(floatNode, 360, 56, 16, '#0B1C42E8', sc.accentHex, 2.2);
        createLabel(
            'UnlockFloatLbl',
            floatNode,
            unlocked ? `【${sc.name}】已解锁` : `【${sc.name}】解锁条件已达成`,
            22,
            '#F8FAFC',
            true,
            336,
            32
        );
        const floatOpacity = floatNode.addComponent(UIOpacity);
        floatOpacity.opacity = 0;

        this.starMapUnlockFx = {
            sceneId,
            t: 0,
            duration: 2.2,
            unlocked,
            routeIdx: Math.max(0, cfgIdx - 1),
            waveNode,
            waveGfx,
            floatNode,
            floatOpacity,
            sfxAwakenPlayed: false,
            sfxBadgePlayed: false,
            badgeSwapped: false,
            baseScale: ref.planetNode.scale.x || 1,
        };

        // 动画期间任意点击星图 → 立即跳终态并清理
        this.starMapLayer.on(Input.EventType.TOUCH_START, this.onStarMapUnlockFxSkip, this);
    }

    private onStarMapUnlockFxSkip(): void {
        if (this.starMapUnlockFxWait) {
            // 等待权威回包期间点击星图：放弃等待，不再补播动画
            this.starMapUnlockFxWait = null;
            this.starMapUnlockFxWaitToken += 1;
            return;
        }
        if (!this.starMapUnlockFx) return;
        this.finishStarMapUnlockFx();
    }

    /**
     * 每帧检查权威解锁状态：确认解锁即播完整三幕；超时仍未解锁则按兜底分支播冷蓝引导脉冲。
     * 离开星图 / 重建星图 / 玩家点击星图都会使等待失效，不会延后补播。
     */
    private stepStarMapUnlockFxWait(dt: number): void {
        const wait = this.starMapUnlockFxWait;
        if (!wait) return;
        wait.elapsed += dt;
        const gs = GameState.instance;
        const action = resolveUnlockFxWait({
            unlocked: gs.isSceneUnlocked(wait.sceneId),
            elapsed: wait.elapsed,
            token: wait.token,
            currentToken: this.starMapUnlockFxWaitToken,
            onStarMap: gs.phase === 'starmap',
        });
        if (action === 'keep') return;
        this.starMapUnlockFxWait = null;
        if (action === 'cancel') return;
        if (action === 'play') this.refreshStarMapSelection();
        this.startStarMapUnlockFx(wait.sceneId);
    }

    /** 每帧推进解锁动画（在 update() starmap 分支常规动效之后调用，覆盖目标星球缩放/颜色） */
    private stepStarMapUnlockFx(dt: number): void {
        const fx = this.starMapUnlockFx;
        if (!fx) return;
        const ref = this.starMapNodeRefs[fx.sceneId];
        if (!ref || !ref.holderNode.isValid || !ref.planetNode.isValid) {
            this.cleanupStarMapUnlockFx();
            return;
        }
        fx.t += dt;
        const t = fx.t;
        const sc = getSceneById(fx.sceneId);
        const accent = new Color().fromHEX(sc.accentHex);
        const pSize = (ref.holderNode.getComponent(UITransform)?.contentSize.width ?? 200) - 40;

        // ① 航道点亮（0 ~ 0.7s）：跃迁光球沿前一星球→目标星球贝塞尔航道飞行 + 渐亮尾迹
        const routeG = this.starMapRouteFxGfx;
        if (routeG && routeG.isValid && fx.routeIdx >= 0 && fx.routeIdx < this.starMapRoutesData.length && t <= 0.85) {
            const rt = this.starMapRoutesData[fx.routeIdx];
            const u = Math.min(1, t / 0.7);
            const ease = u * u * (3 - 2 * u);
            const bez = (k: number): { x: number; y: number } => {
                const inv = 1 - k;
                return {
                    x: inv * inv * rt.p0.x + 2 * inv * k * rt.c.x + k * k * rt.p2.x,
                    y: inv * inv * rt.p0.y + 2 * inv * k * rt.c.y + k * k * rt.p2.y,
                };
            };
            const head = bez(ease);
            const fade = t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.15) : 1;
            for (let k = 3; k >= 1; k--) {
                const tail = bez(Math.max(0, ease - k * 0.07));
                routeG.fillColor = new Color(accent.r, accent.g, accent.b, Math.round((150 - k * 34) * fade));
                routeG.circle(tail.x, tail.y, 10 - k * 2);
                routeG.fill();
            }
            routeG.fillColor = new Color(255, 255, 255, Math.round(235 * fade));
            routeG.circle(head.x, head.y, 7);
            routeG.fill();
            routeG.fillColor = new Color(accent.r, accent.g, accent.b, Math.round(120 * fade));
            routeG.circle(head.x, head.y, 14);
            routeG.fill();
        }

        // ② 星球觉醒（0.5 ~ 1.5s）：降暗恢复全彩 + back-ease 弹跳 + 2 圈主题色冲击波
        if (t >= 0.5) {
            if (!fx.sfxAwakenPlayed) {
                fx.sfxAwakenPlayed = true;
                AudioManager.playSfx('prop', 0.8);
            }
            const au = Math.min(1, (t - 0.5) / 1.0);
            if (fx.unlocked) {
                const ps = ref.planetNode.getComponent(Sprite);
                if (ps && ps.isValid) {
                    const dim = new Color(180, 196, 222, 232);
                    ps.color = new Color(
                        Math.round(dim.r + (255 - dim.r) * au),
                        Math.round(dim.g + (255 - dim.g) * au),
                        Math.round(dim.b + (255 - dim.b) * au),
                        Math.round(dim.a + (255 - dim.a) * au)
                    );
                }
                // back-ease 弹跳：1.0 → 1.18 → 1.0（覆盖常规 update 的缩放）
                const c1 = 1.70158;
                const c3 = c1 + 1;
                const back = 1 + c3 * Math.pow(au - 1, 3) + c1 * Math.pow(au - 1, 2);
                const bounce = 1 + 0.18 * Math.sin(Math.min(1, back) * Math.PI);
                const base = fx.baseScale > 0 ? fx.baseScale : 1;
                ref.planetNode.setScale(base * bounce, base * bounce, 1);
            }
            if (fx.waveGfx && fx.waveGfx.isValid) {
                fx.waveGfx.clear();
                for (let w = 0; w < 2; w++) {
                    const wu = Math.min(1, Math.max(0, (t - 0.5 - w * 0.28) / 0.8));
                    if (wu <= 0 || wu >= 1) continue;
                    const radius = pSize * (0.4 + 0.7 * wu);
                    const alpha = Math.round(220 * (1 - wu));
                    fx.waveGfx.strokeColor = fx.unlocked
                        ? new Color(accent.r, accent.g, accent.b, alpha)
                        : new Color(125, 211, 252, alpha);
                    fx.waveGfx.lineWidth = 3.4 * (1 - wu * 0.5);
                    fx.waveGfx.circle(0, 0, radius);
                    fx.waveGfx.stroke();
                }
            }
        }

        // ③ 铭牌翻转（1.2 ~ 2.2s）：锁铭牌 → 星数铭牌 + 顶部浮标淡入淡出
        if (t >= 1.2 && fx.unlocked && !fx.badgeSwapped) {
            fx.badgeSwapped = true;
            this.rebuildStarMapBadge(fx.sceneId);
        }
        if (t >= 1.2 && !fx.sfxBadgePlayed) {
            fx.sfxBadgePlayed = true;
            AudioManager.playVictory();
        }
        if (fx.floatOpacity && fx.floatNode && fx.floatNode.isValid) {
            if (t < 1.4) {
                fx.floatOpacity.opacity = 0;
            } else if (t < 1.7) {
                fx.floatOpacity.opacity = Math.round(255 * (t - 1.4) / 0.3);
            } else if (t < 2.0) {
                fx.floatOpacity.opacity = 255;
            } else {
                fx.floatOpacity.opacity = Math.round(255 * Math.max(0, 1 - (t - 2.0) / 0.2));
            }
        }

        // 数据不一致兜底：目标星域仍锁定 → 保持降暗，置灰「进入星域」按钮做一次按压提示
        if (!fx.unlocked && t >= 1.2 && t < 1.6 && this.starMapEnterBtnSprite && this.starMapEnterBtnSprite.isValid) {
            const pu = (t - 1.2) / 0.4;
            const press = 0.94 + 0.06 * pu;
            this.starMapEnterBtnSprite.node.setScale(press, press, 1);
        }

        if (t >= fx.duration) {
            this.finishStarMapUnlockFx();
        }
    }

    /** 动画收尾：销毁临时节点、回到权威状态（不重播） */
    private finishStarMapUnlockFx(): void {
        const fx = this.starMapUnlockFx;
        if (!fx) return;
        const ref = this.starMapNodeRefs[fx.sceneId];
        if (fx.unlocked && ref) {
            this.rebuildStarMapBadge(fx.sceneId);
            const ps = ref.planetNode.getComponent(Sprite);
            if (ps && ps.isValid) ps.color = Color.WHITE;
            // 弹跳收敛回基准缩放（跳过动画时也能立即归位，不留放大残态）
            if (ref.planetNode.isValid) {
                const base = fx.baseScale > 0 ? fx.baseScale : 1;
                ref.planetNode.setScale(base, base, 1);
            }
        }
        if (this.starMapEnterBtnSprite && this.starMapEnterBtnSprite.isValid) {
            this.starMapEnterBtnSprite.node.setScale(1, 1, 1);
        }
        this.cleanupStarMapUnlockFx();
        this.refreshStarMapSelection();
    }

    private cleanupStarMapUnlockFx(): void {
        const fx = this.starMapUnlockFx;
        this.starMapUnlockFx = null;
        this.starMapLayer.off(Input.EventType.TOUCH_START, this.onStarMapUnlockFxSkip, this);
        if (!fx) return;
        if (fx.waveNode && fx.waveNode.isValid) fx.waveNode.destroy();
        if (fx.floatNode && fx.floatNode.isValid) fx.floatNode.destroy();
        if (this.starMapRouteFxGfx && this.starMapRouteFxGfx.isValid) {
            this.drawStarMapRouteFx(this.animTime);
        }
    }

    /** 按权威解锁状态重建单个星球铭牌（替换 badgeNode 子节点，引用与 update 缩放逻辑零改动） */
    private rebuildStarMapBadge(sceneId: SceneId): void {
        const ref = this.starMapNodeRefs[sceneId];
        if (!ref || !ref.badgeNode || !ref.badgeNode.isValid) return;
        const gs = GameState.instance;
        const sc = getSceneById(sceneId);
        const prog = gs.getSceneUnlockProgress(sceneId);
        const stars = gs.getSceneStars(sceneId);
        const badgeNode = ref.badgeNode;
        const badgeW = prog.unlocked ? 212 : 232;
        const badgeH = 74;
        badgeNode.removeAllChildren();
        badgeNode.getComponent(UITransform)?.setContentSize(badgeW, badgeH);
        ref.badgeSetSkin(sceneId === this.starMapSelectedId ? 'starmap_badge_selected' : 'starmap_badge_normal');
        this.buildStarMapBadgeContent(badgeNode, sceneId, sc, prog, stars, badgeW);
    }

    /** 铭牌内容绘制（已解锁星数版 / 未解锁锁条件版），供 rebuildStarMapUI 与解锁动画复用 */
    private buildStarMapBadgeContent(
        badgeNode: Node,
        sceneId: SceneId,
        sc: { name: string },
        prog: { unlocked: boolean; prevSceneName: string; required: number },
        stars: number,
        badgeW: number
    ): void {
        if (prog.unlocked) {
            const nameLbl = createLabel('Name', badgeNode, sc.name, 22, Colors.textMain, true, 160, 28);
            nameLbl.enableShadow = true;
            nameLbl.shadowColor = new Color(4, 12, 30, 230);
            nameLbl.shadowOffset = new Vec2(0, -1.5);
            nameLbl.shadowBlur = 2;
            nameLbl.node.setPosition(-8, 13);
            // 右侧小箭头 ›
            const chGfx = createUINode('Chevron', badgeNode, 18, 18).addComponent(Graphics);
            chGfx.node.setPosition(badgeW / 2 - 22, 13);
            chGfx.strokeColor = new Color(148, 210, 255, 225);
            chGfx.lineWidth = 2.6;
            chGfx.moveTo(-4, 6);
            chGfx.lineTo(3, 0);
            chGfx.lineTo(-4, -6);
            chGfx.stroke();

            // 底行：★ 42 颗星（纯数字绑定 Oxanium Bold）
            const starIconNode = createUINode('BadgeStar', badgeNode, 22, 22);
            const starSf = this.homeIconFrames['icon_star'];
            if (starSf) {
                const ss = starIconNode.addComponent(Sprite);
                ss.sizeMode = Sprite.SizeMode.CUSTOM;
                ss.trim = false;
                ss.spriteFrame = starSf;
            } else {
                this.drawStarIcon(starIconNode, 0, 0, 9, Colors.warning);
            }
            const numStr = `${stars}`;
            const numW = Math.max(18, numStr.length * 14);
            const rowW = 22 + 6 + numW + 4 + 40;
            const rx = -rowW / 2;
            starIconNode.setPosition(rx + 11, -15);
            const numLbl = createLabel('StarCount', badgeNode, numStr, 21, '#FDE047', true, numW + 12, 26);
            numLbl.overflow = Label.Overflow.NONE;
            numLbl.node.setPosition(rx + 28 + numW / 2, -14);
            UIKit.bindFont(numLbl, 'oxanium_bold');
            const unitLbl = createLabel('StarUnit', badgeNode, '颗星', 18, '#F8FAFC', true, 46, 24);
            unitLbl.node.setPosition(rx + 28 + numW + 24, -15);
        } else {
            const nameLbl = createLabel('Name', badgeNode, sc.name, 22, '#CBD5E1', true, 160, 28);
            nameLbl.enableShadow = true;
            nameLbl.shadowColor = new Color(4, 12, 30, 220);
            nameLbl.shadowOffset = new Vec2(0, -1.5);
            nameLbl.shadowBlur = 2;
            nameLbl.node.setPosition(-14, 13);
            // 右侧锁图标（不挡星球主体）
            const lockNode = createUINode('BadgeLock', badgeNode, 22, 22);
            lockNode.setPosition(badgeW / 2 - 26, 13);
            const lockSf = this.homeIconFrames['icon_lock'];
            if (lockSf) {
                const ls = lockNode.addComponent(Sprite);
                ls.sizeMode = Sprite.SizeMode.CUSTOM;
                ls.trim = false;
                ls.spriteFrame = lockSf;
            } else {
                drawUIIcon(lockNode.addComponent(Graphics), 'lock', 18, '#CBD5E1');
            }
            const condLbl = createLabel(
                'UnlockCond',
                badgeNode,
                `${prog.prevSceneName}通${prog.required}关解锁`,
                15,
                '#94A3B8',
                true,
                badgeW - 24,
                22
            );
            condLbl.node.setPosition(0, -16);
        }
    }

    private scrollStarMapToScene(sceneId: SceneId, duration: number): void {
        const sv = this.starMapScrollView;
        const content = this.starMapContentNode;
        const ref = this.starMapNodeRefs[sceneId];
        if (!sv || !sv.isValid || !content || !content.isValid || !ref) return;
        const maxOffset = Math.max(0, this.starMapContentH - this.starMapViewH);
        if (maxOffset <= 1) return;

        const targetOffsetY = Math.max(
            0,
            Math.min(maxOffset, this.starMapFocusVy - ref.holderBaseY + maxOffset * 0.5)
        );
        const targetContentY = (this.starMapViewH - this.starMapContentH) * 0.5 + targetOffsetY;
        if (duration <= 0) {
            this.starMapAutoSnapping = false;
            sv.stopAutoScroll();
            content.setPosition(0, targetContentY);
            sv.scrollToOffset(new Vec2(0, targetOffsetY), 0, false);
        } else {
            if (Math.abs(content.position.y - targetContentY) < 2) return;
            this.starMapAutoSnapping = true;
            sv.scrollToOffset(new Vec2(0, targetOffsetY), duration, true);
        }
    }

    private refreshStarMapSelection(): void {
        const gs = GameState.instance;
        for (const cfg of STAR_MAP_NODES) {
            const ref = this.starMapNodeRefs[cfg.sceneId];
            if (!ref) continue;
            const selected = cfg.sceneId === this.starMapSelectedId;
            ref.haloNode.active = selected;
            ref.orbitRingNode.active = selected;
            ref.badgeSetSkin(selected ? 'starmap_badge_selected' : 'starmap_badge_normal');
            const targetScale = selected ? 1.07 : 1.0;
            ref.planetNode.setScale(targetScale, targetScale, 1);
            ref.baseScale = targetScale;
        }

        const selCfg = getStarMapNode(this.starMapSelectedId);
        const selScene = getSceneById(this.starMapSelectedId);
        const prog = gs.getSceneUnlockProgress(this.starMapSelectedId);
        this.starMapSelectedUnlocked = prog.unlocked;
        if (this.starMapMilestoneDot && this.starMapMilestoneDot.isValid) {
            this.starMapMilestoneDot.active = gs.hasClaimableSceneMilestone();
        }

        if (this.starMapThumbGlowGfx && this.starMapThumbGlowGfx.isValid) {
            const tg = this.starMapThumbGlowGfx;
            const tc = new Color().fromHEX(selScene.accentHex);
            tg.clear();
            tg.fillColor = new Color(tc.r, tc.g, tc.b, prog.unlocked ? 38 : 16);
            tg.circle(0, 0, 62);
            tg.fill();
            tg.fillColor = new Color(tc.r, tc.g, tc.b, prog.unlocked ? 62 : 24);
            tg.circle(0, 0, 44);
            tg.fill();
        }

        const thumbSf = this.starMapPlanetFrames[selCfg.planetAssetKey];
        if (thumbSf && this.starMapBottomThumbSprite && this.starMapBottomThumbSprite.isValid) {
            this.starMapBottomThumbSprite.spriteFrame = thumbSf;
            this.starMapBottomThumbSprite.node.active = true;
            this.starMapBottomThumbSprite.color = prog.unlocked ? Color.WHITE : new Color(180, 196, 222, 232);
            this.starMapBottomThumbFallback.active = false;
        } else if (this.starMapBottomThumbSprite) {
            this.starMapBottomThumbSprite.node.active = false;
            this.starMapBottomThumbFallback.active = true;
        }

        if (this.starMapBottomTitleLabel && this.starMapBottomTitleLabel.isValid) {
            this.starMapBottomTitleLabel.string = selScene.name;
        }
        const blocked = gs.isSceneBlockaded(this.starMapSelectedId);
        if (this.starMapBottomDescLabel && this.starMapBottomDescLabel.isValid) {
            this.starMapBottomDescLabel.string = blocked
                ? `⚠ 外星舰队封锁中（点击解除）· ${selCfg.description}`
                : selCfg.description;
        }

        if (this.starMapEnterBtnSprite && this.starMapEnterBtnSprite.isValid) {
            this.starMapEnterBtnSprite.grayscale = false;
            this.starMapEnterBtnSprite.color = Color.WHITE;
        }
        if (this.starMapEnterBtnLabel && this.starMapEnterBtnLabel.isValid) {
            this.starMapEnterBtnLabel.string = !prog.unlocked
                ? '解锁星域'
                : blocked
                    ? '解除封锁'
                    : '进入星域';
        }
        if (this.starMapEnterAdBadgeNode && this.starMapEnterAdBadgeNode.isValid) {
            this.starMapEnterAdBadgeNode.active = !prog.unlocked;
        }
        if (this.starMapEnterGlowNode && this.starMapEnterGlowNode.isValid) {
            this.starMapEnterGlowNode.active = true;
        }
    }

    // =========================================================================
    // 2. 10 星域 × 20 关 选关页（LevelSelectLayer）
    // =========================================================================

    private showLevelSelect(sceneId: SceneId, focusLevel?: number): void {
        if (GameState.instance.isSceneBlockaded(sceneId)) {
            this.showSpaceEventModal();
            return;
        }
        this.navigateTo({ page: 'select', sceneId, focusLevel });
    }

    private renderLevelSelect(sceneId: SceneId, focusLevel?: number): void {
        this.selectedSceneId = sceneId;
        GameState.instance.phase = 'select';
        this.hideAllLayers();
        this.selectLayer.active = true;
        this.closeModal();
        this.rebuildLevelSelectUI(focusLevel);
    }

    // =========================================================================
    // 2B. 探险图鉴页（CodexLayer：晶核 / 机器人 / 规则卡片图文）
    // =========================================================================

    private buildSubPageHeader(layer: Node, title: string, accentHex: string): number {
        attachCommonPageBackground(layer, this.fullWidth, this.fullHeight, this.commonBgSf, 158, 'SubBg');

        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        createGlobalPageHeader('SubPageHeader', layer, title, () => this.navigateBack(), {
            onHome: this.getQuickHomeHandler(),
        }).node.setPosition(-this.fullWidth / 2 + 56, capsuleBarY);
        return Math.min(capsuleBarY - 62, this.fullHeight / 2 - this.safeTop - 22);
    }

    private getCodexSections(): Array<{
        title: string;
        accent: string;
        cards: Array<{ kind: string; name: string; tag: string; desc: string; border: string }>;
    }> {
        return [
            {
                title: '晶核类型与入口',
                accent: '#38BDF8',
                cards: [
                    {
                        kind: 'gem_normal',
                        name: '菱形星核',
                        tag: 'HP 1',
                        desc: '最基础的能量晶核，与同色机器人配对后 1 次即可回收。',
                        border: '#38BDF8',
                    },
                    {
                        kind: 'gem_ice',
                        name: '冰封星核',
                        tag: 'HP 2',
                        desc: '包裹冰甲的强化晶核，需被同色机器人往返搬运 2 次才能清空。',
                        border: '#7DD3FC',
                    },
                    {
                        kind: 'gem_bg_clear',
                        name: '全盘清空与灰阶星核',
                        tag: '清空目标',
                        desc: '外围浅银、暖灰与精钢灰晶核同样需要按同色配对搬运，清空全部晶核即可还原星核像素画。',
                        border: '#9AA6B8',
                    },
                    {
                        kind: 'entry_bottom',
                        name: '底部连通入口',
                        tag: '核心规则',
                        desc: '机器人只能从棋盘最下方驶入，沿已清空的上下左右走廊向内剥离晶核。',
                        border: '#34D399',
                    },
                ],
            },
            {
                title: '探险机甲小队',
                accent: '#FBBF24',
                cards: [
                    {
                        kind: 'bot_basic',
                        name: '履带搬运机',
                        tag: '队列主力',
                        desc: '队列底盘色圆与机身颜色代表其匹配颜色，角标数字表示最多可回收的晶核次数。',
                        border: '#60A5FA',
                    },
                    {
                        kind: 'bot_mystery',
                        name: '黑金盲盒机',
                        tag: '隐藏色',
                        desc: '处于后排时外壳加密隐藏颜色（?），前进到第 1 排后自动揭晓真实色彩。',
                        border: '#FBBF24',
                    },
                    {
                        kind: 'bot_link',
                        name: '连体双机',
                        tag: '双槽同步',
                        desc: '两列之间由金色双环锁扣桥连接，必须同时位于第 1 排且至少有 2 个空槽才会一起出发。',
                        border: '#FDE047',
                    },
                ],
            },
            {
                title: '调度与星级规则',
                accent: '#C084FC',
                cards: [
                    {
                        kind: 'rule_slot',
                        name: '停机调度槽',
                        tag: '3~6 槽',
                        desc: '12×12/14×14 关卡初始开放 3 槽、16×16 开放 4 槽、18×18 开放 5 槽；点击锁定槽位可扩充至最多 6 槽。槽满且无目标则挑战失败。',
                        border: '#A78BFA',
                    },
                    {
                        kind: 'rule_wait',
                        name: '待联动占位',
                        tag: '视觉对齐',
                        desc: '若第 2 排有连体双机，派出其中一列第 1 排后会暂留虚线空位，等另一列前排派出后一起前移。',
                        border: '#F59E0B',
                    },
                    {
                        kind: 'rule_star',
                        name: '收藏星级评级',
                        tag: '3 种成色',
                        desc: '使用磁铁、洗牌、扩槽、超频（含开局预激活）或复活会降星；回溯不扣星。0 次为 3★「完美」，1 次为 2★「破损」，2 次及以上为 1★「残缺」。',
                        border: '#FDE047',
                    },
                ],
            },
        ];
    }

    private showCodex(tab: 'rules' | 'story' = 'rules'): void {
        this.codexTab = tab;
        this.navigateTo({ page: 'codex' });
    }

    private renderCodex(): void {
        GameState.instance.phase = 'codex';
        this.hideAllLayers();
        this.codexLayer.active = true;
        this.closeModal();
        this.rebuildCodexUI();
    }

    private rebuildCodexUI(): void {
        this.codexLayer.removeAllChildren();
        const contentTop = this.buildSubPageHeader(this.codexLayer, '探险图鉴', '#6EE7B7');
        const panelBottomY = -this.fullHeight / 2 + this.safeBottom + 16;

        const tabRes = createBookmarkTabPanel<'rules' | 'story'>('CodexTabs', this.codexLayer, {
            tabs: [
                { key: 'rules', label: '玩法图鉴' },
                { key: 'story', label: '背景故事' },
            ],
            activeKey: this.codexTab,
            width: 684,
            panelTopY: contentTop,
            panelBottomY,
            tabHeight: 60,
            onSelect: (key) => {
                if (this.codexTab === key) return;
                this.codexTab = key;
                this.rebuildCodexUI();
            },
        });

        const viewW = Math.min(660, tabRes.innerWidth - 12);
        const viewH = Math.max(360, tabRes.contentHeight - 28);
        const viewCenterY = tabRes.contentCenterY;

        if (this.codexTab === 'story') {
            const box = createUINode('CodexStoryCard', this.codexLayer, viewW - 24, Math.min(540, viewH - 24));
            box.setPosition(0, viewCenterY + Math.min(40, Math.max(0, (viewH - 560) * 0.25)));
            drawRoundRect(box, viewW - 24, Math.min(540, viewH - 24), 22, '#08122BE8', '#38BDF8', 2);

            createLabel('CodexStoryTitle', box, '星核起源 · 拯救母星', 28, '#7DD3FC', true, viewW - 80, 40)
                .node.setPosition(0, Math.min(540, viewH - 24) / 2 - 48);

            const story =
                '遥远星域的蔚蓝母星，曾依靠「星核矩阵」维持生机与灯火。\n\n' +
                '一场突如其来的星际磁暴震碎了母星的能量中枢，珍贵的菱形星核散落在十座递进深空的星域之中，自母星近轨一路延伸至创世奇点。\n\n' +
                '危机之下，履带机甲小队【星河奇兵】全员出动！指挥机器人沿星际轨道绕行突进，巧妙调度停机槽位，将散落的星核悉数回收。\n\n' +
                '收集星核，修复母星，向宇宙尽头远航！';

            const storyLabel = createLabel(
                'CodexStoryContent',
                box,
                story,
                20,
                '#E2E8F0',
                false,
                viewW - 92,
                Math.min(390, viewH - 160),
                true
            );
            storyLabel.lineHeight = 32;
            storyLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
            storyLabel.verticalAlign = Label.VerticalAlign.TOP;
            storyLabel.node.setPosition(0, -18);
            return;
        }

        const scrollNode = createUINode('CodexScrollView', this.codexLayer, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = true;
        sv.elastic = true;
        sv.inertia = true;
        sv.brake = 0.62;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const sections = this.getCodexSections();
        const cardW = viewW - 18;
        const secHeaderH = 44;
        const cardH = 128;
        const cardGap = 14;
        const secGap = 18;
        let totalH = 14;
        for (const sec of sections) {
            totalH += secHeaderH + sec.cards.length * (cardH + cardGap) + secGap;
        }
        totalH = Math.max(viewH, totalH);

        const content = createUINode('Content', vp, viewW, totalH);
        content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
        content.setPosition(0, viewH / 2);
        sv.content = content;

        let cursorY = -10;
        for (const sec of sections) {
            const hLabel = createLabel(`Sec_${sec.title}`, content, `◆ ${sec.title}`, 23, sec.accent, true, viewW - 24, 34);
            hLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
            hLabel.node.setPosition(0, cursorY - 18);
            cursorY -= secHeaderH;

            for (const c of sec.cards) {
                const card = createUINode(`Card_${c.kind}`, content, cardW, cardH);
                card.setPosition(0, cursorY - cardH / 2);
                drawRoundRect(card, cardW, cardH, 20, '#0E1938F2', c.border, 2.2);

                const thumb = createUINode(`Thumb_${c.kind}`, card, 102, 90);
                thumb.setPosition(-cardW / 2 + 66, 0);
                drawRoundRect(thumb, 102, 90, 16, '#081026FF', c.border, 1.5);
                const ig = createUINode('Gfx', thumb, 94, 82).addComponent(Graphics);
                this.drawCodexIllustration(ig, c.kind);

                const titleLb = createLabel('Name', card, c.name, 22, Colors.textMain, true, 290, 32);
                titleLb.horizontalAlign = Label.HorizontalAlign.LEFT;
                titleLb.node.setPosition(-cardW / 2 + 276, 30);

                const tagNode = createUINode('Tag', card, 112, 28);
                tagNode.setPosition(cardW / 2 - 74, 30);
                drawRoundRect(tagNode, 112, 28, 14, '#182A54FF', c.border, 1.4);
                createLabel('TagText', tagNode, c.tag, 15, c.border, true, 102, 24);

                const descLb = createLabel('Desc', card, c.desc, 17, Colors.textSub, false, cardW - 150, 68, true);
                descLb.lineHeight = 24;
                descLb.horizontalAlign = Label.HorizontalAlign.LEFT;
                descLb.verticalAlign = Label.VerticalAlign.TOP;
                descLb.node.setPosition(56, -20);

                cursorY -= cardH + cardGap;
            }
            cursorY -= secGap;
        }
    }

    /** 局内 `?` 帮助按钮打开的玩法图鉴弹窗（不切路由、不打断当前对局） */
    private showCodexModal(): void {
        const panelW = 620;
        const panelH = this.clampModalHeight(820);
        const panel = this.clearAndShowModal(panelW, panelH, '玩法图鉴', '#6EE7B7', undefined, { closeOnMaskTap: true });

        const listTopY = panelH / 2 - 86;
        const listBottomY = -panelH / 2 + 94;
        const viewW = panelW - 44;
        const viewH = Math.max(240, Math.floor(listTopY - listBottomY));
        const viewCenterY = Math.round((listTopY + listBottomY) / 2);

        const scrollNode = createUINode('CodexModalScroll', panel, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = true;
        sv.elastic = true;
        sv.inertia = true;
        sv.brake = 0.62;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const sections = this.getCodexSections();
        const cardW = viewW - 12;
        const secHeaderH = 38;
        const cardH = 114;
        const cardGap = 10;
        const secGap = 14;
        let totalH = 12;
        for (const sec of sections) {
            totalH += secHeaderH + sec.cards.length * (cardH + cardGap) + secGap;
        }
        totalH = Math.max(viewH, totalH);

        const content = createUINode('Content', vp, viewW, totalH);
        content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
        content.setPosition(0, viewH / 2);
        sv.content = content;

        let cursorY = -8;
        for (const sec of sections) {
            const hLabel = createLabel(`ModalSec_${sec.title}`, content, `◆ ${sec.title}`, 20, sec.accent, true, viewW - 16, 30);
            hLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
            hLabel.node.setPosition(0, cursorY - 15);
            cursorY -= secHeaderH;

            for (const c of sec.cards) {
                const card = createUINode(`ModalCard_${c.kind}`, content, cardW, cardH);
                card.setPosition(0, cursorY - cardH / 2);
                drawRoundRect(card, cardW, cardH, 16, '#0E1938F2', c.border, 1.8);

                const thumb = createUINode(`ModalThumb_${c.kind}`, card, 86, 78);
                thumb.setPosition(-cardW / 2 + 54, 0);
                drawRoundRect(thumb, 86, 78, 12, '#081026FF', c.border, 1.3);
                const ig = createUINode('Gfx', thumb, 80, 72).addComponent(Graphics);
                this.drawCodexIllustration(ig, c.kind);

                const titleLb = createLabel('Name', card, c.name, 19, Colors.textMain, true, 260, 26);
                titleLb.horizontalAlign = Label.HorizontalAlign.LEFT;
                titleLb.node.setPosition(-cardW / 2 + 240, 28);

                const tagNode = createUINode('Tag', card, 96, 24);
                tagNode.setPosition(cardW / 2 - 64, 28);
                drawRoundRect(tagNode, 96, 24, 12, '#182A54FF', c.border, 1.2);
                createLabel('TagText', tagNode, c.tag, 13, c.border, true, 88, 20);

                const descLb = createLabel('Desc', card, c.desc, 15, Colors.textSub, false, cardW - 128, 60, true);
                descLb.lineHeight = 21;
                descLb.horizontalAlign = Label.HorizontalAlign.LEFT;
                descLb.verticalAlign = Label.VerticalAlign.TOP;
                descLb.node.setPosition(50, -16);

                cursorY -= cardH + cardGap;
            }
            cursorY -= secGap;
        }

        createButton(
            'CodexModalCloseBtn',
            panel,
            '知道了',
            220,
            56,
            Colors.primary,
            Colors.textMain,
            21,
            () => this.closeModal(),
            '#FFD08A',
            'btn_primary'
        ).node.setPosition(0, -panelH / 2 + 48);
    }

    /** 首次进入第 1/3/6/15 关时弹出 1 屏 2 句机制即时教学（仅展示一次，支持跳过） */
    private maybeShowMechanismGuide(stage: GeneratedStage, isTutorial: boolean): void {
        const seen = parseSeenMechanismGuides(Platform.storage.getItem(MECHANISM_GUIDE_STORAGE_KEY));
        const spec = resolveMechanismGuideForStage({
            mode: stage.mode,
            levelOrWave: stage.levelOrWave,
            isTutorial,
            seenIds: seen,
        });
        if (!spec) return;

        seen.add(spec.id);
        Platform.storage.setItem(MECHANISM_GUIDE_STORAGE_KEY, serializeSeenMechanismGuides(seen));
        this.showMechanismGuideModal(spec);
    }

    private showMechanismGuideModal(spec: MechanismGuideSpec): void {
        const panelW = 560;
        const panelH = 446;
        const panel = this.clearAndShowModal(panelW, panelH, spec.title, spec.accentHex, undefined, { closeOnMaskTap: true });

        const badge = createUINode('MechGuideBadge', panel, 156, 30);
        badge.setPosition(0, 124);
        drawRoundRect(badge, 156, 30, 15, '#13254DF0', spec.accentHex, 1.6);
        createLabel('MechGuideBadgeTxt', badge, spec.badge, 15, spec.accentHex, true, 144, 24);

        const body = createUINode('MechGuideBody', panel, 500, 156);
        body.setPosition(0, 14);
        drawRoundRect(body, 500, 156, 18, '#08122BE8', spec.accentHex, 1.6);

        const thumb = createUINode('MechGuideThumb', body, 114, 102);
        thumb.setPosition(-172, 0);
        drawRoundRect(thumb, 114, 102, 16, '#050B1EFF', spec.accentHex, 1.5);
        const ig = createUINode('Gfx', thumb, 100, 90).addComponent(Graphics);
        this.drawCodexIllustration(ig, spec.codexKind);

        const sumLbl = createLabel('MechGuideSum', body, spec.summary, 18, '#F8FAFC', true, 326, 62, true);
        sumLbl.lineHeight = 25;
        sumLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        sumLbl.verticalAlign = Label.VerticalAlign.TOP;
        sumLbl.node.setPosition(70, 30);

        const tipLbl = createLabel('MechGuideTip', body, spec.tip, 16, '#FDE68A', false, 326, 66, true);
        tipLbl.lineHeight = 23;
        tipLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        tipLbl.verticalAlign = Label.VerticalAlign.TOP;
        tipLbl.node.setPosition(70, -34);

        createButton(
            'MechGuideOkBtn',
            panel,
            '知道了',
            260,
            60,
            Colors.primary,
            Colors.textMain,
            22,
            () => this.closeModal(),
            '#FFD08A',
            'btn_primary'
        ).node.setPosition(0, -142);
    }

    private drawCodexIllustration(g: Graphics, kind: string): void {
        g.clear();
        const drawGem = (cx: number, cy: number, r: number, hex: string, iced = false): void => {
            g.fillColor = new Color().fromHEX(hex);
            g.moveTo(cx, cy + r * 1.1);
            g.lineTo(cx + r, cy);
            g.lineTo(cx, cy - r * 1.1);
            g.lineTo(cx - r, cy);
            g.close();
            g.fill();
            g.fillColor = new Color(255, 255, 255, 110);
            g.moveTo(cx, cy + r * 1.1);
            g.lineTo(cx + r * 0.48, cy + r * 0.08);
            g.lineTo(cx - r * 0.9, cy);
            g.close();
            g.fill();
            g.strokeColor = iced ? new Color(186, 230, 253, 255) : new Color(255, 255, 255, 210);
            g.lineWidth = iced ? 3.2 : 1.6;
            g.moveTo(cx, cy + r * 1.1);
            g.lineTo(cx + r, cy);
            g.lineTo(cx, cy - r * 1.1);
            g.lineTo(cx - r, cy);
            g.close();
            g.stroke();
        };

        const drawMiniBot = (cx: number, cy: number, hex: string, mystery = false): void => {
            g.fillColor = new Color(15, 23, 42, 230);
            g.roundRect(cx - 17, cy - 14, 34, 28, 8);
            g.fill();
            g.fillColor = mystery ? new Color(46, 54, 72, 255) : new Color().fromHEX(hex);
            g.roundRect(cx - 14, cy - 10, 28, 22, 6);
            g.fill();
            g.fillColor = new Color(11, 18, 38, 255);
            g.roundRect(cx - 10, cy - 3, 20, 10, 4);
            g.fill();
            const eye = mystery ? new Color(253, 224, 71, 255) : new Color(186, 230, 253, 255);
            g.fillColor = eye;
            g.circle(cx - 4.5, cy + 2, 2.6);
            g.fill();
            g.circle(cx + 4.5, cy + 2, 2.6);
            g.fill();
        };

        switch (kind) {
            case 'gem_normal':
                drawGem(0, 0, 24, '#38BDF8', false);
                break;
            case 'gem_bg_clear': {
                // 3×3 棋盘示意：外围灰阶方块 + 中央亮色星核 + 虚线/金框强调全盘清空
                const palette = [
                    ['#9AA6B8', '#9AA6B8', '#4E4741'],
                    ['#9AA6B8', '#38BDF8', '#4E4741'],
                    ['#647286', '#FACC15', '#4E4741'],
                ];
                const sq = 16;
                const gap = 3;
                const startX = -((sq * 3 + gap * 2) / 2);
                const startY = (sq * 3 + gap * 2) / 2;
                for (let r = 0; r < 3; r++) {
                    for (let c = 0; c < 3; c++) {
                        g.fillColor = new Color().fromHEX(palette[r][c]);
                        g.roundRect(startX + c * (sq + gap), startY - (r + 1) * sq - r * gap, sq, sq, 3.5);
                        g.fill();
                    }
                }
                g.strokeColor = new Color(253, 224, 71, 235);
                g.lineWidth = 2;
                g.roundRect(startX - 4, -startY - 4, sq * 3 + gap * 2 + 8, sq * 3 + gap * 2 + 8, 6);
                g.stroke();
                break;
            }
            case 'gem_ice':
                // 冰封双层效果：外圈冰晶护罩 + 亮冰蓝菱形 + 醒目白色冰裂纹 + 小数字「2」
                g.fillColor = new Color(186, 230, 253, 62);
                g.roundRect(-30, -30, 60, 60, 14);
                g.fill();
                g.strokeColor = new Color(186, 230, 253, 245);
                g.lineWidth = 2.6;
                g.roundRect(-30, -30, 60, 60, 14);
                g.stroke();
                drawGem(-4, -2, 20, '#0284C7', true);
                g.strokeColor = new Color(255, 255, 255, 245);
                g.lineWidth = 2.2;
                g.moveTo(-14, 12);
                g.lineTo(-4, 0);
                g.lineTo(6, -12);
                g.moveTo(8, 8);
                g.lineTo(-4, 0);
                g.stroke();
                // 右上角双层数字角标
                g.fillColor = new Color(14, 165, 233, 255);
                g.circle(22, 20, 11);
                g.fill();
                g.strokeColor = new Color(224, 242, 254, 255);
                g.lineWidth = 1.6;
                g.circle(22, 20, 11);
                g.stroke();
                g.fillColor = new Color(255, 255, 255, 255);
                g.circle(22, 20, 3);
                g.fill();
                break;
            case 'entry_bottom':
                drawGem(-18, 16, 11, '#34D399');
                drawGem(0, 16, 11, '#38BDF8');
                drawGem(18, 16, 11, '#FACC15');
                g.strokeColor = new Color(56, 189, 248, 235);
                g.lineWidth = 3;
                g.moveTo(-30, -14);
                g.lineTo(30, -14);
                g.stroke();
                g.moveTo(-10, -24);
                g.lineTo(0, -14);
                g.lineTo(10, -24);
                g.moveTo(0, -32);
                g.lineTo(0, -14);
                g.stroke();
                break;
            case 'bot_basic':
                drawMiniBot(0, 4, '#38BDF8');
                g.fillColor = new Color().fromHEX('#38BDF8');
                g.roundRect(-24, -22, 48, 6, 3);
                g.fill();
                break;
            case 'bot_mystery':
                g.strokeColor = new Color(251, 191, 36, 130);
                g.lineWidth = 1.6;
                for (let sx = -32; sx <= 20; sx += 14) {
                    g.moveTo(sx, -24);
                    g.lineTo(sx + 16, 24);
                }
                g.stroke();
                drawMiniBot(-10, 2, '#475569', true);
                g.fillColor = new Color(253, 224, 71, 255);
                g.circle(22, 10, 3.5);
                g.fill();
                g.strokeColor = new Color(253, 224, 71, 255);
                g.lineWidth = 2.6;
                g.arc(22, 12, 8, -0.4, Math.PI * 0.9, false);
                g.stroke();
                g.circle(22, -6, 2.5);
                g.fill();
                break;
            case 'bot_link':
                drawMiniBot(-24, 0, '#F472B6');
                drawMiniBot(24, 0, '#38BDF8');
                g.strokeColor = new Color(250, 204, 21, 255);
                g.lineWidth = 4;
                g.moveTo(-8, 0);
                g.lineTo(8, 0);
                g.stroke();
                g.fillColor = new Color(15, 23, 42, 255);
                g.roundRect(-8, -6, 16, 12, 6);
                g.fill();
                g.strokeColor = new Color(253, 224, 71, 255);
                g.lineWidth = 2;
                g.roundRect(-8, -6, 16, 12, 6);
                g.stroke();
                break;
            case 'rule_slot':
                for (let i = -1; i <= 1; i++) {
                    g.strokeColor = new Color(i === 1 ? 253 : 167, i === 1 ? 224 : 139, i === 1 ? 71 : 250, 235);
                    g.lineWidth = 2.2;
                    g.roundRect(i * 26 - 10, -14, 20, 28, 5);
                    g.stroke();
                }
                g.fillColor = new Color(56, 189, 248, 220);
                g.circle(-26, 0, 5);
                g.fill();
                break;
            case 'rule_wait':
                g.strokeColor = new Color(251, 191, 36, 190);
                g.lineWidth = 2;
                g.roundRect(-30, 6, 22, 18, 5);
                g.stroke();
                drawMiniBot(-19, -16, '#F472B6');
                drawMiniBot(19, 14, '#34D399');
                drawMiniBot(19, -16, '#38BDF8');
                g.strokeColor = new Color(250, 204, 21, 255);
                g.lineWidth = 3;
                g.moveTo(-4, -16);
                g.lineTo(4, -16);
                g.stroke();
                break;
            case 'rule_star':
                drawUIIcon(g, 'trophy', 42, '#FDE047');
                break;
        }
    }

    // =========================================================================
    // 2D. 好友榜单页（RankLayer：一期单机本地展示 + 微信开放 API 头像/昵称/云同步）
    // =========================================================================

    private showRank(): void {
        this.navigateTo({ page: 'rank', tab: this.rankTab });
    }

    private renderRank(): void {
        GameState.instance.phase = 'rank';
        this.hideAllLayers();
        this.rankLayer.active = true;
        this.closeModal();
        const gs = GameState.instance;
        this.rebuildRankUI(false);
        if (Platform.caps.friendRank === 'open_data') {
            Platform.rank.syncScore(
                {
                    maxLevel: gs.save.maxClearedLevel,
                    totalStars: gs.getTotalStars(),
                    totalCores: gs.cores,
                    bestWave: gs.save.endlessBestWave,
                },
                (ok) => {
                    if (ok && GameState.instance.phase === 'rank' && this.rankSharedViewW > 0 && this.rankSharedViewH > 0) {
                        Platform.rank.postOpenDataMessage({
                            type: 'renderRank',
                            tab: this.rankTab,
                            width: this.rankSharedViewW,
                            height: this.rankSharedViewH,
                            selfNickName: GameState.instance.save.userProfile?.nickName || '',
                            refresh: true,
                        });
                    }
                }
            );
        }
    }

    private tryLoadRankAvatar(avatarUrl: string, targetSprite: Sprite, fallbackNode: Node): void {
        if (!avatarUrl) return;
        const normalizedUrl = Platform.auth.normalizeAvatarUrl(avatarUrl);
        if (this.rankAvatarSf && this.rankAvatarUrlLoaded === normalizedUrl) {
            targetSprite.spriteFrame = this.rankAvatarSf;
            targetSprite.node.active = true;
            fallbackNode.active = false;
            return;
        }
        const applyImageAsset = (imgAsset: ImageAsset) => {
            if (!targetSprite.isValid) return;
            const tex = new Texture2D();
            tex.image = imgAsset;
            const sf = new SpriteFrame();
            sf.texture = tex;
            this.rankAvatarSf = sf;
            this.rankAvatarUrlLoaded = normalizedUrl;
            targetSprite.spriteFrame = sf;
            targetSprite.node.active = true;
            if (fallbackNode.isValid) fallbackNode.active = false;
        };
        const handled = Platform.auth.loadRemoteImage(normalizedUrl, (img) => {
            try {
                applyImageAsset(new ImageAsset(img));
            } catch {
                // 图片转换失败时保留占位图
            }
        });
        if (handled) return;
        try {
            assetManager.loadRemote<ImageAsset>(normalizedUrl, { ext: '.png' }, (err, imgAsset) => {
                if (err || !imgAsset) return;
                applyImageAsset(imgAsset);
            });
        } catch {
            // 预览/异常时保留默认头像
        }
    }

    private rebuildRankUI(refreshFriends = false): void {
        this.disposeRankSharedCanvas(false);
        this.rankLayer.removeAllChildren();
        const gs = GameState.instance;
        const contentTop = this.buildSubPageHeader(this.rankLayer, '好友榜单', '#E9D5FF');

        // 统一书签卡 + 无缝玻璃内容承接框（3 维度榜单切换）
        const listBottom = -this.fullHeight / 2 + this.safeBottom + 110;
        const tabPanel = createBookmarkTabPanel<'level' | 'stars' | 'endless'>('RankBookmarkTabs', this.rankLayer, {
            tabs: [
                { key: 'level', label: '闯关进度' },
                { key: 'stars', label: '星级总数' },
                { key: 'endless', label: '无尽波次' },
            ],
            activeKey: this.rankTab,
            width: 668,
            panelTopY: contentTop + 16,
            panelBottomY: listBottom,
            onSelect: (key) => {
                this.rankTab = key;
                this.rebuildRankUI(false);
            },
        });

        const listH = tabPanel.contentHeight;
        const rankPanel = createUINode('RankListPanel', this.rankLayer, 656, listH);
        rankPanel.setPosition(0, tabPanel.contentCenterY);

        const fmtScore = (val: number) =>
            this.rankTab === 'level' ? `第 ${val} 关` : this.rankTab === 'stars' ? `${val} ★` : `第 ${val} 波`;
        const myScore =
            this.rankTab === 'stars'
                ? gs.getTotalStars()
                : this.rankTab === 'endless'
                    ? gs.save.endlessBestWave
                    : gs.save.maxClearedLevel;

        const sharedCanvas = Platform.caps.friendRank === 'open_data'
            ? Platform.rank.getSharedCanvas()
            : null;
        if (sharedCanvas) {
            const viewW = 632;
            const viewH = listH - 24;
            // 仅在尺寸真实变化时修改 sharedCanvas 宽高（避免每次重绘强制清空缓冲导致闪白/空白）
            if (sharedCanvas.width !== viewW || sharedCanvas.height !== viewH) {
                sharedCanvas.width = viewW;
                sharedCanvas.height = viewH;
            }
            this.rankSharedViewW = viewW;
            this.rankSharedViewH = viewH;

            // 主域底层轻量占位提示（防止开放数据域冷启动首帧前空白）
            createLabel(
                'RankLoadingPlaceholder',
                rankPanel,
                '正在加载好友战绩…',
                20,
                '#94A3B8',
                true,
                400,
                40
            );

            this.rankSharedImg = new ImageAsset(sharedCanvas);
            this.rankSharedTex = new Texture2D();
            this.rankSharedTex.image = this.rankSharedImg;
            if (this.rankSharedTex.width !== viewW || this.rankSharedTex.height !== viewH) {
                this.rankSharedTex.create(viewW, viewH);
            }
            this.rankSharedSf = new SpriteFrame();
            this.rankSharedSf.texture = this.rankSharedTex;
            this.rankSharedSf.packable = false;

            const canvasNode = createUINode('OpenDataRankView', rankPanel, viewW, viewH);
            const sp = canvasNode.addComponent(Sprite);
            sp.sizeMode = Sprite.SizeMode.CUSTOM;
            sp.spriteFrame = this.rankSharedSf;
            this.rankCanvasSprite = sp;

            canvasNode.on(Input.EventType.TOUCH_START, (ev: any) => {
                this.rankTouchLastY = ev.getUILocation ? ev.getUILocation().y : 0;
            });
            canvasNode.on(Input.EventType.TOUCH_MOVE, (ev: any) => {
                const curY = ev.getUILocation ? ev.getUILocation().y : this.rankTouchLastY;
                const deltaY = curY - this.rankTouchLastY;
                this.rankTouchLastY = curY;
                if (Math.abs(deltaY) > 0.5) {
                    Platform.rank.postOpenDataMessage({ type: 'scroll', deltaY: deltaY * 1.15 });
                }
            });

            Platform.rank.postOpenDataMessage({
                type: 'renderRank',
                tab: this.rankTab,
                width: viewW,
                height: viewH,
                selfNickName: gs.save.userProfile?.nickName || '',
                refresh: refreshFriends,
            });
            this.rankSharedRefreshTimer = 0;
            this.rankRetryElapsed = 0;
            this.rankRetryStage = 0;
            this.uploadRankSharedCanvas();
        } else {
            // 单机模式（self_only）或浏览器预览环境（preview）：仅展示本人战绩卡（带圆形头像）
            const isSelfOnly = Platform.caps.friendRank === 'self_only';
            const displayName = gs.save.userProfile?.nickName || (isSelfOnly ? '星河队长' : '预览队长');
            const avatarUrl = gs.save.userProfile?.avatarUrl || '';

            const card = createUINode('PreviewRankSelfCard', rankPanel, 608, 128);
            card.setPosition(0, 60);
            drawRoundRect(card, 608, 128, 20, '#1B2852FF', '#FDE047', 2.4);

            const badge = createUINode('PreviewRankBadge', card, 48, 48);
            badge.setPosition(-258, 0);
            drawRoundRect(badge, 48, 48, 24, '#F59E0B', '#FEF08A', 2);
            createLabel('PreviewBadgeNum', badge, '1', 22, '#0F172A', true, 40, 32);

            const avSize = 60;
            const avWrap = createUINode('SelfRankAvatarWrap', card, avSize + 4, avSize + 4);
            avWrap.setPosition(-186, 0);
            const avMaskNode = createUINode('SelfRankAvatarMask', avWrap, avSize, avSize);
            const avMask = avMaskNode.addComponent(Mask);
            avMask.type = Mask.Type.GRAPHICS_STENCIL;
            const avMaskGfx = avMaskNode.getComponent(Graphics) || avMaskNode.addComponent(Graphics);
            avMaskGfx.clear();
            avMaskGfx.fillColor = Color.WHITE;
            avMaskGfx.circle(0, 0, avSize / 2);
            avMaskGfx.fill();

            const avFallback = createUINode('SelfRankAvatarFallback', avMaskNode, avSize, avSize);
            const afg = avFallback.addComponent(Graphics);
            afg.fillColor = new Color().fromHEX('#1E3A5F');
            afg.circle(0, 0, avSize / 2);
            afg.fill();
            createLabel('SelfRankAvatarTxt', avFallback, displayName.slice(0, 1) || '星', 24, '#38BDF8', true, 48, 36);

            const avSpriteNode = createUINode('SelfRankAvatarSprite', avMaskNode, avSize, avSize);
            const avSprite = avSpriteNode.addComponent(Sprite);
            avSprite.sizeMode = Sprite.SizeMode.CUSTOM;
            avSpriteNode.active = false;
            if (avatarUrl) {
                this.tryLoadRankAvatar(avatarUrl, avSprite, avFallback);
            }

            const avRing = createUINode('SelfRankAvatarRing', avWrap, avSize + 4, avSize + 4);
            const arg = avRing.addComponent(Graphics);
            arg.strokeColor = new Color().fromHEX('#FDE047');
            arg.lineWidth = 2.2;
            arg.circle(0, 0, avSize / 2 + 1);
            arg.stroke();

            const nickLb = createLabel('PreviewNick', card, displayName, 24, Colors.textMain, true, 244, 34);
            nickLb.horizontalAlign = Label.HorizontalAlign.LEFT;
            nickLb.node.setPosition(-18, 18);
            const subLb = createLabel('PreviewSub', card, `最高第 ${gs.save.maxClearedLevel} 关 · ${gs.getTotalStars()} ★`, 16, Colors.textSub, false, 244, 24);
            subLb.horizontalAlign = Label.HorizontalAlign.LEFT;
            subLb.node.setPosition(-18, -18);
            createLabel('PreviewScore', card, fmtScore(myScore), 26, '#FEF08A', true, 168, 36).node.setPosition(200, 0);

            createLabel(
                'PreviewRankHint',
                rankPanel,
                isSelfOnly
                    ? '当前为单机模式 · 仅展示个人历史战绩'
                    : '当前为本地预览模式\n在支持好友榜的小游戏真机环境可查看好友排名',
                18,
                Colors.textSub,
                false,
                560,
                76,
                true
            ).node.setPosition(0, -76);
        }

        // 底部我的排名摘要条 + 刷新微信头像昵称
        const selfBarY = listBottom - 48;
        const selfBar = createUINode('RankSelfBar', this.rankLayer, 656, 72);
        selfBar.setPosition(0, selfBarY);
        drawRoundRect(selfBar, 656, 72, 18, '#14244DF5', '#38BDF8', 2);
        const canSyncProfile = Platform.caps.interactiveProfileAuth;
        const selfLbl = createLabel(
            'RankSelfTxt',
            selfBar,
            `我的战绩：${fmtScore(myScore)} · 累计 ${gs.cores} 晶核`,
            19,
            '#E0F2FE',
            true,
            canSyncProfile ? 420 : 600,
            32
        );
        selfLbl.horizontalAlign = canSyncProfile ? Label.HorizontalAlign.LEFT : Label.HorizontalAlign.CENTER;
        selfLbl.node.setPosition(canSyncProfile ? -96 : 0, 0);

        if (canSyncProfile) {
            createButton(
                'AuthProfileBtn',
                selfBar,
                '同步昵称',
                156,
                48,
                Colors.primary,
                Colors.textMain,
                18,
                () => {
                    void Platform.auth.fetchUserProfile(true).then((res) => {
                        if (res) {
                            gs.setUserProfile(res.nickName, res.avatarUrl);
                            Platform.rank.syncScore({
                                maxLevel: gs.save.maxClearedLevel,
                                totalStars: gs.getTotalStars(),
                                totalCores: gs.cores,
                                bestWave: gs.save.endlessBestWave,
                            });
                            this.showToast(`已同步：${res.nickName}`);
                            this.rebuildRankUI(true);
                        } else {
                            this.showToast('未获取到头像昵称');
                        }
                    });
                },
                '#FFD08A',
                'btn_primary'
            ).node.setPosition(230, 0);
        }
    }

    private rebuildLevelSelectUI(focusLevel?: number): void {
        this.disposeWorldMapView();
        this.selectLayer.removeAllChildren();
        const mapCfg = getWorldMapConfig(this.selectedSceneId);
        if (mapCfg) {
            const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
            const safeBottom = Math.max(UITokens.safeArea.bottomMin, this.safeBottom);
            this.worldMapView = new WorldMapView(
                this.selectLayer,
                mapCfg,
                this.fullWidth,
                this.fullHeight,
                capsuleBarY,
                safeBottom,
                {
                    onBack: () => this.navigateBack(),
                    onHome: this.getQuickHomeHandler(),
                    onEnterLevel: (lv) => this.showCampaignLevelDetailModal(lv),
                    onLockedTap: (lv) => this.showCampaignLevelDetailModal(lv),
                    onOpenMilestone: () => this.showSceneMilestoneModal(this.selectedSceneId),
                },
                focusLevel
            );
            return;
        }

        const gs = GameState.instance;
        const scene = getSceneById(this.selectedSceneId);

        attachCommonPageBackground(this.selectLayer, this.fullWidth, this.fullHeight, this.commonBgSf, 152, 'SelectBg');

        // 与微信右上角胶囊按钮水平居中对齐的顶栏 Y 坐标
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;

        createGlobalPageHeader('SelectHeader', this.selectLayer, '选择关卡', () => this.navigateBack(), {
            onHome: this.getQuickHomeHandler(),
        }).node.setPosition(-this.fullWidth / 2 + 56, capsuleBarY);

        // 单星域标题横幅（替代旧版 4-Tab 行，兼容 10 星域无拥挤）
        const tabY = Math.min(capsuleBarY - 76, this.fullHeight / 2 - this.safeTop - 46);
        const bannerW = 660;
        const bannerH = 62;
        const bannerNode = createUINode('SceneBanner', this.selectLayer, bannerW, bannerH);
        bannerNode.setPosition(0, tabY);
        drawRoundRect(bannerNode, bannerW, bannerH, 16, '#0F1D3EE8', scene.accentHex, 2.4);
        createLabel(
            'SceneBannerText',
            bannerNode,
            `${scene.name} · 第 ${scene.startLevel}-${scene.endLevel} 关`,
            24,
            Colors.textMain,
            true,
            bannerW - 36,
            40
        );
        const selMsBtn = createRoundActionButton('SelectMilestoneBtn', bannerNode, {
            size: 48,
            iconKey: 'icon_supply',
            fallbackIcon: 'bag',
            iconColor: '#FDE047',
            onClick: () => this.showSceneMilestoneModal(this.selectedSceneId),
        });
        selMsBtn.node.setPosition(bannerW / 2 - 40, 0);
        this.selectMilestoneDot = this.createMilestoneRedDot(selMsBtn.node, 18, 18);
        this.selectMilestoneDot.active = gs.hasClaimableSceneMilestone(this.selectedSceneId);

        // 自适应高度 ScrollView + Mask 滚动像素画廊（支持任意屏高滑动查看全部 20 关）
        const viewTop = tabY - 46;
        const viewBottom = -this.fullHeight / 2 + this.safeBottom + 12;
        const viewW = 684;
        const viewH = Math.max(360, Math.floor(viewTop - viewBottom));
        const viewCenterY = Math.round((viewTop + viewBottom) / 2);

        const scrollNode = createUINode('LevelScrollView', this.selectLayer, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const scrollView = scrollNode.addComponent(ScrollView);
        scrollView.horizontal = false;
        scrollView.vertical = true;
        scrollView.elastic = true;
        scrollView.inertia = true;
        scrollView.brake = 0.62;
        scrollView.cancelInnerEvents = true;

        const viewportNode = createUINode('Viewport', scrollNode, viewW, viewH);
        const mask = viewportNode.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;

        const levelCount = scene.endLevel - scene.startLevel + 1;
        const gridCols = 5;
        const gridRows = Math.ceil(levelCount / gridCols);
        const cellW = 124;
        const cellH = 112;
        const gapX = 10;
        const gapY = 10;
        const topPad = 10;
        const botPad = 24;
        const contentH = Math.max(viewH, topPad + gridRows * cellH + (gridRows - 1) * gapY + botPad);
        const startX = -((gridCols - 1) * (cellW + gapX)) / 2;

        const contentNode = createUINode('Content', viewportNode, viewW, contentH);
        const contentTf = contentNode.getComponent(UITransform)!;
        contentTf.setAnchorPoint(0.5, 1);
        contentNode.setPosition(0, viewH / 2);
        this.selectContentNode = contentNode;

        for (let i = 0; i < levelCount; i++) {
            const lv = scene.startLevel + i;
            const col = i % gridCols;
            const row = Math.floor(i / gridCols);
            const x = startX + col * (cellW + gapX);
            const y = -topPad - row * (cellH + gapY) - cellH / 2;

            const unlocked = gs.isLevelUnlocked(lv);
            const stars = gs.getLevelStars(lv);
            const cleared = stars > 0;
            const isCurrent = lv === gs.save.currentLevel && !cleared;
            const isBoss = lv % 10 === 0;
            const pattern = getCampaignLevel(lv);

            const bgHex = isCurrent ? Colors.primary : cleared ? '#1D3366' : unlocked ? '#182A54' : '#141B33';
            const strokeHex = isCurrent ? '#FDE047' : cleared ? scene.accentHex : isBoss ? '#F59E0B' : unlocked ? '#60A5FA' : '#2D3A61';
            const cellSkin: UISkinKey = isCurrent ? 'btn_primary' : unlocked ? 'btn_secondary' : 'btn_disabled';

            const cell = createUINode(`LvBtn_${lv}`, this.selectContentNode, cellW, cellH);
            cell.setPosition(x, y);
            UIKit.attachSkin(cell, cellSkin, cellW, cellH, (fb) => {
                drawRoundRect(fb, cellW, cellH, 18, bgHex, strokeHex, isCurrent ? 3 : 2);
            });

            // 居中像素画缩略图（暗剪影 / 通关点亮）
            const thumbNode = createUINode(`LvThumb_${lv}`, cell, 58, 58);
            thumbNode.setPosition(0, 6);
            const tg = thumbNode.addComponent(Graphics);
            this.drawLevelThumbnail(tg, pattern, cleared, unlocked, isCurrent, scene.accentHex);

            // 左上角关号徽章（不遮挡图案主体）
            const badgeW = lv >= 100 ? 40 : 32;
            const badgeNode = createUINode(`LvBadge_${lv}`, cell, badgeW, 20);
            badgeNode.setPosition(-cellW / 2 + badgeW / 2 + 6, 41);
            drawRoundRect(
                badgeNode,
                badgeW,
                20,
                8,
                isCurrent ? '#B45309EE' : cleared ? '#0D1736EE' : isBoss ? '#7C2D12EE' : '#0B1228DD',
                isCurrent ? '#FEF08A' : isBoss ? '#FBBF24' : cleared ? scene.accentHex : '#475569',
                1.4
            );
            const numColor = cleared || isCurrent ? Colors.textMain : unlocked ? '#CBD5E1' : '#64748B';
            const lvNumLbl = createLabel(`LvNum_${lv}`, badgeNode, `${lv}`, 14, numColor, true, badgeW - 4, 18);
            UIKit.bindFont(lvNumLbl, 'oxanium_bold');

            if (isBoss) {
                createLabel(`LvBoss_${lv}`, cell, '守', 13, '#FDE047', true, 22, 18).node.setPosition(44, 41);
            }

            const lvDrops = getLevelDropMaterials(lv, ServerClock.getDayKey());
            if (lvDrops.length > 0) {
                const topDrop = lvDrops[0];
                createMaterialIconNode(`LvDrop_${lv}`, cell, topDrop.id, 26, {
                    quality: topDrop.quality,
                    frameRadius: 13,
                    borderWidth: 1.6,
                    bgHex: '#0A1633F2',
                }).setPosition(cellW / 2 - 16, isBoss ? 14 : 38);
            }

            if (unlocked) {
                const starText = cleared ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : isCurrent ? '当前' : '待闯';
                const starColor = cleared ? Colors.warning : isCurrent ? '#FEF08A' : Colors.textSub;
                createLabel(`LvStar_${lv}`, cell, starText, 16, starColor, true, cellW - 10, 24).node.setPosition(0, -39);

                const b = cell.addComponent(Button);
                b.transition = Button.Transition.SCALE;
                b.zoomScale = 0.92;
                cell.on(Button.EventType.CLICK, () => {
                    AudioManager.playClick();
                    this.showCampaignLevelDetailModal(lv);
                });
            } else {
                createLabel(`LvLock_${lv}`, cell, '未解锁', 15, '#64748B', false, cellW - 10, 24).node.setPosition(0, -39);
                const lockBtn = cell.addComponent(Button);
                lockBtn.transition = Button.Transition.SCALE;
                lockBtn.zoomScale = 0.94;
                cell.on(Button.EventType.CLICK, () => {
                    AudioManager.playClick();
                    this.showCampaignLevelDetailModal(lv);
                });
            }
        }

        scrollView.content = contentNode;

        // 自动滚动定位至当前关卡所在行
        if (gs.save.currentLevel >= scene.startLevel && gs.save.currentLevel <= scene.endLevel) {
            const localIdx = gs.save.currentLevel - scene.startLevel;
            const curRow = Math.floor(localIdx / gridCols);
            const maxOffset = Math.max(0, contentH - viewH);
            const rawOffset = Math.max(0, topPad + curRow * (cellH + gapY) - viewH * 0.35);
            scrollView.scrollToOffset(new Vec2(0, Math.min(maxOffset, rawOffset)), 0);
        } else {
            scrollView.scrollToTop(0);
        }
    }

    /**
     * 选关卡片 12×12 像素画缩略图：
     * - 通关（cleared）：全彩点亮
     * - 已解锁未通（unlocked）：暮蓝剪影预告轮廓
     * - 未解锁（!unlocked）：暗剪影 + 右下角小锁
     */
    private drawLevelThumbnail(
        g: Graphics,
        pattern: PixelArtLevelDef,
        cleared: boolean,
        unlocked: boolean,
        isCurrent: boolean,
        accentHex: string
    ): void {
        g.clear();
        const frameSize = 58;
        const half = frameSize / 2;
        g.fillColor = new Color(9, 14, 30, 242);
        g.roundRect(-half, -half, frameSize, frameSize, 8);
        g.fill();

        const rows = pattern.grid.length;
        const cols = pattern.grid[0].length;
        const borderCount = new Map<string, number>();
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (r === 0 || r === rows - 1 || c === 0 || c === cols - 1) {
                    const ch = pattern.grid[r][c];
                    borderCount.set(ch, (borderCount.get(ch) || 0) + 1);
                }
            }
        }
        let bgChar = '';
        let maxCnt = -1;
        borderCount.forEach((cnt, ch) => {
            if (cnt > maxCnt) {
                maxCnt = cnt;
                bgChar = ch;
            }
        });

        const artSize = 54;
        const pxW = artSize / cols;
        const pxH = artSize / rows;
        const startX = -artSize / 2;
        const topY = artSize / 2;

        const unlitBg = new Color(16, 26, 54, 255);
        const unlitFg = new Color(90, 116, 168, 255);
        const lockedBg = new Color(11, 17, 36, 255);
        const lockedFg = new Color(45, 59, 94, 255);

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const ch = pattern.grid[r][c];
                if (cleared) {
                    g.fillColor = new Color().fromHEX(pattern.palette[ch] || '#38BDF8');
                } else if (unlocked) {
                    g.fillColor = ch === bgChar ? unlitBg : unlitFg;
                } else {
                    g.fillColor = ch === bgChar ? lockedBg : lockedFg;
                }
                g.rect(startX + c * pxW, topY - (r + 1) * pxH, pxW + 0.3, pxH + 0.3);
                g.fill();
            }
        }

        // 未解锁缩略图右下角迷你锁图标
        if (!unlocked) {
            const lx = 17;
            const ly = -16;
            g.fillColor = new Color(10, 15, 32, 220);
            g.circle(lx, ly, 10);
            g.fill();
            g.strokeColor = new Color(148, 163, 184, 230);
            g.lineWidth = 1.6;
            g.arc(lx, ly + 1.5, 3.6, 0, Math.PI, false);
            g.stroke();
            g.fillColor = new Color(148, 163, 184, 235);
            g.roundRect(lx - 4.8, ly - 5, 9.6, 7.2, 1.5);
            g.fill();
        }

        // 画框描边
        const frameStroke = cleared
            ? new Color().fromHEX(accentHex)
            : isCurrent
                ? new Color(253, 224, 71, 240)
                : unlocked
                    ? new Color(96, 165, 250, 175)
                    : new Color(51, 65, 85, 190);
        g.strokeColor = frameStroke;
        g.lineWidth = cleared || isCurrent ? 2 : 1.4;
        g.roundRect(-half, -half, frameSize, frameSize, 8);
        g.stroke();
    }

    // =========================================================================
    // 3. 未来科技闯关/无尽局内页（PlayLayer）
    // =========================================================================

    private buildPlayLayer(): void {
        this.playLayer = createUINode('PlayLayer', this.rootNode, this.fullWidth, this.fullHeight);

        const bgScale = Math.max(this.fullWidth / DESIGN_WIDTH, this.fullHeight / DESIGN_HEIGHT);
        const playBgImg = createUINode('PlayBgImage', this.playLayer, Math.ceil(DESIGN_WIDTH * bgScale), Math.ceil(DESIGN_HEIGHT * bgScale));
        this.playBgSprite = playBgImg.addComponent(Sprite);
        this.playBgSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        playBgImg.active = false;

        const playBgNode = createUINode('PlayThemeBg', this.playLayer, this.fullWidth, this.fullHeight);
        this.playBgGraphics = playBgNode.addComponent(Graphics);

        // 顶部操作栏与微信胶囊按钮水平居中对齐，下方保留现有标题与副标题
        const capsuleBarY = this.fullHeight / 2 - this.capsuleCenterFromTop;
        const titleCenterY = capsuleBarY - 66;
        const boardTop = titleCenterY - 40;

        // V2 局内布局计算：满宽无标题 6 槽位 + 满宽无标题 4 队列 + 棋盘上方横排 5 道具 + 边框满屏宽棋盘&飞船合图
        const layout = GameplayVisualView.computeLayout(this.fullWidth, this.fullHeight, boardTop, this.safeBottom);
        this.queueTopY = layout.queueCenterY;
        this.dockY = layout.slotsCenterY;
        this.boardCenterX = layout.innerCenterX;
        this.boardCenterY = layout.innerCenterY;
        this.boardMaxW = layout.innerSize;
        this.boardMaxH = layout.innerSize;
        this.board.setCustomLayout(
            layout.slotCentersX,
            layout.queueCentersX,
            layout.shipDoorWorld,
            layout.troughY
        );

        // 顶部左侧（与胶囊对齐）：仅保留「返回」与「设置」，尺寸统一与全局返回按钮一致（64×64）
        createGlobalBackButton('PlayBackBtn', this.playLayer, () => {
            if (this.pendingStageGen) {
                this.cancelPendingStageGen();
                this.navigateBack();
                return;
            }
            if (!this.session || this.session.finished || this.session.isTutorial) {
                this.navigateBack();
                return;
            }
            this.showQuitBattleConfirmModal(() => {
                // 先发起后台结算（捕获当前 session），再立即切页
                const settle = this.settleBattleExitIfNeeded('abandoned');
                this.navigateBack();
                void settle;
            });
        }, 64).setPosition(-296, capsuleBarY);
        createRoundActionButton('PlaySettingsBtn', this.playLayer, {
            size: 64,
            iconKey: 'icon_settings',
            fallbackIcon: 'settings',
            iconColor: Colors.secondary,
            iconSize: 36,
            onClick: () => this.showSettingsModal(),
        }).node.setPosition(-216, capsuleBarY);
        createRoundActionButton('PlayHelpBtn', this.playLayer, {
            size: 64,
            iconKey: 'icon_help',
            fallbackIcon: 'help',
            iconColor: '#6EE7B7',
            iconSize: 36,
            onClick: () => this.showCodexModal(),
        }).node.setPosition(-136, capsuleBarY);

        // 关卡标题信息：居中显示在胶囊栏下方（副标题为单行母星修复激励文案）
        this.playTitleLabel = createLabel('PlayTitle', this.playLayer, '第 1 关 · 菱形晶核', 28, Colors.textMain, true, 640, 38);
        this.playTitleLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        this.playTitleLabel.node.setPosition(0, titleCenterY + 12);
        this.playSubLabel = createLabel('PlaySub', this.playLayer, '激活母星能量中枢，重启沉睡星核', 18, '#BAE6FD', false, 668, 28);
        this.playSubLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        this.playSubLabel.node.setPosition(0, titleCenterY - 20);

        // V2 局内正式资源视图层（棋盘+飞船合图、双层晶核/机器人池、无标题 6 槽与 4 队列）
        this.gameplayView = new GameplayVisualView(
            this.playLayer,
            this.fullWidth,
            this.fullHeight,
            layout,
            (slotIdx) => this.onSlotClick(slotIdx),
            (colIdx) => this.onQueueColumnClick(colIdx)
        );

        // 矢量兜底层（仅在贴图异步加载完成前短暂启用）
        const boardNode = createUINode('TransportBoardGfx', this.playLayer, this.fullWidth, this.fullHeight);
        this.boardGraphics = boardNode.addComponent(Graphics);
        const dockNode = createUINode('DockAndQueueGfx', this.playLayer, this.fullWidth, this.fullHeight);
        this.dockQueueGraphics = dockNode.addComponent(Graphics);

        // 动态提示仅在需要时短暂显现，平时隐藏让底部区域清爽利落
        this.playHintLabel = createLabel('PlayHint', this.playLayer, '', 18, '#FEF08A', true, 640, 28);
        this.playHintLabel.node.setPosition(0, layout.hintY);
        this.playHintLabel.node.active = false;

        // 兜底调度槽容量文字池与点击热区（贴图就绪后自动隐藏）
        for (let i = 0; i < MAX_DOCK_SLOTS; i++) {
            const slotIdx = i;
            const lb = createLabel(`SlotCap_${i}`, this.playLayer, '', 18, Colors.textMain, true, 96, 24);
            UIKit.bindFont(lb, 'rajdhani_bold');
            this.slotLabels.push(lb);

            const slotHit = createUINode(`SlotHitBtn_${i}`, this.playLayer, 108, 82);
            const sb = slotHit.addComponent(Button);
            sb.transition = Button.Transition.SCALE;
            sb.zoomScale = 0.94;
            slotHit.on(Button.EventType.CLICK, () => this.onSlotClick(slotIdx));
            slotHit.active = false;
            this.slotHitButtons.push(slotHit);
        }

        // 兜底 4 列队列点击热区与标签（贴图就绪后自动隐藏）
        for (let i = 0; i < 4; i++) {
            const colIndex = i;
            const hitNode = createUINode(`QueueHitBtn_${i}`, this.playLayer, 152, 68);
            const btn = hitNode.addComponent(Button);
            btn.transition = Button.Transition.SCALE;
            btn.zoomScale = 0.94;
            hitNode.on(Button.EventType.CLICK, () => this.onQueueColumnClick(colIndex));
            this.queueHitButtons.push(hitNode);

            const lb = createLabel(`QueueCap_${i}`, hitNode, '', 22, Colors.textMain, true, 80, 28);
            lb.node.setPosition(28, 0);
            UIKit.bindFont(lb, 'rajdhani_bold');
            this.queueFrontLabels.push(lb);

            const subRow: Label[] = [];
            for (let d = 1; d <= 2; d++) {
                const subLb = createLabel(`QueueSub_${i}_${d}`, this.playLayer, '', 17, Colors.textSub, true, 68, 24);
                UIKit.bindFont(subLb, 'rajdhani_bold');
                subRow.push(subLb);
            }
            this.queueSubLabels.push(subRow);

            const depthLb = createLabel(`QueueDepth_${i}`, this.playLayer, '', 13, '#CBD5E1', true, 48, 20);
            UIKit.bindFont(depthLb, 'rajdhani_bold');
            this.queueDepthLabels.push(depthLb);
        }

        // 棋盘上方横排 5 个道具按钮（回溯 / 洗牌 / 扩槽 / 磁铁 / 加速）
        const propXs = layout.propPositionsX;
        const propY = layout.propY;

        const undoBtn = this.gameplayView.createRightPropButton(
            this.playLayer,
            'UndoBtn',
            'icon_prop_undo',
            '回溯',
            propXs[0],
            propY,
            () => this.onUseUndo()
        );
        this.undoBtnNode = undoBtn.node;
        this.undoBtnHandle = undoBtn;

        const shuffleBtn = this.gameplayView.createRightPropButton(
            this.playLayer,
            'Prop_shuffle',
            'icon_prop_shuffle',
            '洗牌',
            propXs[1],
            propY,
            () => this.onUseProp('shuffle')
        );
        this.propButtons.shuffle = shuffleBtn;

        const expandBtn = this.gameplayView.createRightPropButton(
            this.playLayer,
            'Prop_extra_slot',
            'icon_prop_expand',
            '扩槽',
            propXs[2],
            propY,
            () => this.onUseProp('extra_slot')
        );
        this.propButtons.extra_slot = expandBtn;

        const magnetBtn = this.gameplayView.createRightPropButton(
            this.playLayer,
            'Prop_magnet',
            'icon_prop_magnet',
            '磁铁',
            propXs[3],
            propY,
            () => this.onUseProp('magnet')
        );
        this.propButtons.magnet = magnetBtn;
        this.magnetActiveRing = magnetBtn.ringGfx;

        const speedPropBtn = this.gameplayView.createRightPropButton(
            this.playLayer,
            'SpeedPropBtn',
            'icon_prop_speed_1x',
            '超频',
            propXs[4],
            propY,
            () => this.onUseOverclock()
        );
        this.speedPropNode = speedPropBtn.node;
        this.speedBtnHandle = speedPropBtn;
        this.overclockActiveRing = speedPropBtn.ringGfx;
        this.refreshSpeedButton();

        // 教学关专属提示条（替代道具栏，保持界面清爽聚焦）
        this.tutorialTipLabel = createLabel(
            'TutorialTipLabel',
            this.playLayer,
            '点击下方任意机器人队伍，随便点都能通关！',
            22,
            '#FEF08A',
            true,
            640,
            56
        );
        this.tutorialTipLabel.node.setPosition(0, layout.propY);
        this.tutorialTipLabel.node.active = false;

        // 教学关跳动引导指针（自动指向下一个待派出的队列）
        this.tutorialPointerNode = createUINode('TutorialPointer', this.playLayer, 120, 56);
        const pbg = this.tutorialPointerNode.addComponent(Graphics);
        pbg.fillColor = new Color(251, 191, 36, 245);
        pbg.roundRect(-48, 8, 96, 30, 15);
        pbg.fill();
        pbg.moveTo(-10, 9);
        pbg.lineTo(10, 9);
        pbg.lineTo(0, -6);
        pbg.close();
        pbg.fill();
        const plb = createLabel('TutorialPointerText', this.tutorialPointerNode, '点我出击', 16, '#0F172A', true, 90, 26);
        plb.node.setPosition(0, 23);
        this.tutorialPointerNode.active = false;

        this.buildPlayLoadingOverlay();

        // 异步预载 V2 局内贴图（首次就绪后立即刷新）
        void this.gameplayView.loadAssets().then((ok) => {
            if (ok && GameState.instance.phase === 'playing') {
                this.redrawPlayScene();
            }
        });
    }

    private getStageStaminaCost(
        mode: PlayMode,
        levelOrWave: number,
        isTutorial = false,
        endlessTier?: ServerEndlessNodeStage['tier']
    ): number {
        if (isTutorial || mode === 'event' || (mode === 'campaign' && levelOrWave === 0)) {
            return 0;
        }
        if (mode === 'campaign') {
            return getCampaignStaminaCost(levelOrWave, GameState.instance.getLevelClearCount(levelOrWave));
        }
        return getEndlessStaminaCost(endlessTier);
    }

    /** 后台刷新服务端状态，回到首页时顺带刷新 HUD，不打断当前交互 */
    private refreshHudAfterBackgroundSettle(): void {
        void GameState.instance.refreshFromServer().then(() => {
            if (GameState.instance.phase === 'home') this.refreshHomeHUD();
        }).catch(() => {});
    }

    /** 后台结算：UI 立即响应，结算经顺序闸门串行发出，不阻塞回退/重开 */
    private settleBattleExitIfNeeded(exitResult: 'failed' | 'abandoned' = 'abandoned'): Promise<void> {
        const ses = this.session;
        if (!ses || ses.finished || ses.isTutorial) return Promise.resolve();
        ses.finished = true;
        return this.settleGate.enqueue(async () => {
            const sessionId = ses.sessionId || (ses.sessionReadyPromise ? await ses.sessionReadyPromise.catch(() => undefined) : undefined);
            if (!sessionId) return;
            try {
                await ApiClient.finishBattle({ sessionId, result: exitResult });
                this.refreshHudAfterBackgroundSettle();
            } catch {
                // 网络抖动不阻断退出；下一局由 battle/start 权威校验
            }
        }).catch(() => {});
    }

    private showQuitBattleConfirmModal(onConfirm: () => void): void {
        const cost = this.session?.staminaCost ?? 0;
        const panelH = this.clampModalHeight(420);
        const panel = this.clearAndShowModal(540, panelH, '退出本关', Colors.warning, () => this.closeModal());
        const descBox = createUINode('QuitConfirmBox', panel, 468, 136);
        descBox.setPosition(0, 22);
        drawRoundRect(descBox, 468, 136, 16, '#071024E8', '#334155', 1.6);

        const desc = this.session?.mode === 'event'
            ? '本次危机行动不消耗能量与材料，\n中途撤退危机将保持待处理状态，确认离开吗？'
            : cost > 0
                ? `中途退出不会退回已消耗的 ${cost} 点能量，\n当前关卡进度不会保存，确认离开吗？`
                : '确认退出当前关卡吗？\n当前关卡进度不会保存。';
        const dLbl = createLabel('QuitConfirmDesc', descBox, desc, 20, Colors.textSub, false, 428, 104, true);
        dLbl.lineHeight = 30;

        // 左弱次要 + 右大主操作，强化主次层级
        createButton(
            'QuitConfirmBtn',
            panel,
            '确认退出',
            188,
            56,
            Colors.slotEmpty,
            Colors.textMain,
            19,
            () => {
                this.closeModal();
                onConfirm();
            },
            Colors.cardBorder,
            'btn_disabled'
        ).node.setPosition(-138, -panelH / 2 + 72);

        createButton(
            'QuitCancelBtn',
            panel,
            '继续挑战',
            260,
            66,
            Colors.primary,
            Colors.textMain,
            22,
            () => this.closeModal(),
            '#FFD08A',
            'btn_primary',
            'play'
        ).node.setPosition(104, -panelH / 2 + 72);
    }

    private showStaminaRefillModal(pendingEntry?: PendingStaminaEntry): void {
        void AdService.preloadScene('stamina_refill');
        const gs = GameState.instance;
        const live = gs.getLiveStamina();
        const max = gs.staminaMax;
        const regenSec = gs.getNextStaminaRegenSec();
        const panel = this.clearAndShowModal(560, 512, '能量补给', '#FDE047');

        // 顶部状态胶囊（统一 icon_energy 图片图标）
        const statusPill = createUINode('StaminaStatusPill', panel, 476, 52);
        statusPill.setPosition(0, 138);
        drawRoundRect(statusPill, 476, 52, 26, '#071024F0', '#FDE047', 1.8);
        UIKit.bindIcon(statusPill, 'StaminaPillIcon', 'icon_energy', 32, (fb) => {
            const fg = fb.addComponent(Graphics);
            drawUIIcon(fg, 'revive', 24, '#FDE047');
        }).setPosition(-198, 0);
        const statusTxt = regenSec > 0
            ? `当前能量 ${live} / ${max}  ·  +1 倒计时 ${ServerClock.formatCountdown(regenSec)}`
            : `当前能量 ${live} / ${max}  ·  已蓄满`;
        createLabel('StaminaModalInfo', statusPill, statusTxt, 19, '#FEF08A', true, 396, 34).node.setPosition(16, 0);

        const smallCnt = gs.getStaminaPackCount('stamina_pack_small');
        const medCnt = gs.getStaminaPackCount('stamina_pack_medium');
        const smallCap = getItemInventoryCap('stamina_pack', 'stamina_pack_small');
        const medCap = getItemInventoryCap('stamina_pack', 'stamina_pack_medium');

        const afterRefill = async (toastMsg: string) => {
            await gs.refreshFromServer();
            this.refreshHomeHUD();
            if (pendingEntry && gs.getLiveStamina() >= pendingEntry.requiredStamina) {
                this.closeModal();
                this.showToast('能量已补充，正在进入关卡…');
                pendingEntry.onReady();
                return;
            }
            if (pendingEntry) {
                const missing = Math.max(0, pendingEntry.requiredStamina - gs.getLiveStamina());
                this.showToast(`${toastMsg}（还差 ${missing} 能量开局）`);
            } else {
                this.showToast(toastMsg);
            }
            this.showStaminaRefillModal(pendingEntry);
        };

        const usePack = (itemId: StaminaPackId, label: string) => {
            void ApiClient.useItem(itemId, 1).then(async (res) => {
                await afterRefill(`已使用${label}，能量 +${res.staminaGained}`);
            }).catch((err: any) => {
                this.showToast(err instanceof ApiError ? err.message : '使用失败');
            });
        };

        // 双列紧凑能量包卡片
        const buildPackCard = (
            cardName: string,
            x: number,
            title: string,
            gainText: string,
            cnt: number,
            cap: number | null,
            accentHex: string,
            btnSkin: UISkinKey,
            btnBg: string,
            onUse: () => void
        ) => {
            const card = createUINode(cardName, panel, 228, 134);
            card.setPosition(x, 26);
            drawRoundRect(card, 228, 134, 16, '#0B1838F0', cnt > 0 ? accentHex : '#334155', cnt > 0 ? 2 : 1.4);
            createLabel(`${cardName}_Title`, card, title, 18, Colors.textMain, true, 200, 26).node.setPosition(0, 42);
            createLabel(`${cardName}_Gain`, card, gainText, 24, cnt > 0 ? accentHex : '#64748B', true, 200, 30).node.setPosition(0, 12);
            const capTxt = `库存 ${cnt}${cap !== null ? `/${cap}` : ''}`;
            createLabel(`${cardName}_Stock`, card, capTxt, 14, Colors.textSub, false, 200, 20).node.setPosition(0, -14);
            createButton(
                `${cardName}_UseBtn`,
                card,
                cnt > 0 ? '使用' : '暂无库存',
                172,
                46,
                cnt > 0 ? btnBg : Colors.slotEmpty,
                Colors.textMain,
                18,
                onUse,
                cnt > 0 ? accentHex : Colors.cardBorder,
                cnt > 0 ? btnSkin : 'btn_disabled'
            ).node.setPosition(0, -44);
        };

        buildPackCard(
            'SmallPackCard',
            -124,
            '小型能量包',
            '+10 能量',
            smallCnt,
            smallCap,
            '#6EE7B7',
            'btn_success',
            Colors.success,
            () => {
                if (smallCnt <= 0) {
                    this.showToast('暂无库存，可通过每日全清宝箱或 3 级能源核心获取');
                    return;
                }
                usePack('stamina_pack_small', '小型能量包');
            }
        );

        buildPackCard(
            'MedPackCard',
            124,
            '中型能量包',
            '+20 能量',
            medCnt,
            medCap,
            '#7DD3FC',
            'btn_secondary',
            Colors.secondary,
            () => {
                if (medCnt <= 0) {
                    this.showToast('暂无库存，可通过高阶每日宝箱或能源核心满级里程碑获取');
                    return;
                }
                usePack('stamina_pack_medium', '中型能量包');
            }
        );

        const stamQuota = gs.checkAdQuota('stamina_refill');
        const adStamAmt = getAdRule('stamina_refill')?.staminaAmount ?? 10;
        createButton(
            'AdRefillStaminaBtn',
            panel,
            `${AdService.getActionTag()}恢复 +${adStamAmt} 能量（余 ${stamQuota.remaining}/${stamQuota.dailyLimit}）`,
            468,
            72,
            Colors.primary,
            Colors.textMain,
            21,
            () => {
                const q = gs.checkAdQuota('stamina_refill');
                if (!q.ok) {
                    this.showToast(q.message || '今日次数已用完');
                    return;
                }
                AdService.showRewardedAd(
                    'stamina_refill',
                    () => {
                        void ApiClient.claimAdReward({
                            adScene: 'stamina_refill',
                            requestId: ApiClient.genRequestId('ad_stam'),
                        }).then(async (res) => {
                            await afterRefill(`能量已恢复 +${res.grant?.staminaGained ?? adStamAmt}`);
                        }).catch((err: any) => {
                            this.showToast(err instanceof ApiError ? err.message : '领取失败');
                        });
                    },
                    (reason) => {
                        if (reason) this.showToast(reason);
                    }
                );
            },
            '#FFD08A',
            'btn_primary',
            'play'
        ).node.setPosition(0, -112);

        const hintText = pendingEntry
            ? `本局需要 ${pendingEntry.requiredStamina} 能量（还差 ${Math.max(0, pendingEntry.requiredStamina - live)} 点），补充后将自动进入对局`
            : `闯关消耗 ${V2_STAMINA_RULES.levelCost} 能量（第 1~${V2_STAMINA_RULES.freeMaxLevel} 关首通免费），重开、重复刷关及退出均不退能量`;
        const hintLbl = createLabel(
            'StaminaRuleHint',
            panel,
            hintText,
            14,
            pendingEntry ? '#7DD3FC' : Colors.textSub,
            Boolean(pendingEntry),
            492,
            40,
            true
        );
        hintLbl.lineHeight = 19;
        hintLbl.node.setPosition(0, -194);
    }

    private showUnlockSceneAdModal(sceneId: SceneId): void {
        void AdService.preloadScene('unlock_scene');
        const gs = GameState.instance;
        const scene = getSceneById(sceneId);
        const prog = gs.getSceneUnlockProgress(sceneId);
        const quota = gs.checkAdQuota('unlock_scene');
        const panel = this.clearAndShowModal(540, 424, `解锁星域 · ${scene.name}`, Colors.secondary);

        const descBox = createUINode('UnlockSceneBox', panel, 468, 140);
        descBox.setPosition(0, 46);
        drawRoundRect(descBox, 468, 140, 16, '#071024E8', '#334155', 1.6);
        createLabel(
            'UnlockSceneDesc',
            descBox,
            `常规条件：通关${prog.prevSceneName} ${prog.required} 关\n当前进度：${prog.cleared} / ${prog.required}\n\n亦可观看激励视频提前永久解锁该星域\n（今日剩余 ${quota.remaining}/${quota.dailyLimit} 次）`,
            18,
            Colors.textSub,
            false,
            428,
            118,
            true
        );

        createButton(
            'UnlockSceneAdBtn',
            panel,
            `${AdService.getActionTag()}永久解锁`,
            380,
            68,
            Colors.primary,
            Colors.textMain,
            22,
            () => {
                const q = gs.checkAdQuota('unlock_scene');
                if (!q.ok) {
                    this.showToast(q.message || '今日解锁次数已用完');
                    return;
                }
                AdService.showRewardedAd(
                    'unlock_scene',
                    () => {
                        void ApiClient.claimAdReward({
                            adScene: 'unlock_scene',
                            targetSceneId: sceneId,
                            requestId: ApiClient.genRequestId('ad_scene'),
                        }).then(async () => {
                            await gs.refreshFromServer();
                            this.closeModal();
                            this.navigateReplace({ page: 'starmap', focusSceneId: sceneId });
                            this.showToast(`已永久解锁【${scene.name}】！`);
                        }).catch((err: any) => {
                            this.showToast(err instanceof ApiError ? err.message : '解锁失败');
                        });
                    },
                    (reason) => {
                        if (reason) this.showToast(reason);
                    }
                );
            },
            '#FFD08A',
            'btn_primary',
            'play'
        ).node.setPosition(0, -84);

        createButton(
            'UnlockSceneCancelBtn',
            panel,
            '稍后再说',
            220,
            52,
            Colors.slotEmpty,
            Colors.textMain,
            18,
            () => this.closeModal(),
            Colors.cardBorder,
            'btn_disabled'
        ).node.setPosition(0, -154);
    }

    private showUnlockLevelAdModal(level: number): void {
        void AdService.preloadScene('unlock_level');
        const gs = GameState.instance;
        const quota = gs.checkAdQuota('unlock_level');
        const panel = this.clearAndShowModal(540, this.clampModalHeight(420), `解锁第 ${level} 关`, Colors.secondary);

        const descBox = createUINode('UnlockLevelBox', panel, 468, 132);
        descBox.setPosition(0, 48);
        drawRoundRect(descBox, 468, 132, 16, '#071024E8', '#334155', 1.6);
        createLabel(
            'UnlockLevelDesc',
            descBox,
            `常规条件：先通关第 ${Math.max(1, level - 1)} 关\n\n观看激励视频可提前永久解锁第 ${level} 关\n（今日剩余 ${quota.remaining}/${quota.dailyLimit} 次）`,
            18,
            Colors.textSub,
            false,
            428,
            108,
            true
        );

        createButton(
            'UnlockLevelAdBtn',
            panel,
            `${AdService.getActionTag()}永久解锁第 ${level} 关`,
            360,
            68,
            Colors.primary,
            Colors.textMain,
            21,
            () => {
                const q = gs.checkAdQuota('unlock_level');
                if (!q.ok) {
                    this.showToast(q.message || '今日解锁次数已用完');
                    return;
                }
                AdService.showRewardedAd(
                    'unlock_level',
                    () => {
                        void ApiClient.claimAdReward({
                            adScene: 'unlock_level',
                            targetLevel: level,
                            requestId: ApiClient.genRequestId('ad_lv'),
                        }).then(async () => {
                            await gs.refreshFromServer();
                            this.closeModal();
                            this.rebuildLevelSelectUI();
                            this.showToast(`第 ${level} 关已永久解锁！`);
                        }).catch((err: any) => {
                            this.showToast(err instanceof ApiError ? err.message : '解锁失败');
                        });
                    },
                    (reason) => {
                        if (reason) this.showToast(reason);
                    }
                );
            },
            '#FFD08A',
            'btn_primary',
            'play'
        ).node.setPosition(0, -80);

        createButton(
            'UnlockLevelCancelBtn',
            panel,
            '稍后再说',
            220,
            52,
            Colors.slotEmpty,
            Colors.textMain,
            18,
            () => this.closeModal(),
            Colors.cardBorder,
            'btn_disabled'
        ).node.setPosition(0, -148);
    }

    private startTutorialLevel(): void {
        void this.requestAndEnterBattle('campaign', 0, true);
    }

    private startCampaignLevel(levelNumber: number): void {
        const clamped = Math.max(1, Math.min(TOTAL_CAMPAIGN_LEVELS, levelNumber));
        void this.requestAndEnterBattle('campaign', clamped, false);
    }

    private startEndlessWave(wave: number): void {
        const clamped = Math.max(1, wave);
        void this.requestAndEnterBattle('endless', clamped, false);
    }

    private startEndlessNode(stage: ServerEndlessNodeStage): void {
        void this.requestAndEnterBattle('endless', stage.slotIndex + 1, false, undefined, stage);
    }

    private startSpaceEventBattle(ev: ServerSpaceEventState): void {
        void this.requestAndEnterBattle('event', 0, false, undefined, undefined, ev);
    }

    private async requestAndEnterBattle(
        mode: PlayMode,
        levelOrWave: number,
        isTutorial: boolean,
        boosterId?: 'booster_overclock',
        endlessStage?: ServerEndlessNodeStage,
        spaceEvent?: ServerSpaceEventState
    ): Promise<void> {
        if (this.battleRequestPending) return;
        this.battleRequestPending = true;
        try {
            const gs = GameState.instance;
            let expectedCost = 0;
            let expectedSeedOffset = 0;

            if (!isTutorial && gs.onlineReady) {
                if (mode === 'campaign' && levelOrWave > 0) {
                    if (!gs.isLevelUnlocked(levelOrWave)) {
                        this.showToast('关卡尚未解锁');
                        return;
                    }
                    const ev = gs.getSpaceEvent();
                    if (
                        ev &&
                        ev.status === 'active' &&
                        !ev.shieldIntercepted &&
                        ev.type === 'alien_blockade' &&
                        ev.targetSceneId === getSceneForLevel(levelOrWave).id
                    ) {
                        this.showSpaceEventModal();
                        return;
                    }
                    expectedSeedOffset = gs.getLevelClearCount(levelOrWave);
                    expectedCost = getCampaignStaminaCost(levelOrWave, expectedSeedOffset);
                    if (expectedCost > 0 && gs.getLiveStamina() < expectedCost) {
                        this.showStaminaRefillModal({
                            requiredStamina: expectedCost,
                            onReady: () => {
                                void this.requestAndEnterBattle(mode, levelOrWave, isTutorial, boosterId, endlessStage, spaceEvent);
                            },
                        });
                        return;
                    }
                } else if (mode === 'event') {
                    const activeEv = spaceEvent || gs.getSpaceEvent();
                    if (!activeEv || activeEv.shieldIntercepted) {
                        this.showToast('当前危机事件不存在或已处理');
                        return;
                    }
                    const hasEnoughCores = gs.cores >= activeEv.repairCostCores;
                    const hasEnoughMats = activeEv.repairCostMaterials.every(
                        (m) => gs.getMaterialCount(m.itemId) >= m.quantity
                    );
                    if (!hasEnoughCores || !hasEnoughMats) {
                        this.showToast('修复所需的晶核或材料不足');
                        this.showSpaceEventModal();
                        return;
                    }
                    spaceEvent = activeEv;
                    expectedCost = 0;
                    expectedSeedOffset = 0;
                } else if (mode === 'endless') {
                    if (!gs.isEndlessUnlocked()) {
                        this.showToast('请先通关星际矿场全部 20 关');
                        return;
                    }
                    if (endlessStage?.cleared) {
                        this.showToast('本轮已征服该裂隙，请选择其他节点');
                        return;
                    }
                    expectedCost = getEndlessStaminaCost(endlessStage?.tier);
                    if (gs.getLiveStamina() < expectedCost) {
                        this.showStaminaRefillModal({
                            requiredStamina: expectedCost,
                            onReady: () => {
                                void this.requestAndEnterBattle(mode, levelOrWave, isTutorial, boosterId, endlessStage, spaceEvent);
                            },
                        });
                        return;
                    }
                }
            }

            const eventAttempt = mode === 'event' ? ++this.eventBattleAttempt : 0;
            const makeHandle = (): StagedGenerationHandle | null => {
                if (isTutorial) return null;
                if (mode === 'event' && spaceEvent) {
                    return createEventStageStepper({
                        eventId: spaceEvent.id,
                        eventType: spaceEvent.type,
                        eventTitle: spaceEvent.title,
                        sceneId: spaceEvent.targetSceneId || getSceneForLevel(gs.save.currentLevel).id,
                        attemptSeed: eventAttempt,
                    });
                }
                if (mode === 'endless') {
                    return endlessStage ? createEndlessNodeStageStepper(endlessStage) : null;
                }
                return createCampaignStageStepper(levelOrWave, expectedSeedOffset);
            };

            const handle = makeHandle();
            if (!handle || handle.cached) {
                const stage = isTutorial
                    ? generateTutorialStage()
                    : handle?.cached
                        ? handle.cached
                        : generateEndlessStage(levelOrWave);
                this.commitGeneratedStageAndStartBattle(
                    stage,
                    mode,
                    levelOrWave,
                    isTutorial,
                    boosterId,
                    endlessStage,
                    expectedCost,
                    expectedSeedOffset,
                    spaceEvent
                );
                return;
            }

            // 冷生成路径：先切入对局页并显示「探索中…」遮罩，分帧生成完成后再扣体力开局
            this.cancelPendingStageGen();
            const playRoute: RouteEntry = {
                page: 'play',
                mode,
                levelOrWave,
                endlessNodeId: endlessStage?.nodeId,
                eventId: spaceEvent?.id,
                isTutorial,
            };
            if (GameState.instance.phase === 'playing') {
                this.router.replace(playRoute);
            } else {
                this.router.push(playRoute);
            }
            GameState.instance.phase = 'playing';
            this.hideAllLayers();
            this.playLayer.active = true;
            this.applyGameplayUnifiedBg();

            const sceneName =
                mode === 'event'
                    ? `${spaceEvent?.title || '危机行动'} · 正在部署应急抢修战局`
                    : mode === 'endless'
                        ? '无尽裂隙 · 正在测绘深空星图'
                        : `${getSceneForLevel(levelOrWave).name} · 正在测绘星域坐标`;
            this.showPlayLoadingOverlay(sceneName);

            this.pendingStageGen = {
                mode,
                levelOrWave,
                isTutorial,
                boosterId,
                endlessStage,
                spaceEvent,
                expectedCost,
                expectedSeedOffset,
                stepHandle: handle,
                elapsed: 0,
                timedOut: false,
                recreate: () => makeHandle()!,
            };
        } finally {
            this.battleRequestPending = false;
        }
    }

    private commitGeneratedStageAndStartBattle(
        stage: GeneratedStage,
        mode: PlayMode,
        levelOrWave: number,
        isTutorial: boolean,
        boosterId: 'booster_overclock' | undefined,
        endlessStage: ServerEndlessNodeStage | undefined,
        expectedCost: number,
        expectedSeedOffset: number,
        spaceEvent?: ServerSpaceEventState
    ): void {
        const gs = GameState.instance;
        const neededPool = stage.rows * stage.cols;
        if (neededPool > this.crystalPoolTarget) {
            this.crystalPoolTarget = neededPool;
            this.crystalPoolPrewarmed = false;
        }
        if (expectedCost > 0) {
            gs.applyOptimisticStaminaSpend(expectedCost);
        }

        const prevSettleWait = this.settleGate.waitPending();
        this.enterPlayStage(stage, isTutorial, {
            sessionId: undefined,
            staminaCost: expectedCost,
            overclockActive: mode !== 'event' && boosterId === 'booster_overclock',
            seedOffset: expectedSeedOffset,
            endlessNodeId: endlessStage?.nodeId,
            endlessNodeConfig: endlessStage,
            eventId: spaceEvent?.id,
            eventType: spaceEvent?.type,
            eventTitle: spaceEvent?.title,
            spaceEvent,
        });
        const currentSes = this.session!;

        const startPromise: Promise<string | undefined> = (async () => {
            await prevSettleWait;
            const res = await ApiClient.startBattle({
                mode,
                levelOrWave,
                endlessNodeId: endlessStage?.nodeId,
                eventId: spaceEvent?.id,
                boosterId: mode === 'event' ? undefined : boosterId,
                requestId: ApiClient.genRequestId('bstart'),
            });
            if (typeof res.remainingStamina === 'number') {
                gs.applyLocalStaminaSnapshot(res.remainingStamina, res.nextRegenInSeconds);
            }
            currentSes.sessionId = res.sessionId;
            currentSes.staminaCost = res.staminaCost;
            return res.sessionId;
        })();
        currentSes.sessionReadyPromise = startPromise;

        void startPromise.catch((err: any) => {
            void gs.refreshFromServer().catch(() => {});
            if (this.session !== currentSes || currentSes.finished || GameState.instance.phase !== 'playing') {
                return;
            }
            currentSes.finished = true;
            this.navigateBack();
            if (err instanceof ApiError && err.code === 'INSUFFICIENT_STAMINA') {
                this.showStaminaRefillModal(
                    expectedCost > 0
                        ? {
                              requiredStamina: expectedCost,
                              onReady: () => {
                                  void this.requestAndEnterBattle(
                                      mode,
                                      levelOrWave,
                                      isTutorial,
                                      boosterId,
                                      endlessStage,
                                      spaceEvent
                                  );
                              },
                          }
                        : undefined
                );
            } else if (err instanceof ApiError && err.code === 'SCENE_EVENT_BLOCKED') {
                this.showSpaceEventModal();
            } else {
                this.showToast(err instanceof ApiError ? err.message : '无法进入关卡，请检查网络', 2.4);
            }
        });
    }

    private buildPlayLoadingOverlay(): void {
        const overlay = createUINode('PlayLoadingOverlay', this.playLayer, this.fullWidth, this.fullHeight);
        this.playLoadingOverlay = overlay;
        const op = overlay.addComponent(UIOpacity);
        op.opacity = 255;
        this.playLoadingOpacity = op;

        const bg = overlay.addComponent(Graphics);
        bg.fillColor = new Color(8, 13, 30, 238);
        bg.rect(-this.fullWidth / 2, -this.fullHeight / 2, this.fullWidth, this.fullHeight);
        bg.fill();

        const ring = createUINode('PlayLoadingRing', overlay, 120, 120);
        ring.setPosition(0, 72);
        this.playLoadingRingNode = ring;
        const rg = ring.addComponent(Graphics);
        rg.strokeColor = new Color(56, 189, 248, 220);
        rg.lineWidth = 4;
        rg.arc(0, 0, 44, 0.25, Math.PI * 1.45, false);
        rg.stroke();
        rg.strokeColor = new Color(250, 204, 21, 190);
        rg.lineWidth = 3;
        rg.arc(0, 0, 32, Math.PI * 0.6, Math.PI * 1.85, false);
        rg.stroke();

        createLabel('PlayLoadingTitle', overlay, '探索中…', 30, '#F8FAFC', true, 360, 42).node.setPosition(0, -18);
        this.playLoadingSubLabel = createLabel(
            'PlayLoadingSub',
            overlay,
            '正在测绘星域坐标',
            18,
            '#94A3B8',
            false,
            520,
            32
        );
        this.playLoadingSubLabel.node.setPosition(0, -56);

        const timeoutBox = createUINode('PlayLoadingTimeoutBox', overlay, 420, 120);
        timeoutBox.setPosition(0, -148);
        this.playLoadingTimeoutBox = timeoutBox;
        createLabel('PlayLoadingTimeoutHint', timeoutBox, '星图生成耗时较长，请重试或返回', 18, '#FDE047', false, 400, 28).node.setPosition(0, 36);
        createButton('PlayLoadingRetryBtn', timeoutBox, '重试', 160, 54, Colors.primary, Colors.textMain, 20, () => {
            if (!this.pendingStageGen) return;
            this.pendingStageGen.elapsed = 0;
            this.pendingStageGen.timedOut = false;
            this.pendingStageGen.stepHandle = this.pendingStageGen.recreate();
            if (this.playLoadingTimeoutBox) this.playLoadingTimeoutBox.active = false;
        }).node.setPosition(-96, -18);
        createButton('PlayLoadingBackBtn', timeoutBox, '返回', 160, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
            this.cancelPendingStageGen();
            this.navigateBack();
        }).node.setPosition(96, -18);
        timeoutBox.active = false;

        overlay.active = false;
    }

    private showPlayLoadingOverlay(subText: string): void {
        if (!this.playLoadingOverlay || !this.playLoadingOverlay.isValid) return;
        this.playLoadingFadingOut = false;
        if (this.playLoadingOpacity) this.playLoadingOpacity.opacity = 255;
        if (this.playLoadingSubLabel) this.playLoadingSubLabel.string = subText;
        if (this.playLoadingTimeoutBox) this.playLoadingTimeoutBox.active = false;
        this.playLoadingOverlay.active = true;
    }

    private cancelPendingStageGen(): void {
        this.pendingStageGen = null;
        this.playLoadingFadingOut = false;
        if (this.playLoadingOverlay && this.playLoadingOverlay.isValid) {
            this.playLoadingOverlay.active = false;
        }
    }

    private enterPlayStage(
        stage: ReturnType<typeof generateCampaignStage>,
        isTutorial = false,
        meta?: {
            sessionId?: string;
            staminaCost: number;
            overclockActive: boolean;
            seedOffset: number;
            endlessNodeId?: string;
            endlessNodeConfig?: ServerEndlessNodeStage;
            eventId?: string;
            eventType?: string;
            eventTitle?: string;
            spaceEvent?: ServerSpaceEventState;
        }
    ): void {
        this.closeModal();
        this.gameplayView?.clearAnimations();
        void AdService.preloadScene('prop_magnet');
        this.board.loadStage(stage, this.boardCenterX, this.boardCenterY, this.boardMaxW, this.boardMaxH);
        this.board.undoRemaining = getMotherMatrixPassives(GameState.instance.getMatrixLevel()).freeUndo;

        this.session = {
            mode: stage.mode,
            sceneId: stage.sceneId,
            levelOrWave: stage.levelOrWave,
            endlessNodeId: meta?.endlessNodeId,
            endlessNodeConfig: meta?.endlessNodeConfig,
            eventId: meta?.eventId,
            eventType: meta?.eventType,
            eventTitle: meta?.eventTitle,
            spaceEvent: meta?.spaceEvent,
            patternName: stage.patternName,
            finished: false,
            stuckShown: false,
            usedPropCount: meta?.overclockActive ? 1 : 0,
            usedRevive: false,
            isTutorial,
            sessionId: meta?.sessionId,
            staminaCost: meta?.staminaCost ?? 0,
            overclockActive: Boolean(meta?.overclockActive),
            seedOffset: meta?.seedOffset ?? 0,
        };

        this.overclockRequestPending = false;
        this.speedMultiplier = this.session.overclockActive ? 2 : 1;
        this.board.setOverclockEarlyRelease(this.session.overclockActive);
        if (this.session.overclockActive) {
            this.showToast('超频模块已激活：2× 速（可点切 3×/1×）· 派空即释槽 · 材料掉率 +20%', 2.6);
        }
        this.refreshSpeedButton();

        const playRoute: RouteEntry = {
            page: 'play',
            mode: stage.mode,
            levelOrWave: stage.levelOrWave,
            endlessNodeId: meta?.endlessNodeId,
            eventId: meta?.eventId,
            isTutorial,
        };
        if (GameState.instance.phase === 'playing') {
            // 局内下一关 / 下一波 / 重开本关：只替换当前栈顶，不记录上一关路由
            this.router.replace(playRoute);
        } else {
            this.router.push(playRoute);
        }

        GameState.instance.phase = 'playing';
        this.hideAllLayers();
        this.playLayer.active = true;

        this.applyGameplayUnifiedBg();
        if (!this.commonBgSf) {
            void BundleLoader.loadSpriteFrame('lobby', 'bg_common').then((sf) => {
                if (sf) {
                    this.commonBgSf = sf;
                    if (GameState.instance.phase === 'playing') this.applyGameplayUnifiedBg();
                }
            });
        }
        if (this.gameplayView && !this.gameplayView.isReady()) {
            void this.gameplayView.loadAssets().then((ok) => {
                if (ok && GameState.instance.phase === 'playing') this.redrawPlayScene();
            });
        }

        const lore = getPartRepairLore(stage.patternName, stage.sceneId);
        if (isTutorial) {
            this.playTitleLabel.string = `新手教学 · ${stage.patternName}`;
            this.playSubLabel.string = lore;
            this.playSubLabel.color = new Color().fromHEX('#FDE047');
        } else if (stage.mode === 'event') {
            this.playTitleLabel.string = `${meta?.eventTitle || '危机行动'} · ${stage.patternName}`;
            this.playSubLabel.string = '0 能量特别行动 · 16×16 6槽 · 通关后扣除修复物资';
            this.playSubLabel.color = new Color().fromHEX('#FDA4AF');
        } else if (stage.mode === 'endless') {
            this.playTitleLabel.string = `无尽第 ${stage.levelOrWave} 波 · ${stage.patternName}`;
            this.playSubLabel.string = lore;
            this.playSubLabel.color = new Color().fromHEX('#E9D5FF');
        } else {
            this.playTitleLabel.string = `第 ${stage.levelOrWave} 关 · ${stage.patternName}`;
            this.playSubLabel.string = lore;
            this.playSubLabel.color = new Color().fromHEX('#BAE6FD');
        }
        this.clearPlayHint();

        // 教学关隐藏道具栏；危机行动隐藏超频模块按钮（避免浪费道具）
        if (this.undoBtnNode) this.undoBtnNode.active = !isTutorial;
        if (this.speedPropNode) this.speedPropNode.active = !isTutorial && stage.mode !== 'event';
        for (const k of Object.keys(this.propButtons) as PropType[]) {
            if (this.propButtons[k]?.node) {
                this.propButtons[k]!.node.active = !isTutorial;
            }
        }
        if (this.tutorialTipLabel) this.tutorialTipLabel.node.active = isTutorial;
        if (this.tutorialPointerNode) this.tutorialPointerNode.active = false;

        this.magnetSelectMode = false;
        this.refreshPropLabels();
        this.redrawPlayScene();
        this.maybeShowMechanismGuide(stage, isTutorial);
    }

    private setPlayHint(msg: string, duration = 2.0): void {
        if (!this.playHintLabel || !this.playHintLabel.node) return;
        this.playHintLabel.string = msg;
        this.playHintLabel.node.active = true;
        this.playHintTimer = duration;
    }

    private clearPlayHint(): void {
        this.playHintTimer = 0;
        if (this.playHintLabel && this.playHintLabel.node) {
            this.playHintLabel.string = '';
            this.playHintLabel.node.active = false;
        }
    }

    private setMagnetSelectMode(active: boolean): void {
        this.magnetSelectMode = active;
        if (this.magnetActiveRing) {
            this.magnetActiveRing.clear();
            if (active && this.gameplayView) {
                const bw = this.gameplayView.layout.propBtnW + 4;
                const bh = this.gameplayView.layout.propBtnH + 4;
                this.magnetActiveRing.strokeColor = new Color(253, 224, 71, 255);
                this.magnetActiveRing.lineWidth = 4;
                this.magnetActiveRing.roundRect(-bw / 2, -bh / 2, bw, bh, 18);
                this.magnetActiveRing.stroke();
            }
        }
        if (active) {
            this.setPlayHint('点击高亮槽位使用磁铁（再点磁铁取消）', 8.0);
        } else {
            this.clearPlayHint();
        }
        this.refreshPropLabels();
    }

    private applyMagnetToSlot(slotIdx: number): void {
        if (!this.session || this.session.finished) return;
        const usedStock = GameState.instance.consumeProp('magnet');
        const exec = (): void => {
            const res = this.board.useMagnetProp(slotIdx, this.dockY);
            this.setMagnetSelectMode(false);
            if (!res.ok) {
                if (usedStock) GameState.instance.addProp('magnet', 1);
                const msg = '该槽位当前无法使用磁铁';
                this.setPlayHint(msg);
                this.showToast(msg);
                this.redrawPlayScene();
                return;
            }
            this.session!.usedPropCount += 1;
            this.session!.stuckShown = false;
            AudioManager.playProp();
            Platform.feedback.vibrate('light');
            const prefix = usedStock ? '消耗库存' : (AdService.mockMode ? '免费领取' : '广告奖励');
            const tip = `${prefix} · 已为 ${res.slotIndex + 1}号槽 吸走 ${res.count} 颗晶核`;
            this.setPlayHint(`磁铁生效：已为 ${res.slotIndex + 1}号槽 吸走 ${res.count} 颗晶核`);
            this.showToast(tip);
            this.refreshPropLabels();
            this.redrawPlayScene();
        };
        if (usedStock) {
            exec();
        } else {
            const quota = GameState.instance.checkAdQuota('prop_magnet');
            if (!quota.ok) {
                this.setMagnetSelectMode(false);
                this.showToast(quota.message || '今日磁吸广告次数已用完');
                this.redrawPlayScene();
                return;
            }
            AdService.showRewardedAd(
                'prop_magnet',
                () => {
                    exec();
                    void ApiClient.claimAdReward({
                        adScene: 'prop_magnet',
                        requestId: ApiClient.genRequestId('ad_mag'),
                        consumeImmediately: true,
                    }).then(() => GameState.instance.refreshFromServer()).catch(() => {});
                },
                (reason) => {
                    this.setMagnetSelectMode(false);
                    if (reason) this.showToast(reason);
                    this.redrawPlayScene();
                }
            );
        }
    }

    private onUseOverclock(): void {
        if (!this.session || this.session.finished || this.session.isTutorial || this.modalLayer.active) return;
        if (this.overclockRequestPending) return;
        if (this.session.overclockActive) {
            this.speedMultiplier = getNextOverclockSpeed(this.speedMultiplier);
            AudioManager.playClick();
            Platform.feedback.vibrate('light');
            this.setPlayHint(`已切换至 ${this.speedMultiplier}× 速（超频增益持续生效）`, 2.0);
            this.refreshSpeedButton();
            return;
        }
        const activeSes = this.session;
        if (!activeSes.sessionId) {
            if (!activeSes.sessionReadyPromise) {
                this.showToast('当前对局会话未就绪');
                return;
            }
            this.overclockRequestPending = true;
            void activeSes.sessionReadyPromise
                .then((resolvedId) => {
                    this.overclockRequestPending = false;
                    if (!resolvedId || this.session !== activeSes || activeSes.finished || this.modalLayer.active) return;
                    this.onUseOverclock();
                })
                .catch(() => {
                    this.overclockRequestPending = false;
                    if (this.session === activeSes && !activeSes.finished) {
                        this.showToast('当前对局会话未就绪');
                    }
                });
            return;
        }
        if (this.magnetSelectMode) {
            this.setMagnetSelectMode(false);
        }

        const gs = GameState.instance;
        const sessionId = this.session.sessionId;
        const applyActivated = (prefix: string): void => {
            if (!this.session || this.session.finished || this.session.sessionId !== sessionId) return;
            this.session.overclockActive = true;
            this.session.usedPropCount += 1;
            this.session.stuckShown = false;
            this.speedMultiplier = 2;
            this.board.setOverclockEarlyRelease(true);
            AudioManager.playProp();
            Platform.feedback.vibrate('light');
            this.setPlayHint('超频已开启：2× 速 · 再点可切 3× / 1×（派空即释槽）', 3.0);
            this.showToast(`${prefix} · 超频已开启（2× 速 · 再点切 3× / 1×）`, 2.4);
            this.refreshPropLabels();
            this.redrawPlayScene();
        };

        if (gs.getBoosterCount('booster_overclock') > 0) {
            this.overclockRequestPending = true;
            void ApiClient.activateBattleBooster(sessionId, 'booster_overclock')
                .then(async () => {
                    applyActivated('消耗库存');
                    await gs.refreshFromServer().catch(() => {});
                    this.refreshPropLabels();
                })
                .catch((err: any) => {
                    this.showToast(err instanceof ApiError ? err.message : '开启超频失败');
                })
                .finally(() => {
                    this.overclockRequestPending = false;
                });
            return;
        }

        const quota = gs.checkAdQuota('booster_overclock');
        if (!quota.ok) {
            this.showToast(quota.message || '今日超频广告次数已用完');
            return;
        }
        AdService.showRewardedAd(
            'booster_overclock',
            () => {
                if (!this.session || this.session.finished || this.session.sessionId !== sessionId) return;
                this.overclockRequestPending = true;
                void ApiClient.claimAdReward({
                    adScene: 'booster_overclock',
                    requestId: ApiClient.genRequestId('ad_oc'),
                    consumeImmediately: true,
                    sessionId,
                })
                    .then(async () => {
                        applyActivated(AdService.mockMode ? '免费领取' : '广告奖励');
                        await gs.refreshFromServer().catch(() => {});
                        this.refreshPropLabels();
                    })
                    .catch((err: any) => {
                        this.showToast(err instanceof ApiError ? err.message : '超频激活失败');
                    })
                    .finally(() => {
                        this.overclockRequestPending = false;
                    });
            },
            (reason) => {
                if (reason) this.showToast(reason);
            }
        );
    }

    private refreshSpeedButton(): void {
        const active = Boolean(this.session?.overclockActive);
        if (this.overclockActiveRing) {
            this.overclockActiveRing.clear();
            if (active && this.gameplayView) {
                const bw = this.gameplayView.layout.propBtnW + 4;
                const bh = this.gameplayView.layout.propBtnH + 4;
                this.overclockActiveRing.strokeColor = new Color(253, 224, 71, 255);
                this.overclockActiveRing.lineWidth = 4;
                this.overclockActiveRing.roundRect(-bw / 2, -bh / 2, bw, bh, 18);
                this.overclockActiveRing.stroke();
            }
        }
        if (this.speedBtnHandle && this.gameplayView) {
            this.gameplayView.setPropIcon(this.speedBtnHandle, getSpeedIconKey(this.speedMultiplier));
            const cnt = GameState.instance.getBoosterCount('booster_overclock');
            this.gameplayView.setPropBadge(
                this.speedBtnHandle,
                resolvePropBadgeState('overclock', { count: cnt })
            );
        }
    }

    private onSlotClick(slotIdx: number): void {
        if (!this.session || this.session.finished || this.modalLayer.active) return;
        if (slotIdx >= this.board.maxSlots) {
            if (this.session.isTutorial) return;
            AudioManager.playClick();
            this.onUseProp('extra_slot');
            return;
        }
        this.onMagnetSlotPick(slotIdx);
    }

    private onMagnetSlotPick(slotIdx: number): void {
        if (!this.magnetSelectMode || !this.session || this.session.finished || this.modalLayer.active) {
            return;
        }
        this.applyMagnetToSlot(slotIdx);
    }

    private onQueueColumnClick(colIdx: number): void {
        if (GameState.instance.phase !== 'playing' || !this.session || this.session.finished || this.modalLayer.active) {
            return;
        }
        if (this.magnetSelectMode) {
            this.setMagnetSelectMode(false);
        }
        const landingDelay = this.gameplayView?.isReady() ? 0.22 * this.speedMultiplier : 0;
        const res = this.board.dispatchFromQueue(colIdx, landingDelay);
        if (res.ok) {
            AudioManager.playDispatch();
            if (this.gameplayView?.isReady() && res.dispatched) {
                this.gameplayView.triggerDispatchAnim(
                    res.dispatched,
                    res.shiftedCols || [],
                    res.revealedMysteryCols || []
                );
            } else {
                this.board.stepStreamDispatch(0.2, this.dockY);
            }
            Platform.feedback.vibrate('light');
            this.refreshPropLabels();
            this.redrawPlayScene();
        } else {
            AudioManager.playFail();
            if (res.reason) {
                this.setPlayHint(res.reason);
            }
        }
    }

    private onUseUndo(): void {
        if (!this.session || this.session.finished) return;
        if (this.magnetSelectMode) {
            this.setMagnetSelectMode(false);
        }
        // 先校验是否真的存在可撤销操作，避免无谓消耗库存或观看视频广告
        if (!this.board.canUndo()) {
            const msg = '还没有可撤销的操作';
            this.setPlayHint(msg);
            this.showToast(msg);
            return;
        }

        const execUndo = (prefix: string): void => {
            if (!this.session || this.session.finished || !this.board.canUndo()) return;
            if (this.board.useUndo()) {
                this.gameplayView?.clearAnimations();
                this.session.stuckShown = false;
                AudioManager.playProp();
                Platform.feedback.vibrate('light');
                const avail = this.board.undoRemaining + GameState.instance.getPropCount('undo');
                this.setPlayHint(`已回溯上一步（可用 ${avail} 次）`);
                this.showToast(prefix ? `${prefix} · 已回溯上一步` : '已回溯上一步');
                this.refreshPropLabels();
                this.redrawPlayScene();
            }
        };

        if (this.board.undoRemaining > 0) {
            execUndo('');
            return;
        }

        if (GameState.instance.consumeProp('undo')) {
            this.board.undoRemaining += 1;
            execUndo('消耗库存');
            return;
        }

        const quota = GameState.instance.checkAdQuota('prop_undo');
        if (!quota.ok) {
            this.showToast(quota.message || '今日回溯广告次数已用完');
            return;
        }
        AdService.showRewardedAd(
            'prop_undo',
            () => {
                if (!this.session || this.session.finished || !this.board.canUndo()) return;
                this.board.undoRemaining += 1;
                execUndo(AdService.mockMode ? '免费领取' : '广告奖励');
                void ApiClient.claimAdReward({
                    adScene: 'prop_undo',
                    requestId: ApiClient.genRequestId('ad_undo'),
                    consumeImmediately: true,
                }).then(() => GameState.instance.refreshFromServer()).then(() => {
                    this.refreshPropLabels();
                }).catch(() => {});
            },
            (reason) => {
                if (reason) this.showToast(reason);
            }
        );
    }

    private onUseProp(prop: PropType): void {
        if (!this.session || this.session.finished) return;
        if (prop === 'magnet') {
            if (this.magnetSelectMode) {
                this.setMagnetSelectMode(false);
                this.showToast('已取消磁铁');
                this.redrawPlayScene();
                return;
            }
            const candidates = this.board.getMagnetCandidateSlotIndices();
            if (candidates.length === 0) {
                const msg = '请先派一台机器人入槽后再使用磁铁';
                this.setPlayHint(msg);
                this.showToast(msg);
                return;
            }
            if (candidates.length === 1) {
                this.applyMagnetToSlot(candidates[0]);
                return;
            }
            this.setMagnetSelectMode(true);
            AudioManager.playClick();
            this.showToast('请点击高亮槽位，仅对该槽位生效');
            this.redrawPlayScene();
            return;
        }

        if (this.magnetSelectMode) {
            this.setMagnetSelectMode(false);
        }

        const adSceneMap = {
            shuffle: 'prop_shuffle',
            extra_slot: 'prop_extra_slot',
        } as const;

        if (prop === 'extra_slot' && this.board.maxSlots >= MAX_DOCK_SLOTS) {
            const msg = `已达到本局最大 ${MAX_DOCK_SLOTS} 个调度槽位`;
            this.setPlayHint(msg);
            this.showToast(msg);
            return;
        }

        const usedStock = GameState.instance.consumeProp(prop);
        const exec = (): void => {
            if (prop === 'shuffle') {
                this.gameplayView?.clearAnimations();
                this.board.useShuffleProp();
                this.setPlayHint('队列已洗牌，急需颜色已调至前排！');
            } else if (prop === 'extra_slot') {
                if (!this.board.useExtraSlotProp()) {
                    if (usedStock) GameState.instance.addProp('extra_slot', 1);
                    const msg = `已达到本局最大 ${MAX_DOCK_SLOTS} 个调度槽位`;
                    this.setPlayHint(msg);
                    this.showToast(msg);
                    return;
                }
                this.setPlayHint(`已扩容至 ${this.board.maxSlots} 个调度槽位！`);
            }
            this.session!.usedPropCount += 1;
            this.session!.stuckShown = false;
            this.board.stepStreamDispatch(0.2, this.dockY);
            AudioManager.playProp();
            Platform.feedback.vibrate('light');
            this.showToast(usedStock ? '消耗库存 · 道具已生效' : `${AdService.mockMode ? '免费领取' : '广告奖励'} · 道具已生效`);
            this.refreshPropLabels();
            this.redrawPlayScene();
        };
        if (usedStock) {
            exec();
        } else {
            const adScene = adSceneMap[prop];
            const quota = GameState.instance.checkAdQuota(adScene);
            if (!quota.ok) {
                this.showToast(quota.message || '今日该道具广告次数已用完');
                return;
            }
            AdService.showRewardedAd(
                adScene,
                () => {
                    exec();
                    void ApiClient.claimAdReward({
                        adScene,
                        requestId: ApiClient.genRequestId(`ad_${prop}`),
                        consumeImmediately: true,
                    }).then(() => GameState.instance.refreshFromServer()).catch(() => {});
                },
                (reason) => {
                    if (reason) this.showToast(reason);
                }
            );
        }
    }

    private refreshPropLabels(): void {
        const gs = GameState.instance;
        const gv = this.gameplayView;
        if (gv && this.undoBtnHandle) {
            const undoTotal = this.board.undoRemaining + gs.getPropCount('undo');
            gv.setPropBadge(this.undoBtnHandle, resolvePropBadgeState('undo', { count: undoTotal }));
        }
        if (gv && this.propButtons.shuffle) {
            const shufCount = gs.getPropCount('shuffle');
            gv.setPropBadge(this.propButtons.shuffle, resolvePropBadgeState('shuffle', { count: shufCount }));
        }
        if (gv && this.propButtons.extra_slot) {
            const extraCount = gs.getPropCount('extra_slot');
            const isMax = this.board.maxSlots >= MAX_DOCK_SLOTS;
            gv.setPropBadge(
                this.propButtons.extra_slot,
                resolvePropBadgeState('extra_slot', { count: extraCount, isMaxSlots: isMax })
            );
        }
        this.refreshSpeedButton();
        if (gv && this.propButtons.magnet) {
            const magCount = gs.getPropCount('magnet');
            gv.setPropBadge(
                this.propButtons.magnet,
                resolvePropBadgeState('magnet', {
                    count: magCount,
                    magnetSelectMode: this.magnetSelectMode,
                })
            );
        }
    }

    private redrawPlayScene(): void {
        if (this.gameplayView && this.gameplayView.isReady()) {
            this.boardGraphics.clear();
            this.dockQueueGraphics.clear();
            for (const lb of this.slotLabels) lb.node.active = false;
            for (const hit of this.slotHitButtons) hit.active = false;
            for (const qhit of this.queueHitButtons) qhit.active = false;
            for (const row of this.queueSubLabels) {
                for (const slb of row) slb.node.active = false;
            }
            for (const dlb of this.queueDepthLabels) dlb.node.active = false;

            this.gameplayView.sync(
                this.board,
                this.magnetSelectMode,
                this.animTime,
                Boolean(this.session?.isTutorial),
                GameState.instance.getPropCount('extra_slot')
            );
            return;
        }

        const sc = this.session ? getSceneById(this.session.sceneId) : SCENES[0];
        this.board.drawBoard(this.boardGraphics, sc.accentHex);
        this.board.drawDockAndQueues(
            this.dockQueueGraphics,
            this.dockY,
            this.queueTopY,
            this.magnetSelectMode,
            this.animTime
        );

        const slotW = 104;
        const slotFontSize = 19;
        const extraStock = GameState.instance.getPropCount('extra_slot');
        const isTutorial = Boolean(this.session?.isTutorial);
        for (let i = 0; i < this.slotLabels.length; i++) {
            const lb = this.slotLabels[i];
            const hit = this.slotHitButtons[i];
            const pos = this.board.getSlotWorldPos(i, this.dockY);

            if (i >= this.board.maxSlots) {
                const lBadge = resolveLockedSlotBadgeState(extraStock, isTutorial);
                if (lBadge.visible) {
                    const isVideo = lBadge.mode === 'video';
                    const bx = pos.x + slotW / 2 - (isVideo ? 22 : 12);
                    const by = pos.y + 38 - 11;
                    this.dockQueueGraphics.fillColor = new Color(234, 88, 12, 255);
                    if (isVideo) {
                        this.dockQueueGraphics.roundRect(bx - 25, by - 11, 50, 22, 11);
                    } else {
                        this.dockQueueGraphics.circle(bx, by, 13);
                    }
                    this.dockQueueGraphics.fill();
                    this.dockQueueGraphics.strokeColor = new Color(255, 255, 255, 235);
                    this.dockQueueGraphics.lineWidth = 1.8;
                    if (isVideo) {
                        this.dockQueueGraphics.roundRect(bx - 25, by - 11, 50, 22, 11);
                    } else {
                        this.dockQueueGraphics.circle(bx, by, 13);
                    }
                    this.dockQueueGraphics.stroke();

                    lb.node.active = true;
                    lb.fontSize = isVideo ? 13 : 16;
                    lb.node.setPosition(bx, by);
                    lb.string = isVideo ? '▶广告' : lBadge.text;
                    lb.color = new Color(255, 255, 255, 255);
                } else {
                    lb.node.active = false;
                }

                if (hit) {
                    const tf = hit.getComponent(UITransform);
                    if (tf) tf.setContentSize(slotW + 4, 82);
                    hit.setPosition(pos.x, pos.y);
                    hit.active = !isTutorial;
                }
                continue;
            }

            const bot = this.board.slots[i];
            if (bot) {
                lb.node.active = true;
                lb.fontSize = slotFontSize;
                lb.node.setPosition(pos.x, pos.y - 20);
                lb.string = `×${bot.remaining}`;
                lb.color = new Color().fromHEX(Colors.textMain);

                if (hit) {
                    const tf = hit.getComponent(UITransform);
                    if (tf) tf.setContentSize(slotW + 4, 82);
                    hit.setPosition(pos.x, pos.y);
                    hit.active = this.magnetSelectMode && bot.dispatchLeft > 0;
                }
            } else {
                lb.node.active = false;
                if (hit) hit.active = false;
            }
        }

        for (let colIdx = 0; colIdx < this.queueHitButtons.length; colIdx++) {
            const hitNode = this.queueHitButtons[colIdx];
            const lb = this.queueFrontLabels[colIdx];
            const q = this.board.queues[colIdx];
            if (q && q.length > 0) {
                const pos = this.board.getQueueItemWorldPos(colIdx, 0, this.queueTopY);
                hitNode.active = true;
                hitNode.setPosition(pos.x, pos.y);
                const front = q[0];
                if (front) {
                    lb.node.setPosition(28, 0);
                    lb.fontSize = 22;
                    lb.string = `×${front.capacity}`;
                    lb.color = new Color().fromHEX(front.linkId > 0 ? '#FDE047' : Colors.textMain);
                } else {
                    lb.node.setPosition(0, 0);
                    lb.fontSize = 16;
                    lb.string = '待联动';
                    lb.color = new Color().fromHEX('#FBBF24');
                }
            } else {
                hitNode.active = false;
            }

            const subRow = this.queueSubLabels[colIdx];
            for (let d = 1; d <= 2; d++) {
                const slb = subRow[d - 1];
                const sub = q && q[d];
                if (sub) {
                    const pos = this.board.getQueueItemWorldPos(colIdx, d, this.queueTopY);
                    slb.node.active = true;
                    slb.node.setPosition(pos.x + 22, pos.y + 1);
                    slb.string = sub.mystery ? '?' : `×${sub.capacity}`;
                    slb.color = new Color().fromHEX(
                        sub.mystery || sub.linkId > 0 ? '#FDE047' : Colors.textMain
                    );
                } else {
                    slb.node.active = false;
                }
            }

            const depthLb = this.queueDepthLabels[colIdx];
            if (q && q.length > 3) {
                const hiddenCount = q.slice(3).filter((it) => it !== null).length;
                if (hiddenCount > 0) {
                    const pos = this.board.getQueueItemWorldPos(colIdx, 2, this.queueTopY);
                    depthLb.node.active = true;
                    // 紧贴第 3 排底缘低调显示（不再另占一整行明黄文字）
                    depthLb.node.setPosition(pos.x, pos.y - 24);
                    depthLb.string = `+${hiddenCount}`;
                } else {
                    depthLb.node.active = false;
                }
            } else {
                depthLb.node.active = false;
            }
        }
    }

    private handlePlayVictory(): void {
        if (!this.session || this.session.finished) return;
        this.session.finished = true;
        this.gameplayView?.clearAnimations();

        const ses = this.session;
        AudioManager.playVictory();
        Platform.feedback.vibrate('light');

        const penalty = ses.usedPropCount + (ses.usedRevive ? 1 : 0);
        const stars = penalty === 0 ? 3 : penalty === 1 ? 2 : 1;
        const highEfficiency = this.board.slots.filter((s) => s === null).length >= 1;
        const prevEndlessUnlocked = GameState.instance.isEndlessUnlocked();
        const token = ++this.winSettleToken;

        // 教学关：立即完成并回首页，云结算在后台串行执行
        if (ses.isTutorial) {
            const gs = GameState.instance;
            gs.completeTutorial();
            if (this.tutorialPointerNode) this.tutorialPointerNode.active = false;
            this.showHome();
            this.showStoryModal();
            this.showToast('教学完成！欢迎加入星河奇兵', 2.8);
            this.enqueueVictorySettle(ses, stars, highEfficiency, token, prevEndlessUnlocked);
            return;
        }

        // 同步段：立即弹出通关弹窗，奖励文案先占位，不等云端结算
        const modal = this.showVictoryModal(ses, stars, null, prevEndlessUnlocked);
        this.enqueueVictorySettle(ses, stars, highEfficiency, token, prevEndlessUnlocked, modal);
    }

    /** 后台串行结算；返回后原地回填弹窗奖励文案，不重复弹窗 */
    private enqueueVictorySettle(
        ses: PlaySession,
        stars: number,
        highEfficiency: boolean,
        token: number,
        prevEndlessUnlocked: boolean,
        initialPanel?: Node
    ): void {
        void this.settleGate.enqueue(async () => {
            let settle: any = null;
            const sessionId = ses.sessionId || (ses.sessionReadyPromise ? await ses.sessionReadyPromise.catch(() => undefined) : undefined);
            if (sessionId) {
                try {
                    settle = await ApiClient.finishBattle({
                        sessionId,
                        result: 'won',
                        stars,
                        usedRevive: ses.usedRevive,
                        usedPropCount: ses.usedPropCount,
                        highEfficiency,
                    });
                } catch (err: any) {
                    this.showToast(err instanceof ApiError ? err.message : '结算同步失败，请稍后刷新', 2.8);
                }
            }
            this.refreshHudAfterBackgroundSettle();
            const gs = GameState.instance;
            Platform.rank.syncScore({
                maxLevel: gs.save.maxClearedLevel,
                totalStars: gs.getTotalStars(),
                totalCores: gs.cores,
                bestWave: gs.save.endlessBestWave,
            });

            if (this.winSettleToken !== token || !this.modalLayer.active) return;
            if (initialPanel && this.activeWinPanel !== initialPanel) return;

            if (ses.mode === 'event') {
                this.showVictoryModal(ses, stars, settle, prevEndlessUnlocked);
                return;
            }

            if (ses.mode === 'endless') {
                const drops: Array<{ materialId: string; name: string; quantity: number }> = settle?.materialsDropped ?? [];
                if (drops.length > 0) {
                    this.showVictoryModal(ses, stars, settle, prevEndlessUnlocked);
                    return;
                }
                const label = (
                    initialPanel?.getChildByName('WinEndlessDescBox')?.getChildByName('WinEndlessDesc')
                    || initialPanel?.getChildByName('WinEndlessDesc')
                )?.getComponent(Label);
                if (label && label.isValid) {
                    label.string = settle
                        ? `成功回收「${ses.patternName}」\n奖励：+${settle.coresAwarded ?? 0} 晶核${settle.overclockApplied ? ' · 超频掉率+20%' : ''}\n累计征服：${gs.save.endlessBestWave} 裂隙`
                        : `成功回收「${ses.patternName}」\n结算同步失败，请稍后刷新`;
                }
                return;
            }

            const drops: Array<{ materialId: string; name: string; quantity: number }> = settle?.materialsDropped ?? [];
            if (drops.length > 0) {
                // 有掉落：补齐缩略图与掉落区（仅一次布局扩展，不重弹遮罩）
                this.showVictoryModal(ses, stars, settle, prevEndlessUnlocked);
                return;
            }
            const detailLb = (
                initialPanel?.getChildByName('WinDetailBox')?.getChildByName('WinDetail')
                || initialPanel?.getChildByName('WinDetail')
            )?.getComponent(Label);
            if (detailLb && detailLb.isValid) {
                detailLb.string = settle
                    ? this.formatVictoryRewardLines(ses, stars, settle, prevEndlessUnlocked)
                    : '结算同步失败，请稍后刷新';
            }
        }).catch(() => {});
    }

    private formatVictoryRewardLines(
        ses: PlaySession,
        stars: number,
        settle: any,
        prevEndlessUnlocked: boolean
    ): string {
        const gs = GameState.instance;
        const coresAwarded = settle?.coresAwarded ?? 0;
        const firstClearBonus = settle?.firstClearBonus ?? 0;
        const drops: Array<{ name: string; quantity: number }> = settle?.materialsDropped ?? [];
        const pityUpdates: Array<{ materialId?: string; name: string; nextChance: number; guaranteedIn: number }> = settle?.pityUpdates ?? [];
        const lines = [
            `晶核奖励：+${coresAwarded}${firstClearBonus > 0 ? `（含首通 +${firstClearBonus}）` : ''}${settle?.overclockApplied ? ' · 超频掉率+20%' : ''}`,
        ];
        if (drops.length > 0) {
            lines.push(`掉落材料：${drops.map((d) => `${d.name}×${d.quantity}`).join('、')}`);
        } else if (pityUpdates.length > 0) {
            const p = pityUpdates.find((it) => it.materialId && it.materialId !== 'pool_common') || pityUpdates[0];
            const sig = getDropSignalHint(p.nextChance);
            lines.push(`探测进度：${p.name} · ${sig.hintText}`);
        }
        if (!prevEndlessUnlocked && gs.isEndlessUnlocked()) {
            lines.push('已解锁【无尽裂隙】高难模式！');
        }
        return lines.join('\n');
    }

    /** 构造/更新通关弹窗；settle 为空时奖励区显示占位，不阻塞交互 */
    private showVictoryModal(
        ses: PlaySession,
        stars: number,
        settle: any,
        prevEndlessUnlocked: boolean
    ): Node {
        const gs = GameState.instance;
        const settlePending = settle === null;

        if (ses.mode === 'event') {
            const evRes = settle?.eventResolution;
            const restored: Array<{ itemType: string; itemId: string; quantity: number }> = evRes?.restoredMaterials ?? [];
            const rewardMats: Array<{ materialId: string; name: string; quantity: number }> = evRes?.rewardMaterials ?? [];
            const cardItems: Array<{ materialId: string; name: string; quantity: number }> = [
                ...rewardMats,
                ...restored.map((rm) => ({
                    materialId: rm.itemId,
                    name: `${getMaterialDef(rm.itemId)?.name || rm.itemId}(追回)`,
                    quantity: rm.quantity,
                })),
            ];
            const hasCards = cardItems.length > 0;
            const panelH = hasCards ? 576 : 444;
            const finishAndGoHome = () => {
                this.closeModal();
                void this.settleGate.waitPending().then(async () => {
                    await gs.refreshFromServer().catch(() => {});
                    this.refreshHomeHUD();
                });
                this.showHome();
            };
            const panel = this.clearAndShowModal(
                560,
                panelH,
                settle?.eventExpired ? '危机已自动结束' : '危机已解除！',
                settle?.eventExpired ? Colors.secondary : '#34D399',
                finishAndGoHome
            );
            if (hasCards) {
                this.createDroppedMaterialCards('WinEventDropCards', panel, cardItems, 114);
            }
            const lines: string[] = [];
            if (settlePending) {
                lines.push(`已完成「${ses.eventTitle || '深空危机'}」抢修任务`);
                lines.push('正在同步修复结算…');
            } else if (settle?.eventExpired) {
                lines.push('危机已过有效期自动结束');
                lines.push('未扣除任何晶核或材料');
            } else if (evRes) {
                lines.push(`已解除【${evRes.eventTitle || ses.eventTitle || '深空危机'}】`);
                const spentParts: string[] = [];
                if (evRes.coresSpent > 0) spentParts.push(`${evRes.coresSpent} 晶核`);
                for (const m of evRes.materialsSpent || []) {
                    spentParts.push(`${getMaterialDef(m.itemId)?.name || m.itemId}×${m.quantity}`);
                }
                if (spentParts.length > 0) lines.push(`消耗修复：${spentParts.join('、')}`);
                if (restored.length > 0) {
                    const rStr = restored.map((m) => `${getMaterialDef(m.itemId)?.name || m.itemId}×${m.quantity}`).join('、');
                    lines.push(`追回物资：${rStr}`);
                }
                const gainParts: string[] = [];
                if (evRes.coresAwarded > 0) gainParts.push(`+${evRes.coresAwarded} 晶核`);
                if (rewardMats.length > 0) {
                    gainParts.push(rewardMats.map((m) => `${m.name}×${m.quantity}`).join('、'));
                }
                if (gainParts.length > 0) lines.push(`修复回报：${gainParts.join(' · ')}`);
            } else {
                lines.push(`已完成「${ses.eventTitle || '深空危机'}」`);
                lines.push('结算同步失败，请稍后返回刷新');
            }
            const descH = hasCards ? 148 : 164;
            const descBox = createUINode('WinEventDescBox', panel, 496, descH);
            descBox.setPosition(0, hasCards ? -58 : 32);
            drawRoundRect(descBox, 496, descH, 16, '#071024E0', '#334155', 1.6);
            const descLb = createLabel(
                'WinEventDesc',
                descBox,
                lines.join('\n'),
                18,
                Colors.textMain,
                false,
                464,
                descH - 18,
                true
            );
            descLb.lineHeight = 28;

            createButton(
                'EventCompleteBtn',
                panel,
                '完成修复',
                392,
                74,
                Colors.primary,
                Colors.textMain,
                25,
                finishAndGoHome,
                '#FFD08A',
                'btn_primary',
                'home'
            ).node.setPosition(0, hasCards ? -212 : -134);

            this.activeWinPanel = panel;
            return panel;
        }

        if (ses.mode === 'endless') {
            const coresAwarded = settle?.coresAwarded ?? 0;
            const drops: Array<{ materialId: string; name: string; quantity: number }> = settle?.materialsDropped ?? [];
            const hasDrops = drops.length > 0;
            const panelH = hasDrops ? 668 : 496;
            const panel = this.clearAndShowModal(
                560,
                panelH,
                '裂隙征服成功！',
                Colors.purple,
                () => this.navigateBack()
            );

            if (hasDrops) {
                this.createDroppedMaterialCards('WinEndlessDropCards', panel, drops, 162);
            }

            const dropText = hasDrops
                ? `\n掉落材料：${drops.map((d) => `${d.name}×${d.quantity}`).join('、')}`
                : '';
            const descBox = createUINode('WinEndlessDescBox', panel, 496, hasDrops ? 142 : 122);
            descBox.setPosition(0, hasDrops ? -6 : 102);
            drawRoundRect(descBox, 496, hasDrops ? 142 : 122, 16, '#071024E0', '#334155', 1.6);

            const descLb = createLabel(
                'WinEndlessDesc',
                descBox,
                settlePending
                    ? `成功回收「${ses.patternName}」\n奖励结算中…`
                    : `成功回收「${ses.patternName}」\n奖励：+${coresAwarded} 晶核${settle?.overclockApplied ? ' · 超频掉率+20%' : ''}${dropText}\n累计征服：${gs.save.endlessBestWave} 裂隙`,
                20,
                Colors.textMain,
                false,
                464,
                hasDrops ? 126 : 106,
                true
            );
            descLb.lineHeight = 29;

            const nextBtnY = hasDrops ? -134 : -14;
            const actionRowY = hasDrops ? -214 : -98;
            const clubY = hasDrops ? -276 : -168;

            createButton('NextWaveBtn', panel, '返回无尽裂隙', 392, 74, Colors.primary, Colors.textMain, 25, () => {
                if (this.router.previous()?.page === 'endless') {
                    this.navigateBack();
                } else {
                    this.showEndlessPage();
                }
            }, '#FFD08A', 'btn_primary', 'infinity').node.setPosition(0, nextBtnY);

            if (Platform.caps.share) {
                createButton('WinEndlessShareBtn', panel, '分享战绩', 210, 54, Colors.success, Colors.textMain, 20, () => {
                    this.onShareClick('win');
                }, '#6EE7B7', 'btn_success', 'share').node.setPosition(-116, actionRowY);

                createButton('BackHomeBtn', panel, '返回首页', 210, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
                    this.showHome();
                }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(116, actionRowY);
            } else {
                createButton('BackHomeBtn', panel, '返回首页', 260, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
                    this.showHome();
                }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(0, actionRowY);
            }

            if (Platform.caps.communityPost) {
                this.createUnderlinedLinkButton('WinEndlessGameClubBtn', panel, Platform.caps.communityPostLabel, 200, 40, () => {
                    this.onGameClubClick('win');
                }).setPosition(0, clubY);
            }
            this.activeWinPanel = panel;
            return panel;
        }

            const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
            const drops: Array<{ materialId: string; name: string; quantity: number }> = settle?.materialsDropped ?? [];
            const hasDrops = drops.length > 0;
            const rewardLines = settlePending
                ? ['奖励结算中…']
                : this.formatVictoryRewardLines(ses, stars, settle, prevEndlessUnlocked).split('\n');

            const curScene = getSceneForLevel(ses.levelOrWave);
            const artPattern = this.resolveStageArtPattern(ses.mode, ses.levelOrWave);
            const msInfo = this.buildVictoryMilestoneProgress(curScene.id, ses.levelOrWave, stars);

            // 星域全通引导判定：本地可算、不依赖 settle 数据，有掉落重建弹窗后引导条仍在
            const guide = this.resolveVictorySceneGuide(ses);
            const guideActive = guide.kind !== 'none';

            // 显式垂直游标排版：确保 4 种组合（有/无掉落 × 有/无引导）在短屏与标准屏均无重叠裁剪
            const panelW = 576;
            const hasClub = Boolean(Platform.caps.communityPost);
            const headerH = 98;
            const topHeroH = hasDrops ? 96 : 118;
            const guideBlockH = guideActive ? (hasDrops ? 46 : 50) + 8 : 0;
            const dropSectionH = hasDrops ? 26 + 8 + 152 + 10 : 0;
            const detailH = hasDrops ? 76 : 90;
            const msBarH = 42;
            const mainBtnH = hasDrops ? 66 : 70;
            const actionRowH = hasDrops ? 50 : 54;
            const clubRowH = hasClub ? 36 : 0;
            const rawPanelH =
                headerH + topHeroH + 10 + guideBlockH + dropSectionH + detailH + 8 + msBarH + 12 + mainBtnH + 12 + actionRowH + (hasClub ? 8 + clubRowH : 0) + 22;
            const panelH = this.clampModalHeight(rawPanelH);

            const panel = this.clearAndShowModal(
                panelW,
                panelH,
                `第 ${ses.levelOrWave} 关通关！`,
                stars === 3 ? Colors.warning : stars === 2 ? Colors.success : '#FB923C',
                () => this.navigateBack()
            );

            let cursorY = panelH / 2 - headerH;

            // 顶部：像素画成品缩略图（左）+ 星级与「已还原」（右）
            const heroCenterY = cursorY - topHeroH / 2;
            const thumbSize = hasDrops ? 82 : 104;
            if (artPattern) {
                this.createVictoryThumbnail('WinArtThumb', panel, thumbSize, artPattern)
                    .setPosition(-172, heroCenterY);
                const starLb = createLabel('WinStars', panel, starStr, hasDrops ? 38 : 44, Colors.warning, true, 320, 46);
                starLb.horizontalAlign = Label.HorizontalAlign.LEFT;
                starLb.node.setPosition(56, heroCenterY + (hasDrops ? 14 : 18));
                const artLbl = createLabel('WinArtName', panel, `已还原：${ses.patternName}`, 17, '#BAE6FD', true, 320, 28);
                artLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                artLbl.node.setPosition(56, heroCenterY - (hasDrops ? 20 : 24));
            } else {
                createLabel('WinStars', panel, starStr, 44, Colors.warning, true, 400, 52).node.setPosition(0, heroCenterY);
            }
            cursorY -= topHeroH + 10;

            // 引导条（星域全通）
            if (guideActive && guide.nextSceneId) {
                const targetScene = getSceneById(guide.nextSceneId as SceneId);
                const gH = hasDrops ? 46 : 50;
                const guideBox = createUINode('WinSceneGuideBox', panel, 504, gH);
                guideBox.setPosition(0, cursorY - gH / 2);
                drawRoundRect(guideBox, 504, gH, 14, '#0B1C42E8', targetScene.accentHex, 2);
                this.bindHomeIcon(guideBox, 'WinSceneGuideIcon', 'icon_planet', 22, 'planet', targetScene.accentHex, '#E0F2FE')
                    .setPosition(-218, 0);
                const guideLbl = createLabel('WinSceneGuideLbl', guideBox, guide.bannerText, 17, '#F8FAFC', true, 424, 28);
                guideLbl.node.setPosition(16, 0);
                cursorY -= gH + 8;
            }

            // 掉落材料区
            if (hasDrops) {
                createLabel(
                    'WinCollectTitle',
                    panel,
                    `获得掉落材料（${drops.length} 种）`,
                    20,
                    '#FEF08A',
                    true,
                    504,
                    26
                ).node.setPosition(0, cursorY - 13);
                cursorY -= 26 + 8;
                this.createDroppedMaterialCards('WinDropCards', panel, drops, cursorY - 76);
                cursorY -= 152 + 10;
            }

            // 奖励详情框
            const detailBox = createUINode('WinDetailBox', panel, 504, detailH);
            detailBox.setPosition(0, cursorY - detailH / 2);
            drawRoundRect(detailBox, 504, detailH, 14, '#071024E0', '#334155', 1.5);
            const detailLb = createLabel(
                'WinDetail',
                detailBox,
                rewardLines.join('\n'),
                hasDrops ? 16 : 17,
                Colors.textSub,
                false,
                476,
                detailH - 12,
                true
            );
            detailLb.lineHeight = hasDrops ? 23 : 26;
            cursorY -= detailH + 8;

            // 星域征服宝箱进度条（20★ / 40★ / 60★）
            const msBox = createUINode('WinMilestoneBar', panel, 504, msBarH);
            msBox.setPosition(0, cursorY - msBarH / 2);
            drawRoundRect(msBox, 504, msBarH, 12, '#0B1733E8', msInfo.hasClaimable ? '#FDE047' : '#334155', msInfo.hasClaimable ? 1.8 : 1.3);
            const msTxt = createLabel(
                'WinMilestoneTxt',
                msBox,
                msInfo.text,
                15,
                msInfo.hasClaimable ? '#FEF08A' : '#CBD5E1',
                true,
                476,
                22
            );
            msTxt.node.setPosition(0, 7);
            const trkW = 468;
            const trkH = 8;
            const trk = createUINode('WinMilestoneTrack', msBox, trkW, trkH);
            trk.setPosition(0, -10);
            drawRoundRect(trk, trkW, trkH, 4, '#060E22', '#1E3A5F', 1);
            if (msInfo.ratio > 0) {
                const fw = Math.max(10, Math.round(trkW * Math.min(1, msInfo.ratio)));
                const fill = createUINode('WinMilestoneFill', trk, fw, trkH);
                fill.setPosition(-trkW / 2 + fw / 2, 0);
                drawRoundRect(fill, fw, trkH, 4, msInfo.hasClaimable ? '#FACC15' : '#38BDF8');
            }
            cursorY -= msBarH + 12;

            const nextBtnY = cursorY - mainBtnH / 2;
            cursorY -= mainBtnH + 12;
            const actionRowY = cursorY - actionRowH / 2;
            cursorY -= actionRowH + 8;
            const clubY = cursorY - clubRowH / 2;

            const isNonMainlineJump = !gs.isLevelSequential(ses.levelOrWave);
            const mainlineLv = gs.save.currentLevel;
            let nextLv = ses.levelOrWave + 1;
            if (!isNonMainlineJump && ses.levelOrWave === mainlineLv) {
                while (nextLv <= curScene.endLevel && nextLv < TOTAL_CAMPAIGN_LEVELS && gs.isLevelCleared(nextLv)) {
                    nextLv += 1;
                }
            }
            const hasNext = isNonMainlineJump ? true : ses.levelOrWave < TOTAL_CAMPAIGN_LEVELS;
            if (isNonMainlineJump) {
                this.scheduleStagePrewarm(() => prewarmCampaignStage(mainlineLv, gs.getLevelClearCount(mainlineLv)));
                createButton('ReturnStarMapBtn', panel, '返回星域', 392, 74, Colors.primary, Colors.textMain, 26, () => {
                    this.closeModal();
                    this.navigateReplace({ page: 'starmap', focusSceneId: curScene.id });
                }, '#FFD08A', 'btn_primary', 'planet').node.setPosition(0, nextBtnY);

                createButton('WinMainlineBtn', panel, `主线第 ${mainlineLv} 关`, 210, 54, Colors.secondary, Colors.textMain, 18, () => {
                    this.startCampaignLevel(mainlineLv);
                }, Colors.cardBorder, 'btn_secondary', 'play').node.setPosition(-116, actionRowY);
                createButton('WinHomeBtn', panel, '返回首页', 210, 54, Colors.slotEmpty, Colors.textMain, 18, () => {
                    this.showHome();
                }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(116, actionRowY);

                if (Platform.caps.share) {
                    this.createUnderlinedLinkButton('WinShareLink', panel, '分享战绩', 120, 40, () => {
                        this.onShareClick('win');
                    }).setPosition(-116, clubY);
                }
                if (Platform.caps.communityPost) {
                    this.createUnderlinedLinkButton('WinGameClubBtn', panel, Platform.caps.communityPostLabel, 200, 40, () => {
                        this.onGameClubClick('win');
                    }).setPosition(Platform.caps.share ? 116 : 0, clubY);
                }
            } else if (hasNext) {
                this.scheduleStagePrewarm(() => prewarmCampaignStage(nextLv, gs.getLevelClearCount(nextLv)));
                if (guideActive && guide.nextSceneId) {
                    // 全通引导：主按钮「前往星域」，续打路径下沉次按钮行
                    const targetSceneId = guide.nextSceneId as SceneId;
                    createButton('NextLvBtn', panel, guide.buttonText, 392, 74, Colors.primary, Colors.textMain, 26, () => {
                        this.gotoStarMapForSceneGuide(targetSceneId);
                    }, '#FFD08A', 'btn_primary', 'planet').node.setPosition(0, nextBtnY);

                    createButton('WinContinueBtn', panel, `继续第 ${nextLv} 关`, 210, 54, Colors.secondary, Colors.textMain, 18, () => {
                        this.startCampaignLevel(nextLv);
                    }, Colors.cardBorder, 'btn_secondary', 'play').node.setPosition(-116, actionRowY);
                    createButton('WinHomeBtn', panel, '返回首页', 210, 54, Colors.slotEmpty, Colors.textMain, 18, () => {
                        this.showHome();
                    }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(116, actionRowY);

                    if (Platform.caps.share) {
                        this.createUnderlinedLinkButton('WinShareLink', panel, '分享战绩', 120, 40, () => {
                            this.onShareClick('win');
                        }).setPosition(-116, clubY);
                    }
                    if (Platform.caps.communityPost) {
                        this.createUnderlinedLinkButton('WinGameClubBtn', panel, Platform.caps.communityPostLabel, 200, 40, () => {
                            this.onGameClubClick('win');
                        }).setPosition(Platform.caps.share ? 116 : 0, clubY);
                    }
                } else {
                    createButton('NextLvBtn', panel, `第 ${nextLv} 关`, 392, 74, Colors.primary, Colors.textMain, 26, () => {
                        this.startCampaignLevel(nextLv);
                    }, '#FFD08A', 'btn_primary', 'play').node.setPosition(0, nextBtnY);

                    if (Platform.caps.share) {
                        createButton('WinShareBtn', panel, '分享战绩', 210, 54, Colors.success, Colors.textMain, 20, () => {
                            this.onShareClick('win');
                        }, '#6EE7B7', 'btn_success', 'share').node.setPosition(-116, actionRowY);

                        createButton('WinHomeBtn', panel, '返回首页', 210, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
                            this.showHome();
                        }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(116, actionRowY);
                    } else {
                        createButton('WinHomeBtn', panel, '返回首页', 260, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
                            this.showHome();
                        }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(0, actionRowY);
                    }

                    if (Platform.caps.communityPost) {
                        this.createUnderlinedLinkButton('WinGameClubBtn', panel, Platform.caps.communityPostLabel, 200, 40, () => {
                            this.onGameClubClick('win');
                        }).setPosition(0, clubY);
                    }
                }
            } else {
                createButton('AllClearBtn', panel, '进入无尽裂隙', 392, 74, Colors.purple, Colors.textMain, 26, () => {
                    this.onEndlessEntryClick();
                }, '#E9D5FF', 'btn_purple', 'infinity').node.setPosition(0, nextBtnY);

                if (Platform.caps.share) {
                    createButton('WinShareBtn', panel, '分享战绩', 210, 54, Colors.success, Colors.textMain, 20, () => {
                        this.onShareClick('win');
                    }, '#6EE7B7', 'btn_success', 'share').node.setPosition(-116, actionRowY);

                    createButton('WinHomeBtn', panel, '返回首页', 210, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
                        this.showHome();
                    }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(116, actionRowY);
                } else {
                    createButton('WinHomeBtn', panel, '返回首页', 260, 54, Colors.slotEmpty, Colors.textMain, 20, () => {
                        this.showHome();
                    }, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(0, actionRowY);
                }

                if (Platform.caps.communityPost) {
                    this.createUnderlinedLinkButton('WinGameClubBtn', panel, Platform.caps.communityPostLabel, 200, 40, () => {
                        this.onGameClubClick('win');
                    }).setPosition(0, clubY);
                }
            }

            this.activeWinPanel = panel;
            return panel;
        }

    /**
     * 战役通关弹窗的星域全通引导判定。
     * 本局首通时服务端尚未回包，按「已通关数 + (本关是否已通 ? 0 : 1)」推算，弹窗不等网络。
     */
    private resolveVictorySceneGuide(ses: PlaySession): SceneGuideDecision {
        const gs = GameState.instance;
        const scene = getSceneForLevel(ses.levelOrWave);
        const clearedCount = gs.getSceneClearedCount(scene.id) + (gs.isLevelCleared(ses.levelOrWave) ? 0 : 1);
        const nextScene = SCENES[scene.index + 1];
        return resolveSceneCompleteGuide({
            mode: ses.mode,
            level: ses.levelOrWave,
            isTutorial: Boolean(ses.isTutorial),
            sceneClearedCount: clearedCount,
            levelsPerScene: LEVELS_PER_SCENE,
            hasNextScene: Boolean(nextScene),
            nextSceneId: nextScene ? nextScene.id : null,
            nextSceneName: nextScene ? nextScene.name : '',
            nextSceneUnlocked: nextScene ? gs.isSceneUnlocked(nextScene.id) : false,
        });
    }

    /** 通关弹窗「前往星域」：替换栈顶跳星图并预约一次性解锁动画（返回精准回到进局前页面） */
    private gotoStarMapForSceneGuide(sceneId: SceneId): void {
        this.closeModal();
        this.pendingStarMapUnlockFx = { sceneId };
        this.navigateReplace({ page: 'starmap', focusSceneId: sceneId });
    }

    /**
     * 绘制通关结算弹窗里的实际掉落材料 16×16 像素画卡片（支持 1 件居中大卡 / 多件横向等距并排）。
     */
    private createDroppedMaterialCards(
        name: string,
        parent: Node,
        drops: Array<{ materialId: string; name: string; quantity: number }>,
        centerY: number
    ): Node {
        const count = Math.min(3, drops.length);
        const cardW = count === 1 ? 196 : count === 2 ? 192 : 156;
        const cardH = count === 1 ? 156 : 148;
        const gap = count === 1 ? 0 : count === 2 ? 22 : 14;
        const iconSize = count === 1 ? 92 : count === 2 ? 78 : 66;
        const totalW = count * cardW + Math.max(0, count - 1) * gap;

        const container = createUINode(name, parent, totalW, cardH);
        container.setPosition(0, centerY);

        for (let i = 0; i < count; i++) {
            const d = drops[i];
            const matDef = getMaterialDef(d.materialId);
            const qCol = getQualityColor(matDef?.quality ?? 'common');
            const qLabel = getQualityLabel(matDef?.quality ?? 'common');
            const cx = -totalW / 2 + cardW / 2 + i * (cardW + gap);

            const card = createUINode(`${name}_${i}`, container, cardW, cardH);
            card.setPosition(cx, 0);
            drawRoundRect(card, cardW, cardH, 16, '#122248F5', qCol, 2.4);

            createMaterialIconNode(`${name}_Icon_${i}`, card, d.materialId, iconSize, {
                quality: matDef?.quality ?? 'common',
                showGlow: true,
                badgeText: `×${d.quantity}`,
            }).setPosition(0, 18);

            createLabel(
                `${name}_Name_${i}`,
                card,
                d.name,
                count === 1 ? 18 : 15,
                '#F8FAFC',
                true,
                cardW - 14,
                24
            ).node.setPosition(0, -cardH / 2 + 34);

            createLabel(
                `${name}_Q_${i}`,
                card,
                qLabel,
                13,
                qCol,
                true,
                cardW - 14,
                18
            ).node.setPosition(0, -cardH / 2 + 14);
        }

        return container;
    }

    /**
     * 解析本关像素画成品数据（普通关取 PixelArtLibrary，第 10/20 关守关优先取 LargeArtLibrary）。
     */
    private resolveStageArtPattern(
        mode: PlayMode,
        levelOrWave: number
    ): Pick<PixelArtLevelDef, 'grid' | 'palette'> | null {
        if (mode !== 'campaign') return null;
        if (levelOrWave > 0 && levelOrWave % 10 === 0) {
            return getBossLargeArt(levelOrWave) || getCampaignLevel(levelOrWave);
        }
        return getCampaignLevel(levelOrWave);
    }

    /**
     * 本地推算本关通关后的星域征服宝箱进度（不等待结算回包）。
     */
    private buildVictoryMilestoneProgress(
        sceneId: SceneId,
        level: number,
        stars: number
    ): { text: string; ratio: number; hasClaimable: boolean } {
        const gs = GameState.instance;
        const ms = gs.getSceneMilestone(sceneId);
        const maxStars = SCENE_MILESTONE_TIERS[SCENE_MILESTONE_TIERS.length - 1];
        const prevLvStars = gs.save.levelStars[level] || 0;
        const estStars = Math.min(maxStars, ms.stars + Math.max(0, stars - prevLvStars));
        const hasClaimable = ms.tiers.some((t) => t.status === 'claimable' || (t.status === 'locked' && estStars >= t.targetStars));
        const nextTier = SCENE_MILESTONE_TIERS.find((t) => estStars < t);
        if (hasClaimable) {
            return {
                text: `星域征服 ${estStars}/${maxStars}★ · 征服宝箱可前往星图领取！`,
                ratio: estStars / maxStars,
                hasClaimable: true,
            };
        }
        if (nextTier !== undefined) {
            return {
                text: `星域征服 ${estStars}/${maxStars}★ · 再补 ${nextTier - estStars}★ 领 ${nextTier}★ 宝箱`,
                ratio: estStars / maxStars,
                hasClaimable: false,
            };
        }
        return {
            text: `星域征服 ${estStars}/${maxStars}★ · 本星域已全部征服！`,
            ratio: 1,
            hasClaimable: false,
        };
    }

    /**
     * 绘制通关结算弹窗里的本关像素画缩略图（与关卡列表 WorldMapView.drawPixelArt 已通关节点完全一致：剔除主导背景字符，仅绘纯净前景像素）
     */
    private createVictoryThumbnail(
        name: string,
        parent: Node,
        frameSize: number,
        pattern: Pick<PixelArtLevelDef, 'grid' | 'palette'>
    ): Node {
        const node = createUINode(name, parent, frameSize + 24, frameSize + 24);
        const g = node.addComponent(Graphics);
        const half = frameSize / 2;
        const gold = new Color().fromHEX('#FBBF24');

        // 柔和金晕底框（与已通关关卡节点同风格）
        g.fillColor = new Color(gold.r, gold.g, gold.b, 38);
        g.roundRect(-half - 7, -half - 7, frameSize + 14, frameSize + 14, 18);
        g.fill();

        // 深蓝展框底板
        g.fillColor = new Color().fromHEX('#1E3A5FF0');
        g.roundRect(-half, -half, frameSize, frameSize, 14);
        g.fill();

        // 统计四条外边界出现最多的主导背景字符并跳过（与 WorldMapView.drawPixelArt 一致）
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

        const artSize = frameSize - 26;
        const cell = artSize / Math.max(rows, cols);
        const x0 = -artSize / 2;
        const y0 = artSize / 2;
        const pad = 0.25;

        for (let r = 0; r < rows; r++) {
            const rowStr = pattern.grid[r];
            for (let c = 0; c < cols; c++) {
                const ch = rowStr[c];
                if (ch === bgSym) continue;
                g.fillColor = new Color().fromHEX(pattern.palette[ch] || '#FFFFFF');
                g.rect(x0 + c * cell, y0 - (r + 1) * cell, cell + pad, cell + pad);
                g.fill();
            }
        }

        // 金色圆角边框
        g.strokeColor = gold;
        g.lineWidth = 3;
        g.roundRect(-half, -half, frameSize, frameSize, 14);
        g.stroke();

        return node;
    }

    private buildShareTitle(kind: 'win' | 'fail'): string {
        const ses = this.session;
        if (!ses) return '《星河奇兵》收集晶核，建设基地，探索深空星域！';
        const gs = GameState.instance;
        if (kind === 'win') {
            return ses.mode === 'endless'
                ? `我在《星河奇兵》无尽裂隙打通第${ses.levelOrWave}波，最高纪录第${gs.save.endlessBestWave}波！`
                : `我已通关《星河奇兵》第${ses.levelOrWave}关「${ses.patternName}」，回收${this.board.totalWork}颗晶核！`;
        }
        return ses.mode === 'endless'
            ? `我在《星河奇兵》无尽裂隙第${ses.levelOrWave}波槽位满了，快来替我一战！`
            : `卡在《星河奇兵》第${ses.levelOrWave}关「${ses.patternName}」了，谁能来帮我破局？`;
    }

    private onShareClick(kind: 'win' | 'fail'): void {
        if (!this.session) return;
        const ses = this.session;
        const isWin = kind === 'win';
        const title = this.buildShareTitle(kind);
        const imageUrl = isWin ? SHARE_IMAGES.win : SHARE_IMAGES.fail;
        const query = `mode=${ses.mode}&lv=${ses.levelOrWave}&from=${kind}`;

        const res = Platform.share.shareMessage({ kind, title, imageUrl, query });
        if (res.message) {
            this.showToast(res.message);
        }
    }

    private onGameClubClick(kind: 'win' | 'fail'): void {
        if (!this.session) return;
        const isWin = kind === 'win';
        const title = this.buildShareTitle(kind);
        const imageSrc = isWin ? SHARE_IMAGES.win : SHARE_IMAGES.fail;
        const imageDestName = isWin ? 'gc_share_win.jpg' : 'gc_share_fail.jpg';

        Platform.share.shareToCommunity({
            imageSrc,
            imageDestName,
            title,
            content: DEFAULT_COMMUNITY_CONTENT,
        }).then((res) => {
            this.showToast(res.message, res.status === 'error' ? 2.8 : 2.2);
        });
    }

    private createUnderlinedLinkButton(
        name: string,
        parent: Node,
        text: string,
        width: number,
        height: number,
        onClick: () => void,
        colorHex = '#7DD3FC'
    ): Node {
        const node = createUINode(name, parent, width, height);
        const fontSize = 21;
        const lb = createLabel(`${name}_Label`, node, text, fontSize, colorHex, true, width, height - 6);
        lb.node.setPosition(0, 2);

        const g = node.addComponent(Graphics);
        const lineW = Math.min(width - 20, Math.max(84, text.length * fontSize));
        g.strokeColor = new Color().fromHEX(colorHex);
        g.lineWidth = 2;
        g.moveTo(-lineW / 2, -fontSize * 0.52);
        g.lineTo(lineW / 2, -fontSize * 0.52);
        g.stroke();

        const btn = node.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.94;
        node.on(Button.EventType.CLICK, () => {
            AudioManager.playClick();
            onClick();
        });
        return node;
    }

    private handlePlayStuck(): void {
        if (!this.session || this.session.stuckShown) return;
        this.session.stuckShown = true;
        AudioManager.playFail();

        const reviveQuota = GameState.instance.checkAdQuota('revive_clear');
        const quotaLine = Number.isFinite(reviveQuota.dailyLimit) && reviveQuota.dailyLimit > 0
            ? `（今日剩余 ${reviveQuota.remaining}/${reviveQuota.dailyLimit} 次）`
            : '';

        const panel = this.clearAndShowModal(560, 496, '调度槽已满！', Colors.danger);
        const stuckBox = createUINode('StuckDescBox', panel, 492, 114);
        stuckBox.setPosition(0, 88);
        drawRoundRect(stuckBox, 492, 114, 16, '#071024E8', '#334155', 1.6);
        const sLbl = createLabel(
            'StuckDesc',
            stuckBox,
            `槽位已满，暂无可搬运晶核。\n回溯 1 个槽位可腾出空间继续挑战${quotaLine}。`,
            19,
            Colors.textSub,
            false,
            456,
            88,
            true
        );
        sLbl.lineHeight = 29;

        const reviveBtnLabel = AdService.mockMode ? '免费复活（回溯1槽）' : '看广告复活（回溯1槽）';
        createButton(
            'ReviveBtn',
            panel,
            reviveBtnLabel,
            420,
            74,
            Colors.primary,
            Colors.textMain,
            22,
            () => {
                const quota = GameState.instance.checkAdQuota('revive_clear');
                if (!quota.ok) {
                    this.showToast(quota.message || '今日复活次数已用完');
                    return;
                }
                AdService.showRewardedAd(
                    'revive_clear',
                    () => {
                        const res = this.board.reviveRollbackOneSlot();
                        this.session!.usedRevive = true;
                        this.session!.stuckShown = false;
                        this.closeModal();
                        const prefix = AdService.mockMode ? '免费复活' : '广告复活';
                        if (res.ok) {
                            const stillStuck = this.board.isStuckFailure();
                            if (stillStuck) {
                                this.setPlayHint('当前仍无匹配目标，可继续回溯或使用洗牌/磁铁', 3.5);
                                this.showToast(`${prefix} · 已回溯 ${res.slotIndex + 1}号槽（仍需调整）`);
                            } else {
                                this.setPlayHint(`已复活：已自动回溯 ${res.slotIndex + 1}号槽`);
                                this.showToast(`${prefix} · 已回溯 ${res.slotIndex + 1}号槽`);
                            }
                        } else {
                            this.showToast(`${prefix} · 暂无可回溯槽位`);
                        }
                        this.refreshPropLabels();
                        this.redrawPlayScene();
                        void ApiClient.claimAdReward({
                            adScene: 'revive_clear',
                            requestId: ApiClient.genRequestId('ad_rev'),
                        }).then(() => GameState.instance.refreshFromServer()).catch(() => {});
                    },
                    (reason) => {
                        if (reason) this.showToast(reason);
                    }
                );
            },
            '#FFD08A',
            'btn_primary',
            'revive'
        ).node.setPosition(0, -14);

        const restartCost = this.session
            ? this.getStageStaminaCost(
                  this.session.mode,
                  this.session.levelOrWave,
                  Boolean(this.session.isTutorial),
                  this.session.endlessNodeConfig?.tier
              )
            : 0;
        const isEventMode = this.session?.mode === 'event';
        const restartBtnText = isEventMode
            ? '再次出击'
            : restartCost > 0
                ? `重开本关(-${restartCost}能量)`
                : '重开本关';
        const restartBtnFont = !isEventMode && restartCost > 0 ? 15 : 19;
        const execRestart = (): void => {
            if (!this.session) return;
            const mode = this.session.mode;
            const lv = this.session.levelOrWave;
            const evCfg = this.session.spaceEvent || GameState.instance.getSpaceEvent();
            const endlessCfg = this.session.endlessNodeConfig;
            const settle = this.settleBattleExitIfNeeded('failed');
            if (mode === 'event') {
                if (evCfg) this.startSpaceEventBattle(evCfg);
                else this.navigateHome();
            } else if (mode === 'endless') {
                if (endlessCfg) {
                    this.startEndlessNode(endlessCfg);
                } else {
                    this.startEndlessWave(lv);
                }
            } else {
                this.startCampaignLevel(lv);
            }
            void settle;
        };
        const onRestartClick = (): void => {
            if (!this.session) return;
            if (restartCost > 0 && GameState.instance.getLiveStamina() < restartCost) {
                this.showStaminaRefillModal({
                    requiredStamina: restartCost,
                    onReady: execRestart,
                });
                return;
            }
            execRestart();
        };

        // 返回首页：立即切页，失败结算后台串行（复用 settleGate 顺序闸门，不阻塞交互）
        const onFailHomeClick = (): void => {
            const settle = this.settleBattleExitIfNeeded('failed');
            this.navigateHome();
            void settle;
        };

        if (Platform.caps.share) {
            createButton('FailShareBtn', panel, '分享战绩', 168, 54, '#18305E', Colors.textMain, 17, () => {
                this.onShareClick('fail');
            }, Colors.secondary, 'btn_secondary', 'share').node.setPosition(-176, -110);

            createButton('GiveUpBtn', panel, restartBtnText, 168, 54, Colors.slotEmpty, Colors.textMain, restartCost > 0 ? 13 : 17, onRestartClick, Colors.cardBorder, 'btn_disabled', 'replay').node.setPosition(0, -110);

            createButton('FailHomeBtn', panel, '返回首页', 168, 54, Colors.slotEmpty, Colors.textMain, 17, onFailHomeClick, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(176, -110);
        } else {
            createButton('GiveUpBtn', panel, restartBtnText, 210, 54, Colors.slotEmpty, Colors.textMain, restartBtnFont, onRestartClick, Colors.cardBorder, 'btn_disabled', 'replay').node.setPosition(-116, -110);

            createButton('FailHomeBtn', panel, '返回首页', 210, 54, Colors.slotEmpty, Colors.textMain, 19, onFailHomeClick, Colors.cardBorder, 'btn_disabled', 'home').node.setPosition(116, -110);
        }

        if (Platform.caps.communityPost) {
            this.createUnderlinedLinkButton('FailGameClubBtn', panel, Platform.caps.communityPostLabel, 200, 40, () => {
                this.onGameClubClick('fail');
            }).setPosition(0, -190);
        }
    }

    // =========================================================================
    // 4. 通用弹窗与绘制辅助
    // =========================================================================

    private static readonly MODAL_MIN_HEIGHT = 420;
    private static readonly MODAL_MAX_HEIGHT = 860;

    private clampModalHeight(rawHeight: number): number {
        const screenMax = Math.max(
            GameController.MODAL_MIN_HEIGHT,
            Math.floor(this.fullHeight - Math.max(120, this.safeTop + this.safeBottom + 88))
        );
        const maxH = Math.min(GameController.MODAL_MAX_HEIGHT, screenMax);
        return Math.max(GameController.MODAL_MIN_HEIGHT, Math.min(maxH, Math.round(rawHeight)));
    }

    private clearAndShowModal(
        width: number,
        height: number,
        title: string,
        borderHex = Colors.secondary,
        onClose?: () => void,
        options?: { closeOnMaskTap?: boolean }
    ): Node {
        const panelH = this.clampModalHeight(height);
        Platform.auth.unmountProfileAuthTrigger();
        this.activeWinPanel = null;
        if (this.activeModalPanel?.isValid) Tween.stopAllByTarget(this.activeModalPanel);
        if (this.activeModalMask?.isValid) Tween.stopAllByTarget(this.activeModalMask);
        this.modalLayer.removeAllChildren();
        this.modalLayer.active = true;

        const mask = createUINode('ModalMask', this.modalLayer, this.fullWidth, this.fullHeight);
        const mg = mask.addComponent(Graphics);
        mg.fillColor = new Color(6, 10, 24, 212);
        mg.rect(-this.fullWidth / 2, -this.fullHeight / 2, this.fullWidth, this.fullHeight);
        mg.fill();
        const maskOp = mask.addComponent(UIOpacity);
        maskOp.opacity = 0;
        tween(maskOp).to(0.14, { opacity: 255 }).start();
        mask.on(Input.EventType.TOUCH_START, () => {
            if (options?.closeOnMaskTap) {
                if (onClose) onClose();
                else this.closeModal();
            }
        });
        this.activeModalMask = mask;

        const panel = createUINode('ModalPanel', this.modalLayer, width, panelH);
        UIKit.attachSkin(panel, 'panel_modal', width, panelH, (fb) => {
            drawRoundRect(fb, width, panelH, 30, Colors.card, borderHex, 3);
        });
        panel.on(Input.EventType.TOUCH_START, (e: any) => {
            if (e && typeof e.propagationStopped === 'boolean') e.propagationStopped = true;
        });

        // 统一顶部标题装饰带与发光分割线
        const headerBandW = Math.max(200, width - 52);
        const headerBand = createUINode('ModalHeaderBand', panel, headerBandW, 56);
        headerBand.setPosition(0, panelH / 2 - 48);
        const hbg = headerBand.addComponent(Graphics);
        hbg.fillColor = new Color(16, 36, 76, 175);
        hbg.roundRect(-headerBandW / 2, -26, headerBandW, 52, 14);
        hbg.fill();
        // 发光底部分割线
        const accentCol = new Color().fromHEX(borderHex);
        hbg.strokeColor = new Color(accentCol.r, accentCol.g, accentCol.b, 215);
        hbg.lineWidth = 2.4;
        hbg.moveTo(-headerBandW * 0.42, -28);
        hbg.lineTo(headerBandW * 0.42, -28);
        hbg.stroke();
        // 左侧微光菱形点缀
        hbg.fillColor = new Color(accentCol.r, accentCol.g, accentCol.b, 235);
        hbg.moveTo(-headerBandW * 0.44, -28);
        hbg.lineTo(-headerBandW * 0.42, -24);
        hbg.lineTo(-headerBandW * 0.40, -28);
        hbg.lineTo(-headerBandW * 0.42, -32);
        hbg.close();
        hbg.fill();
        hbg.moveTo(headerBandW * 0.40, -28);
        hbg.lineTo(headerBandW * 0.42, -24);
        hbg.lineTo(headerBandW * 0.44, -28);
        hbg.lineTo(headerBandW * 0.42, -32);
        hbg.close();
        hbg.fill();

        const titleLbl = createLabel('ModalTitle', panel, title, 30, Colors.textMain, true, width - 126, 48);
        titleLbl.enableShadow = true;
        titleLbl.shadowColor = new Color(4, 10, 26, 240);
        titleLbl.shadowOffset = new Vec2(0, -2);
        titleLbl.shadowBlur = 4;
        titleLbl.node.setPosition(0, panelH / 2 - 48);

        createIconButton(
            'ModalClose',
            panel,
            52,
            52,
            Colors.slotEmpty,
            'close',
            Colors.textMain,
            24,
            () => {
                if (onClose) {
                    onClose();
                } else {
                    this.closeModal();
                }
            },
            Colors.secondary,
            'home_btn_round'
        ).node.setPosition(width / 2 - 44, panelH / 2 - 46);

        // 全局统一 Q 弹跳动弹出动效（总时长 0.30s）
        const panelOp = panel.addComponent(UIOpacity);
        panelOp.opacity = 0;
        panel.setScale(0.72, 0.72, 1);
        panel.setPosition(0, -18, 0);
        tween(panelOp).to(0.12, { opacity: 255 }).start();
        tween(panel)
            .to(0.14, { scale: new Vec3(1.06, 1.06, 1), position: new Vec3(0, 4, 0) })
            .to(0.08, { scale: new Vec3(0.97, 0.97, 1), position: new Vec3(0, -1, 0) })
            .to(0.08, { scale: new Vec3(1.0, 1.0, 1), position: new Vec3(0, 0, 0) })
            .start();
        this.activeModalPanel = panel;
        return panel;
    }

    private closeModal(): void {
        if (this.activeModalPanel?.isValid) Tween.stopAllByTarget(this.activeModalPanel);
        if (this.activeModalMask?.isValid) Tween.stopAllByTarget(this.activeModalMask);
        this.activeModalPanel = null;
        this.activeModalMask = null;
        this.activeWinPanel = null;
        this.modalLayer.removeAllChildren();
        this.modalLayer.active = false;
        if (GameState.instance.phase === 'home') {
            this.syncHomeUserInfoButton();
        }
    }

    private buildSpaceEventSnapshot(): BaseRequirementSnapshot {
        const gs = GameState.instance;
        const coreState = gs.getBuildingState('energy_core');
        return {
            dayKey: ServerClock.getDayKey(),
            clearedLevels: Object.keys(gs.save.levelStars).length,
            currentLevel: gs.save.currentLevel,
            cores: gs.cores,
            pendingEnergyCores: coreState?.pendingYield?.pendingCores || 0,
            claimableMissionCount: gs.redDots.claimableMissionCount || 0,
            getMaterialCount: (materialId) => gs.getMaterialCount(materialId),
            isSceneUnlocked: (sceneId) => gs.isSceneUnlocked(sceneId),
            isLevelUnlocked: (level) => gs.isLevelUnlocked(level),
            getBuildingLevel: (buildingId) => gs.getBuildingState(buildingId)?.level ?? 0,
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

    private showSpaceEventModal(): void {
        const gs = GameState.instance;
        const ev = gs.getSpaceEvent();
        if (!ev) {
            this.showToast('当前星域平安无事');
            return;
        }
        const isShield = ev.shieldIntercepted;
        const accentHex = isShield ? '#FDE047' : '#FB7185';
        const costRows = isShield ? [] : [
            ...(ev.repairCostCores > 0 ? [{ kind: 'cores' as const, qty: ev.repairCostCores }] : []),
            ...ev.repairCostMaterials.map((m) => ({ kind: 'mat' as const, matId: m.itemId, qty: m.quantity })),
        ];
        const hasSeized = ev.seizedMaterials.length > 0;
        const panelW = 596;
        const rowH = 66;
        const rowGap = 8;
        const costListH = costRows.length * (rowH + rowGap);
        const seizedH = hasSeized ? 76 : 0;
        const panelH = this.clampModalHeight(Math.max(480, 418 + seizedH + costListH));
        const panel = this.clearAndShowModal(panelW, panelH, ev.title, accentHex, undefined, { closeOnMaskTap: true });

        const remTxt = ServerClock.formatCountdown(ev.remainingSeconds);
        const descLbl = createLabel(
            'EventDesc',
            panel,
            `${ev.description}\n${ev.effectText} · 剩余 ${remTxt}`,
            17,
            isShield ? '#FEF08A' : '#FFE4E6',
            false,
            panelW - 60,
            68,
            true
        );
        descLbl.lineHeight = 26;
        descLbl.node.setPosition(0, panelH / 2 - 124);

        let yCursor = panelH / 2 - 176;

        if (hasSeized) {
            const box = createUINode('EventSeizedBox', panel, panelW - 52, 62);
            box.setPosition(0, yCursor - 31);
            drawRoundRect(box, panelW - 52, 62, 12, '#3B1024F0', '#FB7185', 1.6);
            createLabel('SeizedPrefix', box, '被劫物资：', 16, '#FDA4AF', true, 100, 24).node.setPosition(-panelW / 2 + 86, 0);
            let sx = -panelW / 2 + 160;
            for (const sm of ev.seizedMaterials) {
                createMaterialIconNode(`SzIcon_${sm.itemId}`, box, sm.itemId, 38, {
                    quality: getMaterialDef(sm.itemId)?.quality,
                    badgeText: `×${sm.quantity}`,
                    frameRadius: 8,
                }).setPosition(sx, 0);
                sx += 60;
            }
            yCursor -= 76;
        }

        const snapshot = this.buildSpaceEventSnapshot();
        let allMet = true;
        if (costRows.length > 0) {
            const ct = createLabel('EventCostTitle', panel, '通关后扣除（0 能量 · 失败不扣）', 18, '#7DD3FC', true, panelW - 56, 26);
            ct.horizontalAlign = Label.HorizontalAlign.LEFT;
            ct.node.setPosition(0, yCursor - 12);
            yCursor -= 32;

            for (const row of costRows) {
                const card = createUINode('EventCostRow', panel, panelW - 52, rowH);
                card.setPosition(0, yCursor - rowH / 2);
                const isCores = row.kind === 'cores';
                const owned = isCores ? gs.cores : gs.getMaterialCount(row.matId);
                const met = owned >= row.qty;
                if (!met) allMet = false;

                drawRoundRect(card, panelW - 52, rowH, 12, met ? '#0E2438F0' : '#261428F0', met ? '#34D399' : '#FB7185', 1.4);
                if (!isCores) {
                    createMaterialIconNode(`ECostIcon_${row.matId}`, card, row.matId, 42, {
                        quality: getMaterialDef(row.matId)?.quality,
                        frameRadius: 8,
                    }).setPosition(-(panelW - 52) / 2 + 34, 0);
                }
                const titleStr = isCores
                    ? `晶核：${owned} / ${row.qty}`
                    : `${getMaterialDef(row.matId)?.name || row.matId}：${owned} / ${row.qty}`;
                const tl = createLabel('ECostTxt', card, `${met ? '✓' : '✗'} ${titleStr}`, 17, met ? '#6EE7B7' : '#FDA4AF', true, 300, 26);
                tl.horizontalAlign = Label.HorizontalAlign.LEFT;
                tl.node.setPosition(isCores ? -70 : -36, 0);

                if (!met) {
                    const action = isCores
                        ? resolveCoresGuideAction(snapshot)
                        : resolveMaterialGuide(snapshot, row.matId).action;
                    if (action) {
                        createButton(
                            'ECostGuideBtn',
                            card,
                            action.label,
                            126,
                            46,
                            Colors.primary,
                            Colors.textMain,
                            17,
                            () => this.executeBaseGuideAction(action),
                            '#FFD08A',
                            'btn_primary'
                        ).node.setPosition((panelW - 52) / 2 - 78, 0);
                    }
                }
                yCursor -= rowH + rowGap;
            }
        }

        const rewardBox = createUINode('EventRewardBox', panel, panelW - 52, 54);
        rewardBox.setPosition(0, yCursor - 34);
        drawRoundRect(rewardBox, panelW - 52, 54, 12, '#13264EF2', '#FDE047', 1.6);
        createLabel('EventRewardTxt', rewardBox, `处理回报：${ev.rewardPreview.rewardText}`, 18, '#FEF08A', true, panelW - 76, 30);

        const ctaLabel = isShield
            ? '领取护盾捷报'
            : ev.type === 'meteor_storm'
                ? '出击抢修（0 能量）'
                : ev.type === 'alien_blockade'
                    ? '出击破障（0 能量）'
                    : '出击拦截（0 能量）';

        createButton(
            'EventResolveBtn',
            panel,
            allMet || isShield ? ctaLabel : '材料或晶核不足',
            360,
            68,
            allMet || isShield ? Colors.primary : Colors.slotEmpty,
            Colors.textMain,
            22,
            () => {
                if (!allMet && !isShield) {
                    this.showToast('请先按上方路径补齐修复所需的晶核或材料');
                    return;
                }
                if (!isShield) {
                    this.closeModal();
                    this.startSpaceEventBattle(ev);
                    return;
                }
                void ApiClient.resolveSpaceEvent(ev.id)
                    .then(async (res) => {
                        await gs.refreshFromServer();
                        this.closeModal();
                        const matNames = (res.rewardMaterials || []).map((m) => `${m.name}×${m.quantity}`).join('、');
                        const restoredCnt = (res.restoredMaterials || []).reduce((s, r) => s + r.quantity, 0);
                        const parts: string[] = [];
                        if (restoredCnt > 0) parts.push(`已追回 ${restoredCnt} 个材料`);
                        if (res.coresAwarded > 0) parts.push(`+${res.coresAwarded} 晶核`);
                        if (matNames) parts.push(matNames);
                        this.showToast(`${isShield ? '护盾捷报已领！' : '危机已解除！'}${parts.join(' · ')}`, 2.6);
                        if (gs.phase === 'base') this.basePageView?.rebuild();
                        else if (gs.phase === 'starmap') this.refreshStarMapSelection();
                        this.refreshHomeHUD();
                    })
                    .catch((err: any) => {
                        this.showToast(err instanceof ApiError ? err.message : '处理失败');
                    });
            },
            allMet || isShield ? '#FEF08A' : Colors.cardBorder,
            allMet || isShield ? 'btn_primary' : 'btn_disabled',
            allMet || isShield ? 'play' : undefined
        ).node.setPosition(0, -panelH / 2 + 66);
    }

    private createMilestoneRedDot(parent: Node, x: number, y: number): Node {
        const dot = createUINode('MilestoneRedDot', parent, 16, 16);
        dot.setPosition(x, y);
        const dg = dot.addComponent(Graphics);
        dg.fillColor = new Color().fromHEX('#FB7185');
        dg.circle(0, 0, 7.5);
        dg.fill();
        dg.strokeColor = new Color(255, 255, 255, 230);
        dg.lineWidth = 1.6;
        dg.circle(0, 0, 7.5);
        dg.stroke();
        dot.active = GameState.instance.hasClaimableSceneMilestone();
        return dot;
    }

    private formatRewardItemName(it: { itemType: string; itemId: string; quantity: number }): string {
        const propNames: Record<string, string> = { undo: '回溯', magnet: '磁铁', extra_slot: '扩槽', shuffle: '洗牌' };
        if (it.itemType === 'material') return `${getMaterialDef(it.itemId)?.name || it.itemId}×${it.quantity}`;
        if (it.itemType === 'prop') return `${propNames[it.itemId] || it.itemId}×${it.quantity}`;
        if (it.itemType === 'booster') return `超频模块×${it.quantity}`;
        if (it.itemType === 'stamina_pack') {
            return `${V2_STAMINA_PACKS[it.itemId as StaminaPackId]?.name || '能量包'}×${it.quantity}`;
        }
        return `${it.itemId}×${it.quantity}`;
    }

    private showSceneMilestoneModal(sceneId: SceneId): void {
        const gs = GameState.instance;
        const scene = getSceneById(sceneId);
        const ms = gs.getSceneMilestone(sceneId);
        const maxStars = SCENE_MILESTONE_TIERS[SCENE_MILESTONE_TIERS.length - 1];
        const panelW = 600;
        const panelH = 640;
        const panel = this.clearAndShowModal(panelW, panelH, `${scene.name} · 征服宝箱`, scene.accentHex, undefined, { closeOnMaskTap: true });

        createLabel(
            'MsProgressTxt',
            panel,
            `当前星数 ${ms.stars} / ${maxStars} ★ · 补刷星级即可领取更高档宝箱`,
            19,
            '#FEF08A',
            true,
            540,
            28
        ).node.setPosition(0, panelH / 2 - 112);
        const barW = 500;
        const barH = 22;
        const track = createUINode('MsTrack', panel, barW, barH);
        track.setPosition(0, panelH / 2 - 146);
        drawRoundRect(track, barW, barH, 11, '#081228', '#334155', 1.4);
        const filledStars = Math.min(ms.stars, maxStars);
        if (filledStars > 0) {
            const fillW = Math.max(18, Math.round((barW * filledStars) / maxStars));
            const fill = createUINode('MsFill', track, fillW, barH - 6);
            fill.setPosition(-barW / 2 + fillW / 2, 0);
            drawRoundRect(fill, fillW, barH - 6, 8, '#FACC15');
        }

        const cardW = 548;
        const cardH = 128;
        const gap = 14;
        const tierNames = ['星域探索', '星域压制', '完美征服'];
        let cy = panelH / 2 - 176 - cardH / 2;
        ms.tiers.forEach((tier, idx) => {
            const reward = getSceneMilestoneReward(sceneId, tier.targetStars);
            if (!reward) return;
            const claimable = tier.status === 'claimable';
            const claimed = tier.status === 'claimed';
            const card = createUINode(`MsCard_${tier.targetStars}`, panel, cardW, cardH);
            card.setPosition(0, cy);
            drawRoundRect(
                card,
                cardW,
                cardH,
                16,
                claimed ? '#0F2438F0' : '#0B1836F2',
                claimable ? '#FDE047' : claimed ? '#34D399' : '#334155',
                claimable ? 2.6 : 1.6
            );

            const iconItem = reward.items.find((it) => it.itemType === 'material');
            if (iconItem) {
                createMaterialIconNode(`MsIcon_${tier.targetStars}`, card, iconItem.itemId, 56, {
                    quality: getMaterialDef(iconItem.itemId)?.quality,
                    frameRadius: 10,
                }).setPosition(-cardW / 2 + 48, 0);
            }
            const tl = createLabel(
                `MsTitle_${tier.targetStars}`,
                card,
                `${tier.targetStars}★ · ${tierNames[idx] || '宝箱'}`,
                21,
                claimable ? '#FDE047' : claimed ? '#6EE7B7' : Colors.textMain,
                true,
                284,
                30
            );
            tl.horizontalAlign = Label.HorizontalAlign.LEFT;
            tl.node.setPosition(-40, 34);
            const rl = createLabel(
                `MsReward_${tier.targetStars}`,
                card,
                `晶核 +${reward.cores} · ${reward.items.map((it) => this.formatRewardItemName(it)).join(' · ')}`,
                17,
                Colors.textSub,
                false,
                284,
                68,
                true
            );
            rl.lineHeight = 24;
            rl.horizontalAlign = Label.HorizontalAlign.LEFT;
            rl.verticalAlign = Label.VerticalAlign.TOP;
            rl.node.setPosition(-40, -16);

            createButton(
                `MsBtn_${tier.targetStars}`,
                card,
                claimed ? '已领取' : claimable ? '领取' : `还差 ${Math.max(0, tier.targetStars - ms.stars)}★`,
                150,
                56,
                claimed ? Colors.slotEmpty : claimable ? Colors.primary : '#1B315E',
                Colors.textMain,
                20,
                () => {
                    if (claimed) {
                        this.showToast('该宝箱已领取');
                        return;
                    }
                    if (!claimable) {
                        this.showToast(`还差 ${Math.max(0, tier.targetStars - ms.stars)} 颗星，补刷本星域的 1~2 星关卡即可`);
                        return;
                    }
                    void ApiClient.claimSceneMilestone(sceneId, tier.targetStars)
                        .then(async (res) => {
                            await gs.refreshFromServer();
                            this.refreshHomeHUD();
                            const got = res.itemsGranted.map((it) => this.formatRewardItemName(it)).join('、');
                            this.showToast(`征服宝箱已领取 · +${res.coresReward} 晶核${got ? ' · ' + got : ''}`, 2.8);
                            this.showSceneMilestoneModal(sceneId);
                            const any = gs.hasClaimableSceneMilestone();
                            if (this.starMapMilestoneDot?.isValid) this.starMapMilestoneDot.active = any;
                            if (this.selectMilestoneDot?.isValid) this.selectMilestoneDot.active = gs.hasClaimableSceneMilestone(sceneId);
                            this.worldMapView?.setMilestoneRedDot(gs.hasClaimableSceneMilestone(sceneId));
                        })
                        .catch((err: any) => {
                            this.showToast(err instanceof ApiError ? err.message : '领取失败');
                        });
                },
                claimed ? Colors.cardBorder : claimable ? '#FFD08A' : '#38BDF8',
                claimed ? 'btn_disabled' : claimable ? 'btn_primary' : 'btn_secondary'
            ).node.setPosition(cardW / 2 - 98, 0);
            cy -= cardH + gap;
        });
    }

    private showBaseShieldChargeModal(): void {
        const gs = GameState.instance;
        const shield = gs.getBaseShield();
        const pct = Math.max(0, Math.min(100, Math.round((shield.charge / Math.max(1, shield.maxCharge)) * 100)));
        const commonMats = getCommonMaterials();
        const panel = this.clearAndShowModal(560, 500, '基地防御护盾充能', '#38BDF8', undefined, { closeOnMaskTap: true });
        const shieldDescLbl = createLabel(
            'ShieldModalDesc',
            panel,
            `当前护盾：${pct}% / 100%（投入 1 个任意普通材料 +${shield.chargePerCommon}%）\n满 100% 时自动拦截下次深空危机并转为福利捷报！`,
            17,
            '#BAE6FD',
            false,
            500,
            66,
            true
        );
        shieldDescLbl.lineHeight = 28;
        shieldDescLbl.node.setPosition(0, 123);

        let ry = 42;
        for (const m of commonMats) {
            const qty = gs.getMaterialCount(m.id);
            const row = createUINode(`ShieldRow_${m.id}`, panel, 500, 64);
            row.setPosition(0, ry);
            drawRoundRect(row, 500, 64, 12, '#0F1E42F2', qty > 0 ? '#38BDF8' : '#334155', 1.4);
            createMaterialIconNode(`ShIcon_${m.id}`, row, m.id, 42, { quality: m.quality, frameRadius: 8 }).setPosition(-212, 0);
            const nl = createLabel('ShName', row, `${m.name}（持有 ${qty}）`, 18, qty > 0 ? Colors.textMain : '#64748B', true, 260, 28);
            nl.horizontalAlign = Label.HorizontalAlign.LEFT;
            nl.node.setPosition(-46, 0);

            createButton(
                `ShBtn_${m.id}`,
                row,
                qty > 0 && shield.charge < shield.maxCharge ? `投入 +${shield.chargePerCommon}%` : shield.charge >= shield.maxCharge ? '已满' : '无库存',
                132,
                44,
                qty > 0 && shield.charge < shield.maxCharge ? '#0284C7' : Colors.slotEmpty,
                Colors.textMain,
                17,
                () => {
                    if (shield.charge >= shield.maxCharge) {
                        this.showToast('护盾已满 100%');
                        return;
                    }
                    if (qty <= 0) {
                        this.showToast('该材料库存不足');
                        return;
                    }
                    void ApiClient.chargeBaseShield(m.id, 1)
                        .then(async (res) => {
                            await gs.refreshFromServer();
                            this.showToast(`护盾已充能至 ${res.charge}%`);
                            if (gs.phase === 'base') this.basePageView?.rebuild();
                            this.refreshHomeHUD();
                            if (res.charge >= res.maxCharge) this.closeModal();
                            else this.showBaseShieldChargeModal();
                        })
                        .catch((err: any) => {
                            this.showToast(err instanceof ApiError ? err.message : '充能失败');
                        });
                },
                qty > 0 && shield.charge < shield.maxCharge ? '#7DD3FC' : Colors.cardBorder,
                qty > 0 && shield.charge < shield.maxCharge ? 'btn_secondary' : 'btn_disabled'
            ).node.setPosition(172, 0);
            ry -= 76;
        }
    }

    private tryShowDailyBriefingModal(): boolean {
        const gs = GameState.instance;
        if (!gs.save.tutorialCompleted || gs.save.maxClearedLevel < 3 || this.modalLayer.active) {
            return false;
        }
        const dayKey = ServerClock.getDayKey();
        if (Platform.storage.getItem('xhqb_daily_briefing_day') === dayKey) {
            return false;
        }

        const items: Array<{
            key: string;
            iconKey: string;
            fallbackIcon: UIIconType;
            title: string;
            sub: string;
            accent: string;
            btnLabel: string;
            onAction: (btnLbl: Label | null, rowCard: Node) => void;
        }> = [];

        const dailyGift = gs.getDailyLoginGift();
        if (dailyGift && dailyGift.dayKey === dayKey) {
            items.push({
                key: 'daily_overclock_gift',
                iconKey: 'icon_energy',
                fallbackIcon: 'revive',
                title: '每日上线赠礼',
                sub: dailyGift.grantedQty > 0
                    ? `已自动发放超频模块 +${dailyGift.grantedQty}`
                    : `超频库存已满，折算 +${dailyGift.overflowConvertedCores} 晶核`,
                accent: '#FACC15',
                btnLabel: '已入仓',
                onAction: () => {
                    this.closeModal();
                    this.showWarehouse('props');
                },
            });
        }

        const ev = gs.getSpaceEvent();
        if (ev) {
            items.push({
                key: 'event',
                iconKey: ev.shieldIntercepted ? 'icon_shield' : 'icon_alert',
                fallbackIcon: ev.shieldIntercepted ? 'trophy' : 'settings',
                title: ev.shieldIntercepted ? '护盾拦截捷报' : ev.title,
                sub: ev.shieldIntercepted ? '可直接领取残骸战利品' : ev.effectText,
                accent: ev.shieldIntercepted ? '#FDE047' : '#FB7185',
                btnLabel: ev.shieldIntercepted ? '领捷报' : '去处理',
                onAction: () => this.showSpaceEventModal(),
            });
        }

        const coreSt = gs.getBuildingState('energy_core');
        const pendingCores = coreSt?.pendingYield?.pendingCores || 0;
        const pendingPacks = coreSt?.pendingYield?.pendingStaminaPacks || 0;
        if (pendingCores >= 15 || pendingPacks >= 1) {
            const packTxt = pendingPacks > 0 ? ` + ${pendingPacks} 能量包` : '';
            items.push({
                key: 'energy_yield',
                iconKey: 'icon_core',
                fallbackIcon: 'revive',
                title: '能源核心待领取',
                sub: `可领 ${pendingCores} 晶核${packTxt}`,
                accent: '#34D399',
                btnLabel: '直接领取',
                onAction: (btnLbl, rowCard) => {
                    if (btnLbl) btnLbl.string = '领取中…';
                    void ApiClient.claimBuilding('energy_core')
                        .then(async (res: any) => {
                            await gs.refreshFromServer();
                            this.refreshHomeHUD();
                            this.showToast(`已领取 ${res.claimedCores} 晶核`);
                            drawRoundRect(rowCard, 520, 74, 14, '#0F2438DD', '#34D399', 1.4);
                            if (btnLbl) btnLbl.string = '✓ 已领取';
                        })
                        .catch((err: any) => {
                            if (btnLbl) btnLbl.string = '直接领取';
                            this.showToast(err instanceof ApiError ? err.message : '领取失败');
                        });
                },
            });
        }

        const readyCraft =
            (gs.getBuildingState('research_lab')?.readyCraftCount || 0)
            + (gs.getBuildingState('supply_workshop')?.readyCraftCount || 0);
        if (readyCraft > 0) {
            items.push({
                key: 'craft',
                iconKey: 'icon_settings',
                fallbackIcon: 'settings',
                title: '研究与工坊成品就绪',
                sub: `有 ${readyCraft} 件成品等待收取`,
                accent: '#38BDF8',
                btnLabel: '前往收取',
                onAction: () => {
                    this.closeModal();
                    this.showBase('craft');
                },
            });
        }

        const claimableMissions = gs.redDots.claimableMissionCount || 0;
        if (claimableMissions > 0) {
            items.push({
                key: 'missions',
                iconKey: 'icon_supply',
                fallbackIcon: 'bag',
                title: '委托奖励待领取',
                sub: `有 ${claimableMissions} 项奖励可一键领取`,
                accent: '#FACC15',
                btnLabel: '一键全领',
                onAction: (btnLbl, rowCard) => {
                    if (btnLbl) btnLbl.string = '领取中…';
                    void ApiClient.claimAllMissions()
                        .then(async (res) => {
                            await gs.refreshFromServer();
                            this.refreshHomeHUD();
                            this.showToast(`已领取 ${res.claimedCount} 项奖励（+${res.totalCoresReward} 晶核）`);
                            drawRoundRect(rowCard, 520, 74, 14, '#0F2438DD', '#34D399', 1.4);
                            if (btnLbl) btnLbl.string = '✓ 已领取';
                        })
                        .catch((err: any) => {
                            if (btnLbl) btnLbl.string = '一键全领';
                            this.showToast(err instanceof ApiError ? err.message : '领取失败');
                        });
                },
            });
        }

        if (gs.getLiveStamina() >= gs.staminaMax) {
            items.push({
                key: 'stamina_full',
                iconKey: 'icon_energy',
                fallbackIcon: 'revive',
                title: '今日能量已蓄满',
                sub: `当前 ${gs.getLiveStamina()}/${gs.staminaMax} · 今日材料掉落位置已刷新`,
                accent: '#7DD3FC',
                btnLabel: '去闯关',
                onAction: () => {
                    this.closeModal();
                    this.showCampaignLevelDetailModal(gs.save.currentLevel);
                },
            });
        }

        if (items.length === 0) return false;
        Platform.storage.setItem('xhqb_daily_briefing_day', dayKey);

        const shown = items.slice(0, 4);
        const panelW = 580;
        const rowW = 520;
        const rowH = 74;
        const gap = 12;
        const cardsH = shown.length * rowH + Math.max(0, shown.length - 1) * gap;
        const panelH = this.clampModalHeight(218 + cardsH);
        const panel = this.clearAndShowModal(panelW, panelH, '星河领航简报', '#38BDF8', undefined, { closeOnMaskTap: true });

        const bodyTop = panelH / 2 - 98;
        const bodyBottom = -panelH / 2 + 114;
        const startTop = (bodyTop + bodyBottom) / 2 + cardsH / 2;
        let ry = Math.min(bodyTop, startTop) - rowH / 2;
        for (const it of shown) {
            const card = createUINode(`Brief_${it.key}`, panel, rowW, rowH);
            card.setPosition(0, ry);
            drawRoundRect(card, rowW, rowH, 14, '#0B1836F2', it.accent, 1.8);
            UIKit.bindIcon(card, `BIcon_${it.key}`, it.iconKey, 40, (fb) => {
                const fg = fb.addComponent(Graphics);
                drawUIIcon(fg, it.fallbackIcon, 28, it.accent);
            }).setPosition(-rowW / 2 + 34, 0);
            const tl = createLabel('BTitle', card, it.title, 19, it.accent, true, 280, 28);
            tl.horizontalAlign = Label.HorizontalAlign.LEFT;
            tl.node.setPosition(-58, 15);
            const sl = createLabel('BSub', card, it.sub, 15, '#CBD5E1', false, 280, 24);
            sl.horizontalAlign = Label.HorizontalAlign.LEFT;
            sl.node.setPosition(-58, -15);

            let acted = false;
            const b = createButton(
                `BAct_${it.key}`,
                card,
                it.btnLabel,
                146,
                50,
                Colors.primary,
                Colors.textMain,
                17,
                () => {
                    if (acted) return;
                    if (it.key === 'energy_yield' || it.key === 'missions') acted = true;
                    it.onAction(b.label, card);
                },
                '#FFD08A',
                'btn_primary'
            );
            b.node.setPosition(rowW / 2 - 86, 0);
            ry -= rowH + gap;
        }

        createButton(
            'BriefCloseBtn',
            panel,
            '开始今日航程',
            288,
            60,
            '#1E3A8A',
            Colors.textMain,
            21,
            () => this.closeModal(),
            '#38BDF8',
            'btn_secondary',
            'play'
        ).node.setPosition(0, -panelH / 2 + 66);
        return true;
    }

    private buildToastLayer(): void {
        this.toastNode = createUINode('ToastPill', this.rootNode, 460, 56);
        this.toastNode.setPosition(0, 120);
        UIKit.attachSkin(this.toastNode, 'pill_hud', 460, 56, (fb) => {
            drawRoundRect(fb, 460, 56, 28, '#0D1736F5', Colors.warning, 2.4);
        });
        this.toastLabel = createLabel('ToastText', this.toastNode, '', 21, '#FEF08A', true, 430, 42);
        this.toastNode.active = false;
    }

    private showToast(msg: string, duration = 2.0): void {
        if (!this.toastNode || !this.toastNode.isValid) return;
        this.toastLabel.string = msg;
        this.toastNode.active = true;
        this.toastNode.setSiblingIndex(this.rootNode.children.length - 1);
        Tween.stopAllByTarget(this.toastNode);
        this.toastNode.setScale(0.88, 0.88, 1);
        tween(this.toastNode)
            .to(0.10, { scale: new Vec3(1.04, 1.04, 1) })
            .to(0.08, { scale: new Vec3(1.0, 1.0, 1) })
            .start();
        this.toastTimer = duration;
    }

    // ==================== 系统设置弹窗 & 拯救母星背景故事弹窗 ====================

    private showSettingsModal(): void {
        const inBattle = GameState.instance.phase === 'playing' && Boolean(this.session);
        const panelH = inBattle ? 548 : 480;
        const panel = this.clearAndShowModal(560, panelH, '系统设置', Colors.secondary);
        const rowShiftY = inBattle ? 34 : 0;

        const rows: Array<{
            name: string;
            y: number;
            icon: UIIconType;
            iconKey: string;
            title: string;
            getOn: () => boolean;
            toggle: () => boolean;
        }> = [
            {
                name: 'Bgm',
                y: 96 + rowShiftY,
                icon: 'music',
                iconKey: 'icon_music',
                title: '背景音乐',
                getOn: () => AudioManager.isBgmEnabled(),
                toggle: () => AudioManager.toggleBgm(),
            },
            {
                name: 'Sfx',
                y: 12 + rowShiftY,
                icon: 'speaker_on',
                iconKey: 'icon_sound_on',
                title: '游戏音效',
                getOn: () => AudioManager.isSfxEnabled(),
                toggle: () => AudioManager.toggleSfx(),
            },
            {
                name: 'Vibrate',
                y: -72 + rowShiftY,
                icon: 'vibrate',
                iconKey: 'icon_vibrate',
                title: '触感震动',
                getOn: () => AudioManager.isVibrateEnabled(),
                toggle: () => AudioManager.toggleVibrate(),
            },
        ];

        for (const row of rows) {
            const card = createUINode(`SettingRow_${row.name}`, panel, 476, 68);
            card.setPosition(0, row.y);
            UIKit.attachSkin(card, 'pill_hud', 476, 68, (fb) => {
                drawRoundRect(fb, 476, 68, 20, '#0D1736F0', Colors.cardBorder, 2);
            });

            const initialOn = row.getOn();
            const initIconKey = row.name === 'Sfx' ? (initialOn ? 'icon_sound_on' : 'icon_sound_off') : row.iconKey;
            const iconCtrl = UIKit.bindIconControlled(card, `SettingIcon_${row.name}`, initIconKey, 36, (fb) => {
                const ig = fb.getComponent(Graphics) || fb.addComponent(Graphics);
                const ic: UIIconType = row.name === 'Sfx' ? (initialOn ? 'speaker_on' : 'speaker_off') : row.icon;
                drawUIIcon(ig, ic, 26, initialOn ? Colors.secondary : '#64748B');
            });
            iconCtrl.node.setPosition(-192, 0);

            createLabel(`SettingLabel_${row.name}`, card, row.title, 24, Colors.textMain, true, 220, 36).node.setPosition(-54, 0);

            const tBtn = createButton(
                `SettingToggle_${row.name}`,
                card,
                initialOn ? '已开启' : '已关闭',
                140,
                48,
                initialOn ? Colors.success : '#1E2540',
                Colors.textMain,
                19,
                () => {
                    const nextOn = row.toggle();
                    const nextKey = row.name === 'Sfx' ? (nextOn ? 'icon_sound_on' : 'icon_sound_off') : row.iconKey;
                    const nextVec: UIIconType = row.name === 'Sfx' ? (nextOn ? 'speaker_on' : 'speaker_off') : row.icon;
                    iconCtrl.setKey(nextKey, (fb) => {
                        const ig = fb.getComponent(Graphics) || fb.addComponent(Graphics);
                        drawUIIcon(ig, nextVec, 26, nextOn ? Colors.secondary : '#64748B');
                    });
                    tBtn.label.string = nextOn ? '已开启' : '已关闭';
                    tBtn.setSkin?.(nextOn ? 'btn_success' : 'btn_disabled');
                },
                initialOn ? '#6EE7B7' : '#475569',
                initialOn ? 'btn_success' : 'btn_disabled'
            );
            tBtn.node.setPosition(144, 0);
        }

        if (inBattle && this.session) {
            const showQuickHome = !this.session.isTutorial && this.router.needsQuickHome();

            // 主操作独占一行，次级操作下沉并列，层次分明
            createButton(
                'SettingsResumeBtn',
                panel,
                '继续游戏',
                420,
                68,
                Colors.primary,
                Colors.textMain,
                24,
                () => this.closeModal(),
                '#FFD08A',
                'btn_primary',
                'play'
            ).node.setPosition(0, -138);

            const restartCost = this.getStageStaminaCost(
                this.session.mode,
                this.session.levelOrWave,
                Boolean(this.session.isTutorial),
                this.session.endlessNodeConfig?.tier
            );
            const isEventMode = this.session.mode === 'event';
            const restartLabel = isEventMode
                ? '再次出击'
                : restartCost > 0
                    ? `重开本关(-${restartCost}能量)`
                    : '重开本关';
            const restartFont = !isEventMode && restartCost > 0 ? 15 : 19;

            const execSettingsRestart = () => {
                if (!this.session) return;
                const mode = this.session.mode;
                const lv = this.session.levelOrWave;
                const evCfg = this.session.spaceEvent || GameState.instance.getSpaceEvent();
                const endlessCfg = this.session.endlessNodeConfig;
                const settle = this.settleBattleExitIfNeeded('abandoned');
                if (mode === 'event') {
                    if (evCfg) this.startSpaceEventBattle(evCfg);
                    else this.navigateHome();
                } else if (mode === 'endless') {
                    if (endlessCfg) {
                        this.startEndlessNode(endlessCfg);
                    } else {
                        this.startEndlessWave(lv);
                    }
                } else {
                    this.startCampaignLevel(lv);
                }
                void settle;
            };
            const onRestart = () => {
                if (!this.session) return;
                if (restartCost > 0 && GameState.instance.getLiveStamina() < restartCost) {
                    this.showStaminaRefillModal({
                        requiredStamina: restartCost,
                        onReady: execSettingsRestart,
                    });
                    return;
                }
                execSettingsRestart();
            };

            if (showQuickHome) {
                createButton(
                    'SettingsRestartBtn',
                    panel,
                    restartLabel,
                    220,
                    54,
                    '#18305E',
                    Colors.textMain,
                    restartFont,
                    onRestart,
                    Colors.secondary,
                    'btn_secondary',
                    'replay'
                ).node.setPosition(-120, -214);

                createButton(
                    'SettingsHomeBtn',
                    panel,
                    '返回首页',
                    220,
                    54,
                    '#0D1736E6',
                    Colors.textMain,
                    19,
                    () => {
                        this.closeModal();
                        if (!this.session || this.session.finished || this.session.isTutorial) {
                            this.navigateHome();
                            return;
                        }
                        this.showQuitBattleConfirmModal(() => {
                            const settle = this.settleBattleExitIfNeeded('abandoned');
                            this.navigateHome();
                            void settle;
                        });
                    },
                    Colors.cardBorder,
                    'btn_disabled',
                    'home'
                ).node.setPosition(120, -214);
            } else {
                createButton(
                    'SettingsRestartBtn',
                    panel,
                    restartLabel,
                    280,
                    54,
                    '#18305E',
                    Colors.textMain,
                    restartFont,
                    onRestart,
                    Colors.secondary,
                    'btn_secondary',
                    'replay'
                ).node.setPosition(0, -214);
            }
        } else {
            createButton(
                'SettingsDoneBtn',
                panel,
                '完成',
                288,
                66,
                Colors.primary,
                Colors.textMain,
                24,
                () => this.closeModal(),
                '#FFD08A',
                'btn_primary'
            ).node.setPosition(0, -174);
        }
    }

    private showStoryModal(): void {
        const panel = this.clearAndShowModal(596, 610, '星核起源 · 拯救母星', Colors.secondary);

        const box = createUINode('StoryTextBox', panel, 520, 388);
        box.setPosition(0, 14);
        drawRoundRect(box, 520, 388, 18, '#080E22E8', Colors.cardBorder, 2);

        const story =
            '遥远星域的蔚蓝母星，曾依靠「星核矩阵」维持生机与灯火。\n\n' +
            '一场突如其来的星际磁暴震碎了母星的能量中枢，珍贵的菱形星核散落在十座递进深空的星域之中，自母星近轨一路延伸至创世奇点。\n\n' +
            '危机之下，履带机甲小队【星河奇兵】全员出动！指挥机器人沿星际轨道绕行突进，巧妙调度停机槽位，将散落的星核悉数回收。\n\n' +
            '收集星核，修复母星，向宇宙尽头远航！';

        const storyLabel = createLabel('StoryContent', box, story, 19, '#E2E8F0', false, 468, 352, true);
        storyLabel.lineHeight = 28;
        storyLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        storyLabel.verticalAlign = Label.VerticalAlign.TOP;
        storyLabel.node.setPosition(0, -2);

        createButton(
            'StoryGoBtn',
            panel,
            '立即出击',
            280,
            66,
            Colors.primary,
            Colors.textMain,
            24,
            () => this.closeModal(),
            '#FFD08A',
            'btn_primary',
            'play'
        ).node.setPosition(0, -234);
    }

    private drawStarIcon(parent: Node, x: number, y: number, r: number, hex: string): void {
        const node = createUINode('StarIcon', parent, r * 2.4, r * 2.4);
        node.setPosition(x, y);
        const g = node.addComponent(Graphics);
        g.fillColor = new Color().fromHEX(hex);
        for (let i = 0; i < 10; i++) {
            const ang = (Math.PI / 2) + (i * Math.PI) / 5;
            const rad = i % 2 === 0 ? r : r * 0.45;
            const px = Math.cos(ang) * rad;
            const py = Math.sin(ang) * rad;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
        }
        g.close();
        g.fill();
    }

    private drawMiniDiamond(g: Graphics, cx: number, cy: number, rx: number, ry: number, hex: string): void {
        const c = new Color().fromHEX(hex);
        c.a = 210;
        g.moveTo(cx, cy + ry);
        g.lineTo(cx + rx, cy);
        g.lineTo(cx, cy - ry);
        g.lineTo(cx - rx, cy);
        g.close();
        g.fillColor = c;
        g.fill();
        g.moveTo(cx, cy + ry);
        g.lineTo(cx + rx * 0.5, cy);
        g.lineTo(cx - rx, cy);
        g.close();
        g.fillColor = new Color(255, 255, 255, 110);
        g.fill();
    }

    // (removed unused legacy drawAudioIcon referencing deleted homeAudioIconGfx)

    // =========================================================================
    // 5. 主循环（首页机器人呼吸 + 局内连续流搬运）
    // =========================================================================

    private clipPolyToConvexHex(
        poly: Array<[number, number]>,
        hw: number,
        hh: number,
        chamfer: number
    ): Array<[number, number]> {
        // 顺时针凸六边形顶点（匹配 home_btn_start.png 内框区域）
        const hex: Array<[number, number]> = [
            [-hw + chamfer, hh],
            [hw - chamfer, hh],
            [hw, 0],
            [hw - chamfer, -hh],
            [-hw + chamfer, -hh],
            [-hw, 0],
        ];
        let output = poly;
        for (let i = 0; i < hex.length; i++) {
            if (output.length === 0) break;
            const [ax, ay] = hex[i];
            const [bx, by] = hex[(i + 1) % hex.length];
            const ex = bx - ax;
            const ey = by - ay;
            const isInside = (px: number, py: number): boolean => ex * (py - ay) - ey * (px - ax) <= 0;
            const intersect = (
                p1: [number, number],
                p2: [number, number]
            ): [number, number] => {
                const dx = p2[0] - p1[0];
                const dy = p2[1] - p1[1];
                const denom = dx * ey - dy * ex;
                if (Math.abs(denom) < 1e-6) return p1;
                const t = ((ax - p1[0]) * ey - (ay - p1[1]) * ex) / denom;
                return [p1[0] + t * dx, p1[1] + t * dy];
            };
            const input = output;
            output = [];
            for (let j = 0; j < input.length; j++) {
                const curr = input[j];
                const prev = input[(j + input.length - 1) % input.length];
                const currIn = isInside(curr[0], curr[1]);
                const prevIn = isInside(prev[0], prev[1]);
                if (currIn) {
                    if (!prevIn) output.push(intersect(prev, curr));
                    output.push(curr);
                } else if (prevIn) {
                    output.push(intersect(prev, curr));
                }
            }
        }
        return output;
    }

    private drawHomePlayLightFx(t: number): void {
        const g = this.homePlayFxGfx;
        if (!g || !g.isValid) return;
        g.clear();

        // 1) 六边形内斜向流光扫过（2.8s 周期：0.72s 快速划过 + 停顿呼吸）
        const cycle = t % 2.8;
        if (cycle < 0.72) {
            const u = cycle / 0.72;
            const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            const cx = -295 + ease * 590;
            const slant = 30;
            const bandH = 64;
            const drawBand = (offsetX: number, halfW: number, color: Color): void => {
                const mx = cx + offsetX;
                const raw: Array<[number, number]> = [
                    [mx - halfW + slant, bandH],
                    [mx + halfW + slant, bandH],
                    [mx + halfW - slant, -bandH],
                    [mx - halfW - slant, -bandH],
                ];
                const clipped = this.clipPolyToConvexHex(raw, 222, 51, 54);
                if (clipped.length < 3) return;
                g.moveTo(clipped[0][0], clipped[0][1]);
                for (let i = 1; i < clipped.length; i++) {
                    g.lineTo(clipped[i][0], clipped[i][1]);
                }
                g.close();
                g.fillColor = color;
                g.fill();
            };
            drawBand(0, 48, new Color(255, 248, 210, 56));
            drawBand(0, 16, new Color(255, 255, 245, 138));
            drawBand(-38, 7, new Color(255, 245, 200, 92));
        }

        // 2) 3 颗边缘四角星微闪，增强按钮生命力与点击引导
        const sparkles: Array<[number, number, number, number, number]> = [
            [-158, 46, 11, 3.6, 0.2],
            [166, 44, 10, 4.1, 2.1],
            [214, 0, 12, 3.2, 4.3],
        ];
        for (const [sx, sy, maxR, spd, phase] of sparkles) {
            const pulse = Math.max(0, Math.sin(t * spd + phase));
            const tw = pulse * pulse;
            if (tw < 0.08) continue;
            const r = maxR * (0.45 + 0.55 * tw);
            const inner = r * 0.24;
            g.moveTo(sx, sy + r);
            g.lineTo(sx + inner, sy + inner);
            g.lineTo(sx + r, sy);
            g.lineTo(sx + inner, sy - inner);
            g.lineTo(sx, sy - r);
            g.lineTo(sx - inner, sy - inner);
            g.lineTo(sx - r, sy);
            g.lineTo(sx - inner, sy + inner);
            g.close();
            g.fillColor = new Color(255, 252, 224, Math.round(235 * tw));
            g.fill();
        }
    }

    private drawStarMapAmbientFx(t: number): void {
        const g = this.starMapAmbientGfx;
        if (!g || !g.isValid) return;
        g.clear();

        // 1) 轻柔闪烁的深空微星（峰值带四角十字微芒）
        for (const s of this.starMapStars) {
            const p = (Math.sin(t * s.speed + s.phase) + 1) * 0.5;
            const tw = 0.25 + 0.75 * p * p;
            const col = s.warm
                ? new Color(254, 240, 178, Math.round(205 * tw))
                : new Color(196, 235, 255, Math.round(215 * tw));
            g.fillColor = col;
            g.circle(s.x, s.y, s.r * (0.65 + 0.35 * tw));
            g.fill();
            if (p > 0.78 && s.r > 2.2) {
                const len = s.r * (1.8 + 1.4 * (p - 0.78) / 0.22);
                const inner = s.r * 0.3;
                g.moveTo(s.x, s.y + len);
                g.lineTo(s.x + inner, s.y + inner);
                g.lineTo(s.x + len, s.y);
                g.lineTo(s.x + inner, s.y - inner);
                g.lineTo(s.x, s.y - len);
                g.lineTo(s.x - inner, s.y - inner);
                g.lineTo(s.x - len, s.y);
                g.lineTo(s.x - inner, s.y + inner);
                g.close();
                g.fillColor = new Color(col.r, col.g, col.b, Math.round(135 * tw));
                g.fill();
            }
        }

        // 2) 缓慢漂移的宇宙微尘光斑
        const hw = this.fullWidth * 0.5 + 44;
        const hh = this.fullHeight * 0.5 + 36;
        for (const m of this.starMapMotes) {
            const rawX = ((m.x + t * m.vx + hw) % (hw * 2) + hw * 2) % (hw * 2) - hw;
            const rawY = ((m.y + t * m.vy + hh) % (hh * 2) + hh * 2) % (hh * 2) - hh;
            const pulse = 0.4 + 0.6 * ((Math.sin(t * 1.4 + m.phase) + 1) * 0.5);
            g.fillColor = m.cyan
                ? new Color(56, 189, 248, Math.round(48 * pulse))
                : new Color(253, 224, 71, Math.round(36 * pulse));
            g.circle(rawX, rawY, m.r * 2.2);
            g.fill();
            g.fillColor = m.cyan
                ? new Color(224, 242, 254, Math.round(118 * pulse))
                : new Color(254, 249, 195, Math.round(96 * pulse));
            g.circle(rawX, rawY, m.r * 0.72);
            g.fill();
        }
    }

    private drawStarMapMeteorFx(t: number): void {
        const g = this.starMapMeteorGfx;
        if (!g || !g.isValid) return;
        g.clear();

        // 3 条错落斜向轨道循环出现，均用像素空间单位方向向量 (ux, uy) 驱动位置与尾迹，
        // 确保流星移动方向与尾迹倾斜角度在任意屏幕比例下 100% 严格一致
        const tracks: Array<{
            startX: number;
            startY: number;
            angleDeg: number;
            travel: number;
            tailLen: number;
            tint: [number, number, number];
        }> = [
            { startX: 0.44, startY: 0.38, angleDeg: -146, travel: 680, tailLen: 225, tint: [110, 214, 255] },
            { startX: 0.32, startY: 0.16, angleDeg: -140, travel: 600, tailLen: 185, tint: [138, 198, 255] },
            { startX: 0.48, startY: 0.24, angleDeg: -152, travel: 720, tailLen: 205, tint: [255, 224, 152] },
        ];

        const period = 3.8;
        const flightDur = 0.88;
        const cycleIdx = Math.floor(t / period);
        const phase = t % period;
        if (phase >= flightDur) return;

        const tr = tracks[cycleIdx % tracks.length];
        const u = phase / flightDur;
        const posU = 0.22 * u + 0.78 * (1 - (1 - u) * (1 - u));

        let fade = 1;
        if (u < 0.14) {
            fade = u / 0.14;
        } else if (u > 0.62) {
            fade = Math.max(0, 1 - (u - 0.62) / 0.38);
        }
        fade = fade * fade * (3 - 2 * fade);
        if (fade < 0.01) return;

        const rad = (tr.angleDeg * Math.PI) / 180;
        const ux = Math.cos(rad);
        const uy = Math.sin(rad);
        const bx = -ux;
        const by = -uy;
        const nx = -uy;
        const ny = ux;

        const sx0 = tr.startX * this.fullWidth;
        const sy0 = tr.startY * this.fullHeight;
        const hx = sx0 + ux * tr.travel * posU;
        const hy = sy0 + uy * tr.travel * posU;
        const curLen = tr.tailLen * Math.min(1, u * 4.5) * (0.65 + 0.35 * fade);

        const drawTaperedRibbon = (
            maxLen: number,
            headHalfW: number,
            rgb: [number, number, number],
            maxAlpha: number
        ): void => {
            const segs = 8;
            for (let k = 0; k < segs; k++) {
                const f0 = k / segs;
                const f1 = (k + 1) / segs;
                const d0 = maxLen * f0;
                const d1 = maxLen * f1;
                const w0 = headHalfW * (1 - f0);
                const w1 = headHalfW * (1 - f1);
                const fm = (f0 + f1) * 0.5;
                const a = Math.round(maxAlpha * fade * (1 - fm) * (1 - fm));
                if (a < 2) continue;

                const p0x = hx + bx * d0;
                const p0y = hy + by * d0;
                const p1x = hx + bx * d1;
                const p1y = hy + by * d1;

                g.fillColor = new Color(rgb[0], rgb[1], rgb[2], a);
                g.moveTo(p0x + nx * w0, p0y + ny * w0);
                g.lineTo(p0x - nx * w0, p0y - ny * w0);
                g.lineTo(p1x - nx * w1, p1y - ny * w1);
                g.lineTo(p1x + nx * w1, p1y + ny * w1);
                g.close();
                g.fill();
            }
        };

        // 1) 多层渐细彗尾：大气光晕带 + 青白等离子尾迹 + 白炽核心针
        drawTaperedRibbon(curLen, 7.2, tr.tint, 138);
        drawTaperedRibbon(curLen * 0.68, 3.2, [220, 244, 255], 228);
        drawTaperedRibbon(curLen * 0.34, 1.4, [255, 255, 255], 255);

        // 2) 尾部逸散的细碎星尘微火（严格沿尾迹方向排布）
        const sparks: Array<[number, number, number]> = [
            [0.10, -2.6, 1.7],
            [0.20, 3.4, 1.5],
            [0.34, -4.4, 1.3],
            [0.48, 2.9, 1.2],
            [0.62, -3.6, 1.0],
            [0.74, 4.8, 0.9],
        ];
        for (let i = 0; i < sparks.length; i++) {
            const [distFrac, sideBase, radBase] = sparks[i];
            const dist = curLen * distFrac;
            const drift = sideBase + Math.sin(t * 14 + i * 2.1 + cycleIdx) * 1.4;
            const sx = hx + bx * dist + nx * drift;
            const sy = hy + by * dist + ny * drift;
            const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 19 + i * 1.7));
            const sa = Math.round(215 * fade * (1 - distFrac * 0.72) * tw);
            if (sa < 8) continue;
            g.fillColor = new Color(tr.tint[0], tr.tint[1], tr.tint[2], Math.round(sa * 0.55));
            g.circle(sx, sy, radBase * 2.0);
            g.fill();
            g.fillColor = new Color(255, 255, 255, sa);
            g.circle(sx, sy, radBase);
            g.fill();
        }

        // 3) 彗头耀斑：柔光外晕 + 亮白核 + 十字衍射星芒
        g.fillColor = new Color(tr.tint[0], tr.tint[1], tr.tint[2], Math.round(78 * fade));
        g.circle(hx, hy, 16);
        g.fill();
        g.fillColor = new Color(210, 240, 255, Math.round(165 * fade));
        g.circle(hx, hy, 8.5);
        g.fill();

        const drawStarCross = (r: number, inner: number, rotRad: number, alpha: number): void => {
            g.fillColor = new Color(255, 255, 255, alpha);
            for (let k = 0; k < 8; k++) {
                const a = rotRad + (k * Math.PI) / 4;
                const rr = k % 2 === 0 ? r : inner;
                const px = hx + Math.cos(a) * rr;
                const py = hy + Math.sin(a) * rr;
                if (k === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.close();
            g.fill();
        };
        drawStarCross(15.5, 2.2, 0, Math.round(235 * fade));
        drawStarCross(8.5, 1.4, Math.PI / 4, Math.round(185 * fade));

        g.fillColor = new Color(255, 255, 255, Math.round(255 * fade));
        g.circle(hx, hy, 3.3);
        g.fill();
    }

    private drawStarMapRouteFx(t: number): void {
        const g = this.starMapRouteFxGfx;
        if (!g || !g.isValid) return;
        g.clear();

        for (let rIdx = 0; rIdx < this.starMapRoutesData.length; rIdx++) {
            const rt = this.starMapRoutesData[rIdx];
            const { p0, c, p2, mid, unlocked } = rt;
            const speed = unlocked ? 0.34 : 0.16;

            // 3 道错位能量流光沿二次贝塞尔航道滑行
            const pulseCount = unlocked ? 3 : 2;
            for (let k = 0; k < pulseCount; k++) {
                const head = (t * speed + k / pulseCount + rIdx * 0.27) % 1;
                const steps = 6;
                for (let s = steps; s >= 0; s--) {
                    const u = head - s * 0.022;
                    if (u < 0 || u > 1) continue;
                    const inv = 1 - u;
                    const px = inv * inv * p0.x + 2 * inv * u * c.x + u * u * p2.x;
                    const py = inv * inv * p0.y + 2 * inv * u * c.y + u * u * p2.y;
                    const fade = (1 - s / (steps + 1)) * Math.sin(u * Math.PI);
                    const rad = unlocked ? (3.2 + (steps - s) * 0.55) : (2.2 + (steps - s) * 0.28);
                    g.fillColor = unlocked
                        ? new Color(125, 211, 252, Math.round(135 * fade))
                        : new Color(125, 211, 252, Math.round(52 * fade));
                    g.circle(px, py, rad * 1.9);
                    g.fill();
                    if (s <= 1) {
                        g.fillColor = unlocked
                            ? new Color(240, 249, 255, Math.round(245 * fade))
                            : new Color(186, 230, 253, Math.round(92 * fade));
                        g.circle(px, py, rad * 0.72);
                        g.fill();
                    }
                }
            }

            // 中点跃迁光球扩散涟漪 + 呼吸亮核
            const rip = (t * (unlocked ? 0.85 : 0.45) + rIdx * 0.37) % 1;
            const ripR = (unlocked ? 10 : 8) + rip * (unlocked ? 26 : 16);
            g.strokeColor = unlocked
                ? new Color(125, 211, 252, Math.round(170 * (1 - rip)))
                : new Color(125, 211, 252, Math.round(68 * (1 - rip)));
            g.lineWidth = 2.0 * (1 - rip * 0.5);
            g.circle(mid.x, mid.y, ripR);
            g.stroke();

            const corePulse = 0.75 + 0.25 * Math.sin(t * 3.4 + rIdx * 1.7);
            g.fillColor = unlocked
                ? new Color(240, 249, 255, Math.round(230 * corePulse))
                : new Color(186, 230, 253, Math.round(115 * corePulse));
            g.circle(mid.x, mid.y, (unlocked ? 5.6 : 3.8) * corePulse);
            g.fill();
        }
    }

    private drawStarMapEnterFx(t: number): void {
        const g = this.starMapEnterFxGfx;
        if (!g || !g.isValid) return;
        g.clear();

        // 2.9s 周期斜向流光扫过（适配新圆润胶囊按钮尺寸）
        const hw = 98;
        const hh = 32;
        const chamfer = 26;
        const cycle = t % 2.9;
        if (cycle < 0.68) {
            const u = cycle / 0.68;
            const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
            const cx = -132 + ease * 264;
            const slant = 18;
            const bandH = 44;
            const drawBand = (offsetX: number, halfW: number, color: Color): void => {
                const mx = cx + offsetX;
                const raw: Array<[number, number]> = [
                    [mx - halfW + slant, bandH],
                    [mx + halfW + slant, bandH],
                    [mx + halfW - slant, -bandH],
                    [mx - halfW - slant, -bandH],
                ];
                const clipped = this.clipPolyToConvexHex(raw, hw, hh, chamfer);
                if (clipped.length < 3) return;
                g.moveTo(clipped[0][0], clipped[0][1]);
                for (let i = 1; i < clipped.length; i++) {
                    g.lineTo(clipped[i][0], clipped[i][1]);
                }
                g.close();
                g.fillColor = color;
                g.fill();
            };
            drawBand(0, 26, new Color(255, 248, 210, 56));
            drawBand(0, 9, new Color(255, 255, 245, 148));
            drawBand(-20, 4, new Color(255, 245, 200, 92));
        }

        // 2 颗柔和边缘四角星微闪
        const sparkles: Array<[number, number, number, number, number]> = [
            [-68, 30, 8.5, 3.5, 0.4],
            [74, -26, 8.0, 3.9, 2.3],
        ];
        for (const [sx, sy, maxR, spd, phase] of sparkles) {
            const pulse = Math.max(0, Math.sin(t * spd + phase));
            const tw = pulse * pulse;
            if (tw < 0.08) continue;
            const r = maxR * (0.45 + 0.55 * tw);
            const inner = r * 0.25;
            g.moveTo(sx, sy + r);
            g.lineTo(sx + inner, sy + inner);
            g.lineTo(sx + r, sy);
            g.lineTo(sx + inner, sy - inner);
            g.lineTo(sx, sy - r);
            g.lineTo(sx - inner, sy - inner);
            g.lineTo(sx - r, sy);
            g.lineTo(sx - inner, sy + inner);
            g.close();
            g.fillColor = new Color(255, 252, 224, Math.round(230 * tw));
            g.fill();
        }
    }

    protected update(dt: number): void {
        this.animTime += dt;

        // 离开星图即清理解锁动画与等待：必须放在各 phase 的提前 return 之前，
        // 否则回首页 / 基地 / 榜单时等待会残留，结算回包后可能延后补播。
        if (GameState.instance.phase !== 'starmap') {
            if (this.starMapUnlockFx) this.cleanupStarMapUnlockFx();
            if (this.starMapUnlockFxWait) {
                this.starMapUnlockFxWait = null;
                this.starMapUnlockFxWaitToken += 1;
            }
        }

        // 非对局期间分帧预热晶核/小车对象池，消除首次进大关的节点创建尖峰
        if (GameState.instance.phase !== 'playing' && !this.crystalPoolPrewarmed && this.gameplayView?.isReady()) {
            this.crystalPoolPrewarmed = this.gameplayView.prewarmPoolsStep(Math.max(324, this.crystalPoolTarget), 36);
        }

        // 局内「探索中…」冷生成分帧推进与 200ms 淡出
        if (this.pendingStageGen) {
            if (this.playLoadingRingNode && this.playLoadingRingNode.isValid) {
                this.playLoadingRingNode.angle -= dt * 110;
            }
            if (!this.pendingStageGen.timedOut) {
                this.pendingStageGen.elapsed += dt;
                if (this.pendingStageGen.stepHandle.step(8)) {
                    const req = this.pendingStageGen;
                    this.pendingStageGen = null;
                    const stage = req.stepHandle.finalize();
                    this.commitGeneratedStageAndStartBattle(
                        stage,
                        req.mode,
                        req.levelOrWave,
                        req.isTutorial,
                        req.boosterId,
                        req.endlessStage,
                        req.expectedCost,
                        req.expectedSeedOffset,
                        req.spaceEvent
                    );
                    this.playLoadingFadingOut = true;
                } else if (this.pendingStageGen.elapsed >= 8.0) {
                    this.pendingStageGen.timedOut = true;
                    if (this.playLoadingTimeoutBox) this.playLoadingTimeoutBox.active = true;
                }
            }
        } else if (this.playLoadingFadingOut && this.playLoadingOverlay && this.playLoadingOverlay.isValid) {
            if (this.playLoadingOpacity && this.playLoadingOpacity.isValid) {
                const nextOp = this.playLoadingOpacity.opacity - Math.round(dt * 1275);
                if (nextOp <= 0) {
                    this.playLoadingOpacity.opacity = 0;
                    this.playLoadingOverlay.active = false;
                    this.playLoadingFadingOut = false;
                } else {
                    this.playLoadingOpacity.opacity = nextOp;
                }
            } else {
                this.playLoadingOverlay.active = false;
                this.playLoadingFadingOut = false;
            }
        }

        if (this.bootOverlayNode && this.bootOverlayNode.isValid && this.bootOverlayNode.active) {
            if (this.bootFadingOut) {
                if (this.bootOverlayOpacity && this.bootOverlayOpacity.isValid) {
                    const nextOp = this.bootOverlayOpacity.opacity - Math.round(dt * 1400);
                    if (nextOp <= 0) {
                        this.bootOverlayOpacity.opacity = 0;
                        this.bootOverlayNode.active = false;
                        this.bootFadingOut = false;
                        this.disposeBootLogoAssets();
                    } else {
                        this.bootOverlayOpacity.opacity = nextOp;
                    }
                } else {
                    this.bootOverlayNode.active = false;
                    this.bootFadingOut = false;
                    this.disposeBootLogoAssets();
                }
            } else if (this.bootProgress < this.bootTargetProgress) {
                this.bootProgress = Math.min(this.bootTargetProgress, this.bootProgress + dt * 0.45);
                this.drawBootProgress(this.bootProgress);
            }
        }

        if (this.toastTimer > 0) {
            this.toastTimer -= dt;
            if (this.toastTimer <= 0 && this.toastNode && this.toastNode.isValid) {
                this.toastNode.active = false;
            }
        }
        if (this.playHintTimer > 0) {
            this.playHintTimer -= dt;
            if (this.playHintTimer <= 0) {
                this.clearPlayHint();
            }
        }

        if (GameState.instance.phase === 'base') {
            this.basePageView?.tick(dt);
            return;
        }

        if (GameState.instance.phase === 'rank') {
            if (this.rankSharedTex) {
                this.rankRetryElapsed += dt;
                if (this.rankRetryStage === 0 && this.rankRetryElapsed >= 0.25) {
                    this.rankRetryStage = 1;
                    Platform.rank.postOpenDataMessage({
                        type: 'renderRank',
                        tab: this.rankTab,
                        width: this.rankSharedViewW,
                        height: this.rankSharedViewH,
                        selfNickName: GameState.instance.save.userProfile?.nickName || '',
                        refresh: false,
                    });
                } else if (this.rankRetryStage === 1 && this.rankRetryElapsed >= 0.9) {
                    this.rankRetryStage = 2;
                    Platform.rank.postOpenDataMessage({
                        type: 'renderRank',
                        tab: this.rankTab,
                        width: this.rankSharedViewW,
                        height: this.rankSharedViewH,
                        selfNickName: GameState.instance.save.userProfile?.nickName || '',
                        refresh: false,
                    });
                }
                this.rankSharedRefreshTimer += dt;
                if (this.rankSharedRefreshTimer >= 0.066) {
                    this.rankSharedRefreshTimer = 0;
                    this.uploadRankSharedCanvas();
                }
            }
            return;
        }

        if (GameState.instance.phase === 'home') {
            this.homeHudTickTimer += dt;
            if (this.homeHudTickTimer >= 1) {
                this.homeHudTickTimer = 0;
                const gs = GameState.instance;
                if (gs.onlineReady && this.homeStarsLabel && this.homeStarsLabel.isValid) {
                    if (this.syncHomeStaminaDisplay()) {
                        this.layoutHomeTopResources();
                    }
                }
            }
            if (this.homeStarGroupNode && this.homeStarGroupNode.isValid && this.homeStaminaOpacity?.isValid) {
                if (this.homeStaminaIsFull) {
                    const pulse = (Math.sin(this.animTime * 4.2) + 1) * 0.5;
                    this.homeStaminaOpacity.opacity = Math.round(130 + pulse * 125);
                    const sc = 1 + pulse * 0.06;
                    this.homeStarGroupNode.setScale(sc, sc, 1);
                } else {
                    this.homeStaminaOpacity.opacity = 255;
                    this.homeStarGroupNode.setScale(1, 1, 1);
                }
            }
            if (this.homeMascotNode && this.homeMascotNode.active) {
                const breath = 1 + Math.sin(this.animTime * 2.4) * 0.015;
                this.homeMascotNode.setScale(breath, breath, 1);
            }
            if (this.homeMascotGlowNode && this.homeMascotGlowNode.isValid) {
                const gs = 1 + Math.sin(this.animTime * 2.4) * 0.04;
                this.homeMascotGlowNode.setScale(gs, gs, 1);
            }
            if (this.homePlayVisualNode && this.homePlayVisualNode.isValid) {
                const ps = 1 + Math.sin(this.animTime * 3.1) * 0.018;
                this.homePlayVisualNode.setScale(ps, ps, 1);
            }
            if (this.homePlayGlowNode && this.homePlayGlowNode.isValid) {
                const gp = (Math.sin(this.animTime * 3.1) + 1) * 0.5;
                const gScale = 1 + gp * 0.036;
                this.homePlayGlowNode.setScale(gScale, gScale, 1);
                this.homePlayGlowOpacity.opacity = Math.round(125 + gp * 103);
            }
            this.drawHomePlayLightFx(this.animTime);
            if (this.homeEventAlertNode && this.homeEventAlertNode.active && this.homeEventPulseGfx?.isValid) {
                const ev = GameState.instance.getSpaceEvent();
                const isShield = Boolean(ev?.shieldIntercepted);
                const pCol = isShield ? new Color(250, 204, 21, 180) : new Color(251, 113, 133, 210);
                const wave = (this.animTime * 1.4) % 1;
                const pg = this.homeEventPulseGfx;
                pg.clear();
                pg.strokeColor = new Color(pCol.r, pCol.g, pCol.b, Math.round((1 - wave) * 200));
                pg.lineWidth = 3.2 * (1 - wave * 0.4);
                pg.circle(0, 0, 34 + wave * 14);
                pg.stroke();
            }
            return;
        }

        if (GameState.instance.phase === 'starmap') {
            const t = this.animTime;
            const p = this.starMapParallax.step(dt);
            const contentY = this.starMapContentNode && this.starMapContentNode.isValid
                ? this.starMapContentNode.position.y
                : 0;
            const maxOffset = Math.max(1, this.starMapContentH - this.starMapViewH);
            const curOffset = Math.max(0, Math.min(maxOffset, contentY - (this.starMapViewH - this.starMapContentH) * 0.5));
            const scrollRatio = 1 - curOffset / maxOffset; // 0 = 星域01(底) → 1 = 星域10(顶)

            if (this.starMapBgImgNode && this.starMapBgImgNode.isValid) {
                const bgScrollDriftY = (0.5 - scrollRatio) * 32;
                this.starMapBgImgNode.setPosition(-p.x * 58, -p.y * 44 + bgScrollDriftY);
            }
            if (this.starMapAmbientNode && this.starMapAmbientNode.isValid) {
                this.starMapAmbientNode.setPosition(-p.x * 34, -p.y * 26);
            }
            if (this.starMapMeteorNode && this.starMapMeteorNode.isValid) {
                this.starMapMeteorNode.setPosition(-p.x * 42, -p.y * 32);
            }
            if (this.starMapRouteParallaxNode && this.starMapRouteParallaxNode.isValid) {
                this.starMapRouteParallaxNode.setPosition(p.x * 16, p.y * 12);
            }

            this.drawStarMapAmbientFx(t);
            this.drawStarMapMeteorFx(t);
            this.drawStarMapRouteFx(t);

            const focusRange = Math.max(240, this.starMapViewH * 0.48);
            const bottomFadeStart = this.starMapViewH * 0.38;
            const bottomFadeEnd = this.starMapViewH * 0.52;
            const topFadeStart = this.starMapViewH * 0.52;
            const topFadeEnd = this.starMapViewH * 0.68;
            for (const cfg of STAR_MAP_NODES) {
                const ref = this.starMapNodeRefs[cfg.sceneId];
                if (!ref) continue;
                if (ref.holderNode && ref.holderNode.isValid) {
                    ref.holderNode.setPosition(
                        ref.holderBaseX + p.x * 22 * ref.depthFactor,
                        ref.holderBaseY + p.y * 16 * ref.depthFactor
                    );
                }

                // 对称景深焦点缩放 + 分层铭牌缩放 + 仅底部面板侧柔Fade（顶部星域从屏幕顶端完整显现）
                const vy = contentY + ref.holderBaseY;
                const normDist = Math.min(1, Math.abs(vy - this.starMapFocusVy) / focusRange);
                const smoothDist = normDist * normDist * (3 - 2 * normDist);
                const focusWeight = 1 - smoothDist;

                const planetDepthScale = 0.76 + 0.39 * focusWeight; // 0.76x 远景 → 1.15x 焦点
                const badgeDepthScale = 0.88 + 0.16 * focusWeight;  // 0.88x 远景 → 1.04x 焦点
                const depthAlpha = 0.72 + 0.28 * focusWeight;
                let edgeFade = 1;
                if (vy < 0) {
                    const down = -vy;
                    edgeFade = down <= bottomFadeStart
                        ? 1
                        : Math.max(0, 1 - (down - bottomFadeStart) / Math.max(1, bottomFadeEnd - bottomFadeStart));
                } else if (vy > topFadeStart) {
                    edgeFade = Math.max(0, 1 - (vy - topFadeStart) / Math.max(1, topFadeEnd - topFadeStart));
                }
                if (ref.holderOpacity && ref.holderOpacity.isValid) {
                    ref.holderOpacity.opacity = Math.round(255 * depthAlpha * edgeFade);
                }
                if (ref.badgeNode && ref.badgeNode.isValid) {
                    ref.badgeNode.setScale(badgeDepthScale, badgeDepthScale, 1);
                }

                const bob = Math.sin(t * ref.floatSpeed + ref.floatPhase) * 4.2;
                const planetPx = p.x * 5.5 * ref.depthFactor;
                const planetPy = p.y * 4.0 * ref.depthFactor;
                const isSelected = cfg.sceneId === this.starMapSelectedId;
                const pScale = planetDepthScale * (isSelected ? 1 + Math.sin(t * 2.6) * 0.018 : 1);
                ref.planetNode.setPosition(planetPx, ref.baseY + bob + planetPy);
                ref.planetNode.setScale(pScale, pScale, 1);
                if (ref.auraNode && ref.auraNode.isValid) {
                    ref.auraNode.setPosition(-p.x * 3.0 * ref.depthFactor, ref.baseY - p.y * 2.2 * ref.depthFactor);
                    ref.auraNode.setScale(planetDepthScale, planetDepthScale, 1);
                }
                const auraPulse = 0.8 + 0.2 * Math.sin(t * ref.floatSpeed * 0.9 + ref.floatPhase);
                if (ref.auraOpacity && ref.auraOpacity.isValid) {
                    const isUnlocked = GameState.instance.isSceneUnlocked(cfg.sceneId);
                    ref.auraOpacity.opacity = Math.round((isUnlocked ? 215 : 120) * auraPulse * (0.65 + 0.35 * focusWeight));
                }
                if (isSelected) {
                    const hs = planetDepthScale * (1 + Math.sin(t * 2.6) * 0.032);
                    ref.haloNode.setScale(hs, hs, 1);
                    ref.haloNode.setPosition(planetPx * 0.65, ref.baseY + bob * 0.55 + planetPy * 0.65);
                    ref.orbitRingNode.setScale(planetDepthScale, planetDepthScale, 1);
                    ref.orbitRingNode.setPosition(planetPx * 0.85, ref.baseY + bob * 0.55 + planetPy * 0.85);
                    ref.orbitRingNode.angle = (t * 22) % 360;
                }
            }

            if (this.starMapThumbBoxNode && this.starMapThumbBoxNode.isValid) {
                let popScale = 1;
                if (this.starMapThumbPopTimer > 0) {
                    this.starMapThumbPopTimer = Math.max(0, this.starMapThumbPopTimer - dt);
                    const u = 1 - this.starMapThumbPopTimer / 0.2;
                    const c1 = 1.70158;
                    const c3 = c1 + 1;
                    popScale = 0.84 + 0.16 * (1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2));
                }
                this.starMapThumbBoxNode.setScale(popScale, popScale, 1);
                this.starMapThumbBoxNode.setPosition(this.starMapThumbBoxNode.position.x, Math.sin(t * 2.1) * 2.4);
            }

            if (this.starMapEnterGlowNode && this.starMapEnterGlowNode.isValid && this.starMapEnterGlowOpacity) {
                const gp = (Math.sin(t * 3.0) + 1) * 0.5;
                const gs = 1 + gp * 0.04;
                this.starMapEnterGlowNode.setScale(gs, gs, 1);
                this.starMapEnterGlowOpacity.opacity = Math.round(115 + gp * 115);
            }
            if (this.starMapEnterAdBadgeNode && this.starMapEnterAdBadgeNode.isValid && this.starMapEnterAdBadgeNode.active) {
                const bs = 1 + 0.06 * Math.sin(t * 4.2);
                this.starMapEnterAdBadgeNode.setScale(bs, bs, 1);
            }
            if (this.starMapEnterGuideTimer > 0 && this.starMapEnterGuideNode && this.starMapEnterGuideNode.isValid) {
                this.starMapEnterGuideTimer = Math.max(0, this.starMapEnterGuideTimer - dt);
                const bob = Math.abs(Math.sin(t * 7.2)) * 9;
                this.starMapEnterGuideNode.setPosition(
                    this.starMapEnterGuideNode.position.x,
                    this.starMapEnterGuideBaseY + bob
                );
                if (this.starMapEnterGuideOpacity && this.starMapEnterGuideOpacity.isValid) {
                    this.starMapEnterGuideOpacity.opacity =
                        this.starMapEnterGuideTimer < 0.35
                            ? Math.round((this.starMapEnterGuideTimer / 0.35) * 255)
                            : 255;
                }
                if (this.starMapEnterGuideTimer <= 0) {
                    this.starMapEnterGuideNode.active = false;
                }
            }
            this.drawStarMapEnterFx(t);
            this.stepStarMapUnlockFxWait(dt);
            this.stepStarMapUnlockFx(dt);
            return;
        }

        if (GameState.instance.phase === 'select' && this.worldMapView) {
            this.worldMapView.step(dt);
            return;
        }

        if (GameState.instance.phase === 'endless' && this.endlessMapView) {
            this.endlessMapView.update(dt);
            return;
        }

        if (GameState.instance.phase === 'playing' && this.session && !this.session.finished) {
            // 教学关：用跳动金色指针提示下一个可派出的队伍
            if (this.session.isTutorial && this.tutorialPointerNode) {
                const nextCol = this.board.queues.findIndex((q) => q.length > 0 && q[0] !== null);
                if (nextCol >= 0) {
                    const qp = this.board.getQueueItemWorldPos(nextCol, 0, this.queueTopY);
                    const liftY = this.gameplayView?.isReady()
                        ? this.gameplayView.layout.queueRowYs[0] + this.gameplayView.layout.queueRobotSizes[0] / 2 + 16
                        : 42;
                    this.tutorialPointerNode.active = true;
                    this.tutorialPointerNode.setPosition(qp.x, qp.y + liftY + Math.sin(this.animTime * 6.5) * 6);
                } else {
                    this.tutorialPointerNode.active = false;
                }
            } else if (this.tutorialPointerNode && this.tutorialPointerNode.active) {
                this.tutorialPointerNode.active = false;
            }

            const scaledDt = dt * this.speedMultiplier;
            const uiAnimActive = this.gameplayView ? this.gameplayView.stepAnimations(dt) : false;
            const dispatched = this.board.stepStreamDispatch(scaledDt, this.dockY);
            const { boardChanged, delivered } = this.board.stepRunners(scaledDt, 280);
            const fxActive = this.board.stepMagnetEffects(dt);
            if (delivered > 0) {
                AudioManager.playPickup();
            }

            if (this.magnetSelectMode && this.board.getMagnetCandidateSlotIndices().length === 0) {
                this.setMagnetSelectMode(false);
            }

            if (
                uiAnimActive ||
                dispatched ||
                boardChanged ||
                delivered > 0 ||
                fxActive ||
                this.magnetSelectMode ||
                this.board.runners.length > 0
            ) {
                this.redrawPlayScene();
            }

            if (this.board.isVictory()) {
                this.handlePlayVictory();
            } else if (!this.modalLayer.active && !this.gameplayView?.hasActiveAnimations() && this.board.isStuckFailure()) {
                this.handlePlayStuck();
            }
        }
    }
}
