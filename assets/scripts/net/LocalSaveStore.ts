/**
 * 单机正式存档存储层（零 cc 依赖）：
 * - 双备份容灾（主档 + 镜像备份，主档损坏自动从备份恢复）
 * - 单调时钟水位线（防止设备时钟回拨刷每日次数或产生负倒计时）
 * - 自动修剪历史会话、过期幂等记录、过期广告配额与旧每日任务，严控微信 1MB 单 key 上限
 */
import { Platform } from '../platform/Platform';

export const STANDALONE_SAVE_KEY = 'xhqb_standalone_save_v2';
export const STANDALONE_SAVE_BACKUP_KEY = 'xhqb_standalone_save_v2_bak';
export const STANDALONE_SCHEMA_VERSION = 2;

const MAX_ACTIVE_SESSIONS = 5;
const MAX_IDEMPOTENCY_LOGS = 30;
const MAX_AD_QUOTA_DAYS = 3;
const CLOCK_ROLLBACK_TOLERANCE_MS = 60 * 1000;

export interface StandaloneSaveMeta {
    schemaVersion: number;
    clientSaveId: string;
    lastSeenTimeMs: number;
    migratedToCloudAt: string | null;
}

export function createClientSaveId(nowMs = Date.now()): string {
    return `local_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function ensureSaveMeta(doc: any, nowMs: number): StandaloneSaveMeta {
    if (!doc.meta || typeof doc.meta !== 'object') {
        doc.meta = {
            schemaVersion: STANDALONE_SCHEMA_VERSION,
            clientSaveId: createClientSaveId(nowMs),
            lastSeenTimeMs: nowMs,
            migratedToCloudAt: null,
        };
        return doc.meta as StandaloneSaveMeta;
    }
    const meta = doc.meta as StandaloneSaveMeta;
    if (typeof meta.schemaVersion !== 'number' || meta.schemaVersion < STANDALONE_SCHEMA_VERSION) {
        meta.schemaVersion = STANDALONE_SCHEMA_VERSION;
    }
    if (!meta.clientSaveId || typeof meta.clientSaveId !== 'string') {
        meta.clientSaveId = createClientSaveId(nowMs);
    }
    if (!Number.isFinite(meta.lastSeenTimeMs) || meta.lastSeenTimeMs <= 0) {
        meta.lastSeenTimeMs = nowMs;
    }
    if (meta.migratedToCloudAt === undefined) {
        meta.migratedToCloudAt = null;
    }
    return meta;
}

/**
 * 单调时钟水位线：若设备时间比历史记录回拨超过 1 分钟，则锁定在 lastSeenTimeMs，
 * 避免玩家回拨系统时间刷每日任务/每日广告限额或出现负倒计时。
 */
export function resolveEffectiveNow(doc: any, rawNow: Date): Date {
    const rawMs = rawNow.getTime();
    const meta = ensureSaveMeta(doc, rawMs);
    if (rawMs < meta.lastSeenTimeMs - CLOCK_ROLLBACK_TOLERANCE_MS) {
        return new Date(meta.lastSeenTimeMs);
    }
    if (rawMs > meta.lastSeenTimeMs) {
        meta.lastSeenTimeMs = rawMs;
    }
    return rawNow;
}

function parseValidDoc(raw: string | null): any | null {
    if (!raw || typeof raw !== 'string') return null;
    try {
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object' || !parsed.account || typeof parsed.account !== 'object') {
            return null;
        }
        return parsed;
    } catch {
        return null;
    }
}

function parseDayKeyToMs(dk: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return 0;
    const ms = Date.parse(`${dk}T00:00:00.000Z`);
    return Number.isFinite(ms) ? ms : 0;
}

function pruneDocBeforeSave(doc: any, activeDayKey: string): void {
    // 1. 仅保留进行中的会话（最多 5 条），避免无限膨胀
    if (doc.sessions && typeof doc.sessions === 'object') {
        const playingEntries = Object.entries(doc.sessions)
            .filter(([, s]: [string, any]) => s && s.status === 'playing')
            .sort((a: [string, any], b: [string, any]) =>
                String(b[1]?.createdAt || '').localeCompare(String(a[1]?.createdAt || ''))
            )
            .slice(0, MAX_ACTIVE_SESSIONS);
        const nextSessions: Record<string, any> = {};
        for (const [k, v] of playingEntries) {
            nextSessions[k] = v;
        }
        doc.sessions = nextSessions;
    }

    // 2. 幂等日志保留最近 30 条
    if (doc.idempotency && typeof doc.idempotency === 'object') {
        const entries = Object.entries(doc.idempotency)
            .sort((a: [string, any], b: [string, any]) =>
                Number(b[1]?.ts || 0) - Number(a[1]?.ts || 0)
            )
            .slice(0, MAX_IDEMPOTENCY_LOGS);
        const nextIdemp: Record<string, any> = {};
        for (const [k, v] of entries) {
            nextIdemp[k] = v;
        }
        doc.idempotency = nextIdemp;
    }

    // 3. 广告配额仅保留最近 3 天
    if (doc.adQuotas && typeof doc.adQuotas === 'object') {
        const activeDayMs = parseDayKeyToMs(activeDayKey);
        const cutoffMs = activeDayMs > 0 ? activeDayMs - MAX_AD_QUOTA_DAYS * 86400 * 1000 : 0;
        const nextQuotas: Record<string, any> = {};
        for (const [k, v] of Object.entries(doc.adQuotas)) {
            const q = v as any;
            if (!q || !q.dayKey) continue;
            if (cutoffMs === 0 || q.dayKey === activeDayKey || parseDayKeyToMs(q.dayKey) >= cutoffMs) {
                nextQuotas[k] = q;
            }
        }
        doc.adQuotas = nextQuotas;
    }

    // 4. 每日任务仅保留永久建设任务 + 当日每日委托
    if (doc.missions && typeof doc.missions === 'object') {
        const nextMissions: Record<string, any> = {};
        for (const [k, v] of Object.entries(doc.missions)) {
            const m = v as any;
            if (!m) continue;
            if (m.periodKey === 'permanent' || m.periodKey === activeDayKey) {
                nextMissions[k] = m;
            }
        }
        doc.missions = nextMissions;
    }
}

export class LocalSaveStore {
    public load(): { doc: any; recoveredFromBackup: boolean } | null {
        const primary = parseValidDoc(Platform.storage.getItem(STANDALONE_SAVE_KEY));
        if (primary) {
            return { doc: primary, recoveredFromBackup: false };
        }
        const backup = parseValidDoc(Platform.storage.getItem(STANDALONE_SAVE_BACKUP_KEY));
        if (backup) {
            // 自动修复损坏的主档
            try {
                Platform.storage.setItem(STANDALONE_SAVE_KEY, JSON.stringify(backup));
            } catch {
                // ignore
            }
            return { doc: backup, recoveredFromBackup: true };
        }
        return null;
    }

    public save(doc: any, activeDayKey: string): void {
        pruneDocBeforeSave(doc, activeDayKey);
        const serialized = JSON.stringify(doc);
        try {
            Platform.storage.setItem(STANDALONE_SAVE_KEY, serialized);
        } catch {
            // ignore
        }
        try {
            Platform.storage.setItem(STANDALONE_SAVE_BACKUP_KEY, serialized);
        } catch {
            // ignore
        }
    }

    public clear(): void {
        try {
            Platform.storage.removeItem(STANDALONE_SAVE_KEY);
        } catch {
            // ignore
        }
        try {
            Platform.storage.removeItem(STANDALONE_SAVE_BACKUP_KEY);
        } catch {
            // ignore
        }
    }
}
