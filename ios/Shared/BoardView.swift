import AppIntents
import SwiftUI
import UIKit

/// 잠금화면 현황판. 앱 안의 미리보기도 같은 화면을 쓴다.
struct BoardView: View {
    let b: Board
    var photo: Data?
    var stale = false

    var body: some View {
        VStack(spacing: 7) {
            HStack(alignment: .top, spacing: 6) {
                VStack(spacing: 1) {
                    Avatar(photo: photo).frame(width: 36, height: 36)
                    Text(Book.ageText(birth: b.birth, due: b.due)).font(.system(size: 10)).foregroundStyle(.secondary)
                }
                .frame(width: 50)
                stat(b.feeding ? "🤱 수유 중" : "🍼 수유", b.feedAt, b.feedText, "feed")
                stat(b.sleeping ? "😴 자는 중" : "☀️ 깬 지", b.sleepAt, b.sleepAt == nil ? "" : "부터", "sleep")
                stat("🚼 기저귀", b.diaperAt, b.diaperText, "diaper")
            }
            .fixedSize(horizontal: false, vertical: true)   // 높이가 모자라 글씨가 줄어드는 것을 막는다
            HStack(spacing: 6) { buttons }.frame(height: 46)
            footer
        }
        .padding(.horizontal, 12).padding(.vertical, 10)
        .foregroundStyle(.white)
        .environment(\.colorScheme, .dark)
        .dynamicTypeSize(.large)
    }

    private func stat(_ title: String, _ at: Date?, _ sub: String, _ id: String) -> some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.system(size: 11)).foregroundStyle(.secondary).minimumScaleFactor(1)
            // 잠금화면에서는 흐르는 시간 글자가 폭을 끝없이 차지한다. fixedSize를 쓰면 나머지가 화면 밖으로 밀리고,
            // minimumScaleFactor를 쓰면 글씨가 작아진다. 칸 너비 안에서 크기를 그대로 둔다.
            Group { if let at { Text(at, style: .relative).multilineTextAlignment(.leading) } else { Text("-") } }
                .font(.system(size: 17, weight: .bold)).monospacedDigit().minimumScaleFactor(1)
                .frame(minWidth: 0, maxWidth: .infinity, alignment: .leading)
            Text(at.map { $0.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).locale(Locale(identifier: "en_GB"))) + (sub == "부터" ? sub : sub.isEmpty ? "" : " · " + sub) } ?? "기록 없음")
                .font(.system(size: 11)).foregroundStyle(.secondary)
        }
        .lineLimit(1).minimumScaleFactor(0.75)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
        .accessibilityIdentifier("stat-\(id)")
    }

    @ViewBuilder private var buttons: some View {
        switch b.menu {
        case .breast:
            key("👈", "왼쪽", LogIntent("breast", "L"))
            key("👉", "오른쪽", LogIntent("breast", "R"))
            key("🤱", "양쪽", LogIntent("breast", "B"))
            key("✕", "닫기", LogIntent("menu", "none"))
        case .formula:
            ForEach(b.amounts, id: \.self) { key("🍼", "\($0)ml", LogIntent("formula", "\($0)")) }
            key("✕", "닫기", LogIntent("menu", "none"))
        case .none:
            if b.feeding { key("✅", "수유 끝", LogIntent("endFeed"), on: true) } else { key("🤱", "모유", LogIntent("menu", "breast")) }
            key("🍼", "분유", LogIntent("menu", "formula"))
            key("💧", "소변", LogIntent("pee"))
            key("💩", "대변", LogIntent("poo"))
            if b.sleeping { key("☀️", "깼어요", LogIntent("wake"), on: true) } else { key("🌙", "재우기", LogIntent("sleep")) }
        }
    }

    private func key(_ icon: String, _ label: String, _ intent: LogIntent, on: Bool = false) -> some View {
        Button(intent: intent) {
            VStack(spacing: 1) {
                Text(icon).font(.system(size: 17))
                Text(label).font(.system(size: 12, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.7)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(.white.opacity(on ? 0.3 : 0.13), in: RoundedRectangle(cornerRadius: 13))
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    private var footer: some View {
        HStack(spacing: 8) {
            Text(status).lineLimit(1).minimumScaleFactor(0.7).foregroundStyle(b.pending > 0 || stale ? AnyShapeStyle(.yellow) : AnyShapeStyle(.secondary))
                .accessibilityIdentifier("board-status")
            Spacer(minLength: 0)
            if b.canUndo { small("↩︎ 취소", "방금 기록 취소", LogIntent("undo")) }
            small("↻ 새로고침", "새로고침", LogIntent("refresh"))
        }
        .font(.system(size: 11))
    }
    private func small(_ t: String, _ label: String, _ i: LogIntent) -> some View {
        Button(intent: i) { Text(t).fontWeight(.semibold).padding(.horizontal, 8).padding(.vertical, 3).background(.white.opacity(0.13), in: Capsule()) }
            .buttonStyle(.plain).accessibilityLabel(label)
    }
    private var status: String {
        var p: [String] = []
        if b.practice { p.append("연습") }
        if b.pending > 0 { p.append("⚠️ 못 보낸 기록 \(b.pending)개") }
        if !b.notice.isEmpty { p.append(b.notice) }
        else { p.append("오늘 \(b.feeds)회" + (b.ml > 0 ? " \(b.ml)ml" : "")) }
        if !b.practice, let s = b.syncedAt { p.append(s.formatted(.dateTime.hour(.twoDigits(amPM: .omitted)).minute(.twoDigits).locale(Locale(identifier: "en_GB"))) + " 기준") }
        return p.joined(separator: " · ")
    }
}

struct Avatar: View {
    var photo: Data?
    var body: some View {
        if let photo, let i = UIImage(data: photo) { Image(uiImage: i).resizable().scaledToFill().clipShape(Circle()) }
        else { Circle().fill(.white.opacity(0.15)).overlay(Text("👶").font(.system(size: 22))) }
    }
}
