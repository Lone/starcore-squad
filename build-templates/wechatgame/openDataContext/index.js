'use strict';

/**
 * 微信开放数据域好友榜（纯原生 Canvas 2D，兼容微信与鸿蒙微信）
 * 通过 wx.getFriendCloudStorage 读取 max_level / total_stars / endless_wave。
 */
const sharedCanvas = wx.getSharedCanvas();
const ctx = sharedCanvas.getContext('2d');

const KEY_LIST = ['max_level', 'total_stars', 'endless_wave'];
const TAB_KEY_MAP = {
  level: 'max_level',
  stars: 'total_stars',
  endless: 'endless_wave',
};

let currentTab = 'level';
let viewWidth = 620;
let viewHeight = 640;
let scrollOffset = 0;
let selfNickName = '';
let friendRawList = null;
let loading = false;
let loadError = '';
const avatarCache = Object.create(null);

function parseKvValue(kvList, key) {
  if (!Array.isArray(kvList)) return 0;
  for (let i = 0; i < kvList.length; i++) {
    if (kvList[i] && kvList[i].key === key) {
      const n = parseInt(kvList[i].value, 10);
      return Number.isFinite(n) && n > 0 ? n : 0;
    }
  }
  return 0;
}

function getSortedEntries() {
  if (!Array.isArray(friendRawList)) return [];
  const scoreKey = TAB_KEY_MAP[currentTab] || 'max_level';
  const items = friendRawList.map((f) => ({
    openid: f.openid || '',
    nickName: f.nickname || '星河队长',
    avatarUrl: f.avatarUrl || '',
    score: parseKvValue(f.KVDataList, scoreKey),
    maxLevel: parseKvValue(f.KVDataList, 'max_level'),
    totalStars: parseKvValue(f.KVDataList, 'total_stars'),
    endlessWave: parseKvValue(f.KVDataList, 'endless_wave'),
  }));
  items.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.maxLevel !== a.maxLevel) return b.maxLevel - a.maxLevel;
    return b.totalStars - a.totalStars;
  });
  return items;
}

function getAvatarImage(url) {
  if (!url) return null;
  const cached = avatarCache[url];
  if (cached) return cached.loaded ? cached.img : null;
  if (typeof wx.createImage !== 'function') return null;
  const img = wx.createImage();
  const entry = { img, loaded: false };
  avatarCache[url] = entry;
  img.onload = () => {
    entry.loaded = true;
    draw();
  };
  img.onerror = () => {
    entry.loaded = false;
  };
  img.src = url;
  return null;
}

