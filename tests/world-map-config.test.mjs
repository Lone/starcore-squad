import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const BUNDLES_DIR = path.join(ROOT_DIR, 'assets', 'bundles');

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (
            (specifier.startsWith('./') || specifier.startsWith('../'))
            && !path.extname(specifier)
            && context.parentURL
            && context.parentURL.startsWith('file://')
        ) {
            const parentDir = path.dirname(fileURLToPath(context.parentURL));
            const tsCandidate = path.resolve(parentDir, `${specifier}.ts`);
            if (existsSync(tsCandidate)) {
                return nextResolve(pathToFileURL(tsCandidate).href, context);
            }
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url.endsWith('/GameTypes.ts')) {
            const raw = readFileSync(fileURLToPath(url), 'utf8');
            return {
                format: 'module-typescript',
                shortCircuit: true,
                source: `${raw}\nexport const SceneId = undefined;\n`,
            };
        }
        return nextLoad(url, context);
    },
});

const { SCENES } = await import('../assets/scripts/data/GameTypes.ts');
const { getWorldMapConfig } = await import('../assets/scripts/data/WorldMapConfig.ts');

describe('WorldMapConfig 全 10 星域全景底图完整性校验', () => {
    it('全部 10 个星域均已配置 WorldMapSceneConfig', () => {
        assert.equal(SCENES.length, 10);
        for (const sc of SCENES) {
            const cfg = getWorldMapConfig(sc.id);
            assert.ok(cfg, `星域 ${sc.id} (${sc.name}) 缺少 WorldMapConfig`);
            assert.equal(cfg.sceneId, sc.id);
            assert.equal(cfg.title, sc.name);
        }
    });

    it('每个星域严格覆盖 20 关且第 10/20 关为攻坚 Boss', () => {
        for (const sc of SCENES) {
            const cfg = getWorldMapConfig(sc.id);
            assert.equal(cfg.levels.length, 20, `${sc.id} 关卡数应为 20`);
            const ids = cfg.levels.map((l) => l.level).sort((a, b) => a - b);
            for (let i = 0; i < 20; i++) {
                const expected = sc.startLevel + i;
                assert.equal(ids[i], expected, `${sc.id} 缺少或错位关卡 ${expected}`);
            }
            const midBoss = cfg.levels.find((l) => l.level === sc.startLevel + 9);
            const endBoss = cfg.levels.find((l) => l.level === sc.endLevel);
            assert.equal(midBoss?.isBoss, true, `${sc.id} 第 ${sc.startLevel + 9} 关应为 Boss`);
            assert.equal(endBoss?.isBoss, true, `${sc.id} 第 ${sc.endLevel} 关应为 Boss`);
        }
    });

    it('全部 200 个节点与路径拐点坐标越界/重叠校验', () => {
        for (const sc of SCENES) {
            const cfg = getWorldMapConfig(sc.id);
            const minDistPx = cfg.nodeSize * 0.85;
            for (const lv of cfg.levels) {
                assert.ok(
                    lv.x >= 0.06 && lv.x <= 0.94 && lv.y >= 0.06 && lv.y <= 0.96,
                    `${sc.id} 关卡 ${lv.level} 坐标 (${lv.x}, ${lv.y}) 超出安全边界`
                );
            }
            for (const [key, pts] of Object.entries(cfg.routeWaypoints || {})) {
                for (const p of pts) {
                    assert.ok(
                        p.x >= 0.04 && p.x <= 0.96 && p.y >= 0.04 && p.y <= 0.96,
                        `${sc.id} 拐点 ${key} (${p.x}, ${p.y}) 超出安全边界`
                    );
                }
            }
            for (let i = 0; i < cfg.levels.length; i++) {
                for (let j = i + 1; j < cfg.levels.length; j++) {
                    const a = cfg.levels[i];
                    const b = cfg.levels[j];
                    const dx = (a.x - b.x) * cfg.worldWidth;
                    const dy = (a.y - b.y) * cfg.worldHeight;
                    const dist = Math.hypot(dx, dy);
                    assert.ok(
                        dist >= minDistPx,
                        `${sc.id} 关卡 ${a.level} 与 ${b.level} 过近 (${dist.toFixed(1)}px < ${minDistPx}px)`
                    );
                }
            }
        }
    });

    it('底图切片、节点三态框资源及分包 .meta 配置均就绪', () => {
        for (const sc of SCENES) {
            const cfg = getWorldMapConfig(sc.id);
            const bundleDir = path.join(BUNDLES_DIR, cfg.bundleName);
            const bundleMetaPath = path.join(BUNDLES_DIR, `${cfg.bundleName}.meta`);
            assert.ok(existsSync(bundleDir), `${cfg.bundleName} 目录不存在`);
            assert.ok(existsSync(bundleMetaPath), `${cfg.bundleName}.meta 不存在`);
            const meta = JSON.parse(readFileSync(bundleMetaPath, 'utf8'));
            assert.equal(meta?.userData?.isBundle, true, `${cfg.bundleName}.meta 未设为 bundle`);
            assert.equal(meta?.userData?.bundleName, cfg.bundleName, `${cfg.bundleName}.meta bundleName 不一致`);
            assert.equal(
                meta?.userData?.compressionType?.wechatgame,
                'subpackage',
                `${cfg.bundleName}.meta 未配置 wechatgame subpackage`
            );

            for (let r = 0; r < cfg.tileRows; r++) {
                for (let c = 0; c < cfg.tileCols; c++) {
                    const tilePath = path.join(bundleDir, `${cfg.tilePrefix}_${c}_${r}.jpg`);
                    assert.ok(existsSync(tilePath), `缺少切片 ${cfg.bundleName}/${cfg.tilePrefix}_${c}_${r}.jpg`);
                }
            }

            const skinBundle = cfg.nodeSkinBundle || cfg.bundleName;
            for (const skin of [cfg.nodeSkins.locked, cfg.nodeSkins.active, cfg.nodeSkins.cleared]) {
                const skinPath = path.join(BUNDLES_DIR, skinBundle, `${skin}.png`);
                assert.ok(existsSync(skinPath), `缺少节点框 ${skinBundle}/${skin}.png`);
            }
        }
    });
});
