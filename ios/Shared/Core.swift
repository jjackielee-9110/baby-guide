import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking   // 리눅스에서 시험할 때만 쓰인다
#endif

// 화면과 상관없는 부분: 기록 모양, 서버 통신, 요약 계산. Tests/main.swift가 이 파일만 따로 시험한다.

enum BGConfig {
    // config.js와 같은 공개용 값. 가족 코드는 여기 넣지 않는다(저장소가 공개).
    static let url = "https://effhvfjewhshvhtembpy.supabase.co"
    static let key = "sb_publishable_QDhmEYr_sxKtspYAe6hK6g_nwu3J5P6"
}

// 웹앱이 남긴 data를 고쳐 쓰지 않고 그대로 되돌려 보내기 위한 JSON 값
enum JSONValue: Codable, Hashable {
    case null, bool(Bool), number(Double), string(String), array([JSONValue]), object([String: JSONValue])

    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .bool(v) }
        else if let v = try? c.decode(Double.self) { self = .number(v) }
        else if let v = try? c.decode(String.self) { self = .string(v) }
        else if let v = try? c.decode([JSONValue].self) { self = .array(v) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }
    func encode(to encoder: Encoder) throws {
        var c = encoder.singleValueContainer()
        switch self {
        case .null: try c.encodeNil()
        case .bool(let v): try c.encode(v)
        case .number(let v): try v == v.rounded() && abs(v) < 1e15 ? c.encode(Int64(v)) : c.encode(v)
        case .string(let v): try c.encode(v)
        case .array(let v): try c.encode(v)
        case .object(let v): try c.encode(v)
        }
    }
    var text: String? { if case .string(let s) = self { return s }; return nil }
    var int: Int? {
        switch self {
        case .number(let n): return Int(n)
        case .string(let s): return Double(s).map { Int($0) }
        default: return nil
        }
    }
}

enum PGDate {
    // Postgres는 소수점 이하 자릿수가 들쭉날쭉해서 직접 떼어 읽는다
    static func parse(_ s: String) -> Date? {
        var base = s, frac = 0.0
        if let dot = s.firstIndex(of: ".") {
            let rest = s[s.index(after: dot)...]
            let digits = rest.prefix { $0.isNumber }
            frac = Double("0." + digits) ?? 0
            base = String(s[..<dot]) + rest.dropFirst(digits.count)
        }
        return ISO8601DateFormatter().date(from: base)?.addingTimeInterval(frac)
    }
    static func format(_ d: Date) -> String {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f.string(from: d)
    }
}

struct BabyEvent: Codable, Equatable {
    var id: String
    var type: String
    var data: [String: JSONValue]?
    var t: String
    var t_end: String?
    var by_name: String?
    var deleted: Bool?
    var updated_at: String?

    var start: Date { PGDate.parse(t) ?? .distantPast }
    var end: Date? { t_end.flatMap(PGDate.parse) }
    var isFeed: Bool { ["formula", "breast", "pumped"].contains(type) }
}

struct Family: Codable, Equatable {
    var baby_name: String?
    var birth_date: String?
    var due_date: String?
}

enum PendingOp: Codable, Equatable {
    case upsert(BabyEvent)
    case delete(String)
    var id: String { switch self { case .upsert(let e): return e.id; case .delete(let id): return id } }
}

struct ServerError: LocalizedError {
    let status: Int, message: String
    var errorDescription: String? { message }
    // 서버가 내용을 거절한 경우. 다시 보내도 같으므로 줄을 막지 않게 구분한다.
    var permanent: Bool { (400..<500).contains(status) && ![401, 403, 404, 408, 429].contains(status) }
}

struct Server {
    var url = BGConfig.url
    var key = BGConfig.key
    var code: String

    private func call(_ fn: String, _ args: [String: JSONValue]) async throws -> Data {
        var r = URLRequest(url: URL(string: "\(url)/rest/v1/rpc/\(fn)")!, timeoutInterval: 8)
        r.httpMethod = "POST"
        r.setValue("application/json", forHTTPHeaderField: "Content-Type")
        r.setValue(key, forHTTPHeaderField: "apikey")
        r.httpBody = try JSONEncoder().encode(args)
        let (data, resp) = try await URLSession.shared.data(for: r)
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else {
            let m = (try? JSONDecoder().decode([String: JSONValue].self, from: data))?["message"]?.text
            throw ServerError(status: status, message: m ?? "서버 오류 \(status)")
        }
        return data
    }

    func family() async throws -> Family? {
        try JSONDecoder().decode(Family?.self, from: await call("get_family", ["p_code": .string(code)]))
    }