function roundRect(x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function formatScore(val) {
  if (currentTab === 'stars') return `${val} ★`;
  if (currentTab === 'endless') return `第 ${val} 波`;
  return `第 ${val} 关`;
}

function truncateText(text, maxLen) {
  const str = String(text || '');
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

function draw() {
  if (!ctx) return;
  // 微信禁止在开放数据域修改 sharedCanvas 尺寸，仅读取主域设置的宽高
  const w = sharedCanvas.width || viewWidth;
  const h = sharedCanvas.height || viewHeight;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#0E1938';
  ctx.fillRect(0, 0, w, h);

  ctx.textBaseline = 'middle';

  if (loading) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('正在拉取微信好友战绩...', w / 2, h / 2);
    return;
  }

  if (loadError) {
    ctx.fillStyle = '#FB7185';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(loadError, w / 2, h / 2);
    return;
  }

  const entries = getSortedEntries();
  if (entries.length === 0) {
    ctx.fillStyle = '#94A3B8';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('暂无好友上榜，快分享给好友一起闯关！', w / 2, h / 2);
    return;
  }

  const rowH = 82;
  const gap = 12;
  const padX = 12;
  const padTop = 12;
  const totalContentH = padTop * 2 + entries.length * rowH + Math.max(0, entries.length - 1) * gap;
  const maxScroll = Math.max(0, totalContentH - h);
  if (scrollOffset < 0) scrollOffset = 0;
  if (scrollOffset > maxScroll) scrollOffset = maxScroll;

  const rowW = w - padX * 2;

  for (let i = 0; i < entries.length; i++) {
    const y = padTop + i * (rowH + gap) - scrollOffset;
    if (y + rowH < 0 || y > h) continue;

    const e = entries[i];
    const rank = i + 1;
    const isSelf = Boolean(selfNickName && e.nickName === selfNickName);

    roundRect(padX, y, rowW, rowH, 16);
    ctx.fillStyle = isSelf ? '#1E3366' : '#132044';
    ctx.fill();
    ctx.lineWidth = isSelf ? 2.4 : 1.4;
    ctx.strokeStyle = isSelf ? '#FDE047' : rank <= 3 ? '#C084FC' : '#3F528C';
    ctx.stroke();

    // Rank badge
    const badgeCx = padX + 34;
    const badgeCy = y + rowH / 2;
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, 20, 0, Math.PI * 2);
    ctx.fillStyle = rank === 1 ? '#F59E0B' : rank === 2 ? '#CBD5E1' : rank === 3 ? '#D97706' : '#1E293B';
    ctx.fill();
    ctx.fillStyle = rank <= 3 ? '#0F172A' : '#F8FAFC';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(rank), badgeCx, badgeCy + 1);

    // Circular avatar
    const avCx = padX + 94;
    const avCy = y + rowH / 2;
    const avR = 24;
    const img = getAvatarImage(e.avatarUrl);
    ctx.save();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (img) {
      ctx.drawImage(img, avCx - avR, avCy - avR, avR * 2, avR * 2);
    } else {
      ctx.fillStyle = '#1E3A5F';
      ctx.fillRect(avCx - avR, avCy - avR, avR * 2, avR * 2);
      ctx.fillStyle = '#38BDF8';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(truncateText(e.nickName, 1) || '星', avCx, avCy + 1);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = isSelf ? '#FDE047' : '#38BDF8';
    ctx.stroke();

    // Nickname & sub info
    ctx.textAlign = 'left';
    ctx.fillStyle = isSelf ? '#FEF08A' : '#F8FAFC';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText(truncateText(e.nickName, 10), padX + 132, y + rowH / 2 - 12);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '14px sans-serif';
    ctx.fillText(`最高第 ${e.maxLevel} 关 · ${e.totalStars} ★`, padX + 132, y + rowH / 2 + 16);

    // Score
    ctx.textAlign = 'right';
    ctx.fillStyle = '#FEF08A';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(formatScore(e.score), padX + rowW - 20, y + rowH / 2 + 1);
  }
}

function fetchFriendsAndDraw() {
  if (typeof wx.getFriendCloudStorage !== 'function') {
    loadError = '当前微信版本暂不支持好友榜';
    loading = false;
    draw();
    return;
  }
  if (loading) return;
  loading = true;
  loadError = '';
  draw();
  let settled = false;
  const timer = setTimeout(() => {
    if (settled) return;
    settled = true;
    loading = false;
    loadError = '加载超时，请切换标签重试';
    draw();
  }, 8000);
  wx.getFriendCloudStorage({
    keyList: KEY_LIST,
    success: (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      loading = false;
      friendRawList = (res && Array.isArray(res.data)) ? res.data : [];
      draw();
    },
    fail: (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try { console.warn('[ODC]getFriendCloudStorage fail', err && err.errMsg ? err.errMsg : err); } catch (e) { /* ignore */ }
      loading = false;
      loadError = '好友数据拉取失败，请稍后重试';
      draw();
    },
  });
}

// 开放数据域冷启动立即绘制深空底色与加载提示，避免首帧透明空白
loading = true;
draw();

if (typeof wx.onMessage === 'function') {
  wx.onMessage((msg) => {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'renderRank') {
      currentTab = msg.tab || 'level';
      if (msg.width > 0) viewWidth = Math.round(msg.width);
      if (msg.height > 0) viewHeight = Math.round(msg.height);
      if (typeof msg.selfNickName === 'string') selfNickName = msg.selfNickName;
      scrollOffset = 0;
      if (friendRawList === null || msg.refresh) {
        fetchFriendsAndDraw();
      } else {
        draw();
      }
    } else if (msg.type === 'scroll') {
      scrollOffset += Number(msg.deltaY) || 0;
      draw();
    } else if (msg.type === 'clear') {
      if (ctx) ctx.clearRect(0, 0, sharedCanvas.width, sharedCanvas.height);
    }
  });
}
