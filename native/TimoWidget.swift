// 苔米 Timo · 桌面小组件（WidgetKit）
// 对应 v1.1 第七节：small 158×158 / medium 350×170 / large 350×300 + 锁屏 accessory
// 刷新：系统时间线每小时 1 次，整点抖动 0–5 分钟；仅缓存 1 帧静态图 + 1 行文案。
// 注意：未在 Xcode 中编译验证。

import WidgetKit
import SwiftUI

struct TimoEntry: TimelineEntry {
    let date: Date
    let caption: String
    let place: String
    let stepCount: Int
    let energy: Int
    let memoryCount: Int
    let visitCount: Int
}

struct TimoProvider: TimelineProvider {
    func placeholder(in context: Context) -> TimoEntry {
        TimoEntry(date: Date(), caption: "正在溪边喝水", place: "溪边", stepCount: 420, energy: 72, memoryCount: 3, visitCount: 2)
    }

    func getSnapshot(in context: Context, completion: @escaping (TimoEntry) -> Void) {
        completion(placeholder(in: context))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<TimoEntry>) -> Void) {
        var entries: [TimoEntry] = []
        let now = Date()
        for i in 0..<12 {
            // 每小时一帧，整点抖动 0–5 分钟
            let jitter = Double(Int.random(in: 0...5) * 60)
            let date = Calendar.current.date(byAdding: .hour, value: i, to: now)!.addingTimeInterval(jitter)
            entries.append(TimoEntry(
                date: date,
                caption: captionPool[i % captionPool.count],
                place: "溪边",
                stepCount: 420 + i * 17,
                energy: 72,
                memoryCount: 3,
                visitCount: 2
            ))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    private let captionPool = ["正在溪边喝水", "在苔石咖啡发呆", "捡到一片枫叶", "晒太阳摊成一张饼", "去看萤火虫", "搭了个苔屋"]
}

struct TimoWidgetView: View {
    let entry: TimoEntry
    @Environment(\.widgetFamily) var family

    var body: some View {
        switch family {
        case .systemSmall:
            smallView
        case .systemMedium:
            mediumView
        case .systemLarge:
            largeView
        case .accessoryCircular:
            circularView
        case .accessoryRectangular:
            rectangularView
        default:
            smallView
        }
    }

    private var smallView: some View {
        VStack(spacing: 8) {
            RoundedRectangle(cornerRadius: 18)
                .fill(Color(hex: "#E4E9DA"))
                .frame(width: 96, height: 96)
            Text(entry.caption)
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(Color(hex: "#F2F4EC"))
                .lineLimit(1)
            Text(entry.date, style: .time)
                .font(.system(size: 11))
                .foregroundColor(Color(hex: "#A5AE99"))
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(hex: "#2A3124"))
    }

    private var mediumView: some View {
        HStack(spacing: 16) {
            RoundedRectangle(cornerRadius: 18)
                .fill(Color(hex: "#E4E9DA"))
                .frame(width: 110, height: 110)
            VStack(alignment: .leading, spacing: 6) {
                Text(entry.caption)
                    .font(.system(size: 15, weight: .bold))
                    .foregroundColor(Color(hex: "#F2F4EC"))
                Text("今天滚了 \(entry.stepCount) 步")
                    .font(.system(size: 11))
                    .foregroundColor(Color(hex: "#A5AE99"))
                ProgressView(value: Double(entry.energy) / 100)
                    .tint(Color(hex: "#6F8F5A"))
            }
            Spacer()
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(hex: "#2A3124"))
    }

    private var largeView: some View {
        VStack(spacing: 12) {
            RoundedRectangle(cornerRadius: 18)
                .fill(Color(hex: "#E4E9DA"))
                .frame(height: 150)
            HStack {
                Text(entry.caption)
                    .font(.system(size: 14, weight: .semibold))
                    .foregroundColor(Color(hex: "#F2F4EC"))
                Spacer()
                Text(entry.date, style: .time)
                    .font(.system(size: 11))
                    .foregroundColor(Color(hex: "#A5AE99"))
            }
            HStack {
                Text("记忆 \(entry.memoryCount)")
                Spacer()
                Text("来访 \(entry.visitCount)")
                Spacer()
                Text("\(entry.stepCount) 步")
            }
            .font(.system(size: 11))
            .foregroundColor(Color(hex: "#A5AE99"))
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Color(hex: "#2A3124"))
    }

    private var circularView: some View {
        ZStack {
            AccessoryWidgetBackground()
            Image(systemName: "leaf.fill")
                .foregroundColor(Color(hex: "#6F8F5A"))
        }
    }

    private var rectangularView: some View {
        HStack(spacing: 8) {
            Image(systemName: "leaf.fill")
                .foregroundColor(Color(hex: "#6F8F5A"))
            VStack(alignment: .leading) {
                Text(entry.caption)
                    .font(.system(size: 12, weight: .semibold))
                Text(entry.date, style: .time)
                    .font(.system(size: 10))
                    .foregroundColor(.secondary)
            }
            Spacer()
        }
    }
}

struct TimoWidget: Widget {
    let kind: String = "TimoWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: TimoProvider()) { entry in
            TimoWidgetView(entry: entry)
        }
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryCircular, .accessoryRectangular])
        .configurationDisplayName("苔米")
        .description("看看苔米现在在做什么")
    }
}