    /// 최근 이틀 동안 고쳐진 기록 전부. 요약에 필요한 만큼만 받는다.
    func recent(now: Date = Date()) async throws -> [String: BabyEvent] {
        var map: [String: BabyEvent] = [:]
        var since = PGDate.format(now.addingTimeInterval(-48 * 3600))
        for _ in 0..<5 {
            let rows = try JSONDecoder().decode([BabyEvent].self,
                from: await call("list_changes", ["p_code": .string(code), "p_since": .string(since)]))
            for e in rows { map[e.id] = e; since = e.updated_at ?? since }
            if rows.count < 1000 { break }
        }
        return map
    }

    func send(_ op: PendingOp) async throws {
        switch op {
        case .upsert(let e):
            _ = try await call("upsert_event", [
                "p_code": .string(code), "p_id": .string(e.id), "p_type": .string(e.type), "p_data": .object(e.data ?? [:]),
                "p_t": .string(e.t), "p_t_end": e.t_end.map { .string($0) } ?? .null, "p_by": .string(e.by_name ?? "iPhone"),
            ])
        case .delete(let id):
            _ = try await call("delete_event", ["p_code": .string(code), "p_id": .string(id)])
        }
    }
}

/// 잠금화면에 보이는 내용. ActivityKit 제한(4KB) 때문에 작게 유지한다.
struct Board: Codable, Hashable {
    enum Menu: String, Codable { case none, breast, formula }
    var name = ""
    var birth: String?
    var due: String?
    var feedAt: Date?
    var feedText = ""
    var feeding = false
    var sleepAt: Date?      // 자는 중이면 잠든 시각, 아니면 깬 시각
    var sleeping = false
    var diaperAt: Date?
    var diaperText = ""
    var feeds = 0
    var ml = 0
    var menu = Menu.none
    var amounts = [60, 80, 100]
    var notice = ""
    var canUndo = false
    var syncedAt: Date?
    var pending = 0
    var practice = false
}

enum LogAction: Equatable {
    case breast(String), formula(Int), pee, poo, sleep, wake, endFeed
}

/// 앱이 기억하는 전부. 파일 하나로 저장한다.
struct Book: Codable, Equatable {
    var code = ""
    var me = ""
    var practice = true
    var family = Family()
    var amounts = [60, 80, 100]
    var events: [String: BabyEvent] = [:]
    var pending: [PendingOp] = []
    var undo: Undo?
    var syncedAt: Date?
    var menu = Board.Menu.none
    var notice = ""

    struct Undo: Codable, Equatable { var id: String; var before: BabyEvent?; var label: String; var at: Date }

    static let sides = ["L": "왼쪽", "R": "오른쪽", "B": "양쪽"]
    static let kinds = ["pee": "소변", "poo": "대변", "both": "소변+대변"]

    func live(_ now: Date) -> [BabyEvent] {
        events.values.filter { $0.deleted != true && $0.start <= now.addingTimeInterval(60) }.sorted { $0.start > $1.start }
    }
    func running(_ type: String, _ now: Date) -> BabyEvent? {
        live(now).first { $0.type == type && $0.t_end == nil && $0.start > now.addingTimeInterval(-24 * 3600) }
    }

    /// 기록 하나를 이 폰에 먼저 반영하고 보낼 줄에 세운다.
    mutating func apply(_ a: LogAction, now: Date = Date()) {
        menu = .none
        func recentSame(_ type: String, _ match: (BabyEvent) -> Bool) -> Bool {
            live(now).contains { $0.type == type && $0.start > now.addingTimeInterval(-90) && match($0) }
        }
        func add(_ type: String, _ data: [String: JSONValue], _ label: String) {
            var d = data; d["src"] = .string("ios")
            let e = BabyEvent(id: UUID().uuidString.lowercased(), type: type, data: d, t: PGDate.format(now), t_end: nil,
                              by_name: me.isEmpty ? "iPhone" : me, deleted: false, updated_at: nil)
            put(e); undo = Undo(id: e.id, before: nil, label: label, at: now); notice = "✓ \(label)"
        }
        func finish(_ type: String, _ label: String, _ none: String) {
            guard var e = running(type, now) else { notice = none; return }
            let before = e
            e.t_end = PGDate.format(now)
            put(e); undo = Undo(id: e.id, before: before, label: label, at: now); notice = "✓ \(label)"
        }
        switch a {
        case .breast(let side):
            if running("breast", now) != nil { notice = "이미 모유 수유 중이에요"; return }
            add("breast", ["side": .string(side)], "모유 \(Self.sides[side] ?? "") 시작")
        case .endFeed: finish("breast", "모유 끝", "진행 중인 수유가 없어요")
        case .formula(let ml):
            guard (1...400).contains(ml) else { notice = "분유 양을 확인하세요"; return }
            if recentSame("formula", { $0.data?["ml"]?.int == ml }) { notice = "방금 분유 \(ml)ml 기록됨"; return }
            add("formula", ["ml": .number(Double(ml))], "분유 \(ml)ml")
        case .pee, .poo:
            let k = a == .pee ? "pee" : "poo"
            if recentSame("diaper", { $0.data?["kind"]?.text == k }) { notice = "방금 \(Self.kinds[k]!) 기록됨"; return }
            add("diaper", ["kind": .string(k), "color": .string("normal")], Self.kinds[k]!)
        case .sleep:
            if running("sleep", now) != nil { notice = "이미 자는 중이에요"; return }
            add("sleep", [:], "잠듦")
        case .wake: finish("sleep", "깼어요", "이미 깬 것으로 기록돼 있어요")
        }
    }

