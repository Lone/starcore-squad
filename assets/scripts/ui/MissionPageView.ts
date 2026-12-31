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
import {
    attachCommonPageBackground,
    createBookmarkTabPanel,
    createButton,
    createGlobalPageHeader,
    createLabel,
    createUINode,
    drawGlowProgressBar,
    drawSoftGlassCard,
} from './UIHelper';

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
        const bonus = gs.serverState?.dailyBonus;
        const conClaimable = conList.filter((m) => m.status === 'claimable').length;
        const dailyClaimable =
            dailyList.filter((m) => m.status === 'claimable').length + (bonus?.status === 'claimable' ? 1 : 0);
        const totalClaimable = conClaimable + dailyClaimable;

        // 顶部柔和磨砂胶囊通讯塔收益摘要条 + 一键领取按钮
        const commsLv = gs.getBuildingState('comms_tower')?.level ?? 0;
        const multMap = [1.0, 1.0, 1.1, 1.2, 1.3, 1.4];
        const mult = multMap[Math.min(5, Math.max(0, commsLv))];
        const sumY = this.capsuleBarY - 68;
        const sumBar = createUINode('MissionSummaryBar', this.root, 672, 54);
        sumBar.setPosition(0, sumY);
        drawSoftGlassCard(sumBar, 672, 54, {
            radius: 27,
            fillHex: '#091533DC',
            strokeHex: totalClaimable > 0 ? '#FDE04788' : '#38BDF855',
            lineWidth: 1.5,
            highlightAlpha: 30,
        });
        const sumLbl = createLabel(
            'MissionSumTxt',
            sumBar,
            `待领：${totalClaimable} 项 · 通讯塔 Lv.${commsLv}（每日晶核 ×${mult.toFixed(1)}）`,
            18,
            totalClaimable > 0 ? '#FEF08A' : '#BAE6FD',
            true,
            totalClaimable > 0 ? 488 : 640,
            34
        );
        if (totalClaimable > 0) {
            sumLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            sumLbl.node.setPosition(-72, 0);
            createButton(
                'MissionClaimAllBtn',
                sumBar,
                '一键领取',
                144,
                44,
                Colors.primary,
                Colors.textMain,
                18,
                () => {
                    if (this.busy) return;
                    this.busy = true;
                    void ApiClient.claimAllMissions().then(async (res: any) => {
                        await gs.refreshFromServer();
                        this.callbacks.onStateChanged();
                        const parts: string[] = [];
                        if (res.totalCoresReward > 0) parts.push(`+${res.totalCoresReward} 晶核`);
                        for (const it of res.itemsGranted || []) {
                            parts.push(`${getItemDisplayName(it.itemType, it.itemId)}×${it.quantity}`);
                        }
                        const ovCores = Number(res?.overflowConvertedCores) || 0;
                        const ovTxt = ovCores > 0 ? `（满仓折算 +${ovCores} 晶核）` : '';
                        this.callbacks.onShowToast(`已领取 ${parts.join(' · ') || `${res.claimedCount} 项奖励`}${ovTxt}`, 2.6);
                        this.rebuild();
                    }).catch((err: any) => {
                        this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                    }).finally(() => {
                        this.busy = false;
                    });
                },
                '#FFD08A',
                'btn_primary'
            ).node.setPosition(250, 0);
        }

        // 统一书签卡 + 无缝玻璃内容承接框
        const tabPanel = createBookmarkTabPanel<MissionSubTab>('MissionBookmarkTabs', this.root, {
            tabs: [
                { key: 'construction', label: '建设委托', badgeCount: conClaimable },
                { key: 'daily', label: '每日委托', badgeCount: dailyClaimable },
            ],
            activeKey: this.activeTab,
            width: 684,
            panelTopY: sumY - 38,
            panelBottomY: -this.fullHeight / 2 + Math.max(20, this.safeBottom) + 10,
            onSelect: (key) => {
                if (this.activeTab !== key) {
                    this.activeTab = key;
                    this.callbacks.onTabChange?.(key);
                    this.rebuild();
                }
            },
        });

        // 列表区（内嵌于书签内容承接框内）
        const viewW = tabPanel.innerWidth;
        const viewTop = tabPanel.contentTopY - 8;
        const viewBottom = tabPanel.contentBottomY + 12;
        const viewH = Math.max(360, Math.floor(viewTop - viewBottom));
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

        const cardW = 648;
        const cardH = 178;
        let yCursor = -12;
        const trackedId = gs.serverState?.account.trackedMissionId;

        // 每日活跃全清宝箱卡片（仅在「每日委托」Tab 顶部显示）
        if (this.activeTab === 'daily' && bonus && bonus.total > 0) {
            const bClaimable = bonus.status === 'claimable';
            const bClaimed = bonus.status === 'claimed';
            const bH = 148;
            const bCard = createUINode('DailyBonusChestCard', content, cardW, bH);
            bCard.setPosition(0, yCursor - bH / 2);
            drawSoftGlassCard(bCard, cardW, bH, {
                radius: 20,
                fillHex: bClaimed ? '#0B152ECC' : bClaimable ? '#1E2A58F0' : '#0E1D42E6',
                strokeHex: bClaimable ? '#FDE047AA' : bClaimed ? '#47556955' : '#38BDF86E',
                lineWidth: bClaimable ? 2.2 : 1.6,
            });

            const bTitle = createLabel(
                'DailyBonusTitle',
                bCard,
                `每日全清活跃宝箱（${bonus.completed}/${bonus.total}）`,
                22,
                bClaimable ? '#FEF08A' : bClaimed ? '#64748B' : '#7DD3FC',
                true,
                436,
                32
            );
            bTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
            bTitle.node.setPosition(-90, 42);

            const bRatio = Math.max(0, Math.min(1, bonus.completed / Math.max(1, bonus.total)));
            drawGlowProgressBar(bCard, 'DailyBonusBar', 300, 16, bRatio, {
                fillHex: bClaimable || bClaimed ? '#FACC15' : '#38BDF8',
            }).setPosition(-158, 2);

            const bRewards: string[] = [`${bonus.rewardCores} 晶核`];
            for (const ri of bonus.rewardItems || []) {
                bRewards.push(`${getItemDisplayName(ri.itemType, ri.itemId)}×${ri.quantity}`);
            }
            const bRewLbl = createLabel(
                'DailyBonusRew',
                bCard,
                `宝箱：${bRewards.join(' · ')}`,
                15,
                bClaimed ? '#475569' : '#FCD34D',
                true,
                438,
                40,
                true
            );
            bRewLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            bRewLbl.node.setPosition(-88, -38);

            if (bClaimable) {
                createButton(
                    'ClaimDailyBonusBtn',
                    bCard,
                    '领取宝箱',
                    152,
                    62,
                    Colors.primary,
                    Colors.textMain,
                    20,
                    () => {
                        if (this.busy) return;
                        this.busy = true;
                        void ApiClient.claimDailyBonus().then(async (res: any) => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            const parts = [`+${res.coresReward} 晶核`];
                            for (const it of res.itemsGranted || []) {
                                parts.push(`${getItemDisplayName(it.itemType, it.itemId)}×${it.quantity}`);
                            }
                            const ovCores = Number(res?.overflowConvertedCores) || 0;
                            const ovTxt = ovCores > 0 ? `（满仓折算 +${ovCores} 晶核）` : '';
                            this.callbacks.onShowToast(`宝箱奖励：${parts.join(' · ')}${ovTxt}`, 2.6);
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                        }).finally(() => {
                            this.busy = false;
                        });
                    },
                    '#FFD08A',
                    'btn_primary'
                ).node.setPosition(226, 0);
            } else {
                const tag = createUINode('DailyBonusStatus', bCard, 136, 44);
                tag.setPosition(226, 0);
                drawSoftGlassCard(tag, 136, 44, {
                    radius: 22,
                    fillHex: '#0D1936CC',
                    strokeHex: '#47556966',
                    lineWidth: 1.2,
                    highlightAlpha: 18,
                });
                createLabel('DailyBonusStatusTxt', tag, bClaimed ? '已领取' : '进行中', 18, '#94A3B8', true, 124, 28);
            }

            yCursor -= bH + 14;
        }

        for (const m of list) {
            const claimable = m.status === 'claimable';
            const claimed = m.status === 'claimed';
            const tracked = trackedId === m.missionId && !claimed;

            const card = createUINode(`MissionCard_${m.missionId}`, content, cardW, cardH);
            card.setPosition(0, yCursor - cardH / 2);
            drawSoftGlassCard(card, cardW, cardH, {
                radius: 20,
                fillHex: claimed ? '#0B152ECC' : claimable ? '#152958F2' : '#0E1D42E6',
                strokeHex: claimable ? '#FDE047AA' : tracked ? '#38BDF899' : claimed ? '#47556944' : '#5B82C258',
                lineWidth: claimable ? 2.2 : tracked ? 1.9 : 1.4,
            });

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
            const ratio = Math.max(0, Math.min(1, m.target > 0 ? m.progress / m.target : 0));
            drawGlowProgressBar(card, `MBar_${m.missionId}`, 292, 16, ratio, {
                fillHex: claimable || claimed ? '#34D399' : '#38BDF8',
            }).setPosition(-162, -24);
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

            // 完整奖励文本（每日委托实时展示通讯塔加成后的实得晶核）
            const rewards: string[] = [];
            if (m.config?.rewardCores) {
                const baseCores = Number(m.config.rewardCores) || 0;
                const displayCores = m.category === 'daily' ? Math.round(baseCores * mult) : baseCores;
                const suffix = m.category === 'daily' && mult > 1.001 ? `(含×${mult.toFixed(1)})` : '';
                rewards.push(`${displayCores} 晶核${suffix}`);
            }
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
                    148,
                    62,
                    Colors.success,
                    Colors.textMain,
                    22,
                    () => {
                        if (this.busy) return;
                        this.busy = true;
                        void ApiClient.claimMission(m.missionId, m.periodKey).then(async (res: any) => {
                            await gs.refreshFromServer();
                            this.callbacks.onStateChanged();
                            const parts = [`+${res.coresReward} 晶核`];
                            for (const it of res.itemsGranted || []) {
                                parts.push(`${getItemDisplayName(it.itemType, it.itemId)}×${it.quantity}`);
                            }
                            const ovCores = Number(res?.overflowConvertedCores) || 0;
                            const ovTxt = ovCores > 0 ? `（满仓折算 +${ovCores} 晶核）` : '';
                            this.callbacks.onShowToast(`已领取 ${parts.join(' · ')}${ovTxt}`, 2.4);
                            this.rebuild();
                        }).catch((err: any) => {
                            this.callbacks.onShowToast(err instanceof ApiError ? err.message : '领取失败');
                        }).finally(() => {
                            this.busy = false;
                        });
                    },
                    '#6EE7B7',
                    'btn_success'
                ).node.setPosition(226, 0);
            } else if (claimed) {
                const doneTag = createUINode(`MDone_${m.missionId}`, card, 136, 44);
                doneTag.setPosition(226, 0);
                drawSoftGlassCard(doneTag, 136, 44, {
                    radius: 22,
                    fillHex: '#0D1936CC',
                    strokeHex: '#47556966',
                    lineWidth: 1.2,
                    highlightAlpha: 18,
                });
                createLabel(`MDoneTxt_${m.missionId}`, doneTag, '已完成', 18, '#94A3B8', true, 124, 28);
            } else {
                createButton(
                    `MGo_${m.missionId}`,
                    card,
                    '前往',
                    146,
                    56,
                    Colors.primary,
                    Colors.textMain,
                    20,
                    () => this.callbacks.onJumpMission(m),
                    '#FFD08A',
                    'btn_primary'
                ).node.setPosition(226, 30);

                createButton(
                    `MTrack_${m.missionId}`,
                    card,
                    tracked ? '已追踪' : '追踪',
                    146,
                    46,
                    tracked ? Colors.secondary : Colors.slotEmpty,
                    tracked ? Colors.textMain : Colors.textSub,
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
                    tracked ? '#7DD3FC' : Colors.cardBorder,
                    tracked ? 'btn_secondary' : 'btn_disabled'
                ).node.setPosition(226, -30);
            }

            yCursor -= cardH + 12;
        }

        const totalH = Math.max(viewH, Math.abs(yCursor) + 20);
        content.getComponent(UITransform)!.setContentSize(viewW, totalH);
    }
}
