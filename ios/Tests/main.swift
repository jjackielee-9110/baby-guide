import Foundation
// swiftc ios/Shared/Core.swift ios/Tests/main.swift -o t && ./t http://127.0.0.1:8123
var failed = 0
func check(_ ok: Bool, _ what: String) { print(ok ? "ok  " : "FAIL", what); if !ok { failed += 1 } }

let now = Date()
func mins(_ m: Double) -> Date { now.addingTimeInterval(-m * 60) }

// 날짜
check(abs(PGDate.parse("2026-12-26T06:24:00.12345+00:00")!.timeIntervalSince1970 - PGDate.parse("2026-12-26T15:24:00.123+09:00")!.timeIntervalSince1970) < 0.01, "소수 자릿수와 시간대가 달라도 같은 시각")
check(Book.code(from: " https://x.github.io/baby-guide/?f=ab12 ") == "AB12" && Book.code(from: "ab12\n") == "AB12", "초대 링크와 코드")
let cal = Calendar.current
func ymd(_ d: Int) -> String { let c = cal.dateComponents([.year, .month, .day], from: cal.date(byAdding: .day, value: d, to: now)!); return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!) }
check(Book.ageText(birth: ymd(-216), due: nil) == "생후 216일" && Book.ageText(birth: nil, due: ymd(9)) == "D-9", "생후 일수와 D-day")

// 연습 모드
var b = Book()
b.apply(.formula(80), now: mins(30)); b.apply(.pee, now: mins(10)); b.apply(.sleep, now: mins(5))
check(b.pending.isEmpty, "연습 기록은 보낼 줄에 서지 않음")
var d = b.board(now)
check(d.feedText == "80ml" && d.sleeping && d.diaperText == "소변", "요약")
b.apply(.pee, now: mins(9.5)); check(b.live(now).filter { $0.type == "diaper" }.count == 1, "90초 안 중복 방지")
b.apply(.wake, now: mins(1)); d = b.board(now)
check(!d.sleeping && abs(d.sleepAt!.timeIntervalSince(mins(1))) < 1, "깬 시각")
b.undoLast(); check(b.board(now).sleeping, "깼어요 취소하면 다시 자는 중")
b.apply(.breast("R"), now: now); d = b.board(now); check(d.feeding && d.feedText == "오른쪽", "모유 진행 중")
b.apply(.endFeed, now: now); check(!b.board(now).feeding, "모유 끝")
b.apply(.poo, now: now); b.undoLast(); check(b.board(now).diaperText == "소변", "대변 취소")
var big = b.board(now); big.notice = String(repeating: "가", count: 40); big.name = "아기이름아기이름"
let size = try JSONEncoder().encode(big).count
check(size + 2000 * 4 / 3 + 60 < 4096, "사진까지 4KB 아래 (내용 \(size)바이트)")

// 서버 (시험용)
let s = Server(url: CommandLine.arguments[1], key: "k", code: "TEST")
check(try await s.family()?.baby_name == "시험", "가족 정보")
check(try await Server(url: s.url, key: "k", code: "NO").family() == nil, "없는 가족 코드")
var r = Book(); r.practice = false; r.code = "TEST"; r.me = "엄마"
r.apply(.formula(60), now: mins(20)); r.apply(.sleep, now: mins(15))
func flush() async throws { while let op = r.pending.first { try await s.send(op); r.pending.removeFirst() } }
try await flush(); try await flush()
var got = try await s.recent()
check(got.count == 2 && got.values.contains { $0.data?["ml"]?.int == 60 && $0.by_name == "엄마" && $0.data?["src"]?.text == "ios" }, "저장하고 다시 읽기")
// 배우자가 재운 기록을 내가 끝내도 원래 내용이 남는지
let other = BabyEvent(id: UUID().uuidString.lowercased(), type: "sleep", data: ["note": .string("안방"), "x": .number(1.5)], t: PGDate.format(mins(3)), t_end: nil, by_name: "아빠", deleted: false, updated_at: nil)
try await s.send(.upsert(other)); r.merge(try await s.recent(), at: now)
r.apply(.wake, now: now); try await flush(); got = try await s.recent()
check(got[other.id]?.t_end != nil && got[other.id]?.by_name == "아빠" && got[other.id]?.data == other.data, "남의 기록을 끝내도 기록자·내용 유지")
// 못 보낸 기록은 새로 받아도 남는지, 취소하면 서버에서도 지워지는지
r.apply(.pee, now: now); r.merge(try await s.recent(), at: now)
check(r.board(now).diaperText == "소변" && r.board(now).pending == 1, "못 보낸 기록 유지")
r.undoLast(); try await flush(); r.merge(try await s.recent(), at: now)
check(r.board(now).diaperAt == nil, "취소가 서버까지 반영")
do { try await Server(url: s.url, key: "k", code: "NO").send(.delete("x")); check(false, "거절") } catch let e as ServerError { check(e.permanent && e.message == "invalid family code", "서버 거절 메시지") }
exit(failed == 0 ? 0 : 1)
