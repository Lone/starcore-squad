/**
 * 服务端权威时钟偏移工具
 * 每次收到包含 serverTime 的接口响应时同步偏移量，
 * 用于驱动体力恢复倒计时、离线产出与合成队列倒计时。
 */
class ServerClockImpl {
    private offsetMs = 0;
    private synced = false;

    public sync(serverTimeIso: string | undefined | null): void {
        if (!serverTimeIso) return;
        const serverMs = Date.parse(serverTimeIso);
        if (!Number.isFinite(serverMs)) return;
        this.offsetMs = serverMs - Date.now();
        this.synced = true;
    }

    public get isSynced(): boolean {
        return this.synced;
    }

    public nowMs(): number {
        return Date.now() + this.offsetMs;
    }

    public now(): Date {
        return new Date(this.nowMs());
    }

    public getDayKey(): string {
        return new Date(this.nowMs() + 8 * 3600 * 1000).toISOString().slice(0, 10);
    }

    public formatCountdown(totalSeconds: number): string {
        const s = Math.max(0, Math.floor(totalSeconds));
        const hours = Math.floor(s / 3600);
        const mins = Math.floor((s % 3600) / 60);
        const secs = s % 60;
        const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
        if (hours > 0) {
            return `${hours}:${pad(mins)}:${pad(secs)}`;
        }
        return `${pad(mins)}:${pad(secs)}`;
    }
}

export const ServerClock = new ServerClockImpl();
