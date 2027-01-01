import { Color, Graphics } from 'cc';
import { MAX_DOCK_SLOTS } from '../data/GameTypes';
import { GeneratedCell, GeneratedStage } from '../data/ResourceLevels';
import { Colors } from '../ui/Theme';

export interface QueueBotItem {
    id: number;
    colorId: number;
    colorHex: string;
    capacity: number;
    mystery: boolean;
    linkId: number;
}

export interface DispatchedBotEvent {
    colIdx: number;
    slotIndex: number;
    dockBotId: number;
    colorHex: string;
    capacity: number;
}

export interface DispatchResult {
    ok: boolean;
    reason?: string;
    dispatched?: DispatchedBotEvent[];
    shiftedCols?: number[];
    revealedMysteryCols?: number[];
}

export interface DockedBot {
    id: number;
    slotIndex: number;
    colorId: number;
    colorHex: string;
    remaining: number;     // 尚未完成交付的剩余总量
    dispatchLeft: number;  // 尚未派出的小机甲数量
    maxCapacity: number;
    linkId: number;        // >0 表示连体双机（需同 linkId 双方全部归零才一起离场）
    cooldown: number;
}

export interface PathPoint {
    x: number;
    y: number;
}

export interface RunnerBot {
    dockBotId: number;
    colorId: number;
    colorHex: string;
    x: number;
    y: number;
    homeX: number;
    homeY: number;
    targetCell: GeneratedCell;
    outbound: PathPoint[];
    inbound: PathPoint[];
    wpIndex: number;
    headingX: number;
    headingY: number;
    state: 'to_cell' | 'to_dock' | 'done';
    carrying: boolean;
    wheelPhase: number;
}

interface BoardSnapshot {
    cells: Array<{ hp: number; state: 'present' | 'claimed' | 'removed' }>;
    removedCount: number;
    doneWork: number;
    maxSlots: number;
    slots: Array<DockedBot | null>;
    queues: Array<Array<QueueBotItem | null>>;
}

/**
 * 未来科技风「全屏宽满格菱形晶核像素画 + 3~4槽(广告上限5槽) + 盲盒/冰封/连体 + 免费回溯」搬运引擎
 */
export class TransportBoard {
    public patternName = '';
    public rows = 0;
    public cols = 0;
    public cells: GeneratedCell[] = [];
    public totalCells = 0;
    public removedCount = 0;
    public totalWork = 0;
    public doneWork = 0;

    public centerX = 0;
    public centerY = 172;
    public boardWidth = 700;
    public boardHeight = 620;
    public cellSize = 28;
    public originX = 0;
    public originY = 0;

    public maxSlots = 4;
    public slots: Array<DockedBot | null> = [];
    public queues: Array<Array<QueueBotItem | null>> = [];
    public runners: RunnerBot[] = [];

    public undoRemaining = 2;
    public customSlotXs: number[] | null = null;
    public customQueueXs: number[] | null = null;
    public deliveryTarget: { x: number; y: number } | null = null;
    public customTroughY: number | null = null;
    public overclockEarlyRelease = false;
    private history: BoardSnapshot[] = [];
    private nextBotUid = 1;
    private cellMap = new Map<string, GeneratedCell>();
    private reachableEmpty = new Uint8Array(0);
    public magnetEffects: Array<{
        fromX: number;
        fromY: number;
        toX: number;
        toY: number;
        colorHex: string;
        t: number;
        dur: number;
    }> = [];

    public loadStage(stage: GeneratedStage, centerX: number, centerY: number, maxW: number, maxH: number): void {
        this.patternName = stage.patternName;
        this.rows = stage.rows;
        this.cols = stage.cols;
        this.cells = stage.cells;
        this.totalCells = this.cells.length;
        this.removedCount = 0;
        this.totalWork = stage.totalWork;
        this.doneWork = 0;

        this.cellMap.clear();
        for (const c of this.cells) {
            this.cellMap.set(`${c.row},${c.col}`, c);
        }

        this.centerX = centerX;
        this.centerY = centerY;
        const outerPad = 2;
        // 紧贴像素矩阵排版，适配 1:1 正方形晶核内框（上限提升至 84 以撑满全屏宽棋盘）
        const sizeW = (maxW - outerPad * 2) / Math.max(1, this.cols);
        const sizeH = (maxH - outerPad * 2) / Math.max(1, this.rows);
        this.cellSize = Math.floor(Math.min(sizeW, sizeH, 84));
        this.boardWidth = this.cols * this.cellSize + outerPad * 2;
        this.boardHeight = this.rows * this.cellSize + outerPad * 2;
        this.originX = this.centerX - (this.cols * this.cellSize) / 2;
        this.originY = this.centerY + (this.rows * this.cellSize) / 2;

        this.maxSlots = stage.initialSlots || 4;
        this.slots = new Array(this.maxSlots).fill(null);
        this.runners = [];
        this.magnetEffects = [];
        this.undoRemaining = 2;
        this.overclockEarlyRelease = false;
        this.history = [];
        this.queues = stage.queues.map((col) =>
            col.map((item) => ({
                id: this.nextBotUid++,
                colorId: item.colorId,
                colorHex: item.colorHex,
                capacity: item.capacity,
                mystery: item.mystery,
                linkId: item.linkId,
            }))
        );
        this.refreshReachableEmpty();
        this.revealFrontMystery();
    }

    public setOverclockEarlyRelease(enabled: boolean): boolean {
        this.overclockEarlyRelease = enabled;
        if (enabled) {
            return this.cleanupCompletedSlots();
        }
        return false;
    }

    private pushSnapshot(): void {
        const cellsSnap = this.cells.map((c) => ({ hp: c.hp, state: c.state }));
        let snapRemoved = this.removedCount;
        let snapDoneWork = this.doneWork;
        const liveSlotBotIds = new Set<number>();
        for (const s of this.slots) {
            if (s) liveSlotBotIds.add(s.id);
        }
        // 超频提前释槽后，已派空槽位但仍在飞往晶核的在途机器人工作量需折算进快照，防止后续回溯丢失容量导致死档
        for (const r of this.runners) {
            if (r.state !== 'to_cell' || liveSlotBotIds.has(r.dockBotId)) continue;
            const idx = this.cells.indexOf(r.targetCell);
            if (idx < 0) continue;
            const cs = cellsSnap[idx];
            if (cs.state === 'removed') continue;
            cs.hp -= 1;
            snapDoneWork += 1;
            if (cs.hp <= 0) {
                cs.hp = 0;
                cs.state = 'removed';
                snapRemoved += 1;
            }
        }
        const snap: BoardSnapshot = {
            cells: cellsSnap,
            removedCount: snapRemoved,
            doneWork: snapDoneWork,
            maxSlots: this.maxSlots,
            slots: this.slots.map((s) => (s ? { ...s } : null)),
            queues: this.queues.map((q) => q.map((item) => (item ? { ...item } : null))),
        };
        this.history.push(snap);
        if (this.history.length > 10) {
            this.history.shift();
        }
    }

    public canUndo(): boolean {
        return this.undoRemaining > 0 && this.history.length > 0;
    }

    public useUndo(): boolean {
        if (!this.canUndo()) return false;
        const snap = this.history.pop()!;
        this.undoRemaining -= 1;

        this.runners = [];
        this.magnetEffects = [];
        for (let i = 0; i < this.cells.length; i++) {
            this.cells[i].hp = snap.cells[i].hp;
            this.cells[i].state = snap.cells[i].state;
            this.cells[i].claimedCount = 0;
        }
        this.removedCount = snap.removedCount;
        this.doneWork = snap.doneWork;
        const keepMax = Math.max(this.maxSlots, snap.maxSlots);
        this.maxSlots = keepMax;
        this.slots = snap.slots.map((s) => {
            if (!s) return null;
            return { ...s, dispatchLeft: s.remaining, cooldown: 0 };
        });
        while (this.slots.length < this.maxSlots) {
            this.slots.push(null);
        }
        this.queues = snap.queues.map((q) => q.map((item) => (item ? { ...item } : null)));
        this.refreshReachableEmpty();
        this.revealFrontMystery();
        return true;
    }

    private revealFrontMystery(): void {
        for (const q of this.queues) {
            if (q.length > 0 && q[0] && q[0].mystery) {
                q[0].mystery = false;
            }
        }
    }

