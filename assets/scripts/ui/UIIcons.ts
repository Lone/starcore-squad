import { Color, Graphics } from 'cc';

export type UIIconType =
    | 'back'
    | 'home'
    | 'close'
    | 'speed_1'
    | 'speed_2'
    | 'speed_3'
    | 'play'
    | 'grid'
    | 'planet'
    | 'infinity'
    | 'lock'
    | 'undo'
    | 'shuffle'
    | 'plus_slot'
    | 'magnet'
    | 'replay'
    | 'revive'
    | 'speaker_on'
    | 'speaker_off'
    | 'settings'
    | 'music'
    | 'vibrate'
    | 'book'
    | 'share'
    | 'bag'
    | 'trophy'
    | 'help';

/**
 * 统一未来科技风矢量功能图标绘制器（0 包体增量、任意缩放锐利清晰）
 */
export function drawUIIcon(
    g: Graphics,
    type: UIIconType,
    size = 26,
    colorHex = '#F8FAFC',
    secondaryHex?: string
): void {
    g.clear();
    const s = size * 0.5;
    const col = new Color().fromHEX(colorHex);
    const sec = secondaryHex ? new Color().fromHEX(secondaryHex) : new Color(255, 255, 255, 235);
    const lw = Math.max(2.6, size * 0.125);

    g.fillColor = col;
    g.strokeColor = col;
    g.lineWidth = lw;
    g.lineCap = Graphics.LineCap.ROUND;
    g.lineJoin = Graphics.LineJoin.ROUND;

    switch (type) {
        case 'back': {
            g.moveTo(s * 0.72, 0);
            g.lineTo(-s * 0.58, 0);
            g.moveTo(-s * 0.05, s * 0.62);
            g.lineTo(-s * 0.65, 0);
            g.lineTo(-s * 0.05, -s * 0.62);
            g.stroke();
            break;
        }
        case 'home': {
            // 屋顶三角形
            g.moveTo(0, s * 0.78);
            g.lineTo(s * 0.86, s * 0.08);
            g.lineTo(s * 0.58, s * 0.08);
            g.lineTo(s * 0.58, -s * 0.72);
            g.lineTo(s * 0.18, -s * 0.72);
            g.lineTo(s * 0.18, -s * 0.22);
            g.lineTo(-s * 0.18, -s * 0.22);
            g.lineTo(-s * 0.18, -s * 0.72);
            g.lineTo(-s * 0.58, -s * 0.72);
            g.lineTo(-s * 0.58, s * 0.08);
            g.lineTo(-s * 0.86, s * 0.08);
            g.close();
            g.fill();
            break;
        }
        case 'close': {
            g.moveTo(-s * 0.56, -s * 0.56);
            g.lineTo(s * 0.56, s * 0.56);
            g.moveTo(s * 0.56, -s * 0.56);
            g.lineTo(-s * 0.56, s * 0.56);
            g.stroke();
            break;
        }
        case 'speed_1':
        case 'speed_2':
        case 'speed_3': {
            const count = type === 'speed_1' ? 1 : type === 'speed_2' ? 2 : 3;
            const tw = s * 0.58;
            const th = s * 0.62;
            const gap = count === 3 ? s * 0.48 : s * 0.62;
            const startX = -((count - 1) * gap) / 2 - tw * 0.12;
            for (let i = 0; i < count; i++) {
                const ox = startX + i * gap;
                g.moveTo(ox - tw * 0.45, th);
                g.lineTo(ox + tw * 0.58, 0);
                g.lineTo(ox - tw * 0.45, -th);
                g.close();
                g.fill();
            }
            break;
        }
        case 'play': {
            g.moveTo(-s * 0.42, s * 0.68);
            g.lineTo(s * 0.72, 0);
            g.lineTo(-s * 0.42, -s * 0.68);
            g.close();
            g.fill();
            break;
        }
        case 'grid': {
            const bs = s * 0.62;
            const off = s * 0.44;
            const r = Math.max(2, s * 0.16);
            for (const sx of [-1, 1]) {
                for (const sy of [-1, 1]) {
                    g.roundRect(sx * off - bs / 2, sy * off - bs / 2, bs, bs, r);
                    g.fill();
                }
            }
            break;
        }
        case 'planet': {
            // 带倾斜轨道环的科幻行星图标（星区 / 进度标识）
            const pr = s * 0.54;
            g.fillColor = col;
            g.circle(0, 0, pr);
            g.fill();
            // 左上高光月牙
            g.fillColor = new Color(255, 255, 255, 115);
            g.circle(-pr * 0.28, pr * 0.28, pr * 0.34);
            g.fill();
            // 倾斜明亮轨道环（前后椭圆近似）
            const tilt = 0.42;
            const rx = s * 0.92;
            const ry = s * 0.28;
            const cosT = Math.cos(tilt);
            const sinT = Math.sin(tilt);
            g.strokeColor = sec;
            g.lineWidth = Math.max(2.4, size * 0.105);
            for (let i = 0; i <= 24; i++) {
                const ang = Math.PI + (Math.PI * i) / 24;
                const ex = Math.cos(ang) * rx;
                const ey = Math.sin(ang) * ry;
                const px = ex * cosT - ey * sinT;
                const py = ex * sinT + ey * cosT;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.stroke();
            break;
        }
        case 'infinity': {
            g.lineWidth = Math.max(2.6, size * 0.13);
            g.circle(-s * 0.42, 0, s * 0.36);
            g.stroke();
            g.circle(s * 0.42, 0, s * 0.36);
            g.stroke();
            break;
        }
        case 'lock': {
            // 加粗醒目的锁环与锁孔轮廓，确保 26-30px 小尺寸一眼可辨
            g.strokeColor = col;
            g.lineWidth = Math.max(2.8, size * 0.14);
            g.arc(0, s * 0.28, s * 0.34, 0, Math.PI, false);
            g.stroke();
            // 竖直锁脚连接到锁体
            g.moveTo(-s * 0.34, s * 0.28);
            g.lineTo(-s * 0.34, s * 0.04);
            g.moveTo(s * 0.34, s * 0.28);
            g.lineTo(s * 0.34, s * 0.04);
            g.stroke();
            // 锁体
            g.fillColor = col;
            g.roundRect(-s * 0.58, -s * 0.72, s * 1.16, s * 0.84, Math.max(3, s * 0.18));
            g.fill();
            // 加大锁孔（圆孔 + 下梯形）
            g.fillColor = new Color(15, 23, 42, 240);
            g.circle(0, -s * 0.22, s * 0.16);
            g.fill();
            g.moveTo(-s * 0.09, -s * 0.26);
            g.lineTo(s * 0.09, -s * 0.26);
            g.lineTo(s * 0.12, -s * 0.52);
            g.lineTo(-s * 0.12, -s * 0.52);
            g.close();
            g.fill();
            break;
        }
        case 'undo': {
            // 直观回溯图标：粗壮弧形退回箭头 + 虚影原位与实体方块，一眼看懂「退回上一步」
            const darkStroke = new Color(10, 20, 42, 220);
            // 底部两个小格（右实体 + 左待回位目标），配合退回弧线
            g.fillColor = new Color(255, 255, 255, 95);
            g.roundRect(-s * 0.72, -s * 0.66, s * 0.44, s * 0.38, Math.max(2, s * 0.08));
            g.fill();
            g.fillColor = new Color(110, 231, 183, 255);
            g.roundRect(s * 0.24, -s * 0.66, s * 0.44, s * 0.38, Math.max(2, s * 0.08));
            g.fill();
            g.strokeColor = darkStroke;
            g.lineWidth = Math.max(1.4, size * 0.04);
            g.roundRect(s * 0.24, -s * 0.66, s * 0.44, s * 0.38, Math.max(2, s * 0.08));
            g.stroke();

            // 粗壮逆时针返回弧线
            g.strokeColor = col;
            g.lineWidth = Math.max(3.6, size * 0.145);
            g.arc(0.02 * s, -s * 0.04, s * 0.56, Math.PI * 0.02, Math.PI * 0.96, false);
            g.stroke();
            // 右侧竖起尾巴连到实体方块上方
            g.moveTo(s * 0.58, -s * 0.04);
            g.lineTo(s * 0.58, -s * 0.22);
            g.stroke();

            // 左侧大号三角箭头（直指虚影目标）
            g.fillColor = new Color(254, 240, 138, 255);
            g.moveTo(-s * 0.52, -s * 0.24);
            g.lineTo(-s * 0.88, s * 0.22);
            g.lineTo(-s * 0.18, s * 0.16);
            g.close();
            g.fill();
            break;
        }
        case 'shuffle': {
            // 直观洗牌图标：左/右队列色点 + 双色交叉大箭头（亮青 + 亮白）
            g.strokeColor = new Color(125, 211, 252, 255);
            g.lineWidth = Math.max(3.4, size * 0.13);
            g.moveTo(-s * 0.72, -s * 0.42);
            g.lineTo(-s * 0.26, -s * 0.42);
            g.lineTo(s * 0.24, s * 0.42);
            g.lineTo(s * 0.62, s * 0.42);
            g.stroke();
            // 右上箭头
            g.fillColor = new Color(125, 211, 252, 255);
            g.moveTo(s * 0.42, s * 0.72);
            g.lineTo(s * 0.86, s * 0.42);
            g.lineTo(s * 0.42, s * 0.12);
            g.close();
            g.fill();

            // 主交叉白箭头（略偏前压出立体交叉感）
            g.strokeColor = new Color(10, 22, 48, 220);
            g.lineWidth = Math.max(5.6, size * 0.21);
            g.moveTo(-s * 0.2, s * 0.34);
            g.lineTo(s * 0.2, -s * 0.34);
            g.stroke();

            g.strokeColor = col;
            g.lineWidth = Math.max(3.4, size * 0.13);
            g.moveTo(-s * 0.72, s * 0.42);
            g.lineTo(-s * 0.26, s * 0.42);
            g.lineTo(s * 0.24, -s * 0.42);
            g.lineTo(s * 0.62, -s * 0.42);
            g.stroke();
            // 右下箭头
            g.fillColor = col;
            g.moveTo(s * 0.42, -s * 0.12);
            g.lineTo(s * 0.86, -s * 0.42);
            g.lineTo(s * 0.42, -s * 0.72);
            g.close();
            g.fill();

            // 左侧两颗色块起点提示“队列颜色打乱”
            g.fillColor = new Color(251, 191, 36, 255);
            g.circle(-s * 0.74, s * 0.42, s * 0.16);
            g.fill();
            g.fillColor = new Color(244, 114, 182, 255);
            g.circle(-s * 0.74, -s * 0.42, s * 0.16);
            g.fill();
            break;
        }
        case 'plus_slot': {
            // 直观扩槽图标：左侧两个已停机小槽 + 右侧发光新增槽位内嵌金色大号 +
            const bw = s * 0.46;
            const bh = s * 0.68;
            const r = Math.max(2.5, s * 0.12);
            // 左侧两个既有槽位（低对比青白）
            g.fillColor = new Color(255, 255, 255, 58);
            g.roundRect(-s * 0.86, -bh * 0.48, bw, bh, r);
            g.fill();
            g.strokeColor = new Color(226, 232, 240, 210);
            g.lineWidth = Math.max(2, size * 0.065);
            g.roundRect(-s * 0.86, -bh * 0.48, bw, bh, r);
            g.stroke();

            g.fillColor = new Color(255, 255, 255, 86);
            g.roundRect(-s * 0.32, -bh * 0.48, bw, bh, r);
            g.fill();
            g.roundRect(-s * 0.32, -bh * 0.48, bw, bh, r);
            g.stroke();

            // 右侧高亮新增槽位（亮金外框 + 微光底）
            const nx = s * 0.22;
            const nw = s * 0.68;
            const nh = s * 0.92;
            g.fillColor = new Color(253, 224, 71, 58);
            g.roundRect(nx, -nh * 0.5, nw, nh, Math.max(3, s * 0.15));
            g.fill();
            g.strokeColor = new Color(254, 240, 138, 255);
            g.lineWidth = Math.max(2.6, size * 0.088);
            g.roundRect(nx, -nh * 0.5, nw, nh, Math.max(3, s * 0.15));
            g.stroke();

            // 粗壮亮金/白大加号
            const px = nx + nw * 0.5;
            g.strokeColor = new Color(255, 255, 255, 255);
            g.lineWidth = Math.max(3.4, size * 0.125);
            g.moveTo(px - s * 0.2, 0);
            g.lineTo(px + s * 0.2, 0);
            g.moveTo(px, -s * 0.2);
            g.lineTo(px, s * 0.2);
            g.stroke();
            break;
        }
        case 'magnet': {
            // 直观磁铁图标：经典红银 U 型强磁铁 + 磁力波纹 + 被吸来的两颗迷你菱形星核
            const cy = -s * 0.16;
            const mr = s * 0.46;
            // 外围黑边增强与橙色按钮底的区分度
            g.strokeColor = new Color(15, 23, 42, 165);
            g.lineWidth = Math.max(6.2, size * 0.24);
            g.arc(0, cy, mr, Math.PI, Math.PI * 2, false);
            g.stroke();
            g.moveTo(-mr, cy);
            g.lineTo(-mr, cy + s * 0.44);
            g.moveTo(mr, cy);
            g.lineTo(mr, cy + s * 0.44);
            g.stroke();

            // 鲜红磁铁本体
            g.strokeColor = new Color(239, 68, 68, 255);
            g.lineWidth = Math.max(4.4, size * 0.165);
            g.arc(0, cy, mr, Math.PI, Math.PI * 2, false);
            g.stroke();
            g.moveTo(-mr, cy);
            g.lineTo(-mr, cy + s * 0.44);
            g.moveTo(mr, cy);
            g.lineTo(mr, cy + s * 0.44);
            g.stroke();

            // 银白磁极头
            g.fillColor = new Color(241, 245, 249, 255);
            g.roundRect(-mr - s * 0.14, cy + s * 0.3, s * 0.28, s * 0.24, Math.max(1.5, s * 0.05));
            g.fill();
            g.roundRect(mr - s * 0.14, cy + s * 0.3, s * 0.28, s * 0.24, Math.max(1.5, s * 0.05));
            g.fill();

            // 金色磁力波纹弧线
            g.strokeColor = new Color(254, 240, 138, 235);
            g.lineWidth = Math.max(1.8, size * 0.06);
            g.arc(0, cy + s * 0.56, s * 0.24, Math.PI * 0.15, Math.PI * 0.85, false);
            g.stroke();

            // 被磁力吸过来的两颗迷你菱形晶核（青 + 粉）
            const drawGem = (gx: number, gy: number, gr: number, hex: string): void => {
                g.fillColor = new Color().fromHEX(hex);
                g.moveTo(gx, gy + gr * 1.15);
                g.lineTo(gx + gr, gy);
                g.lineTo(gx, gy - gr * 1.15);
                g.lineTo(gx - gr, gy);
                g.close();
                g.fill();
                g.strokeColor = new Color(255, 255, 255, 220);
                g.lineWidth = Math.max(1, size * 0.03);
                g.stroke();
            };
            drawGem(-s * 0.42, s * 0.66, s * 0.2, '#38BDF8');
            drawGem(s * 0.36, s * 0.68, s * 0.17, '#FDE047');
            break;
        }
        case 'replay': {
            g.arc(0, 0, s * 0.55, Math.PI * 0.28, Math.PI * 1.85, false);
            g.stroke();
            g.moveTo(s * 0.58, s * 0.78);
            g.lineTo(s * 0.52, s * 0.14);
            g.lineTo(-s * 0.02, s * 0.42);
            g.close();
            g.fill();
            break;
        }
        case 'revive': {
            // 闪电复苏能量
            g.moveTo(s * 0.18, s * 0.8);
            g.lineTo(-s * 0.48, -s * 0.06);
            g.lineTo(0, -s * 0.06);
            g.lineTo(-s * 0.18, -s * 0.8);
            g.lineTo(s * 0.48, s * 0.08);
            g.lineTo(0, s * 0.08);
            g.close();
            g.fill();
            break;
        }
        case 'speaker_on': {
            g.moveTo(-s * 0.72, -s * 0.28);
            g.lineTo(-s * 0.32, -s * 0.28);
            g.lineTo(s * 0.12, -s * 0.66);
            g.lineTo(s * 0.12, s * 0.66);
            g.lineTo(-s * 0.32, s * 0.28);
            g.lineTo(-s * 0.72, s * 0.28);
            g.close();
            g.fill();
            g.lineWidth = Math.max(2, size * 0.09);
            g.arc(s * 0.18, 0, s * 0.34, -0.78, 0.78, false);
            g.stroke();
            g.arc(s * 0.18, 0, s * 0.62, -0.78, 0.78, false);
            g.stroke();
            break;
        }
        case 'speaker_off': {
            g.moveTo(-s * 0.72, -s * 0.28);
            g.lineTo(-s * 0.32, -s * 0.28);
            g.lineTo(s * 0.12, -s * 0.66);
            g.lineTo(s * 0.12, s * 0.66);
            g.lineTo(-s * 0.32, s * 0.28);
            g.lineTo(-s * 0.72, s * 0.28);
            g.close();
            g.fill();
            g.strokeColor = new Color().fromHEX('#F87171');
            g.lineWidth = Math.max(2.4, size * 0.11);
            g.moveTo(s * 0.26, s * 0.28);
            g.lineTo(s * 0.72, -s * 0.28);
            g.moveTo(s * 0.72, s * 0.28);
            g.lineTo(s * 0.26, -s * 0.28);
            g.stroke();
            break;
        }
        case 'settings': {
            // 8 齿科幻齿轮图标
            const teeth = 8;
            for (let i = 0; i < teeth; i++) {
                const ang = (i * Math.PI * 2) / teeth;
                const tx = Math.cos(ang) * s * 0.62;
                const ty = Math.sin(ang) * s * 0.62;
                g.circle(tx, ty, s * 0.2);
                g.fill();
            }
            g.circle(0, 0, s * 0.56);
            g.fill();
            g.fillColor = new Color(13, 23, 54, 255);
            g.circle(0, 0, s * 0.26);
            g.fill();
            break;
        }
        case 'music': {
            // 双八分音符
            g.circle(-s * 0.36, -s * 0.42, s * 0.22);
            g.fill();
            g.circle(s * 0.36, -s * 0.28, s * 0.22);
            g.fill();
            g.lineWidth = Math.max(2.4, size * 0.11);
            g.moveTo(-s * 0.18, -s * 0.42);
            g.lineTo(-s * 0.18, s * 0.5);
            g.lineTo(s * 0.54, s * 0.64);
            g.lineTo(s * 0.54, -s * 0.28);
            g.stroke();
            break;
        }
        case 'vibrate': {
            // 震动手机图标 + 两侧震波
            g.lineWidth = Math.max(2.1, size * 0.095);
            g.roundRect(-s * 0.34, -s * 0.64, s * 0.68, s * 1.28, Math.max(2.5, s * 0.18));
            g.stroke();
            g.circle(0, -s * 0.42, s * 0.08);
            g.fill();
            g.moveTo(-s * 0.58, s * 0.32);
            g.lineTo(-s * 0.72, 0);
            g.lineTo(-s * 0.58, -s * 0.32);
            g.moveTo(s * 0.58, s * 0.32);
            g.lineTo(s * 0.72, 0);
            g.lineTo(s * 0.58, -s * 0.32);
            g.stroke();
            break;
        }
        case 'book': {
            // 翻开的星际日志书
            g.lineWidth = Math.max(2.1, size * 0.095);
            g.roundRect(-s * 0.72, -s * 0.52, s * 0.72, s * 1.04, Math.max(2, s * 0.12));
            g.stroke();
            g.roundRect(0, -s * 0.52, s * 0.72, s * 1.04, Math.max(2, s * 0.12));
            g.stroke();
            g.moveTo(-s * 0.5, s * 0.18);
            g.lineTo(-s * 0.18, s * 0.18);
            g.moveTo(-s * 0.5, -s * 0.08);
            g.lineTo(-s * 0.18, -s * 0.08);
            g.moveTo(s * 0.18, s * 0.18);
            g.lineTo(s * 0.5, s * 0.18);
            g.moveTo(s * 0.18, -s * 0.08);
            g.lineTo(s * 0.5, -s * 0.08);
            g.stroke();
            break;
        }
        case 'share': {
            // 三节点星际分享图标
            g.lineWidth = Math.max(2.3, size * 0.11);
            g.moveTo(-s * 0.48, 0);
            g.lineTo(s * 0.44, s * 0.5);
            g.moveTo(-s * 0.48, 0);
            g.lineTo(s * 0.44, -s * 0.5);
            g.stroke();
            const nr = Math.max(3, s * 0.23);
            g.circle(-s * 0.48, 0, nr);
            g.fill();
            g.circle(s * 0.44, s * 0.5, nr);
            g.fill();
            g.circle(s * 0.44, -s * 0.5, nr);
            g.fill();
            break;
        }
        case 'bag': {
            // 科幻补给箱图标
            g.lineWidth = Math.max(2.2, size * 0.1);
            g.roundRect(-s * 0.7, -s * 0.56, s * 1.4, s * 1.0, Math.max(3, s * 0.18));
            g.stroke();
            // 提手
            g.arc(0, s * 0.44, s * 0.28, 0, Math.PI, false);
            g.stroke();
            // 中央能量扣十字
            g.fillColor = col;
            g.rect(-s * 0.1, -s * 0.28, s * 0.2, s * 0.44);
            g.fill();
            g.rect(-s * 0.22, -s * 0.16, s * 0.44, s * 0.2);
            g.fill();
            break;
        }
        case 'trophy': {
            // 荣耀奖杯图标
            g.fillColor = col;
            g.moveTo(-s * 0.52, s * 0.66);
            g.lineTo(s * 0.52, s * 0.66);
            g.lineTo(s * 0.36, -s * 0.04);
            g.lineTo(-s * 0.36, -s * 0.04);
            g.close();
            g.fill();
            // 奖杯颈与底座
            g.rect(-s * 0.14, -s * 0.44, s * 0.28, s * 0.44);
            g.fill();
            g.roundRect(-s * 0.46, -s * 0.66, s * 0.92, s * 0.24, Math.max(2, s * 0.08));
            g.fill();
            // 双耳手柄
            g.strokeColor = col;
            g.lineWidth = Math.max(2, size * 0.09);
            g.arc(-s * 0.52, s * 0.34, s * 0.22, Math.PI * 0.5, Math.PI * 1.5, false);
            g.stroke();
            g.arc(s * 0.52, s * 0.34, s * 0.22, -Math.PI * 0.5, Math.PI * 0.5, false);
            g.stroke();
            break;
        }
        case 'help': {
            // 清晰问号图标（显式采样顺时针弧线绕过正上方 +Y，避免引擎 arc 方向差异）
            g.strokeColor = col;
            g.lineWidth = Math.max(2.8, size * 0.145);
            const r = s * 0.34;
            const cy = s * 0.28;
            const startAng = Math.PI * 0.95;
            const endAng = -Math.PI * 0.22;
            const steps = 16;
            for (let i = 0; i <= steps; i++) {
                const a = startAng + ((endAng - startAng) * i) / steps;
                const px = Math.cos(a) * r;
                const py = cy + Math.sin(a) * r;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
            }
            g.lineTo(0, -s * 0.02);
            g.lineTo(0, -s * 0.20);
            g.stroke();
            g.fillColor = col;
            g.circle(0, -s * 0.56, Math.max(2.4, size * 0.095));
            g.fill();
            break;
        }
    }
}
