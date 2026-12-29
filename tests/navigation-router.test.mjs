import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { NavigationRouter } from '../assets/scripts/core/NavigationRouter.ts';

describe('NavigationRouter', () => {
    it('returns to home directly from depth-2 pages without needing quick-home button', () => {
        const r = new NavigationRouter();
        assert.equal(r.current().page, 'home');
        assert.equal(r.needsQuickHome(), false);

        r.push({ page: 'base', tab: 'buildings' });
        assert.equal(r.depth(), 2);
        assert.equal(r.needsQuickHome(), false);

        const prev = r.back();
        assert.equal(prev.page, 'home');
        assert.equal(r.depth(), 1);
    });

    it('preserves origin page and sub-tab on back, and enables quick-home on depth >= 3', () => {
        const r = new NavigationRouter();
        r.push({ page: 'warehouse', tab: 'materials', selectedMaterialId: 'mat_energy_common' });
        r.updateCurrent({ tab: 'props' });
        r.push({ page: 'codex' });

        assert.equal(r.depth(), 3);
        assert.equal(r.needsQuickHome(), true);

        const backToWh = r.back();
        assert.equal(backToWh.page, 'warehouse');
        assert.equal(backToWh.tab, 'props');
        assert.equal(backToWh.selectedMaterialId, 'mat_energy_common');
        assert.equal(r.needsQuickHome(), false);
    });

    it('returns from level select to base or starmap depending on where player came from', () => {
        const r = new NavigationRouter();
        r.push({ page: 'base', tab: 'buildings' });
        r.push({ page: 'select', sceneId: 'star_mine' });
        assert.equal(r.needsQuickHome(), true);
        assert.equal(r.back().page, 'base');

        r.resetToHome();
        r.push({ page: 'starmap', focusSceneId: 'cyber_city' });
        r.push({ page: 'select', sceneId: 'cyber_city' });
        assert.equal(r.needsQuickHome(), true);
        const backToMap = r.back();
        assert.equal(backToMap.page, 'starmap');
        assert.equal(backToMap.focusSceneId, 'cyber_city');
    });

    it('does not record previous levels when advancing or retrying inside play page', () => {
        const r = new NavigationRouter();
        r.push({ page: 'starmap', focusSceneId: 'star_mine' });
        r.push({ page: 'select', sceneId: 'star_mine' });
        r.push({ page: 'play', mode: 'campaign', levelOrWave: 5 });
        r.replace({ page: 'play', mode: 'campaign', levelOrWave: 6 });
        r.push({ page: 'play', mode: 'campaign', levelOrWave: 7 }); // same-page push still replaces!

        assert.equal(r.depth(), 4);
        assert.deepEqual(r.snapshot().map((e) => e.page), ['home', 'starmap', 'select', 'play']);
        assert.equal(r.current().levelOrWave, 7);
        assert.equal(r.needsQuickHome(), true);

        const backToSelect = r.back();
        assert.equal(backToSelect.page, 'select');
        assert.equal(backToSelect.sceneId, 'star_mine');
    });

    it('returns directly to home when battle started from home, even after advancing levels', () => {
        const r = new NavigationRouter();
        r.push({ page: 'play', mode: 'campaign', levelOrWave: 1 });
        r.replace({ page: 'play', mode: 'campaign', levelOrWave: 2 });
        assert.equal(r.needsQuickHome(), false);
        assert.equal(r.back().page, 'home');
    });

    it('truncates cycles like base -> select -> base and resets stack on resetToHome', () => {
        const r = new NavigationRouter();
        r.push({ page: 'mission', tab: 'daily' });
        r.push({ page: 'base', tab: 'craft' });
        r.push({ page: 'select', sceneId: 'star_mine' });
        r.push({ page: 'base', tab: 'buildings' });

        assert.deepEqual(r.snapshot().map((e) => e.page), ['home', 'mission', 'base']);
        assert.equal(r.current().tab, 'buildings');

        r.resetToHome();
        assert.deepEqual(r.snapshot(), [{ page: 'home' }]);
    });

    it('preserves jumpTarget focusLevel and highlightBuildingId metadata', () => {
        const r = new NavigationRouter();
        r.push({ page: 'mission', tab: 'daily' });
        r.push({ page: 'base', tab: 'buildings', highlightBuildingId: 'research_lab' });
        assert.equal(r.current().highlightBuildingId, 'research_lab');
        r.push({ page: 'select', sceneId: 'star_mine', focusLevel: 6 });
        assert.equal(r.current().focusLevel, 6);
        assert.equal(r.back().highlightBuildingId, 'research_lab');
        assert.equal(r.back().tab, 'daily');
    });

    it('routes endless rift map -> play -> back to endless rift cleanly', () => {
        const r = new NavigationRouter();
        r.push({ page: 'warehouse', tab: 'materials', selectedMaterialId: 'mat_rift_shard' });
        r.push({ page: 'endless', highlightMaterialId: 'mat_rift_shard' });
        assert.equal(r.needsQuickHome(), true);
        r.push({ page: 'play', mode: 'endless', levelOrWave: 1, endlessNodeId: '2026-12-29_r1_f0_s0' });
        const back = r.back();
        assert.equal(back.page, 'endless');
        assert.equal(back.highlightMaterialId, 'mat_rift_shard');
    });
});