    /**
     * 当某列第 2 排是连体双机且其搭档所在列第 1 排尚未派出时，保留第 1 排空位不前移，
     * 让连体双方始终保持水平对齐；待另一列第 1 排也派出后，再同步一起前移到第 1 排。
     */
    private collapseAlignedQueues(): void {
        let changed = true;
        while (changed) {
            changed = false;
            const toShift: number[] = [];
            const toClear: number[] = [];

            for (let c = 0; c < this.queues.length; c++) {
                const q = this.queues[c];
                if (q.length === 0 || q[0] !== null) continue;
                if (q.every((it) => it === null)) {
                    toClear.push(c);
                    continue;
                }
                const next = q[1];
                let waitForPartnerHead = false;
                if (next && next.linkId > 0) {
                    const partnerCol = this.queues.findIndex(
                        (oq, idx) => idx !== c && oq.length > 1 && oq[1] !== null && oq[1]!.linkId === next.linkId
                    );
                    if (partnerCol >= 0 && this.queues[partnerCol][0] !== null) {
                        waitForPartnerHead = true;
                    }
                }
                if (!waitForPartnerHead) {
                    toShift.push(c);
                }
            }

            if (toClear.length > 0) {
                for (const c of toClear) this.queues[c].length = 0;
                changed = true;
            }
            if (toShift.length > 0) {
                for (const c of toShift) this.queues[c].shift();
                changed = true;
            }
        }
    }

    public getCellWorldPos(cell: GeneratedCell): { x: number; y: number } {
        return {
            x: this.originX + (cell.col + 0.5) * this.cellSize,
            y: this.originY - (cell.row + 0.5) * this.cellSize,
        };
    }

    public setCustomLayout(
        slotXs: number[] | null,
        queueXs: number[] | null,
        deliveryTarget: { x: number; y: number } | null = null,
        troughY: number | null = null
    ): void {
        this.customSlotXs = slotXs;
        this.customQueueXs = queueXs;
        this.deliveryTarget = deliveryTarget;
        this.customTroughY = troughY;
    }

    public getSlotWorldPos(slotIndex: number, dockY: number): { x: number; y: number } {
        if (this.customSlotXs && slotIndex >= 0 && slotIndex < this.customSlotXs.length) {
            return { x: this.customSlotXs[slotIndex], y: dockY };
        }
        const spacing = 114;
        const startX = -((MAX_DOCK_SLOTS - 1) * spacing) / 2;
        return {
            x: startX + slotIndex * spacing,
            y: dockY,
        };
    }

    public getQueueItemWorldPos(colIdx: number, depth: number, queueTopY: number): { x: number; y: number } {
        if (this.customQueueXs && colIdx >= 0 && colIdx < this.customQueueXs.length) {
            return {
                x: this.customQueueXs[colIdx],
                y: queueTopY - depth * 54,
            };
        }
        const colCount = Math.max(1, this.queues.length);
        const spacingX = 168;
        const startX = -((colCount - 1) * spacingX) / 2;
        return {
            x: startX + colIdx * spacingX,
            y: queueTopY - depth * 54,
        };
    }

    private refreshReachableEmpty(): void {
        const total = this.rows * this.cols;
        const reach = new Uint8Array(total);
        if (total === 0) {
            this.reachableEmpty = reach;
            return;
        }
        const queue: number[] = [];
        const lastRow = this.rows - 1;
        for (let c = 0; c < this.cols; c++) {
            const cell = this.cellMap.get(`${lastRow},${c}`);
            if (!cell || cell.state === 'removed') {
                const idx = lastRow * this.cols + c;
                reach[idx] = 1;
                queue.push(idx);
            }
        }
        const dirs = [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ];
        for (let head = 0; head < queue.length; head++) {
            const cur = queue[head];
            const cr = Math.floor(cur / this.cols);
            const cc = cur - cr * this.cols;
            for (const [dr, dc] of dirs) {
                const nr = cr + dr;
                const nc = cc + dc;
                if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;
                const nIdx = nr * this.cols + nc;
                if (reach[nIdx]) continue;
                const nb = this.cellMap.get(`${nr},${nc}`);
                if (!nb || nb.state === 'removed') {
                    reach[nIdx] = 1;
                    queue.push(nIdx);
                }
            }
        }
        this.reachableEmpty = reach;
    }

    public isCellExposed(cell: GeneratedCell): boolean {
        if (cell.state === 'removed') return false;
        if (cell.hp - cell.claimedCount <= 0) return false;
        // 底部入口行直接暴露
        if (cell.row === this.rows - 1) return true;
        // 其余晶核必须至少有一面紧邻“从底部连通进来的已清空区域”
        const dirs = [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ];
        for (const [dr, dc] of dirs) {
            const nr = cell.row + dr;
            const nc = cell.col + dc;
            if (nr < 0 || nr >= this.rows || nc < 0 || nc >= this.cols) continue;
            if (this.reachableEmpty[nr * this.cols + nc] === 1) {
                return true;
            }
        }
        return false;
    }

    public claimExposedCell(colorId: number): GeneratedCell | null {
        const candidates = this.cells.filter((c) => c.colorId === colorId && this.isCellExposed(c));
        if (candidates.length === 0) return null;
        candidates.sort((a, b) => {
            if (b.row !== a.row) return b.row - a.row;
            return a.hp - b.hp;
        });
        const pick = candidates[0];
        pick.claimedCount += 1;
        return pick;
    }

    private hitCell(cell: GeneratedCell): void {
        cell.claimedCount = Math.max(0, cell.claimedCount - 1);
        if (cell.state === 'removed') return;
        cell.hp -= 1;
        this.doneWork += 1;
        if (cell.hp <= 0) {
            cell.hp = 0;
            cell.state = 'removed';
            this.removedCount += 1;
            this.refreshReachableEmpty();
        }
    }

    public dispatchFromQueue(colIdx: number, landingDelay = 0): DispatchResult {
        const queue = this.queues[colIdx];
        if (!queue || queue.length === 0) return { ok: false };

        const head = queue[0];
        if (!head) {
            return { ok: false, reason: '等另一列前排派出后，两列连体双机一起前移' };
        }
        if (head.linkId > 0) {
            const partnerCol = this.queues.findIndex(
                (q, idx) => idx !== colIdx && q.length > 0 && q[0] !== null && q[0]!.linkId === head.linkId
            );
            if (partnerCol < 0) {
                return { ok: false, reason: '连体双机必须同时到达第 1 排才能一起出动！' };
            }
            const emptyIndices: number[] = [];
            for (let i = 0; i < this.slots.length; i++) {
                if (this.slots[i] === null) emptyIndices.push(i);
            }
            if (emptyIndices.length < 2) {
                return {
                    ok: false,
                    reason: this.maxSlots < MAX_DOCK_SLOTS
                        ? '连体双机需要 2 个空槽！可点锁位扩槽或用顶部道具'
                        : '连体双机需要 2 个空闲槽位！可用顶部【回溯】等道具破局',
                };
            }
            this.pushSnapshot();
            const oldHeadIds = this.queues.map((q) => (q.length > 0 && q[0] ? q[0].id : -1));
            const oldDepth1Mystery = this.queues.map((q) => Boolean(q.length > 1 && q[1]?.mystery));
            const itemA = this.queues[colIdx][0]!;
            const itemB = this.queues[partnerCol][0]!;
            this.queues[colIdx][0] = null;
            this.queues[partnerCol][0] = null;
            this.slots[emptyIndices[0]] = this.createDocked(itemA, emptyIndices[0], landingDelay);
            this.slots[emptyIndices[1]] = this.createDocked(itemB, emptyIndices[1], landingDelay);
            const dispatched: DispatchedBotEvent[] = [
                {
                    colIdx,
                    slotIndex: emptyIndices[0],
                    dockBotId: itemA.id,
                    colorHex: itemA.colorHex,
                    capacity: itemA.capacity,
                },
                {
                    colIdx: partnerCol,
                    slotIndex: emptyIndices[1],
                    dockBotId: itemB.id,
                    colorHex: itemB.colorHex,
                    capacity: itemB.capacity,
                },
            ];
            this.collapseAlignedQueues();
            this.revealFrontMystery();
            const shiftedCols: number[] = [];
            const revealedMysteryCols: number[] = [];
            for (let c = 0; c < this.queues.length; c++) {
                const q = this.queues[c];
                const newHeadId = q.length > 0 && q[0] ? q[0].id : -1;
                if (newHeadId !== -1 && newHeadId !== oldHeadIds[c]) {
                    shiftedCols.push(c);
                    if (oldDepth1Mystery[c]) {
                        revealedMysteryCols.push(c);
                    }
                }
            }
            return { ok: true, dispatched, shiftedCols, revealedMysteryCols };
        }

        const emptyIdx = this.slots.findIndex((s) => s === null);
        if (emptyIdx < 0) {
            return {
                ok: false,
                reason: this.maxSlots < MAX_DOCK_SLOTS
                    ? '调度槽已满！可点锁位扩展槽位，或用顶部【回溯】等道具'
                    : '调度槽已满！可使用顶部【回溯】、【洗牌】或【磁铁】破局',
            };
        }

        this.pushSnapshot();
        const oldHeadIds = this.queues.map((q) => (q.length > 0 && q[0] ? q[0].id : -1));
        const oldDepth1Mystery = this.queues.map((q) => Boolean(q.length > 1 && q[1]?.mystery));
        const item = queue[0]!;
        queue[0] = null;
        this.slots[emptyIdx] = this.createDocked(item, emptyIdx, landingDelay);
        const dispatched: DispatchedBotEvent[] = [
            {
                colIdx,
                slotIndex: emptyIdx,
                dockBotId: item.id,
                colorHex: item.colorHex,
                capacity: item.capacity,
            },
        ];
        this.collapseAlignedQueues();
        this.revealFrontMystery();
        const shiftedCols: number[] = [];
        const revealedMysteryCols: number[] = [];
        for (let c = 0; c < this.queues.length; c++) {
            const q = this.queues[c];
            const newHeadId = q.length > 0 && q[0] ? q[0].id : -1;
            if (newHeadId !== -1 && newHeadId !== oldHeadIds[c]) {
                shiftedCols.push(c);
                if (oldDepth1Mystery[c]) {
                    revealedMysteryCols.push(c);
                }
            }
        }
        return { ok: true, dispatched, shiftedCols, revealedMysteryCols };
    }

