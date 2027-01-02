import ActivityKit
import SwiftUI
import WidgetKit

@main
struct BabyWidgets: WidgetBundle {
    var body: some Widget { BabyLiveActivity() }
}

struct BabyLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: BabyAttributes.self) { c in
            BoardView(b: c.state, photo: c.attributes.photo, stale: c.isStale)
                .activityBackgroundTint(Color(red: 0.05, green: 0.08, blue: 0.09).opacity(0.85))
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { c in
            DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) { BoardView(b: c.state, photo: c.attributes.photo, stale: c.isStale).padding(-8) }
            } compactLeading: {
                Text(c.state.sleeping ? "😴" : "🍼")
            } compactTrailing: {
                if let t = c.state.sleeping ? c.state.sleepAt : c.state.feedAt {
                    Text(t, style: .timer).monospacedDigit().multilineTextAlignment(.trailing).minimumScaleFactor(0.6).frame(width: 46)
                }
            } minimal: {
                Text(c.state.sleeping ? "😴" : "🍼")
            }
        }
    }
}
