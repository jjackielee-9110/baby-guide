import ActivityKit
import Foundation

struct BabyAttributes: ActivityAttributes {
    typealias ContentState = Board
    var photo: Data?   // 위젯은 앱의 파일을 못 읽어서 아주 작게 줄인 사진을 함께 넘긴다
}

/// 기록 하나가 끝나기 전에 다음 기록이 끼어들어도 순서가 꼬이지 않게 한 곳에서만 고친다.
actor Engine {
    static let shared = Engine()
    static let changed = Notification.Name("bg.changed")
    private(set) var book: Book
    private var sending = false

    private static let dir = URL.applicationSupportDirectory
    private static let file = dir.appending(path: "book.json")
    static let photoFile = dir.appending(path: "photo.jpg")

    init() {
        book = (try? Data(contentsOf: Self.file)).flatMap { try? JSONDecoder().decode(Book.self, from: $0) } ?? Book()
    }
    private func save() {
        try? FileManager.default.createDirectory(at: Self.dir, withIntermediateDirectories: true)
        // 첫 잠금 해제 뒤에는 잠긴 상태에서도 읽고 쓸 수 있어야 한다
        try? JSONEncoder().encode(book).write(to: Self.file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }

    // MARK: 버튼

    /// 기록: 먼저 폰에 저장하고 화면을 바꾼 뒤 서버로 보낸다.
    func log(_ a: LogAction) async {
        // 재우기·깨우기·모유는 다른 사람이 이미 눌렀을 수 있어 최신 상태를 먼저 확인한다
        switch a {
        case .sleep, .wake, .breast, .endFeed: await pull()
        default: break
        }
        book.apply(a)
        await publish(renewAfter: 3600)
        await sync()
    }
    func undo() async { book.undoLast(); await publish(renewAfter: 3600); await sync() }
    func menu(_ m: Board.Menu) async { book.menu = m; book.notice = ""; await publish(renewAfter: nil) }
    func refresh() async { book.menu = .none; book.notice = ""; await sync(); await publish(renewAfter: 3600) }

    // MARK: 서버

    private var server: Server? { book.practice || book.code.isEmpty ? nil : Server(code: book.code) }

    private func pull() async {
        guard let s = server, let fresh = try? await s.recent() else { return }
        guard s.code == book.code, !book.practice else { return }
        book.merge(fresh, at: Date())
    }

    func sync() async {
        guard let s = server else { await publish(renewAfter: nil); return }
        if !sending {
            sending = true
            while let op = book.pending.first {
                do { try await s.send(op) }
                catch let e as ServerError where e.permanent {
                    book.events[op.id] = nil
                    book.notice = "⚠️ 저장 실패: \(e.message)"
                } catch { break }
                guard s.code == book.code, !book.practice, !book.pending.isEmpty else { break }
                book.pending.removeFirst()
                save()
            }
            sending = false
        }
        await pull()
        if let f = try? await s.family(), s.code == book.code, !book.practice { book.family = f }
        await publish(renewAfter: nil)
    }

    // MARK: 설정

    func join(_ input: String, me: String) async throws {
        let code = Book.code(from: input)
        guard let f = try await Server(code: code).family() else { throw ServerError(status: 0, message: "가족 코드를 찾을 수 없어요") }
        if code != book.code || book.practice {
            book.events = [:]; book.pending = []; book.undo = nil; book.syncedAt = nil; book.notice = ""
        }
        book.code = code; book.me = me; book.family = f; book.practice = false
        await sync()
    }
    func practice() async {
        let keep = (book.me, book.amounts, book.code)
        book = Book(); (book.me, book.amounts, book.code) = keep
        await publish(renewAfter: nil)
    }
    func set(amounts: [Int]) async { book.amounts = amounts; await publish(renewAfter: nil) }

    #if DEBUG
    /// 시뮬레이터 시험용 예시 기록. 설치용(Release) 앱에는 들어가지 않는다.
    func demo(now: Date = Date()) {
        func at(_ m: Double) -> String { PGDate.format(now.addingTimeInterval(-m * 60)) }
        func ev(_ id: String, _ type: String, _ d: [String: JSONValue], _ s: Double, _ e: Double?) -> BabyEvent {
            BabyEvent(id: id, type: type, data: d, t: at(s), t_end: e.map(at), by_name: "예시", deleted: false, updated_at: nil)
        }
        book = Book()
        book.family.birth_date = String(at(216 * 1440).prefix(10))
        for e in [ev("a", "breast", ["side": .string("R")], 139, 121), ev("b", "sleep", [:], 190, 64), ev("c", "diaper", ["kind": .string("poo")], 95, nil)] { book.events[e.id] = e }
        save()
    }
    #endif

    // MARK: 잠금화면 현황판

    var isOn: Bool { Activity<BabyAttributes>.activities.contains { $0.activityState == .active || $0.activityState == .stale } }

    func start() async throws {
        try request()
        // 띄우자마자 같은 내용으로 또 고치면 그리기가 겹치므로, 서버에서 받을 것이 있을 때만 고친다
        if server != nil { await sync() } else { NotificationCenter.default.post(name: Self.changed, object: nil) }
    }
    func stop() async {
        for a in Activity<BabyAttributes>.activities { await a.end(nil, dismissalPolicy: .immediate) }
        UserDefaults.standard.removeObject(forKey: "startedAt")
        NotificationCenter.default.post(name: Self.changed, object: nil)
    }

    private var content: ActivityContent<Board> {
        .init(state: book.board(), staleDate: (book.syncedAt ?? Date()).addingTimeInterval(1800), relevanceScore: 100)
    }
    /// 새 현황판을 띄운 뒤에 옛것을 지운다. 실패하면 옛것이 그대로 남는다.
    private func request() throws {
        let old = Activity<BabyAttributes>.activities
        _ = try Activity.request(attributes: BabyAttributes(photo: try? Data(contentsOf: Self.photoFile)), content: content)
        UserDefaults.standard.set(Date(), forKey: "startedAt")
        Task { for a in old { await a.end(nil, dismissalPolicy: .immediate) } }
    }
    /// iOS가 8시간 뒤 끝내므로, 버튼을 누를 때 renewAfter초가 지났으면 새로 띄워 시간을 되돌린다.
    private func publish(renewAfter: TimeInterval?) async {
        save()
        let started = UserDefaults.standard.object(forKey: "startedAt") as? Date
        if let limit = renewAfter, let started, Date().timeIntervalSince(started) > limit, (try? request()) != nil {
            // 새로 띄웠으므로 따로 고칠 필요가 없다
        } else {
            for a in Activity<BabyAttributes>.activities where a.activityState == .active || a.activityState == .stale { await a.update(content) }
        }
        NotificationCenter.default.post(name: Self.changed, object: nil)
    }
}