    private createDocked(item: QueueBotItem, slotIndex: number, initialCooldown = 0): DockedBot {
        return {
            id: item.id,
            slotIndex,
            colorId: item.colorId,
            colorHex: item.colorHex,
            remaining: item.capacity,
            dispatchLeft: item.capacity,
            maxCapacity: item.capacity,
            linkId: item.linkId,
            cooldown: initialCooldown,
        };
    }

    // ==================== 4向正交 BFS 寻路（底部入口 + 已清空连通走廊） ====================

    private navToWorld(nr: number, nc: number, bottomApronY: number): PathPoint {
        const x = this.originX + (nc + 0.5) * this.cellSize;
        if (nr >= this.rows) {
            return { x, y: bottomApronY };
        }
        return {
            x,
            y: this.originY - (nr + 0.5) * this.cellSize,
        };
    }

    private isNavPassable(nr: number, nc: number): boolean {
        if (nr < 0 || nr > this.rows || nc < 0 || nc >= this.cols) return false;
        // 底部入口前沿行全通
        if (nr === this.rows) return true;
        const cell = this.cellMap.get(`${nr},${nc}`);
        return !cell || cell.state === 'removed';
    }

    private compressOrthogonalPath(raw: PathPoint[]): PathPoint[] {
        if (raw.length <= 2) return raw;
        const out: PathPoint[] = [raw[0]];
        for (let i = 1; i < raw.length - 1; i++) {
            const prev = out[out.length - 1];
            const cur = raw[i];
            const next = raw[i + 1];
            if (Math.hypot(cur.x - prev.x, cur.y - prev.y) < 0.5) continue;
            const sameX = Math.abs(prev.x - cur.x) < 0.5 && Math.abs(cur.x - next.x) < 0.5;
            const sameY = Math.abs(prev.y - cur.y) < 0.5 && Math.abs(cur.y - next.y) < 0.5;
            if (!sameX && !sameY) {
                out.push(cur);
            }
        }
        const last = raw[raw.length - 1];
        if (Math.hypot(last.x - out[out.length - 1].x, last.y - out[out.length - 1].y) >= 0.5) {
            out.push(last);
        }
        return out;
    }

    private buildPassablePath(
        homeX: number,
        homeY: number,
        targetCell: GeneratedCell
    ): { outbound: PathPoint[]; inbound: PathPoint[] } {
        const navRows = this.rows + 1; // 0..rows-1 为棋盘格，rows 为底部入口行
        const navCols = this.cols;
        const innerY = this.originY - this.rows * this.cellSize;
        const dockTopY = homeY + 38;
        const bottomApronY =
            this.customTroughY !== null
                ? this.customTroughY
                : Math.round(innerY - Math.min(18, Math.max(10, (innerY - dockTopY) * 0.34)));

        const entryCol = Math.max(
            0,
            Math.min(this.cols - 1, Math.round((homeX - this.originX) / this.cellSize - 0.5))
        );
        const startR = this.rows;
        const startC = entryCol;
        const targetNavR = targetCell.row;
        const targetNavC = targetCell.col;
        const targetWorld = this.getCellWorldPos(targetCell);

        const total = navRows * navCols;
        const parent = new Int32Array(total).fill(-1);
        const visited = new Uint8Array(total);
        const queue: number[] = [];

        const startIdx = startR * navCols + startC;
        visited[startIdx] = 1;
        queue.push(startIdx);

        let foundIdx = -1;
        const dirs = [
            [-1, 0],
            [1, 0],
            [0, -1],
            [0, 1],
        ];

        for (let head = 0; head < queue.length; head++) {
            const cur = queue[head];
            const cr = Math.floor(cur / navCols);
            const cc = cur - cr * navCols;

            if (Math.abs(cr - targetNavR) + Math.abs(cc - targetNavC) === 1) {
                foundIdx = cur;
                break;
            }

            for (const [dr, dc] of dirs) {
                const nr = cr + dr;
                const nc = cc + dc;
                if (!this.isNavPassable(nr, nc)) continue;
                const nIdx = nr * navCols + nc;
                if (visited[nIdx]) continue;
                visited[nIdx] = 1;
                parent[nIdx] = cur;
                queue.push(nIdx);
            }
        }

        const raw: PathPoint[] = [];
        raw.push({ x: homeX, y: homeY });
        raw.push({ x: homeX, y: bottomApronY });

        if (foundIdx >= 0) {
            const chain: Array<{ r: number; c: number }> = [];
            let trace = foundIdx;
            while (trace >= 0) {
                const tr = Math.floor(trace / navCols);
                const tc = trace - tr * navCols;
                chain.push({ r: tr, c: tc });
                trace = parent[trace];
            }
            chain.reverse();

            // 正交拐入底部入口列，再沿着已清空的连通走廊驶入目标
            const entryPt = this.navToWorld(startR, startC, bottomApronY);
            raw.push({ x: entryPt.x, y: bottomApronY });
            for (const node of chain) {
                raw.push(this.navToWorld(node.r, node.c, bottomApronY));
            }
            // 停靠到目标晶核边缘（不穿模进实体晶核）
            const lastCell = chain[chain.length - 1];
            const lastWorld = this.navToWorld(lastCell.r, lastCell.c, bottomApronY);
            const pull = 0.36;
            raw.push({
                x: lastWorld.x + (targetWorld.x - lastWorld.x) * pull,
                y: lastWorld.y + (targetWorld.y - lastWorld.y) * pull,
            });
        } else {
            // 极端兜底：直接从底部入口列垂直抵达
            raw.push({ x: targetWorld.x, y: bottomApronY });
            raw.push({ x: targetWorld.x, y: targetWorld.y });
        }

        const outbound = this.compressOrthogonalPath(raw);
        let inbound: PathPoint[];
        if (this.deliveryTarget) {
            const backRaw = raw.slice(2).reverse();
            backRaw.push({ x: this.deliveryTarget.x, y: bottomApronY });
            backRaw.push({ x: this.deliveryTarget.x, y: this.deliveryTarget.y });
            inbound = this.compressOrthogonalPath(backRaw);
        } else {
            inbound = outbound.slice().reverse();
        }
        return { outbound, inbound };
    }

    public stepStreamDispatch(dt: number, dockY: number): boolean {
        let dispatched = false;
        for (let i = 0; i < this.slots.length; i++) {
            const bot = this.slots[i];
            if (!bot || bot.dispatchLeft <= 0) continue;

            bot.cooldown -= dt;
            if (bot.cooldown > 0) continue;

            const cell = this.claimExposedCell(bot.colorId);
            if (!cell) continue;

            const home = this.getSlotWorldPos(i, dockY);
            const { outbound, inbound } = this.buildPassablePath(home.x, home.y, cell);
            bot.dispatchLeft -= 1;
            bot.cooldown = 0.18;

            this.runners.push({
                dockBotId: bot.id,
                colorId: bot.colorId,
                colorHex: bot.colorHex,
                x: outbound[0].x,
                y: outbound[0].y,
                homeX: home.x,
                homeY: home.y,
                targetCell: cell,
                outbound,
                inbound,
                wpIndex: Math.min(1, outbound.length - 1),
                headingX: 0,
                headingY: 1,
                state: 'to_cell',
                carrying: false,
                wheelPhase: Math.random() * Math.PI * 2,
            });
            dispatched = true;
        }
        if (dispatched && this.overclockEarlyRelease) {
            this.cleanupCompletedSlots();
        }
        return dispatched;
    }

