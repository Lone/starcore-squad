/**
 * 统一激励视频广告中间层
 * 本期 mockMode = true（免费赠送/直接发奖），后续上线微信小游戏时
 * 只需在此文件接入 wx.createRewardedVideoAd，业务代码零改动。
 */
export type AdScene = 'prop_undo' | 'prop_shuffle' | 'prop_extra_slot' | 'prop_magnet' | 'revive_clear';

class AdServiceImpl {
    public mockMode = true;

    public showRewardedAd(scene: AdScene, onReward: () => void, _onCancel?: () => void): void {
        if (this.mockMode) {
            onReward();
            return;
        }
        // 后续接入微信激励视频广告位：
        // const ad = wx.createRewardedVideoAd({ adUnitId: ... });
        void scene;
        onReward();
    }

    public getActionTag(): string {
        return this.mockMode ? '免费领' : '看广告';
    }
}

export const AdService = new AdServiceImpl();
