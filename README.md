# 육아 가이드 (PWA)

출생일만 넣으면 오늘 할 일(접종·검진·매일 루틴·목욕/손톱 알림)을 알려주고, 부모·이모님이 수유·수면·기저귀를 함께 기록하는 웹앱.

- 빌드 없음: 정적 파일(index.html, app.js, data.js, store.js, styles.css)
- 공유 DB: Supabase. `supabase.sql`을 SQL Editor에서 1회 실행 후 `config.js`에 URL·anon key 입력
- 콘텐츠·출처: `data.js` (각 항목에 출처·확신도)
- 패턴·정리: 기록 탭 → 📊 패턴·정리 (7/14일 24시간 막대, 하루 시작 0/6/8시, 자동 요약·추세). 계산은 `logkit.js`
- 수기 기록지: `sheet.html` 인쇄(A4, 하루 한 장) → 기록 탭 📷 사진으로 가져오기(설정에 Claude API 키, 이 기기에만 저장) 또는 ⌨️ 텍스트 붙여넣기
- 잠금화면 빠른 기록: `quicklog.sql`을 SQL Editor에서 1회 실행 → 설정 → 🔒 잠금화면에서 바로 기록. iPhone 단축어(잠금화면 버튼·동작 버튼·뒷면 탭)/Android HTTP Shortcuts가 `quick_log` RPC를 직접 호출(앱을 열지 않음)
- 말로 기록: `voicelog.sql`을 SQL Editor에서 1회 실행 → 설정 → 🎙 말로 기록. iPhone 단축어(텍스트 받아쓰기)가 `quick_say` RPC에 문장을 보내면 서버가 수유량·수면 시간·기저귀를 읽어 저장(애매하면 저장 안 함, “취소”로 되돌리기). `quick_log`와 별개
- 말로 기록(Android): 앱 안의 🎙 버튼(`talk.js`)이 Chrome 음성 인식으로 들은 문장을 같은 `quick_say`로 보냄. `./?say=1`로 바로 열림(manifest `shortcuts`, HTTP Shortcuts), `&dry=1`은 저장 안 하는 시험. SQL 추가 실행 없음
- 불러서 기록(Android): `say/`는 “말로 기록”이라는 이름의 별도 설치 앱. 빅스비·Gemini에 “말로 기록 열어 줘”라고 하거나 측면 버튼에 지정하면 열리자마자 들음. 육아 가이드보다 먼저 설치해야 Chrome 설치 버튼이 뜸
- 안드로이드 설치 안내: `android.html` (설정 → 가족 공유에서 링크 보내기. 링크의 `f`가 가족 코드)
- 위젯(iPhone): 설정 → 📱 위젯에서 코드를 복사해 무료 앱 Scriptable에 붙여넣기. 코드 원본은 `widget-ios.js`(복사할 때 `SET`에 서버 주소·가족 코드가 채워짐), 안내 카드는 `widget.js`. `list_changes` RPC로 읽기만 하므로 SQL 추가 실행 없음. 잠금화면에 두 칸으로 나눠 놓으려면 위젯마다 Scriptable의 Parameter에 `수유` 또는 `기저귀`를 적음(비우면 한 칸 요약). 원본을 고치면 각 폰에서 다시 복사해야 반영됨
- 위젯(Android): 무료 앱 HTTP Shortcuts의 Variable Widget 사용. 설정 → 📱 위젯 → Android에서 링크로 `widget-android.json`을 가져오고 가족 코드를 연결. 이 파일은 `node tools/build-android-widget.js`로 만들며(직접 고치지 않음) 가족 코드는 들어 있지 않음