    public stepRunners(dt: number, speed = 280): { boardChanged: boolean; delivered: number } {
        let boardChanged = false;
        let delivered = 0;

        for (const r of this.runners) {
            if (r.state === 'done') continue;
            r.wheelPhase += dt * (speed * 0.055);

            let remain = speed * dt;
            let guard = 0;
            while (remain > 0 && r.state !== 'done' && guard < 12) {
                guard += 1;
                const path = r.state === 'to_cell' ? r.outbound : r.inbound;
                const wp = path[r.wpIndex];
                if (!wp) {
                    if (r.state === 'to_cell') {
                        r.carrying = true;
                        r.state = 'to_dock';
                        r.wpIndex = Math.min(1, r.inbound.length - 1);
                        this.hitCell(r.targetCell);
                        boardChanged = true;
                    } else {
                        r.carrying = false;
                        r.state = 'done';
                        delivered += 1;
                        const slotIdx = this.slots.findIndex((s) => s && s.id === r.dockBotId);
                        if (slotIdx >= 0) {
                            const docked = this.slots[slotIdx]!;
                            docked.remaining = Math.max(0, docked.remaining - 1);
                        }
                    }
                    break;
                }

                const dx = wp.x - r.x;
                const dy = wp.y - r.y;
                const dist = Math.hypot(dx, dy);
                if (dist > 0.2) {
                    if (Math.abs(dx) >= Math.abs(dy)) {
                        r.headingX = dx > 0 ? 1 : -1;
                        r.headingY = 0;
                    } else {
                        r.headingX = 0;
                        r.headingY = dy > 0 ? 1 : -1;
                    }
                }

                if (dist <= remain) {
                    r.x = wp.x;
                    r.y = wp.y;
                    remain -= dist;
                    r.wpIndex += 1;
                    if (r.wpIndex >= path.length) {
                        if (r.state === 'to_cell') {
                            r.carrying = true;
                            r.state = 'to_dock';
                            r.wpIndex = Math.min(1, r.inbound.length - 1);
                            this.hitCell(r.targetCell);
                            boardChanged = true;
                        } else {
                            r.carrying = false;
                            r.state = 'done';
                            delivered += 1;
                            const slotIdx = this.slots.findIndex((s) => s && s.id === r.dockBotId);
                            if (slotIdx >= 0) {
                                const docked = this.slots[slotIdx]!;
                                docked.remaining = Math.max(0, docked.remaining - 1);
                            }
                        }
                    }
                } else {
                    r.x += (dx / dist) * remain;
                    r.y += (dy / dist) * remain;
                    remain = 0;
                }
            }
        }

        if (delivered > 0) {
            this.runners = this.runners.filter((r) => r.state !== 'done');
            this.cleanupCompletedSlots();
        }
        return { boardChanged, delivered };
    }

    private cleanupCompletedSlots(): boolean {
        let cleared = false;
        const isBotDone = (b: DockedBot): boolean =>
            this.overclockEarlyRelease ? b.dispatchLeft <= 0 : b.remaining <= 0;

        for (let i = 0; i < this.slots.length; i++) {
            const bot = this.slots[i];
            if (!bot || !isBotDone(bot)) continue;
            if (bot.linkId > 0) {
                const partner = this.slots.find((s) => s && s.id !== bot.id && s.linkId === bot.linkId);
                if (partner && !isBotDone(partner)) {
                    continue;
                }
                if (partner) {
                    const pIdx = this.slots.indexOf(partner);
                    if (pIdx >= 0) this.slots[pIdx] = null;
                }
            }
            this.slots[i] = null;
            cleared = true;
        }
        return cleared;
    }

    public isVictory(): boolean {
        return this.removedCount >= this.totalCells && this.runners.length === 0;
    }

    public isStuckFailure(): boolean {
        if (this.isVictory()) return false;
        if (this.runners.length > 0) return false;
        if (this.slots.some((s) => s === null)) return false;

        for (const bot of this.slots) {
            if (!bot) return false;
            if (bot.dispatchLeft <= 0) continue;
            const hasTarget = this.cells.some((c) => c.colorId === bot.colorId && this.isCellExposed(c));
            if (hasTarget) return false;
        }
        return true;
    }

    // ==================== 广告免费道具 ====================

    public useShuffleProp(): void {
        const all: QueueBotItem[] = [];
        for (const q of this.queues) {
            while (q.length > 0) {
                const it = q.shift();
                if (!it) continue;
                it.linkId = 0;
                all.push(it);
            }
        }
        if (all.length === 0) return;

        for (let i = all.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            const tmp = all[i];
            all[i] = all[j];
            all[j] = tmp;
        }

        const exposedColors = new Set<number>();
        for (const c of this.cells) {
            if (this.isCellExposed(c)) exposedColors.add(c.colorId);
        }
        all.sort((a, b) => (exposedColors.has(a.colorId) ? 0 : 1) - (exposedColors.has(b.colorId) ? 0 : 1));

        all.forEach((item, idx) => {
            this.queues[idx % this.queues.length].push(item);
        });
        this.revealFrontMystery();
    }

    public useExtraSlotProp(): boolean {
        if (this.maxSlots >= MAX_DOCK_SLOTS) return false;
        this.maxSlots += 1;
        this.slots.push(null);
        return true;
    }

    public getMagnetCandidateSlotIndices(): number[] {
        const res: number[] = [];
        for (let i = 0; i < this.slots.length; i++) {
            const s = this.slots[i];
            if (s && s.dispatchLeft > 0) res.push(i);
        }
        return res;
    }

    public stepMagnetEffects(dt: number): boolean {
        if (this.magnetEffects.length === 0) return false;
        for (const fx of this.magnetEffects) {
            fx.t += dt;
        }
        this.magnetEffects = this.magnetEffects.filter((fx) => fx.t < fx.dur);
        return true;
    }

    public useMagnetProp(
        targetSlotIndex?: number,
        dockY = 0
    ): { ok: boolean; slotIndex: number; count: number; colorHex: string } {
        let slotIdx = -1;
        if (targetSlotIndex !== undefined) {
            const cand = this.slots[targetSlotIndex];
            if (!cand || cand.dispatchLeft <= 0) {
                return { ok: false, slotIndex: -1, count: 0, colorHex: '' };
            }
            slotIdx = targetSlotIndex;
        } else {
            slotIdx = this.slots.findIndex((s) => s !== null && s.dispatchLeft > 0);
        }
        if (slotIdx < 0) {
            return { ok: false, slotIndex: -1, count: 0, colorHex: '' };
        }
        const targetBot = this.slots[slotIdx]!;
        let need = targetBot.dispatchLeft;
        const targetPos = this.getSlotWorldPos(slotIdx, dockY);

        const sameColor = this.cells.filter(
            (c) => c.state !== 'removed' && c.colorId === targetBot.colorId && c.hp - c.claimedCount > 0
        );
        sameColor.sort((a, b) => {
            const ea = this.isCellExposed(a) ? 0 : 1;
            const eb = this.isCellExposed(b) ? 0 : 1;
            if (ea !== eb) return ea - eb;
            const da = this.rows - 1 - a.row;
            const db = this.rows - 1 - b.row;
            return da - db;
        });

        let removedAny = false;
        let pulledCount = 0;
        const colorHex = targetBot.colorHex;
        for (const c of sameColor) {
            while (need > 0 && c.hp - c.claimedCount > 0) {
                const from = this.getCellWorldPos(c);
                c.hp -= 1;
                this.doneWork += 1;
                need -= 1;
                pulledCount += 1;
                targetBot.dispatchLeft -= 1;
                targetBot.remaining = Math.max(0, targetBot.remaining - 1);
                if (this.magnetEffects.length < 32) {
                    this.magnetEffects.push({
                        fromX: from.x,
                        fromY: from.y,
                        toX: targetPos.x,
                        toY: targetPos.y,
                        colorHex,
                        t: 0,
                        dur: 0.42,
                    });
                }
                if (c.hp <= 0) {
                    c.hp = 0;
                    c.state = 'removed';
                    this.removedCount += 1;
                    removedAny = true;
                }
            }
            if (need <= 0) break;
        }
        if (pulledCount <= 0) {
            return { ok: false, slotIndex: slotIdx, count: 0, colorHex };
        }
        if (removedAny) {
            this.refreshReachableEmpty();
        }
        this.cleanupCompletedSlots();
        return { ok: true, slotIndex: slotIdx, count: pulledCount, colorHex };
    }

