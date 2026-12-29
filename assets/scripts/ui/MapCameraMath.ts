/**
 * 地图相机缩放与平移纯数学工具（零引擎依赖，便于 Node 单测与全星域复用）
 */

export interface MapScaleBounds {
    minScale: number;
    defaultScale: number;
    maxScale: number;
}

export interface Point2D {
    x: number;
    y: number;
}

export interface CameraTransform {
    x: number;
    y: number;
    scale: number;
}

export function clampNum(v: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, v));
}

export function computeMapScaleBounds(
    viewW: number,
    viewH: number,
    worldW: number,
    worldH: number
): MapScaleBounds {
    const safeW = Math.max(1, worldW);
    const safeH = Math.max(1, worldH);
    const minScale = Math.max(viewW / safeW, viewH / safeH);
    const defaultScale = Math.max(1.0, minScale);
    const maxScale = Math.max(1.65, minScale * 1.85);
    return { minScale, defaultScale, maxScale };
}

export function clampMapCamera(
    camX: number,
    camY: number,
    scale: number,
    viewW: number,
    viewH: number,
    worldW: number,
    worldH: number
): Point2D {
    const maxX = Math.max(0, (worldW * scale - viewW) * 0.5);
    const maxY = Math.max(0, (worldH * scale - viewH) * 0.5);
    return {
        x: clampNum(camX, -maxX, maxX),
        y: clampNum(camY, -maxY, maxY),
    };
}

export function screenToMapLocal(
    screenX: number,
    screenY: number,
    visW: number,
    visH: number,
    camX: number,
    camY: number,
    curScale: number
): Point2D {
    const safeScale = Math.max(0.001, curScale);
    return {
        x: (screenX - visW * 0.5 - camX) / safeScale,
        y: (screenY - visH * 0.5 - camY) / safeScale,
    };
}

export interface PinchZoomParams {
    camX: number;
    camY: number;
    curScale: number;
    minScale: number;
    maxScale: number;
    prevDist: number;
    nextDist: number;
    prevMidX: number;
    prevMidY: number;
    nextMidX: number;
    nextMidY: number;
    visW: number;
    visH: number;
    viewW: number;
    viewH: number;
    worldW: number;
    worldH: number;
}

export function computePinchZoomTransform(p: PinchZoomParams): CameraTransform {
    const safePrev = Math.max(1, p.prevDist);
    const safeNext = Math.max(1, p.nextDist);
    const nextScale = clampNum(p.curScale * (safeNext / safePrev), p.minScale, p.maxScale);

    // 锚定上一帧两指中点对应的地图世界坐标，使其在新缩放比例下紧跟当前两指中点
    const worldX = (p.prevMidX - p.visW * 0.5 - p.camX) / Math.max(0.001, p.curScale);
    const worldY = (p.prevMidY - p.visH * 0.5 - p.camY) / Math.max(0.001, p.curScale);

    const rawX = p.nextMidX - p.visW * 0.5 - worldX * nextScale;
    const rawY = p.nextMidY - p.visH * 0.5 - worldY * nextScale;
    const clamped = clampMapCamera(rawX, rawY, nextScale, p.viewW, p.viewH, p.worldW, p.worldH);

    return { x: clamped.x, y: clamped.y, scale: nextScale };
}

export interface WheelZoomParams {
    camX: number;
    camY: number;
    curScale: number;
    factor: number;
    anchorX: number;
    anchorY: number;
    visW: number;
    visH: number;
    minScale: number;
    maxScale: number;
    viewW: number;
    viewH: number;
    worldW: number;
    worldH: number;
}

export function computeWheelZoomTransform(p: WheelZoomParams): CameraTransform {
    const nextScale = clampNum(p.curScale * p.factor, p.minScale, p.maxScale);
    const worldX = (p.anchorX - p.visW * 0.5 - p.camX) / Math.max(0.001, p.curScale);
    const worldY = (p.anchorY - p.visH * 0.5 - p.camY) / Math.max(0.001, p.curScale);

    const rawX = p.anchorX - p.visW * 0.5 - worldX * nextScale;
    const rawY = p.anchorY - p.visH * 0.5 - worldY * nextScale;
    const clamped = clampMapCamera(rawX, rawY, nextScale, p.viewW, p.viewH, p.worldW, p.worldH);

    return { x: clamped.x, y: clamped.y, scale: nextScale };
}
