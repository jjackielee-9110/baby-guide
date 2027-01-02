import AppIntents

// LiveActivityIntent는 앱 쪽에서 실행되므로 앱을 열지 않고도 저장·전송·다시 띄우기를 할 수 있다.

struct LogIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "육아 기록"
    static var isDiscoverable = false
    @Parameter(title: "종류") var kind: String
    @Parameter(title: "값") var value: String
    init() {}
    init(_ kind: String, _ value: String = "") { self.kind = kind; self.value = value }

    func perform() async throws -> some IntentResult {
        let e = Engine.shared
        switch kind {
        case "breast": await e.log(.breast(value))
        case "endFeed": await e.log(.endFeed)
        case "formula": await e.log(.formula(Int(value) ?? 0))
        case "pee": await e.log(.pee)
        case "poo": await e.log(.poo)
        case "sleep": await e.log(.sleep)
        case "wake": await e.log(.wake)
        case "undo": await e.undo()
        case "menu": await e.menu(Board.Menu(rawValue: value) ?? .none)
        default: await e.refresh()
        }
        return .result()
    }
}

/// 단축어 앱의 자동화(예: 매일 아침 7시)에서 쓸 수 있다.
struct StartBoardIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "육아 현황판 켜기"
    static var description = IntentDescription("잠금화면 육아 현황판을 새로 띄웁니다.")
    func perform() async throws -> some IntentResult {
        try await Engine.shared.start()
        return .result()
    }
}
