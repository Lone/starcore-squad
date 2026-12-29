import { Platform } from '../platform/Platform';
import type { TiltSample, TiltSource } from '../platform/PlatformTypes';

export interface ParallaxOptions {
    /** 满行程倾角阈值（加速度分量约 0.42 ≈ ±25°） */
    maxTiltRange?: number;
    /** 帧率无关指数平滑系数（越大跟手越快，越小越稳重） */
    smoothLambda?: number;
    /** 零点慢速自适应回中系数（适配躺玩/坐玩姿势变化） */
    recenterLambda?: number;
    /** 忽略手部高频微颤的死区阈值 */
    deadzone?: number;
}

/**
 * 通用重力感应 / 指针微视差控制器（底层输入统一由 Platform.sensor 提供）。
 */
export class ParallaxController {
    private readonly maxTiltRange: number;
    private readonly smoothLambda: number;
    private readonly recenterLambda: number;
    private readonly deadzone: number;

    private active = false;
    private inputSource: TiltSource = 'none';
    private calibrated = false;
    private warmupTime = 0;
    private baseX = 0;
    private baseY = 0;
    private lastRawX = 0;
    private lastRawY = 0;
    private targetX = 0;
    private targetY = 0;
    private curX = 0;
    private curY = 0;
    private hasRealInput = false;
    private idleTime = 0;

    constructor(options?: ParallaxOptions) {
        this.maxTiltRange = options?.maxTiltRange ?? 0.42;
        this.smoothLambda = options?.smoothLambda ?? 7.5;
        this.recenterLambda = options?.recenterLambda ?? 0.14;
        this.deadzone = options?.deadzone ?? 0.012;
    }

    public start(): void {
        this.stop();
        this.active = true;
        this.calibrated = false;
        this.warmupTime = 0;
        this.hasRealInput = false;
        this.targetX = 0;
        this.targetY = 0;

        this.inputSource = Platform.sensor.startTiltInput((sample) => this.onTiltSample(sample));
    }

    public stop(): void {
        this.active = false;
        if (this.inputSource !== 'none') {
            Platform.sensor.stopTiltInput();
            this.inputSource = 'none';
        }
        this.targetX = 0;
        this.targetY = 0;
    }

    public recenter(): void {
        this.calibrated = false;
        this.warmupTime = 0;
    }

    private onTiltSample(sample: TiltSample): void {
        if (!this.active) return;
        this.hasRealInput = true;
        if (this.inputSource === 'pointer') {
            this.targetX = Math.max(-1, Math.min(1, sample.x));
            this.targetY = Math.max(-1, Math.min(1, sample.y));
            return;
        }
        this.lastRawX = sample.x;
        this.lastRawY = sample.y;
        if (!this.calibrated) {
            this.baseX = sample.x;
            this.baseY = sample.y;
            this.calibrated = true;
        }
    }

    public step(dt: number): { x: number; y: number } {
        const safeDt = Math.min(0.05, Math.max(0, dt));
        this.idleTime += safeDt;

        if (this.active && this.inputSource === 'accelerometer' && this.calibrated) {
            this.warmupTime += safeDt;
            const recenterRate = this.warmupTime < 0.3 ? 4.0 : this.recenterLambda;
            const rk = 1 - Math.exp(-recenterRate * safeDt);
            this.baseX += (this.lastRawX - this.baseX) * rk;
            this.baseY += (this.lastRawY - this.baseY) * rk;

            const applyDeadzone = (v: number): number => {
                const av = Math.abs(v);
                if (av <= this.deadzone) return 0;
                return (v > 0 ? 1 : -1) * (av - this.deadzone);
            };
            const dx = applyDeadzone(this.lastRawX - this.baseX) / this.maxTiltRange;
            const dy = applyDeadzone(this.lastRawY - this.baseY) / this.maxTiltRange;
            this.targetX = Math.max(-1, Math.min(1, dx));
            this.targetY = Math.max(-1, Math.min(1, dy));
        } else if (this.active && !this.hasRealInput) {
            // 平放无输入时保留极轻柔呼吸微晃，收到传感器/鼠标输入后立即接管
            this.targetX = Math.sin(this.idleTime * 0.55) * 0.06;
            this.targetY = Math.cos(this.idleTime * 0.42) * 0.05;
        }

        const k = 1 - Math.exp(-this.smoothLambda * safeDt);
        this.curX += (this.targetX - this.curX) * k;
        this.curY += (this.targetY - this.curY) * k;
        return { x: this.curX, y: this.curY };
    }
}
