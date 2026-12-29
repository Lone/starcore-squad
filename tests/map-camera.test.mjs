import test from 'node:test';
import assert from 'node:assert/strict';
import {
    clampMapCamera,
    computeMapScaleBounds,
    computePinchZoomTransform,
    computeWheelZoomTransform,
    screenToMapLocal,
} from '../assets/scripts/ui/MapCameraMath.ts';

test('MapCameraMath computeMapScaleBounds covers viewport cleanly', () => {
    const bounds = computeMapScaleBounds(720, 1280, 1350, 1850);
    assert.ok(bounds.minScale >= 720 / 1350);
    assert.ok(bounds.minScale >= 1280 / 1850);
    assert.ok(bounds.maxScale > bounds.defaultScale);
    assert.ok(bounds.defaultScale >= bounds.minScale);
});

test('MapCameraMath clampMapCamera never exposes black edges', () => {
    const c1 = clampMapCamera(9999, -9999, 1.0, 720, 1280, 1350, 1850);
    assert.equal(c1.x, (1350 - 720) * 0.5);
    assert.equal(c1.y, -(1850 - 1280) * 0.5);

    const exactCover = computeMapScaleBounds(720, 1280, 1350, 1850).minScale;
    const c2 = clampMapCamera(300, 300, exactCover, 720, 1280, 1350, 1850);
    assert.ok(Math.abs(c2.y) < 0.01);
});

test('MapCameraMath computePinchZoomTransform preserves world anchor and clamps scale', () => {
    const bounds = computeMapScaleBounds(720, 1280, 1350, 1850);
    const start = { camX: 0, camY: 0, curScale: 1.0 };
    const anchorBefore = screenToMapLocal(360, 640, 720, 1280, start.camX, start.camY, start.curScale);

    const zoomed = computePinchZoomTransform({
        ...start,
        minScale: bounds.minScale,
        maxScale: bounds.maxScale,
        prevDist: 100,
        nextDist: 150,
        prevMidX: 360,
        prevMidY: 640,
        nextMidX: 360,
        nextMidY: 640,
        visW: 720,
        visH: 1280,
        viewW: 720,
        viewH: 1280,
        worldW: 1350,
        worldH: 1850,
    });
    assert.ok(Math.abs(zoomed.scale - 1.5) < 1e-6);
    const anchorAfter = screenToMapLocal(360, 640, 720, 1280, zoomed.x, zoomed.y, zoomed.scale);
    assert.ok(Math.abs(anchorAfter.x - anchorBefore.x) < 1e-5);
    assert.ok(Math.abs(anchorAfter.y - anchorBefore.y) < 1e-5);

    const overMax = computePinchZoomTransform({
        ...start,
        minScale: bounds.minScale,
        maxScale: bounds.maxScale,
        prevDist: 50,
        nextDist: 500,
        prevMidX: 360,
        prevMidY: 640,
        nextMidX: 360,
        nextMidY: 640,
        visW: 720,
        visH: 1280,
        viewW: 720,
        viewH: 1280,
        worldW: 1350,
        worldH: 1850,
    });
    assert.equal(overMax.scale, bounds.maxScale);
});

test('MapCameraMath computeWheelZoomTransform zooms in/out cleanly', () => {
    const bounds = computeMapScaleBounds(720, 1280, 1350, 1850);
    const zIn = computeWheelZoomTransform({
        camX: 0,
        camY: 0,
        curScale: 1.0,
        factor: 1.2,
        anchorX: 360,
        anchorY: 640,
        visW: 720,
        visH: 1280,
        minScale: bounds.minScale,
        maxScale: bounds.maxScale,
        viewW: 720,
        viewH: 1280,
        worldW: 1350,
        worldH: 1850,
    });
    assert.ok(Math.abs(zIn.scale - 1.2) < 1e-6);

    const zMin = computeWheelZoomTransform({
        camX: 0,
        camY: 0,
        curScale: 1.0,
        factor: 0.1,
        anchorX: 360,
        anchorY: 640,
        visW: 720,
        visH: 1280,
        minScale: bounds.minScale,
        maxScale: bounds.maxScale,
        viewW: 720,
        viewH: 1280,
        worldW: 1350,
        worldH: 1850,
    });
    assert.equal(zMin.scale, bounds.minScale);
});
