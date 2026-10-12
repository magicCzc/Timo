// 苔米 Timo · Live Activity（灵动岛 + 锁屏实时活动）
// 对应 v1.1 第四节：仅四类事件允许上岛，单次最长 12 小时
// 用法：expo prebuild 生成 ios/ 后，新建 Widget Extension target，把本文件加入 target。
// 注意：以下代码未在 Xcode 中编译验证，首次接入请对照编译器提示微调。

import ActivityKit
import SwiftUI

enum TimoEventType: String, Codable {
    case generating   // AI 共创生成中
    case travel       // 出门远行
    case sleep        // 睡眠 / 冬眠
    case waiting      // 等待互动
}

struct TimoActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var eventType: TimoEventType
        var caption: String
        var place: String
        var progress: Double        // 0–1，生成进度或倒计时进度
        var endsAt: Date
        var emojiIcon: String       // 仅作调试标记，UI 不使用 emoji
    }
    var characterName: String
}

@available(iOS 16.1, *)
struct TimoLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: TimoActivityAttributes.self) { context in
            // 锁屏横幅
            HStack(spacing: 12) {
                RoundedRectangle(cornerRadius: 14)
                    .fill(Color(hex: "#E4E9DA"))
                    .frame(width: 44, height: 44)
                    .overlay(Image(systemName: iconName(context.state.eventType)).foregroundColor(Color(hex: "#4A6440")))

                VStack(alignment: .leading, spacing: 2) {
                    Text(title(context.state.eventType))
                        .font(.system(size: 14, weight: .semibold))
                        .foregroundColor(Color(hex: "#2E3B27"))
                    Text(context.state.caption)
                        .font(.system(size: 12))
                        .foregroundColor(Color(hex: "#8A9680"))
                }
                Spacer()
                Text(context.state.endsAt, style: .timer)
                    .font(.system(size: 16, weight: .bold))
                    .foregroundColor(Color(hex: "#4A6440"))
            }
            .padding(16)
            .activityBackgroundTint(Color(hex: "#FFFDF8"))
            .activitySystemActionForegroundColor(Color(hex: "#2E3B27"))

        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: iconName(context.state.eventType))
                        .foregroundColor(Color(hex: "#6F8F5A"))
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(context.state.endsAt, style: .timer)
                        .font(.system(size: 15, weight: .bold))
                        .foregroundColor(Color(hex: "#F2F4EC"))
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(alignment: .leading, spacing: 6) {
                        Text(context.state.caption)
                            .font(.system(size: 13))
                            .foregroundColor(Color(hex: "#F2F4EC"))
                        ProgressView(value: context.state.progress)
                            .tint(Color(hex: "#6F8F5A"))
                    }
                    .padding(.horizontal, 4)
                }
            } compactLeading: {
                Image(systemName: iconName(context.state.eventType))
                    .foregroundColor(Color(hex: "#6F8F5A"))
            } compactTrailing: {
                Text(context.state.endsAt, style: .timer)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(Color(hex: "#F2F4EC"))
            } minimal: {
                Image(systemName: iconName(context.state.eventType))
                    .foregroundColor(Color(hex: "#6F8F5A"))
            }
        }
    }

    private func title(_ t: TimoEventType) -> String {
        switch t {
        case .generating: return "共创生成中"
        case .travel: return "出门远行"
        case .sleep: return "睡眠中"
        case .waiting: return "在等你"
        }
    }

    private func iconName(_ t: TimoEventType) -> String {
        switch t {
        case .generating: return "sparkles"
        case .travel: return "figure.walk"
        case .sleep: return "moon.zzz"
        case .waiting: return "heart"
        }
    }
}

extension Color {
    init(hex: String) {
        let h = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: h).scanHexInt64(&int)
        let r = Double((int >> 16) & 0xFF) / 255
        let g = Double((int >> 8) & 0xFF) / 255
        let b = Double(int & 0xFF) / 255
        self.init(red: r, green: g, blue: b)
    }
}