    public reviveRollbackOneSlot(): { ok: boolean; slotIndex: number; colorHex: string; capacity: number } {
        // 优先从最右侧/最新入槽且无在途小车的槽位中，仅回溯 1 个槽位返回队列头部
        for (let i = this.slots.length - 1; i >= 0; i--) {
            const bot = this.slots[i];
            if (!bot || bot.dispatchLeft !== bot.remaining) continue;
            const targetCol = Math.max(0, Math.min(this.queues.length - 1, i % Math.max(1, this.queues.length)));
            this.slots[i] = null;
            const restored: QueueBotItem = {
                id: bot.id,
                colorId: bot.colorId,
                colorHex: bot.colorHex,
                capacity: bot.remaining,
                mystery: false,
                linkId: 0,
            };
            const targetQueue = this.queues[targetCol];
            if (targetQueue.length > 0 && targetQueue[0] === null) {
                targetQueue[0] = restored;
            } else {
                targetQueue.unshift(restored);
            }
            this.collapseAlignedQueues();
            this.revealFrontMystery();
            return { ok: true, slotIndex: i, colorHex: bot.colorHex, capacity: bot.remaining };
        }
        return { ok: false, slotIndex: -1, colorHex: '', capacity: 0 };
    }

    public reviveClearSlots(): void {
        this.reviveRollbackOneSlot();
    }

    // ==================== 全屏宽未来科技美化渲染 ====================

    private drawDiamondCore(g: Graphics, cx: number, cy: number, rx: number, ry: number, hex: string): void {
        const base = new Color().fromHEX(hex);
        g.moveTo(cx, cy + ry);
        g.lineTo(cx + rx, cy);
        g.lineTo(cx, cy - ry);
        g.lineTo(cx - rx, cy);
        g.close();
        g.fillColor = base;
        g.fill();

        // 上半棱镜高光
        g.moveTo(cx, cy + ry);
        g.lineTo(cx + rx * 0.5, cy + ry * 0.08);
        g.lineTo(cx, cy);
        g.lineTo(cx - rx * 0.9, cy);
        g.close();
        g.fillColor = new Color(255, 255, 255, 110);
        g.fill();

        g.moveTo(cx, cy + ry);
        g.lineTo(cx + rx, cy);
        g.lineTo(cx, cy - ry);
        g.lineTo(cx - rx, cy);
        g.close();
        g.strokeColor = new Color(255, 255, 255, 210);
        g.lineWidth = 1.2;
        g.stroke();
    }

    /**
     * V2 贴图模式下仅绘制动态网格细线（gridGfx）+ 冰封霜层与磁铁光束（fxGfx）
     */
    public drawBoardOverlay(gridGfx: Graphics, fxGfx: Graphics): void {
        gridGfx.clear();
        fxGfx.clear();

        if (this.rows <= 0 || this.cols <= 0) return;

        const gridW = this.cols * this.cellSize;
        const gridH = this.rows * this.cellSize;
        gridGfx.strokeColor = new Color(96, 138, 208, 58);
        gridGfx.lineWidth = 1;
        for (let r = 1; r < this.rows; r++) {
            const yy = this.originY - r * this.cellSize;
            gridGfx.moveTo(this.originX, yy);
            gridGfx.lineTo(this.originX + gridW, yy);
        }
        for (let c = 1; c < this.cols; c++) {
            const xx = this.originX + c * this.cellSize;
            gridGfx.moveTo(xx, this.originY);
            gridGfx.lineTo(xx, this.originY - gridH);
        }
        gridGfx.stroke();

        // 冰封晶核霜层（hp >= 2）叠加在精灵上方
        const gap = this.cellSize >= 28 ? 2 : 1.3;
        const inner = Math.max(4, this.cellSize - gap);
        const corner = Math.min(6, inner * 0.2);
        for (const cell of this.cells) {
            if (cell.state === 'removed' || cell.hp < 2) continue;
            const x = this.originX + cell.col * this.cellSize + gap / 2;
            const y = this.originY - (cell.row + 1) * this.cellSize + gap / 2;
            fxGfx.fillColor = new Color(224, 242, 254, 118);
            fxGfx.roundRect(x, y, inner, inner, corner);
            fxGfx.fill();
            fxGfx.strokeColor = new Color(255, 255, 255, 220);
            fxGfx.lineWidth = 1.6;
            fxGfx.moveTo(x + inner * 0.2, y + inner * 0.65);
            fxGfx.lineTo(x + inner * 0.65, y + inner * 0.2);
            fxGfx.moveTo(x + inner * 0.38, y + inner * 0.85);
            fxGfx.lineTo(x + inner * 0.85, y + inner * 0.38);
            fxGfx.stroke();
            fxGfx.strokeColor = new Color(255, 255, 255, 245);
            fxGfx.lineWidth = 2;
            fxGfx.roundRect(x + 1, y + 1, inner - 2, inner - 2, Math.max(2, corner - 1));
            fxGfx.stroke();
        }

        // 磁铁吸附光束与飞回晶核特效
        for (const fx of this.magnetEffects) {
            const rawP = Math.max(0, Math.min(1, fx.t / Math.max(0.01, fx.dur)));
            const ease = rawP * rawP;
            const cx = fx.fromX + (fx.toX - fx.fromX) * ease;
            const cy = fx.fromY + (fx.toY - fx.fromY) * ease + Math.sin(rawP * Math.PI) * 28;
            const alpha = Math.round((1 - rawP * 0.65) * 255);

            fxGfx.strokeColor = new Color(253, 224, 71, Math.round((1 - rawP) * 185));
            fxGfx.lineWidth = 2.4;
            fxGfx.moveTo(cx, cy);
            fxGfx.lineTo(fx.toX, fx.toY);
            fxGfx.stroke();

            const orbR = Math.max(4, 9.5 * (1 - rawP * 0.4));
            const oc = new Color().fromHEX(fx.colorHex);
            oc.a = alpha;
            fxGfx.moveTo(cx, cy + orbR * 1.15);
            fxGfx.lineTo(cx + orbR, cy);
            fxGfx.lineTo(cx, cy - orbR * 1.15);
            fxGfx.lineTo(cx - orbR, cy);
            fxGfx.close();
            fxGfx.fillColor = oc;
            fxGfx.fill();
            fxGfx.strokeColor = new Color(253, 224, 71, alpha);
            fxGfx.lineWidth = 1.6;
            fxGfx.stroke();
        }
    }