    mutating func undoLast() {
        menu = .none
        guard let u = undo else { notice = "취소할 기록이 없어요"; return }
        if let b = u.before { put(b) }
        else {
            events[u.id]?.deleted = true
            queue(.delete(u.id))
        }
        undo = nil
        notice = "\(u.label) 취소했어요"
    }

    private mutating func put(_ e: BabyEvent) { events[e.id] = e; queue(.upsert(e)) }
    private mutating func queue(_ op: PendingOp) { if !practice { pending.append(op) } }

    /// 서버에서 받은 것으로 바꾸되, 아직 못 보낸 내 기록은 남긴다.
    mutating func merge(_ fresh: [String: BabyEvent], at now: Date) {
        var next = fresh
        for id in Set(pending.map(\.id)) { next[id] = events[id] }
        // 이틀 넘게 고쳐지지 않은 "마지막 기록"도 계속 보이게 둔다
        for (id, e) in events where next[id] == nil && e.start > now.addingTimeInterval(-7 * 86400) { next[id] = e }
        events = next
        syncedAt = now
    }

    func board(_ now: Date = Date()) -> Board {
        let all = live(now)
        var b = Board()
        b.name = family.baby_name ?? ""; b.birth = family.birth_date; b.due = family.due_date
        if let f = all.first(where: \.isFeed) {
            b.feedAt = f.start
            b.feeding = running("breast", now)?.id == f.id
            if let ml = f.data?["ml"]?.int { b.feedText = "\(ml)ml" }
            else if f.type == "breast" { b.feedText = Self.sides[f.data?["side"]?.text ?? ""] ?? "모유" }
        }
        if let s = running("sleep", now) { b.sleeping = true; b.sleepAt = s.start }
        else { b.sleepAt = all.filter { $0.type == "sleep" }.compactMap(\.end).filter { $0 <= now.addingTimeInterval(60) }.max() }
        if let d = all.first(where: { $0.type == "diaper" }) {
            b.diaperAt = d.start; b.diaperText = Self.kinds[d.data?["kind"]?.text ?? ""] ?? ""
        }
        let today = all.filter { $0.isFeed && Calendar.current.isDate($0.start, inSameDayAs: now) }
        b.feeds = today.count
        b.ml = today.reduce(0) { $0 + ($1.data?["ml"]?.int ?? 0) }
        b.menu = menu; b.amounts = amounts; b.notice = notice
        b.canUndo = undo.map { now.timeIntervalSince($0.at) < 600 } ?? false
        b.syncedAt = syncedAt; b.pending = pending.count; b.practice = practice
        return b
    }

    /// 가족 코드 또는 초대 링크(…?f=코드)를 받아 코드만 남긴다.
    static func code(from s: String) -> String {
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        if let f = URLComponents(string: t)?.queryItems?.first(where: { $0.name == "f" })?.value { return f.uppercased() }
        return t.uppercased()
    }

    static func ageText(birth: String?, due: String?, now: Date = Date()) -> String {
        func days(_ s: String) -> Int? {
            let p = s.prefix(10).split(separator: "-").compactMap { Int($0) }
            guard p.count == 3, let d = Calendar.current.date(from: DateComponents(year: p[0], month: p[1], day: p[2])) else { return nil }
            return Calendar.current.dateComponents([.day], from: Calendar.current.startOfDay(for: now), to: d).day
        }
        if let b = birth, let d = days(b) { return d <= 0 ? "생후 \(-d)일" : "D-\(d)" }
        if let b = due, let d = days(b) { return d > 0 ? "D-\(d)" : d == 0 ? "D-day" : "D+\(-d)" }
        return ""
    }
}
