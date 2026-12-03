# 육아 가이드 (PWA)

출생일만 넣으면 오늘 할 일(접종·검진·매일 루틴·목욕/손톱 알림)을 알려주고, 부모·이모님이 수유·수면·기저귀를 함께 기록하는 웹앱.

- 빌드 없음: 정적 파일(index.html, app.js, data.js, store.js, styles.css)
- 공유 DB: Supabase. `supabase.sql`을 SQL Editor에서 1회 실행 후 `config.js`에 URL·anon key 입력
- 콘텐츠·출처: `data.js` (각 항목에 출처·확신도)