    public drawBoard(g: Graphics, accentHex = Colors.secondary): void {
        g.clear();

        const cardX = this.centerX - this.boardWidth / 2;
        const cardY = this.centerY - this.boardHeight / 2;
        const ac = new Color().fromHEX(accentHex);

        // 1. 外圈多层科幻光晕
        g.fillColor = new Color(ac.r, ac.g, ac.b, 26);
        g.roundRect(cardX - 6, cardY - 6, this.boardWidth + 12, this.boardHeight + 12, 22);
        g.fill();

        g.fillColor = new Color(8, 14, 34, 242);
        g.roundRect(cardX, cardY, this.boardWidth, this.boardHeight, 18);
        g.fill();

        g.strokeColor = new Color(ac.r, ac.g, ac.b, 195);
        g.lineWidth = 2.4;
        g.roundRect(cardX, cardY, this.boardWidth, this.boardHeight, 18);
        g.stroke();

        // 2. 四角机甲 L 型护角装饰
        const bl = 22;
        const bp = 2;
        g.strokeColor = new Color(255, 255, 255, 210);
        g.lineWidth = 3;
        // 左上
        g.moveTo(cardX + bp, cardY + this.boardHeight - bp - bl);
        g.lineTo(cardX + bp, cardY + this.boardHeight - bp - 6);
        g.lineTo(cardX + bp + bl, cardY + this.boardHeight - bp - 6);
        // 右上
        g.moveTo(cardX + this.boardWidth - bp - bl, cardY + this.boardHeight - bp - 6);
        g.lineTo(cardX + this.boardWidth - bp, cardY + this.boardHeight - bp - 6);
        g.lineTo(cardX + this.boardWidth - bp, cardY + this.boardHeight - bp - bl);
        // 左下
        g.moveTo(cardX + bp, cardY + bp + bl);
        g.lineTo(cardX + bp, cardY + bp + 6);
        g.lineTo(cardX + bp + bl, cardY + bp + 6);
        // 右下
        g.moveTo(cardX + this.boardWidth - bp - bl, cardY + bp + 6);
        g.lineTo(cardX + this.boardWidth - bp, cardY + bp + 6);
        g.lineTo(cardX + this.boardWidth - bp, cardY + bp + bl);
        g.stroke();

        // 3. 紧凑型棋盘底面微网格 + 底部入口高亮门槛（无四周多余空边）
        const gridW = this.cols * this.cellSize;
        const gridH = this.rows * this.cellSize;
        const innerX = this.originX;
        const innerY = this.originY - gridH;

        g.fillColor = new Color(8, 14, 34, 246);
        g.roundRect(innerX - 2, innerY - 2, gridW + 4, gridH + 4, 6);
        g.fill();
        g.strokeColor = new Color(ac.r, ac.g, ac.b, 95);
        g.lineWidth = 1.4;
        g.roundRect(innerX - 2, innerY - 2, gridW + 4, gridH + 4, 6);
        g.stroke();

        // 底部入口高亮发光条（清晰标示仅从底部进入推进）
        g.fillColor = new Color(ac.r, ac.g, ac.b, 145);
        g.roundRect(innerX + 10, innerY - 5, gridW - 20, 4, 2);
        g.fill();
        g.strokeColor = new Color(255, 255, 255, 195);
        g.lineWidth = 1.4;
        const arrowCount = 5;
        for (let i = 0; i < arrowCount; i++) {
            const ax = innerX + ((i + 0.5) * gridW) / arrowCount;
            const ay = innerY - 3;
            g.moveTo(ax - 6, ay - 2.5);
            g.lineTo(ax, ay + 2);
            g.lineTo(ax + 6, ay - 2.5);
        }
        g.stroke();

        g.strokeColor = new Color(56, 189, 248, 22);
        g.lineWidth = 1;
        for (let r = 0; r <= this.rows; r++) {
            const yy = this.originY - r * this.cellSize;
            g.moveTo(this.originX, yy);
            g.lineTo(this.originX + gridW, yy);
        }
        for (let c = 0; c <= this.cols; c++) {
            const xx = this.originX + c * this.cellSize;
            g.moveTo(xx, this.originY);
            g.lineTo(xx, this.originY - gridH);
        }
        g.stroke();

        // 4. 立体菱形切面晶核像素块
        const gap = this.cellSize >= 28 ? 2 : 1.3;
        const inner = Math.max(4, this.cellSize - gap);
        const corner = Math.min(5, inner * 0.2);

        for (const cell of this.cells) {
            if (cell.state === 'removed') continue;

            const x = this.originX + cell.col * this.cellSize + gap / 2;
            const y = this.originY - (cell.row + 1) * this.cellSize + gap / 2;
            const base = new Color().fromHEX(cell.colorHex);

            // 底座晶块
            g.fillColor = base;
            g.roundRect(x, y, inner, inner, corner);
            g.fill();

            // 右下倒角阴影
            g.moveTo(x + inner, y + inner);
            g.lineTo(x + inner, y);
            g.lineTo(x, y);
            g.lineTo(x + inner * 0.25, y + inner * 0.25);
            g.lineTo(x + inner * 0.78, y + inner * 0.25);
            g.lineTo(x + inner * 0.78, y + inner * 0.78);
            g.close();
            g.fillColor = new Color(6, 10, 26, 78);
            g.fill();

            // 中心立体菱形切面高光
            const cx = x + inner * 0.5;
            const cy = y + inner * 0.5;
            const r = inner * 0.37;
            g.moveTo(cx, cy + r);
            g.lineTo(cx + r * 0.88, cy);
            g.lineTo(cx, cy);
            g.lineTo(cx - r * 0.88, cy);
            g.close();
            g.fillColor = new Color(255, 255, 255, 96);
            g.fill();

            g.moveTo(cx + r * 0.88, cy);
            g.lineTo(cx, cy - r);
            g.lineTo(cx, cy);
            g.close();
            g.fillColor = new Color(8, 14, 32, 68);
            g.fill();

            // 顶部边缘高光线
            g.strokeColor = new Color(255, 255, 255, 86);
            g.lineWidth = 1;
            g.moveTo(x + corner, y + inner - 0.8);
            g.lineTo(x + inner - corner, y + inner - 0.8);
            g.stroke();

            // 冰封晶核（hp >= 2）冰晶反光层 + 白框
            if (cell.hp >= 2) {
                g.fillColor = new Color(224, 242, 254, 128);
                g.roundRect(x, y, inner, inner, corner);
                g.fill();

                g.strokeColor = new Color(255, 255, 255, 210);
                g.lineWidth = 1.6;
                g.moveTo(x + inner * 0.2, y + inner * 0.65);
                g.lineTo(x + inner * 0.65, y + inner * 0.2);
                g.moveTo(x + inner * 0.38, y + inner * 0.85);
                g.lineTo(x + inner * 0.85, y + inner * 0.38);
                g.stroke();

                g.strokeColor = new Color(255, 255, 255, 245);
                g.lineWidth = 2;
                g.roundRect(x + 1, y + 1, inner - 2, inner - 2, Math.max(2, corner - 1));
                g.stroke();
            }
        }
    }

