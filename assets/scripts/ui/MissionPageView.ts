import {
    Color,
    Graphics,
    Label,
    Mask,
    Node,
    ScrollView,
    SpriteFrame,
    UITransform,
    Vec2,
} from 'cc';
import { GameState, ServerMissionState } from '../core/GameState';
import { getItemDisplayName } from '../data/V2Config';
import { ApiClient, ApiError } from '../net/ApiClient';
import { Colors } from './Theme';
import { attachCommonPageBackground, createButton, createGlobalPageHeader, createLabel, createUINode, drawRoundRect } from './UIHelper';

export type MissionSubTab = 'construction' | 'daily';

export interface MissionPageCallbacks {
    onBack: () => void;
    onHome?: () => void;
    onTabChange?: (tab: MissionSubTab) => void;
    onShowToast: (msg: string, duration?: number) => void;
    onJumpMission: (mission: ServerMissionState) => void;
    onStateChanged: () => void;
}

/**
 * 任务与建设委托独立全屏页（MissionLayer）
 * - 页内子标签：「建设委托」 / 「每日委托」
 * - 完整 ScrollView 列表，按「可领取 -> 进行中 -> 已完成」排序
 */
export class MissionPageView {
    private root: Node;
    private fullWidth: number;
    private fullHeight: number;
    private capsuleBarY: number;
    private safeBottom: number;
    private bgSf: SpriteFrame | null;
    private callbacks: MissionPageCallbacks;

    private activeTab: MissionSubTab = 'construction';
    private busy = false;

    constructor(
        root: Node,
        fullWidth: number,
        fullHeight: number,
        capsuleBarY: number,
        safeBottom: number,
        bgSf: SpriteFrame | null,
        callbacks: MissionPageCallbacks,
        initialTab: MissionSubTab = 'construction'
    ) {
        this.root = root;
        this.fullWidth = fullWidth;
        this.fullHeight = fullHeight;
        this.capsuleBarY = capsuleBarY;
        this.safeBottom = safeBottom;
        this.bgSf = bgSf;
        this.callbacks = callbacks;
        this.activeTab = initialTab;
        this.rebuild();
    }

    public setBackgroundSpriteFrame(sf: SpriteFrame | null): void {
        if (!sf) return;
        this.bgSf = sf;
        if (this.root.isValid && this.root.active) {
            this.rebuild();
        }
    }

    public setActiveTab(tab: MissionSubTab): void {
        if (this.activeTab === tab) return;
        this.activeTab = tab;
        this.rebuild();
    }

    public dispose(): void {
        this.busy = false;
    }

