import { AudioClip, AudioSource, Node, sys } from 'cc';
import { WechatAdapter } from '../platform/WechatAdapter';
import { BundleLoader } from './BundleLoader';

export type SfxKey = 'click' | 'dispatch' | 'pickup' | 'prop' | 'victory' | 'fail';

const LEGACY_AUDIO_KEY = 'planet_repair_audio_enabled_v1';
const BGM_SETTING_KEY = 'starcore_bgm_enabled_v1';
const SFX_SETTING_KEY = 'starcore_sfx_enabled_v1';
const VIBRATE_SETTING_KEY = 'starcore_vibrate_enabled_v1';

/**
 * 统一音频与震动管理器（从 audio 微信分包加载，支持 BGM / 音效 / 震动 独立开关持久化）
 */
class AudioManagerImpl {
    private bgmSource: AudioSource | null = null;
    private sfxSource: AudioSource | null = null;
    private bgmClip: AudioClip | null = null;
    private sfxClips: Partial<Record<SfxKey, AudioClip>> = {};
    private bgmEnabled = true;
    private sfxEnabled = true;
    private vibrateEnabled = true;
    private bgmStarted = false;
    private lastPickupTs = 0;

    public init(hostNode: Node): void {
        try {
            const legacy = sys.localStorage.getItem(LEGACY_AUDIO_KEY);
            const fallbackOn = legacy !== '0';

            const bgmRaw = sys.localStorage.getItem(BGM_SETTING_KEY);
            this.bgmEnabled = bgmRaw === null ? fallbackOn : bgmRaw !== '0';

            const sfxRaw = sys.localStorage.getItem(SFX_SETTING_KEY);
            this.sfxEnabled = sfxRaw === null ? fallbackOn : sfxRaw !== '0';

            const vibRaw = sys.localStorage.getItem(VIBRATE_SETTING_KEY);
            this.vibrateEnabled = vibRaw === null ? true : vibRaw !== '0';
        } catch {
            this.bgmEnabled = true;
            this.sfxEnabled = true;
            this.vibrateEnabled = true;
        }
        WechatAdapter.setVibrateEnabled(this.vibrateEnabled);

        const bgmNode = new Node('AudioBgm');
        hostNode.addChild(bgmNode);
        this.bgmSource = bgmNode.addComponent(AudioSource);
        this.bgmSource.loop = true;
        this.bgmSource.volume = 0.35;

        const sfxNode = new Node('AudioSfx');
        hostNode.addChild(sfxNode);
        this.sfxSource = sfxNode.addComponent(AudioSource);
        this.sfxSource.loop = false;
        this.sfxSource.volume = 0.72;

        void this.loadAllFromBundle();
    }

    private async loadAllFromBundle(): Promise<void> {
        const bgm = await BundleLoader.loadAudio('bgm');
        if (bgm) {
            this.bgmClip = bgm;
            if (this.bgmSource && this.bgmSource.isValid) {
                this.bgmSource.clip = bgm;
                if (this.bgmEnabled) {
                    this.tryStartBgm();
                }
            }
        }

        const keys: SfxKey[] = ['click', 'dispatch', 'pickup', 'prop', 'victory', 'fail'];
        await Promise.all(
            keys.map(async (k) => {
                const clip = await BundleLoader.loadAudio(`sfx_${k}`);
                if (clip) {
                    this.sfxClips[k] = clip;
                }
            })
        );
    }

    public isEnabled(): boolean {
        return this.bgmEnabled || this.sfxEnabled;
    }

    public isBgmEnabled(): boolean {
        return this.bgmEnabled;
    }

    public toggleBgm(): boolean {
        this.bgmEnabled = !this.bgmEnabled;
        try {
            sys.localStorage.setItem(BGM_SETTING_KEY, this.bgmEnabled ? '1' : '0');
        } catch {
            // 忽略
        }
        if (this.bgmSource && this.bgmSource.isValid) {
            if (this.bgmEnabled) {
                this.tryStartBgm();
            } else {
                this.bgmSource.pause();
                this.bgmStarted = false;
            }
        }
        return this.bgmEnabled;
    }

