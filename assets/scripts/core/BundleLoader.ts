import { Asset, AssetManager, assetManager, AudioClip, SpriteFrame, TTFFont } from 'cc';

export type SubpackageName = 'lobby' | 'gameplay' | 'audio' | (string & {});

/**
 * 微信小游戏分包统一加载器
 * 主包只保留启动场景与核心脚本；大厅、局内换皮与音频资源全部放入对应分包按需加载
 */
class BundleLoaderImpl {
    private cache = new Map<SubpackageName, AssetManager.Bundle>();
    private loading = new Map<SubpackageName, Promise<AssetManager.Bundle>>();

    public loadBundle(name: SubpackageName): Promise<AssetManager.Bundle> {
        const existed = this.cache.get(name);
        if (existed) return Promise.resolve(existed);

        const pending = this.loading.get(name);
        if (pending) return pending;

        const task = new Promise<AssetManager.Bundle>((resolve, reject) => {
            assetManager.loadBundle(name, (err, bundle) => {
                this.loading.delete(name);
                if (err || !bundle) {
                    reject(err || new Error(`Failed to load bundle: ${name}`));
                    return;
                }
                this.cache.set(name, bundle);
                resolve(bundle);
            });
        });

        this.loading.set(name, task);
        return task;
    }

    public async preloadAll(): Promise<void> {
        const names: SubpackageName[] = ['lobby', 'gameplay', 'audio'];
        await Promise.all(
            names.map((name) =>
                this.loadBundle(name).catch(() => {
                    // 编辑器预览或分包未构建时静默降级，不阻塞主流程
                })
            )
        );
    }

    public async loadAsset<T extends Asset>(
        bundleName: SubpackageName,
        path: string,
        type: new () => T
    ): Promise<T | null> {
        try {
            const bundle = await this.loadBundle(bundleName);
            return await new Promise<T | null>((resolve) => {
                bundle.load(path, type, (err, asset) => {
                    if (err || !asset) {
                        resolve(null);
                        return;
                    }
                    resolve(asset);
                });
            });
        } catch {
            return null;
        }
    }

    public loadSpriteFrame(bundleName: SubpackageName, path: string): Promise<SpriteFrame | null> {
        return this.loadAsset(bundleName, `${path}/spriteFrame`, SpriteFrame);
    }

    public loadFont(bundleName: SubpackageName, path: string): Promise<TTFFont | null> {
        return this.loadAsset(bundleName, path, TTFFont);
    }

    public loadAudio(path: string): Promise<AudioClip | null> {
        return this.loadAsset('audio', path, AudioClip);
    }
}

export const BundleLoader = new BundleLoaderImpl();