    public drawDockAndQueues(
        g: Graphics,
        dockY: number,
        queueTopY: number,
        magnetSelectMode = false,
        pulsePhase = 0
    ): void {
        g.clear();

        // 1. 固定 6 个科幻停机调度槽（全宽居中布局；超出 maxSlots 的槽位展示为锁定态）
        const slotW = 104;
        const slotH = 76;
        const dockBotScale = 0.78;
        const emptyCount = this.slots.filter((s) => s === null).length;
        const lowSlotWarn = emptyCount === 1;
        const pulse = 0.5 + 0.5 * Math.sin(pulsePhase * 7.5);

        for (let i = 0; i < MAX_DOCK_SLOTS; i++) {
            const pos = this.getSlotWorldPos(i, dockY);

            if (i >= this.maxSlots) {
                // 锁定槽位：暗色底座 + 顶高光 + 居中锁图标
                g.fillColor = new Color(10, 16, 36, 200);
                g.roundRect(pos.x - slotW / 2, pos.y - slotH / 2, slotW, slotH, 16);
                g.fill();

                g.fillColor = new Color(148, 163, 184, 22);
                g.roundRect(pos.x - slotW / 2 + 8, pos.y + slotH / 2 - 12, slotW - 16, 6, 3);
                g.fill();

                g.strokeColor = new Color(100, 116, 152, magnetSelectMode ? 90 : 185);
                g.lineWidth = 1.8;
                g.roundRect(pos.x - slotW / 2, pos.y - slotH / 2, slotW, slotH, 16);
                g.stroke();

                // 矢量锁图标（偏上居中，底部留给「解锁 / 广告解锁」文案）
                g.strokeColor = new Color(203, 213, 225, 225);
                g.lineWidth = 2.6;
                g.arc(pos.x, pos.y + 13, 8, 0, Math.PI, false);
                g.stroke();

                g.fillColor = new Color(148, 163, 184, 235);
                g.roundRect(pos.x - 11, pos.y - 3, 22, 16, 4);
                g.fill();

                g.fillColor = new Color(15, 23, 42, 240);
                g.circle(pos.x, pos.y + 5, 2.3);
                g.fill();
                continue;
            }

            const docked = this.slots[i];
            const isMagnetCandidate = magnetSelectMode && !!docked && docked.dispatchLeft > 0;

            if (isMagnetCandidate) {
                // 磁铁选槽呼吸金色光晕
                g.fillColor = new Color(251, 191, 36, Math.round(58 + 52 * pulse));
                g.roundRect(pos.x - slotW / 2 - 5, pos.y - slotH / 2 - 5, slotW + 10, slotH + 10, 20);
                g.fill();
            }

            g.fillColor = docked
                ? magnetSelectMode && !isMagnetCandidate
                    ? new Color(16, 24, 48, 175)
                    : new Color(22, 36, 74, 244)
                : magnetSelectMode
                    ? new Color(10, 16, 36, 150)
                    : new Color(14, 24, 52, 224);
            g.roundRect(pos.x - slotW / 2, pos.y - slotH / 2, slotW, slotH, 16);
            g.fill();

            // 顶部内反光条
            g.fillColor = new Color(255, 255, 255, docked ? 36 : 18);
            g.roundRect(pos.x - slotW / 2 + 8, pos.y + slotH / 2 - 12, slotW - 16, 6, 3);
            g.fill();

            const borderCol = isMagnetCandidate
                ? new Color(253, 224, 71, 255)
                : docked
                    ? new Color().fromHEX(docked.colorHex)
                    : lowSlotWarn && !magnetSelectMode
                        ? new Color(248, 113, 113, 235)
                        : new Color(79, 108, 178, magnetSelectMode ? 110 : 195);
            g.strokeColor = borderCol;
            g.lineWidth = isMagnetCandidate ? 3.5 + 1.2 * pulse : docked ? 3 : lowSlotWarn ? 2.6 : 1.8;
            g.roundRect(pos.x - slotW / 2, pos.y - slotH / 2, slotW, slotH, 16);
            g.stroke();

            if (docked) {
                this.drawCuteRobot(g, pos.x, pos.y + 8, dockBotScale, docked.colorHex, 0, 255, false);
                // 槽底能量进度条
                const barW = slotW - 24;
                const ratio = Math.max(0, Math.min(1, docked.remaining / Math.max(1, docked.maxCapacity)));
                g.fillColor = new Color(10, 16, 34, 200);
                g.roundRect(pos.x - barW / 2, pos.y - slotH / 2 + 5, barW, 5, 2.5);
                g.fill();
                if (ratio > 0) {
                    g.fillColor = new Color().fromHEX(docked.colorHex);
                    g.roundRect(pos.x - barW / 2, pos.y - slotH / 2 + 5, Math.max(5, barW * ratio), 5, 2.5);
                    g.fill();
                }
            } else {
                // 空槽底座淡淡准星
                g.strokeColor = new Color(96, 132, 204, 68);
                g.lineWidth = 1.5;
                g.circle(pos.x, pos.y, 14);
                g.stroke();
            }
        }

        // 按交互规范 V1.0（13.4）：槽位区不绘制连锁黄色连线（仅保留队列徽章与联合派遣/离场逻辑）

        // 2. 4 列待命堆栈（纯决策无辅助提示点，显示前 3 排）
        for (let colIdx = 0; colIdx < this.queues.length; colIdx++) {
            const q = this.queues[colIdx];
            const showCount = Math.min(3, q.length);
            for (let depth = showCount - 1; depth >= 0; depth--) {
                const item = q[depth];
                const pos = this.getQueueItemWorldPos(colIdx, depth, queueTopY);
                const isFront = depth === 0;
                const w = isFront ? 146 : 124;
                const h = isFront ? 58 : 40;

                // 连锁对齐等待位：已派出前排后暂留空位，不提前顶上第 2 排
                if (!item) {
                    g.fillColor = new Color(15, 23, 46, 128);
                    g.roundRect(pos.x - w / 2, pos.y - h / 2, w, h, 14);
                    g.fill();
                    g.strokeColor = new Color(251, 191, 36, 145);
                    g.lineWidth = 2;
                    g.roundRect(pos.x - w / 2, pos.y - h / 2, w, h, 14);
                    g.stroke();
                    // 虚线内框提示等待同步前移
                    g.strokeColor = new Color(251, 191, 36, 95);
                    g.lineWidth = 1.6;
                    g.roundRect(pos.x - w / 2 + 6, pos.y - h / 2 + 6, w - 12, h - 12, 10);
                    g.stroke();
                    continue;
                }

                // 盲盒采用深灰金属黑金风格，避免与紫色机甲混淆；非盲盒提高后排明度与色准
                g.fillColor = item.mystery
                    ? new Color(30, 36, 52, 242)
                    : isFront
                        ? new Color(28, 44, 94, 250)
                        : new Color(20, 32, 66, 228);
                g.roundRect(pos.x - w / 2, pos.y - h / 2, w, h, 14);
                g.fill();

                // 顶部高光玻璃带
                g.fillColor = new Color(255, 255, 255, isFront ? 38 : 20);
                g.roundRect(pos.x - w / 2 + 8, pos.y + h / 2 - 10, w - 16, 5, 2.5);
                g.fill();

                // 盲盒专属斜纹金属底纹；非盲盒底部高饱和色条（便于区分深色系）
                if (item.mystery) {
                    g.strokeColor = new Color(251, 191, 36, isFront ? 70 : 52);
                    g.lineWidth = 1.6;
                    for (let sx = -w / 2 + 12; sx < w / 2 - 8; sx += 16) {
                        g.moveTo(pos.x + sx, pos.y - h / 2 + 6);
                        g.lineTo(pos.x + sx + 10, pos.y + h / 2 - 6);
                    }
                    g.stroke();
                } else {
                    const swatch = new Color().fromHEX(item.colorHex);
                    swatch.a = 255;
                    g.fillColor = swatch;
                    g.roundRect(pos.x - w / 2 + 10, pos.y - h / 2 + 3, w - 20, isFront ? 5 : 4.5, 2.5);
                    g.fill();
                }

                const border = item.mystery
                    ? new Color(251, 191, 36, isFront ? 255 : 225)
                    : new Color().fromHEX(item.colorHex);
                border.a = item.mystery ? (isFront ? 255 : 225) : isFront ? 255 : 228;
                g.strokeColor = border;
                g.lineWidth = isFront ? 3.2 : 1.7;
                g.roundRect(pos.x - w / 2, pos.y - h / 2, w, h, 14);
                g.stroke();

                this.drawCuteRobot(
                    g,
                    pos.x - (isFront ? 28 : 26),
                    pos.y + 1,
                    isFront ? 0.78 : 0.62,
                    item.mystery ? '#475569' : item.colorHex,
                    0,
                    isFront ? 255 : 232,
                    item.mystery
                );
            }
        }

        // 队列中连体双机能量链（连接两张卡片外边缘，并居中绘制金色锁扣避免遮挡数字）
        for (let depth = 0; depth < 3; depth++) {
            const halfW = depth === 0 ? 73 : 62;
            for (let colIdx = 0; colIdx < this.queues.length - 1; colIdx++) {
                const a = this.queues[colIdx][depth];
                const b = this.queues[colIdx + 1][depth];
                if (a && b && a.linkId > 0 && a.linkId === b.linkId) {
                    const pa = this.getQueueItemWorldPos(colIdx, depth, queueTopY);
                    const pb = this.getQueueItemWorldPos(colIdx + 1, depth, queueTopY);
                    const lx = pa.x + halfW - 2;
                    const rx = pb.x - halfW + 2;
                    const mx = (lx + rx) * 0.5;
                    const my = pa.y;
                    g.strokeColor = new Color(250, 204, 21, 245);
                    g.lineWidth = 4.5;
                    g.moveTo(lx, my);
                    g.lineTo(rx, my);
                    g.stroke();
                    // 金色双环锁扣徽章
                    g.fillColor = new Color(15, 23, 42, 255);
                    g.roundRect(mx - 10, my - 7, 20, 14, 7);
                    g.fill();
                    g.strokeColor = new Color(253, 224, 71, 255);
                    g.lineWidth = 2.2;
                    g.roundRect(mx - 10, my - 7, 20, 14, 7);
                    g.stroke();
                    g.fillColor = new Color(253, 224, 71, 255);
                    g.circle(mx - 4, my, 2.2);
                    g.fill();
                    g.circle(mx + 4, my, 2.2);
                    g.fill();
                }
            }
        }

        // 3. 4轮小车机器人沿可通行路线搬运（不绘制路径细线）
        const roverScale = Math.max(0.58, Math.min(0.95, this.cellSize / 34));
        for (const r of this.runners) {
            this.drawRoverRobot(
                g,
                r.x,
                r.y,
                roverScale,
                r.colorHex,
                r.headingX,
                r.headingY,
                r.wheelPhase,
                r.carrying
            );
        }

        // 4. 一次性磁铁吸附光束与飞回晶核特效（仅作用于本次选中的单个槽位）
        for (const fx of this.magnetEffects) {
            const rawP = Math.max(0, Math.min(1, fx.t / Math.max(0.01, fx.dur)));
            const ease = rawP * rawP;
            const cx = fx.fromX + (fx.toX - fx.fromX) * ease;
            const cy = fx.fromY + (fx.toY - fx.fromY) * ease + Math.sin(rawP * Math.PI) * 28;
            const alpha = Math.round((1 - rawP * 0.65) * 255);

            g.strokeColor = new Color(253, 224, 71, Math.round((1 - rawP) * 185));
            g.lineWidth = 2.4;
            g.moveTo(cx, cy);
            g.lineTo(fx.toX, fx.toY);
            g.stroke();

            const orbR = Math.max(4, 9.5 * (1 - rawP * 0.4));
            const oc = new Color().fromHEX(fx.colorHex);
            oc.a = alpha;
            g.moveTo(cx, cy + orbR * 1.15);
            g.lineTo(cx + orbR, cy);
            g.lineTo(cx, cy - orbR * 1.15);
            g.lineTo(cx - orbR, cy);
            g.close();
            g.fillColor = oc;
            g.fill();
            g.strokeColor = new Color(253, 224, 71, alpha);
            g.lineWidth = 1.6;
            g.stroke();
        }
    }