    public isSfxEnabled(): boolean {
        return this.sfxEnabled;
    }

    public toggleSfx(): boolean {
        this.sfxEnabled = !this.sfxEnabled;
        try {
            sys.localStorage.setItem(SFX_SETTING_KEY, this.sfxEnabled ? '1' : '0');
        } catch {
            // 忽略
        }
        return this.sfxEnabled;
    }

    public isVibrateEnabled(): boolean {
        return this.vibrateEnabled;
    }

    public toggleVibrate(): boolean {
        this.vibrateEnabled = !this.vibrateEnabled;
        WechatAdapter.setVibrateEnabled(this.vibrateEnabled);
        try {
            sys.localStorage.setItem(VIBRATE_SETTING_KEY, this.vibrateEnabled ? '1' : '0');
        } catch {
            // 忽略
        }
        if (this.vibrateEnabled) {
            WechatAdapter.vibrateLight();
        }
        return this.vibrateEnabled;
    }

    public toggleEnabled(): boolean {
        const next = !this.isEnabled();
        if (this.bgmEnabled !== next) this.toggleBgm();
        if (this.sfxEnabled !== next) this.toggleSfx();
        return next;
    }

    /**
     * 浏览器/小游戏首次交互时自动确保 BGM 播放
     */
    public ensureBgmUnlocked(): void {
        if (!this.bgmEnabled || this.bgmStarted) return;
        this.tryStartBgm();
    }

    /**
     * 播放激励视频广告期间临时暂停 BGM（不改变玩家音乐开关偏好）。
     */
    public pauseBgmForAd(): void {
        if (!this.bgmSource || !this.bgmSource.isValid) return;
        try {
            if (this.bgmSource.playing) {
                this.bgmSource.pause();
            }
        } catch {
            // 忽略
        }
    }

    /**
     * 激励视频广告关闭或拉起失败后恢复 BGM。
     */
    public resumeBgmAfterAd(): void {
        if (!this.bgmEnabled || !this.bgmSource || !this.bgmSource.isValid || !this.bgmClip) return;
        try {
            if (!this.bgmSource.playing) {
                this.tryStartBgm();
            }
        } catch {
            // 忽略
        }
    }

    private tryStartBgm(): void {
        if (!this.bgmEnabled || !this.bgmSource || !this.bgmSource.isValid || !this.bgmClip) return;
        try {
            if (!this.bgmSource.playing) {
                this.bgmSource.clip = this.bgmClip;
                this.bgmSource.play();
            }
            this.bgmStarted = true;
        } catch {
            // 浏览器自动播放拦截时静默等待下次点击触发
        }
    }

    public playSfx(key: SfxKey, volumeScale = 1.0): void {
        this.ensureBgmUnlocked();
        if (!this.sfxEnabled || !this.sfxSource || !this.sfxSource.isValid) return;

        // 高频搬运交付音做 65ms 节流，避免多机器人同时交付叠音刺耳
        if (key === 'pickup') {
            const now = Date.now();
            if (now - this.lastPickupTs < 65) return;
            this.lastPickupTs = now;
        }

        const clip = this.sfxClips[key];
        if (!clip) return;
        try {
            this.sfxSource.playOneShot(clip, Math.max(0.1, Math.min(1.0, volumeScale)));
        } catch {
            // 忽略播放异常
        }
    }

    public playClick(): void {
        this.playSfx('click', 0.65);
    }

    public playDispatch(): void {
        this.playSfx('dispatch', 0.8);
    }

    public playPickup(): void {
        this.playSfx('pickup', 0.65);
    }

    public playProp(): void {
        this.playSfx('prop', 0.85);
    }

    public playVictory(): void {
        this.playSfx('victory', 0.9);
    }

    public playFail(): void {
        this.playSfx('fail', 0.8);
    }
}

export const AudioManager = new AudioManagerImpl();
