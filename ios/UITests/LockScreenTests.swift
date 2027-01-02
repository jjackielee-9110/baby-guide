import XCTest

/// 연습 모드로 현황판을 띄우고, 실제 잠금화면에서 버튼을 눌러 본다. 서버에는 접속하지 않는다.
final class LockScreenTests: XCTestCase {
    private let board = XCUIApplication(bundleIdentifier: "com.apple.springboard")

    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a)
    }
    private func lock() {
        XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton")); sleep(2)
        XCUIDevice.shared.press(.home); sleep(2)
    }
    private func tap(_ label: String) {
        let b = board.buttons[label].firstMatch
        guard b.waitForExistence(timeout: 60) else {
            shot("x-missing"); XCTFail("\(label) 버튼이 잠금화면에 없음"); print("TREE", board.debugDescription); return
        }
        let w = board.windows.firstMatch.frame.width
        XCTAssertTrue(b.frame.width > 30 && b.frame.minX >= 0 && b.frame.maxX <= w, "\(label) 버튼이 화면 밖에 있음: \(b.frame)")
        b.tap(); sleep(6)   // 클라우드 시뮬레이터는 느려서 화면이 바뀔 때까지 기다린다
    }

    override func setUp() { continueAfterFailure = false }

    func testLogFromLockScreen() {
        let app = XCUIApplication(); app.launchArguments = ["-demo"]; app.launch()
        XCTAssertTrue(app.buttons["잠금화면에 띄우기"].waitForExistence(timeout: 15))
        shot("1-app")
        app.buttons["잠금화면에 띄우기"].tap()
        let started = app.buttons["현황판 새로 띄우기"].waitForExistence(timeout: 15)
        shot("1b-started")
        XCTAssertTrue(started, "현황판이 뜨지 않음: \(app.alerts.staticTexts.allElementsBoundByIndex.map(\.label))")
        XCUIDevice.shared.press(.home); sleep(5); shot("1c-home")
        lock(); _ = board.buttons["소변"].firstMatch.waitForExistence(timeout: 150); shot("2-lock")
        for l in ["허용", "Allow"] where board.buttons[l].exists { board.buttons[l].tap(); sleep(1) }
        tap("소변"); shot("3-pee")
        tap("모유"); shot("4-breast-menu"); tap("오른쪽")
        tap("재우기"); shot("5-running")
        tap("수유 끝")
        tap("분유"); tap("80ml"); tap("깼어요"); shot("6-done")
        tap("방금 기록 취소"); shot("7-undo")
        XCTAssertTrue(board.buttons["깼어요"].waitForExistence(timeout: 60), "취소하면 다시 자는 중이어야 함")
        app.activate()
        XCTAssertTrue(app.buttons["깼어요"].waitForExistence(timeout: 30), "앱에도 같은 상태가 보여야 함")
        shot("8-app-after")
    }
}
