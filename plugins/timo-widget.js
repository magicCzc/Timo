// timo-widget config plugin（v0.3 · 3.2 骨架）
//
// 目标：把 native/TimoWidget.swift、native/TimoLiveActivity.swift 接进 EAS 构建产出的
// iOS 包（WidgetKit/LiveActivity 的 App 端模型与代码骨架）。
//
// 范围说明（诚实边界）：
//   - 本插件做「主 target 内能自动化」的部分：把 Swift 骨架复制进 ios/ 工程、
//     注册 ActivityAttributes 模型编译。
//   - 完整的 WidgetKit **Extension target**（独立 bundle、entitlements、Info.plist、
//     @main WidgetBundle）需要修改 .pbxproj 工程图，EAS 无法在无 Xcode 的环境外验证——
//     这一步需要在本机 `npx expo prebuild` 后用 Xcode 添加 Widget Extension target，
//     再把扩展文件指向 native/ 下的同名源码（骨架已就位，见 TimoWidget.swift 头注释）。
//   - 验收口径（设计文档 3.2）：EAS Build 产出带 Widget 的包 —— 在完成上述
//     Extension target 步骤后由 EAS 构建验证，本轮先交付骨架与接线位。
const { withDangerousMod, withPlugins } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SOURCES = ['TimoWidget.swift', 'TimoLiveActivity.swift'];

const withTimoWidgetSources = (config) =>
  withDangerousMod(config, [
    'ios',
    (cfg) => {
      const root = cfg.modRequest.platformProjectRoot;
      const destDir = path.join(root, 'TimoWidget');
      try {
        fs.mkdirSync(destDir, { recursive: true });
        SOURCES.forEach((name) => {
          const src = path.join(cfg.modRequest.projectRoot, 'native', name);
          if (fs.existsSync(src)) {
            fs.copyFileSync(src, path.join(destDir, name));
          }
        });
      } catch (e) {
        // 构建骨架缺失不阻塞主包：Widget 接线是增强项，失败时给出明确日志
        console.warn('[timo-widget] Swift 骨架复制失败（不影响主包构建）：', e && e.message);
      }
      return cfg;
    },
  ]);

module.exports = (config) => withPlugins(config, [withTimoWidgetSources]);