    public rebuild(): void {
        if (!this.root.isValid) return;
        this.root.removeAllChildren();
        const gs = GameState.instance;

        // 统一全局通用背景 + 柔和半透明暗遮罩
        attachCommonPageBackground(this.root, this.fullWidth, this.fullHeight, this.bgSf, 156, 'MissionBg');

        // 统一顶部返回头
        createGlobalPageHeader('MissionPageHeader', this.root, '任务委托', () => this.callbacks.onBack(), {
            onHome: this.callbacks.onHome,
        }).node.setPosition(-this.fullWidth / 2 + 56, this.capsuleBarY);

        const allMissions = gs.serverState?.missions || [];
        const conList = allMissions.filter((m) => m.category === 'construction');
        const dailyList = allMissions.filter((m) => m.category === 'daily');
        const conClaimable = conList.filter((m) => m.status === 'claimable').length;
        const dailyClaimable = dailyList.filter((m) => m.status === 'claimable').length;

        // 顶部通讯塔收益摘要条
        const commsLv = gs.getBuildingState('comms_tower')?.level ?? 0;
        const multMap = [1.0, 1.0, 1.1, 1.2, 1.3, 1.4];
        const mult = multMap[Math.min(5, Math.max(0, commsLv))];
        const sumY = this.capsuleBarY - 68;
        const sumBar = createUINode('MissionSummaryBar', this.root, 672, 54);
        sumBar.setPosition(0, sumY);
        drawRoundRect(sumBar, 672, 54, 14, '#102045F2', '#FDE047', 1.6);
        createLabel(
            'MissionSumTxt',
            sumBar,
            `待领奖励：${conClaimable + dailyClaimable} 项   ·   通讯塔 Lv.${commsLv}（奖励倍率 ×${mult.toFixed(1)}）`,
            20,
            '#FEF08A',
            true,
            640,
            34
        );

        // 页内 2 子标签
        const tabY = sumY - 62;
        const tabs: Array<{ key: MissionSubTab; label: string }> = [
            { key: 'construction', label: conClaimable > 0 ? `建设委托 (${conClaimable})` : '建设委托' },
            { key: 'daily', label: dailyClaimable > 0 ? `每日委托 (${dailyClaimable})` : '每日委托' },
        ];
        tabs.forEach((t, idx) => {
            const active = this.activeTab === t.key;
            createButton(
                `MissionTab_${t.key}`,
                this.root,
                t.label,
                326,
                56,
                active ? '#422006' : '#0F1C3D',
                active ? '#FDE047' : Colors.textSub,
                22,
                () => {
                    if (this.activeTab !== t.key) {
                        this.activeTab = t.key;
                        this.callbacks.onTabChange?.(t.key);
                        this.rebuild();
                    }
                },
                active ? '#FDE047' : Colors.cardBorder
            ).node.setPosition((idx === 0 ? -1 : 1) * 173, tabY);
        });

        // 列表区
        const viewTop = tabY - 38;
        const viewBottom = -this.fullHeight / 2 + Math.max(20, this.safeBottom) + 12;
        const viewW = 684;
        const viewH = Math.max(380, Math.floor(viewTop - viewBottom));
        const viewCenterY = Math.round((viewTop + viewBottom) / 2);

        const scrollNode = createUINode('MissionScrollView', this.root, viewW, viewH);
        scrollNode.setPosition(0, viewCenterY);
        const sv = scrollNode.addComponent(ScrollView);
        sv.horizontal = false;
        sv.vertical = true;
        sv.elastic = true;
        sv.inertia = true;

        const vp = createUINode('Viewport', scrollNode, viewW, viewH);
        vp.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        const content = createUINode('Content', vp, viewW, viewH);
        content.getComponent(UITransform)!.setAnchorPoint(new Vec2(0.5, 1));
        content.setPosition(0, viewH / 2);
        sv.content = content;

        const order: Record<string, number> = { claimable: 0, active: 1, claimed: 2 };
        const rawList = this.activeTab === 'construction' ? conList : dailyList;
        const list = [...rawList].sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9));

        if (list.length === 0) {
            createLabel(
                'MissionEmpty',
                content,
                '当前分类暂无可展示任务',
                20,
                Colors.textSub,
                false,
                560,
                60
            ).node.setPosition(0, -120);
            content.getComponent(UITransform)!.setContentSize(viewW, viewH);
            return;
        }

        const cardW = 660;
        const cardH = 178;
        let yCursor = -12;
        const trackedId = gs.serverState?.account.trackedMissionId;

        for (const m of list) {
            const claimable = m.status === 'claimable';
            const claimed = m.status === 'claimed';
            const tracked = trackedId === m.missionId && !claimed;

            const card = createUINode(`MissionCard_${m.missionId}`, content, cardW, cardH);
            card.setPosition(0, yCursor - cardH / 2);
            drawRoundRect(
                card,
                cardW,
                cardH,
                16,
                claimed ? '#0C162EDD' : '#122248F4',
                claimable ? '#FDE047' : tracked ? '#38BDF8' : claimed ? '#334155' : Colors.cardBorder,
                claimable ? 2.4 : tracked ? 2.0 : 1.4
            );

            const title = createLabel(
                `MTitle_${m.missionId}`,
                card,
                String(m.config?.title || m.missionId),
                23,
                claimable ? '#FEF08A' : claimed ? '#64748B' : Colors.textMain,
                true,
                436,
                32
            );
            title.horizontalAlign = Label.HorizontalAlign.LEFT;
            title.node.setPosition(-96, 56);

            const desc = createLabel(
                `MDesc_${m.missionId}`,
                card,
                String(m.config?.description || ''),
                17,
                claimed ? '#475569' : Colors.textSub,
                false,
                438,
                46,
                true
            );
            desc.horizontalAlign = Label.HorizontalAlign.LEFT;
            desc.node.setPosition(-94, 16);

            // 进度条
            const barW = 292;
            const barH = 16;
            const ratio = Math.max(0, Math.min(1, m.target > 0 ? m.progress / m.target : 0));
            const barNode = createUINode(`MBar_${m.missionId}`, card, barW, barH);
            barNode.setPosition(-166, -24);
            const bgG = barNode.addComponent(Graphics);
            bgG.fillColor = new Color(15, 23, 42, 240);
            bgG.roundRect(-barW / 2, -barH / 2, barW, barH, 8);
            bgG.fill();
            if (ratio > 0.01) {
                bgG.fillColor = new Color().fromHEX(claimable || claimed ? '#34D399' : '#38BDF8');
                bgG.roundRect(-barW / 2, -barH / 2, Math.max(12, barW * ratio), barH, 8);
                bgG.fill();
            }
            const progLbl = createLabel(
                `MProg_${m.missionId}`,
                card,
                `${Math.min(m.progress, m.target)}/${m.target}`,
                18,
                claimable ? '#6EE7B7' : '#BAE6FD',
                true,
                104,
                26
            );
            progLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            progLbl.node.setPosition(44, -24);

            // 完整奖励文本
            const rewards: string[] = [];
            if (m.config?.rewardCores) rewards.push(`${m.config.rewardCores} 晶核`);
            for (const ri of m.config?.rewardItems || []) {
                rewards.push(`${getItemDisplayName(ri.itemType, ri.itemId)}×${ri.quantity}`);
            }
            const rLbl = createLabel(
                `MRew_${m.missionId}`,
                card,
                `奖励：${rewards.join(' · ') || '无'}`,
                16,
                claimed ? '#475569' : '#FCD34D',
                true,
                444,
                28
            );
            rLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            rLbl.node.setPosition(-90, -58);

            // 右侧操作按钮
            if (claimable) {
                createButton(
                    `MClaim_${m.missionId}`,
                    card,
                    '领取',
                    144,
                    62,
                    Colors.warning,
                    '#1E1B18',
                    22,
                    () => {
                        if (this.busy) return;
                        this.busy = true;
                        void ApiClient.claimMission(m.missionId, m.periodKey).then(async (res) => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            this.callbacks.onShowToast(`已领取 +${res.coresReward} 晶核`);
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                        }).finally(() => {
                            this.busy = false;
                        });
                    },
                    '#FEF08A'
                ).node.setPosition(234, 0);
            } else if (claimed) {
                const doneTag = createUINode(`MDone_${m.missionId}`, card, 136, 48);
                doneTag.setPosition(234, 0);
                drawRoundRect(doneTag, 136, 48, 12, '#0F172A', '#334155', 1.2);
                createLabel(`MDoneTxt_${m.missionId}`, doneTag, '已完成', 18, '#64748B', true, 124, 28);
            } else {
                createButton(
                    `MGo_${m.missionId}`,
                    card,
                    '前往',
                    140,
                    54,
                    Colors.primary,
                    Colors.textMain,
                    20,
                    () => this.callbacks.onJumpMission(m),
                    '#FFD08A',
                    'btn_primary'
                ).node.setPosition(234, 30);

                createButton(
                    `MTrack_${m.missionId}`,
                    card,
                    tracked ? '已追踪' : '追踪',
                    140,
                    44,
                    tracked ? '#0E7490' : Colors.slotEmpty,
                    tracked ? '#E0F2FE' : Colors.textSub,
                    17,
                    () => {
                        if (this.busy || tracked) return;
                        this.busy = true;
                        void ApiClient.trackMission(m.missionId).then(async () => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            this.callbacks.onShowToast('已设为首页追踪目标');
                            this.rebuild();
                        }).catch(() => {}).finally(() => {
                            this.busy = false;
                        });
                    },
                    tracked ? '#38BDF8' : Colors.cardBorder
                ).node.setPosition(236, -28);
            }

            yCursor -= cardH + 12;
        }

        const totalH = Math.max(viewH, Math.abs(yCursor) + 20);
        content.getComponent(UITransform)!.setContentSize(viewW, totalH);
    }
}
