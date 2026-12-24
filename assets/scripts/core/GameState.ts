import { sys } from 'cc';
import { PREVIEW } from 'cc/env';
import {
    ENDLESS_UNLOCK_LEVEL,
    LEVELS_PER_SCENE,
    SceneId,
    SCENES,
    TOTAL_CAMPAIGN_LEVELS,
} from '../data/GameTypes';

export type GamePhase = 'home' | 'select' | 'playing' | 'codex' | 'supply' | 'rank';

export type InventoryPropKey = 'undo' | 'shuffle' | 'extra_slot' | 'magnet';

export interface PropInventory {
    undo: number;
    shuffle: number;
    extra_slot: number;
    magnet: number;
}

export interface UserProfile {
    nickName: string;
    avatarUrl: string;
}

export interface SaveData {
    currentLevel: number;               // 当前待挑战的闯关编号 (1..200)
    maxClearedLevel: number;            // 已通关的最高关卡编号 (0..200)
    levelStars: Record<number, number>; // 每关最佳星级 (1..3)
    endlessBestWave: number;            // 无尽模式最高通关波次
    endlessCurrentWave: number;         // 无尽模式下次开始的波次 (1+)
    totalCoresCarried: number;          // 累计搬运菱形晶核总数
    tutorialCompleted: boolean;         // 是否已完成首次新手教学关
    propInventory: PropInventory;       // 补给道具库存（补给页领取后持久化）
    userProfile?: UserProfile;          // 本地缓存的微信头像昵称
}

const SAVE_KEY = 'robocore_campaign_save_v1';

function createDefaultInventory(): PropInventory {
    return {
        undo: 0,
        shuffle: 0,
        extra_slot: 0,
        magnet: 0,
    };
}

function createDefaultSave(): SaveData {
    return {
        currentLevel: 1,
        maxClearedLevel: 0,
        levelStars: {},
        endlessBestWave: 0,
        endlessCurrentWave: 1,
        totalCoresCarried: 0,
        tutorialCompleted: false,
        propInventory: createDefaultInventory(),
    };
}

/**
 * 纯闯关版全局状态与本地存档（无体力限制、无限畅玩）
 */
export class GameState {
    private static _instance: GameState | null = null;
    public phase: GamePhase = 'home';
    public save: SaveData = createDefaultSave();

    public static get instance(): GameState {
        if (!this._instance) {
            this._instance = new GameState();
            this._instance.load();
        }
        return this._instance;
    }

    public load(): void {
        try {
            const raw = sys.localStorage.getItem(SAVE_KEY);
            if (!raw) {
                this.save = createDefaultSave();
            } else {
                const parsed = JSON.parse(raw);
                this.save = {
                    ...createDefaultSave(),
                    ...parsed,
                    levelStars: parsed?.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
                    propInventory: {
                        ...createDefaultInventory(),
                        ...(parsed?.propInventory && typeof parsed.propInventory === 'object' ? parsed.propInventory : {}),
                    },
                };
            }
        } catch {
            this.save = createDefaultSave();
        }
        this.save.currentLevel = Math.max(1, Math.min(TOTAL_CAMPAIGN_LEVELS, this.save.currentLevel || 1));
        this.save.maxClearedLevel = Math.max(0, Math.min(TOTAL_CAMPAIGN_LEVELS, this.save.maxClearedLevel || 0));
        this.save.endlessCurrentWave = Math.max(1, this.save.endlessCurrentWave || 1);
        // 老存档兼容：已有通关记录的老玩家默认跳过首次教学关
        if (this.save.maxClearedLevel > 0) {
            this.save.tutorialCompleted = true;
        } else {
            this.save.tutorialCompleted = Boolean(this.save.tutorialCompleted);
        }

        if (PREVIEW && typeof window !== 'undefined' && window.location && window.location.search) {
            try {
                const params = new URLSearchParams(window.location.search);
                const tutorialParam = params.get('tutorial');
                if (tutorialParam === '1' || tutorialParam === 'true') {
                    this.save.tutorialCompleted = false;
                }
                const lvParam = params.get('level');
                const sceneParam = params.get('scene');
                let targetLv = 0;
                if (lvParam) {
                    targetLv = parseInt(lvParam, 10);
                } else if (sceneParam) {
                    const scIdx = parseInt(sceneParam, 10);
                    if (scIdx >= 1 && scIdx <= SCENES.length) {
                        targetLv = (scIdx - 1) * LEVELS_PER_SCENE + 1;
                    }
                }
                if (Number.isFinite(targetLv) && targetLv >= 1 && targetLv <= TOTAL_CAMPAIGN_LEVELS) {
                    this.save.currentLevel = targetLv;
                    this.save.maxClearedLevel = targetLv - 1;
                    if (targetLv === 1) {
                        this.save.levelStars = {};
                    } else {
                        for (let lv = 1; lv < targetLv; lv++) {
                            if (!this.save.levelStars[lv] || this.save.levelStars[lv] < 1) {
                                this.save.levelStars[lv] = 3;
                            }
                        }
                        for (let lv = targetLv; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
                            delete this.save.levelStars[lv];
                        }
                    }
                    this.save.totalCoresCarried = Math.max(this.save.totalCoresCarried, (targetLv - 1) * 160);
                    if (targetLv > 1) {
                        this.save.tutorialCompleted = true;
                    }
                }
            } catch {
                // 忽略预览参数解析异常
            }
        }

        this.persist();
    }

