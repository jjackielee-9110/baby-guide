import AppIntents
import BackgroundTasks
import PhotosUI
import SwiftUI

let refreshID = "io.github.jjackielee-9110.babylock.refresh"

@main
struct BabyApp: App {
    @Environment(\.scenePhase) private var phase
    var body: some Scene {
        WindowGroup { HomeView() }
            .onChange(of: phase) { _, p in
                if p == .active { Task { await Engine.shared.refresh() } }
                if p == .background { schedule() }
            }
            .backgroundTask(.appRefresh(refreshID)) {
                await schedule()
                await Engine.shared.refresh()
            }
    }
    /// 실제로 언제 깨워 줄지는 iOS가 정한다. 다른 가족의 기록을 가끔이라도 가져오기 위한 보조 수단.
    private func schedule() {
        let r = BGAppRefreshTaskRequest(identifier: refreshID)
        r.earliestBeginDate = Date().addingTimeInterval(900)
        try? BGTaskScheduler.shared.submit(r)
    }
}

struct HomeView: View {
    @State private var book = Book()
    @State private var on = false
    @State private var code = ""
    @State private var me = ""
    @State private var amounts = ["", "", ""]
    @State private var photo = try? Data(contentsOf: Engine.photoFile)
    @State private var pick: PhotosPickerItem?
    @State private var busy = false
    @State private var error = ""
    @FocusState private var typing: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    BoardView(b: book.board(), photo: photo)
                        .background(Color(red: 0.05, green: 0.08, blue: 0.09), in: RoundedRectangle(cornerRadius: 24))
                        .listRowInsets(EdgeInsets()).listRowBackground(Color.clear)
                }
                Section {
                    Button(on ? "현황판 새로 띄우기" : "잠금화면에 띄우기") { run { try await Engine.shared.start() } }.font(.headline)
                    if on { Button("잠금화면에서 내리기", role: .destructive) { run { await Engine.shared.stop() } } }
                } footer: {
                    Text("iPhone이 8시간 뒤 현황판을 끝내요. 그 전에 기록 버튼을 누르면 시간이 다시 늘어나요. 버튼은 Face ID로 잠금이 풀려야 눌려요.")
                }
                Section {
                    if book.practice { Label("연습 중 · 여기서 누른 기록은 가족에게 보내지 않아요", systemImage: "graduationcap").font(.subheadline) }
                    else { Label("가족 기록에 연결됨", systemImage: "checkmark.circle.fill").font(.subheadline).foregroundStyle(.green) }
                    TextField("내 이름 (예: 엄마)", text: $me).focused($typing)
                    TextField("가족 코드 또는 초대 링크", text: $code).focused($typing).textInputAutocapitalization(.never).autocorrectionDisabled()
                    Button(book.practice ? "가족 기록에 연결" : "이름·코드 저장") { typing = false; run { try await Engine.shared.join(code, me: me) } }
                        .disabled(code.isEmpty || me.isEmpty)
                    if !book.practice { Button("연습으로 돌아가기") { run { await Engine.shared.practice() } }.disabled(!book.pending.isEmpty) }
                } header: { Text("가족 연결") } footer: {
                    Text("웹앱의 설정 → 가족 공유에 있는 코드를 넣으세요. 연결하면 누른 기록이 실제 가족 기록에 저장돼요.")
                }
                Section("분유 버튼 (ml)") {
                    HStack { ForEach(0..<3, id: \.self) { i in TextField("ml", text: $amounts[i]).keyboardType(.numberPad).multilineTextAlignment(.center).focused($typing) } }
                    Button("양 저장") {
                        typing = false
                        let v = amounts.compactMap { Int($0) }.filter { (1...400).contains($0) }
                        guard v.count == 3, Set(v).count == 3 else { error = "1~400 사이의 서로 다른 숫자 3개를 넣어 주세요."; return }
                        run { await Engine.shared.set(amounts: v) }
                    }
                }
                Section { PhotosPicker("아기 사진 고르기", selection: $pick, matching: .images) } footer: {
                    Text("사진은 이 iPhone에만 저장돼요. 잠금화면에 보이니 원하지 않으면 비워 두세요.")
                }
            }
            .navigationTitle("육아 현황판").navigationBarTitleDisplayMode(.inline)
            .disabled(busy)
            .alert("확인해 주세요", isPresented: .init(get: { !error.isEmpty }, set: { if !$0 { error = "" } })) {} message: { Text(error) }
            .task {
                #if DEBUG
                if ProcessInfo.processInfo.arguments.contains("-demo") { await Engine.shared.demo() }
                #endif
                await load(first: true)
            }
            .onReceive(NotificationCenter.default.publisher(for: Engine.changed).receive(on: RunLoop.main)) { _ in Task { await load(first: false) } }
            .onChange(of: pick) { _, p in
                run {
                    guard let d = try await p?.loadTransferable(type: Data.self), let i = UIImage(data: d), let small = shrink(i) else { return }
                    try FileManager.default.createDirectory(at: Engine.photoFile.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try small.write(to: Engine.photoFile, options: .completeFileProtectionUntilFirstUserAuthentication)
                    photo = small
                    if on { try await Engine.shared.start() }
                }
            }
        }
    }

    private func load(first: Bool) async {
        book = await Engine.shared.book
        on = await Engine.shared.isOn
        if first { code = book.code; me = book.me; amounts = book.amounts.map(String.init) }
    }
    private func run(_ f: @escaping () async throws -> Void) {
        Task {
            busy = true
            do { try await f() } catch let e { error = e.localizedDescription }
            busy = false
            await load(first: false)
        }
    }
    /// 현황판 데이터 전체가 4KB를 넘을 수 없어 사진은 2KB 아래로 줄인다.
    private func shrink(_ i: UIImage) -> Data? {
        for px in [96.0, 80, 64, 48] {
            let f = UIGraphicsImageRendererFormat(); f.scale = 1
            let k = px / min(i.size.width, i.size.height)
            let s = CGSize(width: i.size.width * k, height: i.size.height * k)
            let img = UIGraphicsImageRenderer(size: CGSize(width: px, height: px), format: f).image { _ in
                i.draw(in: CGRect(x: (px - s.width) / 2, y: (px - s.height) / 2, width: s.width, height: s.height))
            }
            for q in [0.6, 0.45, 0.3, 0.15] { if let d = img.jpegData(compressionQuality: q), d.count <= 2000 { return d } }
        }
        return nil
    }
}

struct BabyShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: StartBoardIntent(), phrases: ["\(.applicationName) 켜기"], shortTitle: "현황판 켜기", systemImageName: "lock.iphone")
    }
}
