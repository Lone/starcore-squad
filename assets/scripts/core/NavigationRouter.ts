/**
 * 全局页面路由栈（纯逻辑，零引擎依赖，便于 Node 单测）
 *
 * 治理原则：
 * 1. 从哪来退回哪里去（push 入栈，back 出栈并恢复上一页参数与子标签）；
 * 2. 多层深页提供明确的「回首页」快捷入口（needsQuickHome）；
 * 3. 对局内进入下一关 / 下一波 / 重开本关只 replace 栈顶，不记录上一关路由，
 *    退出对局精准回到进入对局前的页面。
 */

export type RouteEntry =
    | { page: 'home' }
    | { page: 'base'; tab?: 'buildings' | 'craft'; highlightBuildingId?: string }
    | { page: 'starmap'; focusSceneId?: string }
    | { page: 'select'; sceneId: string; focusLevel?: number }
    | { page: 'endless'; highlightMaterialId?: string }
    | { page: 'mission'; tab?: 'construction' | 'daily' }
    | { page: 'warehouse'; tab?: 'materials' | 'stamina' | 'props'; selectedMaterialId?: string }
    | { page: 'codex' }
    | { page: 'rank'; tab?: 'level' | 'stars' | 'endless' }
    | { page: 'play'; mode: 'campaign' | 'endless' | 'event'; levelOrWave: number; endlessNodeId?: string; eventId?: string; isTutorial?: boolean };

export type RoutePage = RouteEntry['page'];

function cloneEntry<T extends RouteEntry>(entry: T): T {
    return { ...entry };
}

export class NavigationRouter {
    private stack: RouteEntry[] = [{ page: 'home' }];

    public current(): RouteEntry {
        if (this.stack.length === 0) {
            this.stack = [{ page: 'home' }];
        }
        return this.stack[this.stack.length - 1];
    }

    public previous(): RouteEntry | null {
        if (this.stack.length < 2) return null;
        return this.stack[this.stack.length - 2];
    }

    public depth(): number {
        return this.stack.length;
    }

    /**
     * 当当前页不是首页，且直接点「← 返回」不会落回首页（栈深 >= 3）时，
     * 顶栏应显示明确的「回首页」快捷按钮。
     */
    public needsQuickHome(): boolean {
        const cur = this.current();
        const prev = this.previous();
        return cur.page !== 'home' && prev !== null && prev.page !== 'home';
    }

    public resetToHome(): RouteEntry {
        this.stack = [{ page: 'home' }];
        return this.current();
    }

    /**
     * 浅合并更新当前栈顶的页内状态（例如子标签、选中材料、榜单维度），
     * 不会改变页面栈深度，返回时可精准还原离开前的状态。
     */
    public updateCurrent(patch: Partial<RouteEntry>): void {
        const cur = this.current();
        const merged = { ...cur, ...patch, page: cur.page } as RouteEntry;
        this.stack[this.stack.length - 1] = merged;
    }

    /**
     * 替换当前栈顶（用于对局内下一关/下一波/重开本关、或同页原地刷新）。
     */
    public replace(route: RouteEntry): RouteEntry {
        if (route.page === 'home') {
            return this.resetToHome();
        }
        if (this.stack.length === 0) {
            this.stack = [{ page: 'home' }, cloneEntry(route)];
        } else {
            this.stack[this.stack.length - 1] = cloneEntry(route);
        }
        return this.current();
    }

    /**
     * 入栈跳转：
     * - 目标为 home 时清栈；
     * - 与栈顶同 page 时改为 replace（避免 play->play、starmap->starmap 重复压栈）；
     * - 若历史栈中已存在同 page（非 play），截断回该层级并更新参数，防止跨页循环无限叠加。
     */
    public push(route: RouteEntry): RouteEntry {
        if (route.page === 'home') {
            return this.resetToHome();
        }
        if (this.current().page === route.page) {
            return this.replace(route);
        }
        if (route.page !== 'play') {
            const existIdx = this.stack.findIndex((e) => e.page === route.page);
            if (existIdx >= 0) {
                this.stack = this.stack.slice(0, existIdx + 1);
                this.stack[existIdx] = cloneEntry(route);
                return this.current();
            }
        }
        this.stack.push(cloneEntry(route));
        return this.current();
    }

    public back(): RouteEntry {
        if (this.stack.length > 1) {
            this.stack.pop();
            return this.current();
        }
        return this.resetToHome();
    }

    public snapshot(): RouteEntry[] {
        return this.stack.map((e) => cloneEntry(e));
    }
}
