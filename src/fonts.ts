// 圆体标题字加载（字体规格见 docs/DESIGN-SOWII.md §5）
//
// 本机沙箱无网、且无 expo-font，故全程惰性 require：
//   · 不在本地 gate 触发"模块缺失"（require 返回 any，不解析模块是否存在）
//   · 不破坏 EAS 构建——那里 expo-font 已随 package.json 安装、字体文件也已落库
// 字体文件缺失（尚未落库）或模块不可用时，优雅回退系统字，App 仍可运行、启动不阻塞。

type FontModule = {
  useFonts: (
    map: Record<string, number>,
  ) => [loaded: boolean, error: Error | null] | [boolean];
};

// 惰性取模块：expo-font 未安装时 require 抛错被捕获，FE 为 null（放行走系统字）。
const FE: FontModule | null = (() => {
  try {
    return require('expo-font') as FontModule;
  } catch {
    return null;
  }
})();

// 字体族名（与 tokens.FONT 一致）。文件缺失时 require 在 EAS 构建期报"无法解析模块"，
// 这是预期：把 assets/fonts/*.ttf 落库后构建自然通过（本机 gate 不跑 Metro，不受影响）。
const fontSources = () => ({
  ZCOOLKuaiLe: require('../assets/fonts/ZCOOLKuaiLe-Regular.ttf'),
  Baloo2: require('../assets/fonts/Baloo2-Regular.ttf'),
});

/**
 * 加载圆体字体。返回是否已就绪（就绪前 App 显示 BootScreen）。
 * 任意前置条件不满足（无 expo-font / 无字体文件）都放行走系统字，绝不阻塞启动。
 */
export function useTimoFonts(): boolean {
  if (!FE) return true;
  try {
    const res = FE.useFonts(fontSources() as any);
    return Array.isArray(res) ? Boolean(res[0]) : true;
  } catch {
    return true;
  }
}