    public persist(): void {
        try {
            sys.localStorage.setItem(SAVE_KEY, JSON.stringify(this.save));
        } catch {
            // 忽略存储异常
        }
    }

    public isEndlessUnlocked(): boolean {
        return this.save.maxClearedLevel >= ENDLESS_UNLOCK_LEVEL;
    }

    public isLevelUnlocked(level: number): boolean {
        return level >= 1 && level <= TOTAL_CAMPAIGN_LEVELS && level <= this.save.maxClearedLevel + 1;
    }

    public getLevelStars(level: number): number {
        return this.save.levelStars[level] || 0;
    }

    public getTotalStars(): number {
        let sum = 0;
        for (let lv = 1; lv <= TOTAL_CAMPAIGN_LEVELS; lv++) {
            sum += this.save.levelStars[lv] || 0;
        }
        return sum;
    }

    public getSceneClearedCount(sceneId: SceneId): number {
        const scene = SCENES.find((s) => s.id === sceneId);
        if (!scene) return 0;
        let count = 0;
        for (let lv = scene.startLevel; lv <= scene.endLevel; lv++) {
            if (lv <= this.save.maxClearedLevel) count += 1;
        }
        return count;
    }

    public getSceneStars(sceneId: SceneId): number {
        const scene = SCENES.find((s) => s.id === sceneId);
        if (!scene) return 0;
        let sum = 0;
        for (let lv = scene.startLevel; lv <= scene.endLevel; lv++) {
            sum += this.save.levelStars[lv] || 0;
        }
        return sum;
    }

    public recordCampaignWin(level: number, stars: number): { unlockedEndlessNow: boolean } {
        const clampedStars = Math.max(1, Math.min(3, stars));
        const prevEndlessUnlocked = this.isEndlessUnlocked();

        const prevStars = this.save.levelStars[level] || 0;
        if (clampedStars > prevStars) {
            this.save.levelStars[level] = clampedStars;
        }
        if (level > this.save.maxClearedLevel) {
            this.save.maxClearedLevel = level;
        }
        this.save.currentLevel = Math.min(TOTAL_CAMPAIGN_LEVELS, Math.max(this.save.currentLevel, level + 1));
        this.persist();

        return {
            unlockedEndlessNow: !prevEndlessUnlocked && this.isEndlessUnlocked(),
        };
    }

    public recordEndlessWin(wave: number): void {
        if (wave > this.save.endlessBestWave) {
            this.save.endlessBestWave = wave;
        }
        this.save.endlessCurrentWave = wave + 1;
        this.persist();
    }

    public addCarriedCores(count: number): void {
        if (count <= 0) return;
        this.save.totalCoresCarried += count;
    }

    public completeTutorial(): void {
        this.save.tutorialCompleted = true;
        this.persist();
    }

    public getPropCount(key: InventoryPropKey): number {
        return Math.max(0, this.save.propInventory[key] || 0);
    }

    public addProp(key: InventoryPropKey, amount = 1): number {
        const next = Math.max(0, (this.save.propInventory[key] || 0) + amount);
        this.save.propInventory[key] = next;
        this.persist();
        return next;
    }

    public consumeProp(key: InventoryPropKey): boolean {
        const cur = this.getPropCount(key);
        if (cur <= 0) return false;
        this.save.propInventory[key] = cur - 1;
        this.persist();
        return true;
    }

    public setUserProfile(nickName: string, avatarUrl: string): void {
        this.save.userProfile = {
            nickName: (nickName || '').trim() || '星核队长',
            avatarUrl: avatarUrl || '',
        };
        this.persist();
    }
}