    /**
     * 行驶态：4轮科幻小车机器人（随行驶方向切换朝向、滚轮转动、前车灯、货斗载菱形晶核）
     */
    private drawRoverRobot(
        g: Graphics,
        x: number,
        y: number,
        scale: number,
        colorHex: string,
        headingX: number,
        headingY: number,
        wheelPhase: number,
        carrying: boolean
    ): void {
        const horiz = Math.abs(headingX) >= Math.abs(headingY);
        const dir = horiz ? (headingX >= 0 ? 1 : -1) : headingY >= 0 ? 1 : -1;
        const accent = new Color().fromHEX(colorHex);
        const wheelColor = new Color(15, 23, 42, 255);
        const tireRim = new Color(148, 163, 184, 240);
        const tickOffset = Math.sin(wheelPhase) * 2 * scale;

        if (horiz) {
            const bw = 28 * scale;
            const bh = 18 * scale;
            // 底部投影
            g.fillColor = new Color(6, 10, 26, 95);
            g.roundRect(x - bw / 2, y - bh / 2 - 4 * scale, bw, bh, 5 * scale);
            g.fill();

            // 4 个外露橡胶轮（上下各 2 轮）
            const wxOff = 9 * scale;
            const wyOff = bh / 2 + 1.5 * scale;
            for (const sx of [-1, 1]) {
                for (const sy of [-1, 1]) {
                    const wx = x + sx * wxOff;
                    const wy = y + sy * wyOff;
                    g.fillColor = wheelColor;
                    g.roundRect(wx - 4.8 * scale, wy - 3 * scale, 9.6 * scale, 6 * scale, 2 * scale);
                    g.fill();
                    g.strokeColor = tireRim;
                    g.lineWidth = Math.max(1, 1.3 * scale);
                    g.moveTo(wx + tickOffset * 0.7, wy - 2.2 * scale);
                    g.lineTo(wx + tickOffset * 0.7, wy + 2.2 * scale);
                    g.stroke();
                }
            }

            // 彩色底盘车体
            g.fillColor = accent;
            g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 6 * scale);
            g.fill();
            g.strokeColor = new Color(255, 255, 255, 195);
            g.lineWidth = 1.2 * scale;
            g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 6 * scale);
            g.stroke();

            // 前方暖白车灯
            g.fillColor = new Color(254, 240, 138, 255);
            g.circle(x + dir * (bw / 2 - 1 * scale), y - 5 * scale, 2.3 * scale);
            g.fill();
            g.circle(x + dir * (bw / 2 - 1 * scale), y + 5 * scale, 2.3 * scale);
            g.fill();

            // 白壳机器人驾驶舱
            const cabX = x + dir * 3 * scale;
            g.fillColor = new Color(248, 250, 252, 255);
            g.roundRect(cabX - 7.5 * scale, y - 6.5 * scale, 15 * scale, 13 * scale, 5 * scale);
            g.fill();
            // 面罩与双眼
            g.fillColor = new Color(15, 23, 42, 255);
            g.roundRect(cabX + dir * 1.2 * scale - 4 * scale, y - 4.8 * scale, 8 * scale, 9.6 * scale, 3 * scale);
            g.fill();
            g.fillColor = new Color(56, 189, 248, 255);
            g.circle(cabX + dir * 2.5 * scale, y - 2.3 * scale, 1.5 * scale);
            g.fill();
            g.circle(cabX + dir * 2.5 * scale, y + 2.3 * scale, 1.5 * scale);
            g.fill();

            // 返程车尾货斗装载菱形晶核
            if (carrying) {
                this.drawDiamondCore(g, x - dir * 8.5 * scale, y, 6.2 * scale, 7.6 * scale, colorHex);
            }
        } else {
            const bw = 18 * scale;
            const bh = 28 * scale;
            // 底部投影
            g.fillColor = new Color(6, 10, 26, 95);
            g.roundRect(x - bw / 2, y - bh / 2 - 2 * scale, bw, bh, 5 * scale);
            g.fill();

            // 4 个外露橡胶轮（左右各 2 轮）
            const wxOff = bw / 2 + 1.5 * scale;
            const wyOff = 9 * scale;
            for (const sx of [-1, 1]) {
                for (const sy of [-1, 1]) {
                    const wx = x + sx * wxOff;
                    const wy = y + sy * wyOff;
                    g.fillColor = wheelColor;
                    g.roundRect(wx - 3 * scale, wy - 4.8 * scale, 6 * scale, 9.6 * scale, 2 * scale);
                    g.fill();
                    g.strokeColor = tireRim;
                    g.lineWidth = Math.max(1, 1.3 * scale);
                    g.moveTo(wx - 2.2 * scale, wy + tickOffset * 0.7);
                    g.lineTo(wx + 2.2 * scale, wy + tickOffset * 0.7);
                    g.stroke();
                }
            }

            // 彩色底盘车体
            g.fillColor = accent;
            g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 6 * scale);
            g.fill();
            g.strokeColor = new Color(255, 255, 255, 195);
            g.lineWidth = 1.2 * scale;
            g.roundRect(x - bw / 2, y - bh / 2, bw, bh, 6 * scale);
            g.stroke();

            // 前方暖白车灯
            g.fillColor = new Color(254, 240, 138, 255);
            g.circle(x - 5 * scale, y + dir * (bh / 2 - 1 * scale), 2.3 * scale);
            g.fill();
            g.circle(x + 5 * scale, y + dir * (bh / 2 - 1 * scale), 2.3 * scale);
            g.fill();

            // 白壳机器人驾驶舱
            const cabY = y + dir * 3 * scale;
            g.fillColor = new Color(248, 250, 252, 255);
            g.roundRect(x - 6.5 * scale, cabY - 7.5 * scale, 13 * scale, 15 * scale, 5 * scale);
            g.fill();
            // 面罩与双眼
            g.fillColor = new Color(15, 23, 42, 255);
            g.roundRect(x - 4.8 * scale, cabY + dir * 1.2 * scale - 4 * scale, 9.6 * scale, 8 * scale, 3 * scale);
            g.fill();
            g.fillColor = new Color(56, 189, 248, 255);
            g.circle(x - 2.3 * scale, cabY + dir * 2.5 * scale, 1.5 * scale);
            g.fill();
            g.circle(x + 2.3 * scale, cabY + dir * 2.5 * scale, 1.5 * scale);
            g.fill();

            // 返程车尾货斗装载菱形晶核
            if (carrying) {
                this.drawDiamondCore(g, x, y - dir * 8.5 * scale, 6.2 * scale, 7.6 * scale, colorHex);
            }
        }
    }

    public drawCuteRobot(
        g: Graphics,
        x: number,
        y: number,
        scale: number,
        colorHex: string,
        bobPhase = 0,
        alpha = 255,
        isMystery = false
    ): void {
        const cy = y + Math.sin(bobPhase) * 2.2 * scale;
        const accent = new Color().fromHEX(colorHex);
        accent.a = alpha;

        // 头顶信号天线
        g.strokeColor = isMystery ? new Color(251, 191, 36, alpha) : accent;
        g.lineWidth = Math.max(1.2, 2.2 * scale);
        g.moveTo(x, cy + 14 * scale);
        g.lineTo(x, cy + 20 * scale);
        g.stroke();
        g.fillColor = isMystery ? new Color(253, 224, 71, alpha) : accent;
        g.circle(x, cy + 21 * scale, 2.6 * scale);
        g.fill();

        // 身体底座
        g.fillColor = isMystery ? new Color(51, 65, 85, alpha) : accent;
        g.roundRect(x - 13 * scale, cy - 18 * scale, 26 * scale, 14 * scale, 5 * scale);
        g.fill();

        // 圆头外壳
        g.fillColor = isMystery ? new Color(30, 41, 59, alpha) : new Color(248, 250, 252, alpha);
        g.roundRect(x - 16 * scale, cy - 7 * scale, 32 * scale, 23 * scale, 10 * scale);
        g.fill();

        // 头壳高光
        if (!isMystery) {
            g.fillColor = new Color(255, 255, 255, Math.min(alpha, 160));
            g.roundRect(x - 11 * scale, cy + 11 * scale, 16 * scale, 3.2 * scale, 1.5 * scale);
            g.fill();
        } else {
            g.strokeColor = new Color(251, 191, 36, Math.min(alpha, 190));
            g.lineWidth = Math.max(1, 1.5 * scale);
            g.roundRect(x - 16 * scale, cy - 7 * scale, 32 * scale, 23 * scale, 10 * scale);
            g.stroke();
        }

        // 黑色面罩
        g.fillColor = new Color(15, 23, 42, alpha);
        g.roundRect(x - 11 * scale, cy - 2 * scale, 22 * scale, 14 * scale, 6 * scale);
        g.fill();

        // 双眼
        g.fillColor = isMystery ? new Color(251, 191, 36, alpha) : new Color(56, 189, 248, alpha);
        g.circle(x - 4.8 * scale, cy + 5 * scale, 3.1 * scale);
        g.fill();
        g.circle(x + 4.8 * scale, cy + 5 * scale, 3.1 * scale);
        g.fill();
    }
}
