// 苔米 · 分享逻辑
// 思路对齐 sowii：把一段共创 / 记忆的状态编码进 URL 的 fragment（#c=），
// 任何人打开链接即还原，无需后端查询。配合 share/share.html 使用。
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';

export interface ShareState {
  t?: string; // 署名 / 标题（如数字生命名）
  m?: string; // 文案（memo）
  c?: string; // 副信息（时间 · 地点 · 共创）
  s?: string; // 场景 key：dawn | day | dusk | night
  k?: string; // 类型：co（共创）| memory（记忆）
  v?: string; // 媒体 URL（图片 / 视频）；无则分享页用确定性场景
}

// demo 阶段：部署到 web 托管后，替换成你的分享页地址（如 https://timo.app/share.html）
export const SHARE_BASE = 'https://timo.app/share.html';

// 与 share.html 的 escape / atob 解码对称：UTF-8 安全的 base64
function b64encodeUtf8(str: string): string {
  return btoa(unescape(encodeURIComponent(str)));
}

export function encodeShareState(st: ShareState): string {
  return b64encodeUtf8(JSON.stringify(st));
}

export function shareLink(st: ShareState): string {
  return `${SHARE_BASE}#c=${encodeShareState(st)}`;
}

export async function copyLink(st: ShareState): Promise<boolean> {
  try {
    await Clipboard.setStringAsync(shareLink(st));
    return true;
  } catch {
    return false;
  }
}

// 系统分享（微信 / 相册等）；不支持时兜底复制链接
export async function shareNow(st: ShareState): Promise<void> {
  const link = shareLink(st);
  const message = `${st.m || '苔米陪我共创的一段'} ${link}`;
  try {
    await Share.share({ message, url: link, title: '苔米共创' });
  } catch {
    await copyLink(st);
  }
}

/**
 * 功能描述：把本地图片/视频保存到系统相册（v0.3 · 3.1）
 *
 * 参数说明：
 * - uri: string 本地资源 URI（ImagePicker / CameraView 产出的 file:// 路径）
 *
 * 返回说明：
 * - Promise<boolean>：true = 已存入相册
 *
 * 使用示例：
 * >>> const ok = await saveToAlbum(shotUri);
 * >>> if (ok) setSavedShot(true);
 *
 * 异常情况：
 * - 权限被拒：返回 false（调用方以文案引导，不重复弹系统框）
 * - web 环境：expo-media-library 不适用，静默返回 false
 */
export async function saveToAlbum(uri: string): Promise<boolean> {
  if (!uri || uri.startsWith('http')) return false;
  try {
    const MediaLibrary = require('expo-media-library');
    const { granted } = await MediaLibrary.requestPermissionsAsync();
    if (!granted) return false;
    const asset = await MediaLibrary.createAssetAsync(uri);
    return !!asset;
  } catch {
    return false;
  }
}
