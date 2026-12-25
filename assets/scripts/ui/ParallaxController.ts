import { TiltSample, WechatAdapter } from '../platform/WechatAdapter';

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
 * 通用重力感应 / 鼠标微视差控制器（默认克制高级型参数）。
 * - 微信小游戏真机：自动使用加速度计重力分量（无需授权弹窗，切后台自动暂停）。
 * - PC 浏览器预览：自动降级为鼠标指针位置微视差，方便桌面端直接预览景深效果。
 */
export class ParallaxController {
    private readonly maxTiltRange: number;
    private readonly smoothLambda: number;
    private readonly recenterLambda: number;
    private readonly deadzone: number;

    private active = false;
    private usingSensor = false;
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

    private pointerMoveHandler: ((e: any) => void) | null = null;
    private pointerLeaveHandler: (() => void) | null = null;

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

        if (WechatAdapter.startAccelerometer((sample) => this.onTiltSample(sample))) {
            this.usingSensor = true;
            return;
        }

        // 桌面浏览器预览兜底：监听鼠标移动模拟轻微倾斜视差
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
            this.pointerMoveHandler = (e: any) => {
                if (!this.active) return;
                const w = window.innerWidth || 1;
                const h = window.innerHeight || 1;
                const nx = ((Number(e?.clientX) || w * 0.5) / w) * 2 - 1;
                const ny = ((Number(e?.clientY) || h * 0.5) / h) * 2 - 1;
                this.targetX = Math.max(-1, Math.min(1, nx * 0.85));
                // 向上移动鼠标对应手机抬头
                this.targetY = Math.max(-1, Math.min(1, -ny * 0.85));
                this.hasRealInput = true;
            };
            this.pointerLeaveHandler = () => {
                if (!this.active) return;
                this.targetX = 0;
                this.targetY = 0;
            };
            window.addEventListener('pointermove', this.pointerMoveHandler);
            window.addEventListener('pointerleave', this.pointerLeaveHandler);
        }
    }

    public stop(): void {
        this.active = false;
        if (this.usingSensor) {
            WechatAdapter.stopAccelerometer();
            this.usingSensor = false;
        }
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            if (this.pointerMoveHandler) {
                window.removeEventListener('pointermove', this.pointerMoveHandler);
            }
            if (this.pointerLeaveHandler) {
                window.removeEventListener('pointerleave', this.pointerLeaveHandler);
            }
        }
        this.pointerMoveHandler = null;
        this.pointerLeaveHandler = null;
        this.targetX = 0;
        this.targetY = 0;
    }

    public recenter(): void {
        this.calibrated = false;
        this.warmupTime = 0;
    }

    private onTiltSample(sample: TiltSample): void {
        if (!this.active) return;
        this.lastRawX = sample.x;
        this.lastRawY = sample.y;
        this.hasRealInput = true;
        if (!this.calibrated) {
            this.baseX = sample.x;
            this.baseY = sample.y;
            this.calibrated = true;
        }
    }

    public step(dt: number): { x: number; y: number } {
        const safeDt = Math.min(0.05, Math.max(0, dt));
        this.idleTime += safeDt;

        if (this.active && this.usingSensor && this.calibrated) {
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
