// 圆体标题字加载（字体规格见 docs/DESIGN-SOWII.md §5）
//
// 重要（Metro 现实）：RN/Expo 的 `require('./x.ttf')` 是「静态解析」——
// 打包期就必须存在该文件，否则 Web/Native Bundling 直接报
// "Unable to resolve ... .ttf"（已踩坑：本机沙箱无网、assets/fonts 为空时必炸）。
// 所以本设计依赖「assets/fonts/*.ttf 已落库」。
//
// 现状：本目录的 ZCOOLKuaiLe-Regular.ttf / Baloo2-Regular.ttf 是**占位字体**
// （复制自本机系统字体 arial / calibri），仅为让 Metro 能解析、构建能跑通。
// 中文会走系统 CJK 回退、英文用占位字体，标题暂时不是圆体。
// 把从 Google Fonts 下载的**真·圆体**覆盖同名文件后，热重载即变圆体（零代码改动）。
//
// 字体加载失败（占位 / 损坏 / 缺字重）也绝不阻塞启动：放行走系统字。

type FontModule = {
  useFonts: (
    map: Record<string, number>,
  ) => [loaded: boolean, error: Error | null] | [boolean];
};

// expo-font 未安装时 require 抛错被捕获，FE 为 null（放行走系统字）。
const FE: FontModule | null = (() => {
  try {
    return require('expo-font') as FontModule;
  } catch {
    return null;
  }
})();

const fontSources = () => ({
  ZCOOLKuaiLe: require('../assets/fonts/ZCOOLKuaiLe-Regular.ttf'),
  Baloo2: require('../assets/fonts/Baloo2-Regular.ttf'),
});

/**
 * 加载圆体字体。返回是否已就绪（就绪前 App 显示 BootScreen）。
 * 任意前置条件不满足（无 expo-font / 字体加载失败）都放行走系统字，绝不阻塞启动。
 */
export function useTimoFonts(): boolean {
  if (!FE) return true;
  try {
    const res = FE.useFonts(fontSources() as any);
    if (Array.isArray(res)) {
      // res = [loaded, error]；加载出错（占位/损坏）也要放行，不能卡在 BootScreen
      if (res[1]) return true;
      return Boolean(res[0]);
    }
    return true;
  } catch {
    return true;
  }
}
