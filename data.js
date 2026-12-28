/* 콘텐츠 데이터: 모든 권고에는 출처(src)와 확신도(conf)를 붙인다.
   나이 표기: {m: 개월, d: 일} — 출생일 기준 달력 계산 */

const SRC = {
  nip: { t: '질병관리청 예방접종도우미 · 표준 예방접종 일정표', u: 'https://nip.kdca.go.kr/irhp/infm/goVcntInfo.do?menuLv=1&menuCd=115' },
  nipSupport: { t: '질병관리청 예방접종도우미 · 어린이 국가예방접종 지원 (최종검토 2026-07-14)', u: 'https://nip.kdca.go.kr/irhp/infm/goVcntInfo.do?menuLv=1&menuCd=131' },
  nipGuide: { t: '질병관리청 · 2026년 국가예방접종 지침(의료기관용, 2026-10-02 수정) p.110~133', u: 'https://www.kdca.go.kr/bbs/kdca/55/309683/artclView.do' },
  nipHexa: { t: '질병관리청 보도자료 · 6가 혼합백신 국가예방접종 (2024-11-19)', u: 'https://www.ulsancidc.or.kr/kor/?pCode=MN0000033&mode=fdn&idx=2480&num=1' },
  checkup: { t: '질병관리청 국가건강정보포털 · 영유아 건강검진', u: 'https://health.kdca.go.kr/healthinfo/biz/health/ntcnInfo/healthSourc/thtimtCntnts/thtimtCntntsView.do?thtimt_cntnts_sn=131' },
  safeSleep: { t: 'AAP. Sleep-Related Infant Deaths: Updated 2022 Recommendations. Pediatrics 2022', u: 'https://pubmed.ncbi.nlm.nih.gov/35726558/' },
  vitD: { t: 'AAP HealthyChildren · Vitamin D On the Double', u: 'https://www.healthychildren.org/English/healthy-living/nutrition/Pages/Vitamin-D-On-the-Double.aspx' },
  bath: { t: 'AAP HealthyChildren · Bathing Your Newborn', u: 'https://www.healthychildren.org/English/ages-stages/baby/bathing-skin-care/pages/Bathing-Your-Newborn.aspx' },
  teeth: { t: 'AAP HealthyChildren · Brushing Up on Oral Health', u: 'https://www.healthychildren.org/English/healthy-living/oral-health/pages/Brushing-Up-on-Oral-Health-Never-Too-Early-to-Start.aspx' },
  fever: { t: 'AAP HealthyChildren · Fever and Your Baby', u: 'https://www.healthychildren.org/English/health-issues/conditions/fever/pages/Fever-and-Your-Baby.aspx' },
  who5: { t: 'WHO. Guidelines on physical activity, sedentary behaviour and sleep for children under 5 years of age. 2019', u: 'https://www.who.int/publications/i/item/9789241550536' },
  price2012: { t: 'Price AMH et al. Five-year follow-up of harms and benefits of behavioral infant sleep intervention: RCT. Pediatrics 2012', u: 'https://findanexpert.unimelb.edu.au/scholarlywork/404862-five-year-follow-up-of-harms-and-benefits-of-behavioral-infant-sleep-intervention--randomized-trial' },
  literacy: { t: 'AAP. Literacy Promotion: An Essential Component of Primary Care Pediatric Practice. Pediatrics 2024', u: 'https://pubmed.ncbi.nlm.nih.gov/39342414/' },
  montessori: { t: 'Randolph JJ et al. Montessori education’s impact on academic and nonacademic outcomes: A systematic review. Campbell Syst Rev 2023', u: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10406168/' },
  birthReg: { t: '찾기쉬운 생활법령정보 · 출생신고 (가족관계등록법)', u: 'https://www.easylaw.go.kr/CSA/template/hwp/csm/1830/2-1-1-3/parsed/content.view.html' },
};

/* ── 예방접종 (국가예방접종, 출생~만 12세) ──
   w: [시작, 끝] 표준접종 기간. 2026-12-28에 표준예방접종일정표(2026)·2026년 국가예방접종 지침과 대조함.
   끝 날짜는 지침 p.110의 계산법: 'O개월'은 (O+1)개월 되기 전날까지({ m: O+1, d: -1 }), '4주 이내'는 출생일 포함 28일째({ d: 27 }),
   '4~6세'는 지침 예시대로 6번째 생일 전날까지. */
const VAX_NOTE = '질병관리청 표준예방접종일정표(2026)·2026년 지침과 대조함(2026-12-28). 접종 당일 예진의 지시가 우선.';
const VACCINES = [
  { key: 'hepb1', name: 'B형간염(HepB) 1차', w: [{ d: 0 }, { d: 0 }], note: '보통 분만 병원에서 출생 직후 접종. 퇴원 시 접종 기록 확인.' },
  { key: 'bcg', name: '결핵(BCG 피내용)', w: [{ d: 0 }, { d: 27 }], note: '생후 4주 이내(출생일 포함 28일째까지) 1회. 국가지원은 피내용만(경피용은 본인부담).' },
  { key: 'hepb2', name: 'B형간염(HepB) 2차 (6가 계획이면 맞지 않음)', w: [{ m: 1 }, { m: 2, d: -1 }], note: '⚠️ 2개월부터 6가(DTaP-IPV-Hib-HepB)를 맞을 계획이면 1개월 B형간염은 건너뜀. 1개월에 단독백신을 맞으면 6가를 쓸 수 없음(질병관리청 2024-11-19 안내).\n5가를 맞을 계획이면 이때 2차 접종.\n산모가 B형간염 표면항원(HBsAg) 양성이면 반드시 1개월에 단독백신으로 접종.', src: ['nip', 'nipGuide', 'nipHexa'] },
  { key: 'dtap1', name: 'DTaP 1차', w: [{ m: 2 }, { m: 3, d: -1 }], group: '2m', note: 'DTaP·IPV·Hib는 5가, B형간염까지는 6가 혼합백신 한 번으로 맞을 수 있음. 1~3차는 같은 제조사 백신이 원칙.' },
  { key: 'ipv1', name: '폴리오(IPV) 1차', w: [{ m: 2 }, { m: 3, d: -1 }], group: '2m' },
  { key: 'hib1', name: 'Hib 1차', w: [{ m: 2 }, { m: 3, d: -1 }], group: '2m' },
  { key: 'pcv1', name: '폐렴구균(PCV) 1차', w: [{ m: 2 }, { m: 3, d: -1 }], group: '2m', note: '국가지원 백신은 PCV15 또는 PCV20.' },
  { key: 'rv1', name: '로타바이러스(RV) 1차', w: [{ m: 2 }, { d: 104 }], group: '2m', note: '1차는 생후 14주 6일까지 맞아야 지원(그 이후엔 시작 불가). 로타릭스 2회 / 로타텍 3회.' },
  { key: 'dtap2', name: 'DTaP 2차', w: [{ m: 4 }, { m: 5, d: -1 }], group: '4m' },
  { key: 'ipv2', name: '폴리오(IPV) 2차', w: [{ m: 4 }, { m: 5, d: -1 }], group: '4m' },
  { key: 'hib2', name: 'Hib 2차', w: [{ m: 4 }, { m: 5, d: -1 }], group: '4m' },
  { key: 'pcv2', name: '폐렴구균(PCV) 2차', w: [{ m: 4 }, { m: 5, d: -1 }], group: '4m' },
  { key: 'rv2', name: '로타바이러스(RV) 2차', w: [{ m: 4 }, { m: 5, d: -1 }], group: '4m' },
  { key: 'dtap3', name: 'DTaP 3차', w: [{ m: 6 }, { m: 7, d: -1 }], group: '6m' },
  { key: 'ipv3', name: '폴리오(IPV) 3차', w: [{ m: 6 }, { m: 19, d: -1 }], group: '6m', note: '6~18개월 사이. 보통 6개월에 DTaP와 함께.' },
  { key: 'hib3', name: 'Hib 3차', w: [{ m: 6 }, { m: 7, d: -1 }], group: '6m' },
  { key: 'pcv3', name: '폐렴구균(PCV) 3차', w: [{ m: 6 }, { m: 7, d: -1 }], group: '6m' },
  { key: 'rv3', name: '로타바이러스(RV) 3차 (로타텍만)', w: [{ m: 6 }, { m: 8 }], group: '6m', note: '로타릭스(2회)를 맞았다면 해당 없음. 8개월 0일까지 완료.', optional: true },
  { key: 'hepb3', name: 'B형간염(HepB) 3차', w: [{ m: 6 }, { m: 7, d: -1 }], group: '6m', note: '6가를 맞으면 6가 3차에 포함(따로 맞지 않음).' },
  { key: 'iiv1', name: '인플루엔자 (첫 접종 시즌 2회)', w: [{ m: 6 }, { m: 12 }], note: '6개월 이후 첫 가을(보통 10월~) 시즌에 최소 4주 간격 2회. 이후 매년 1회. 시작일은 해마다 공지(2026-27절기는 9월 21일로 당겨짐).' },
  { key: 'hib4', name: 'Hib 4차', w: [{ m: 12 }, { m: 16, d: -1 }], group: '12m' },
  { key: 'pcv4', name: '폐렴구균(PCV) 4차', w: [{ m: 12 }, { m: 16, d: -1 }], group: '12m' },
  { key: 'mmr1', name: 'MMR 1차', w: [{ m: 12 }, { m: 16, d: -1 }], group: '12m' },
  { key: 'var', name: '수두(VAR)', w: [{ m: 12 }, { m: 16, d: -1 }], group: '12m' },
  { key: 'hepa1', name: 'A형간염(HepA) 1차', w: [{ m: 12 }, { m: 24, d: -1 }] },
  { key: 'hepa2', name: 'A형간염(HepA) 2차', w: [{ m: 18 }, { m: 36, d: -1 }], note: '1차 후 6~12개월(하브릭스·보령) 또는 6~18개월(박타).' },
  { key: 'je1', name: '일본뇌염 1차', w: [{ m: 12 }, { m: 24, d: -1 }], note: '불활성화(IJEV, 총 5회) 또는 약독화 생백신(LJEV, 총 2회) 중 선택. 선택에 따라 이후 일정이 달라짐.' },
  { key: 'je2', name: '일본뇌염 2차', w: [{ m: 13 }, { m: 36, d: -1 }], note: 'IJEV: 1차 후 1개월(생후 12~23개월 안에) / LJEV: 1차 후 12개월(생후 24~35개월).' },
  { key: 'dtap4', name: 'DTaP 4차', w: [{ m: 15 }, { m: 19, d: -1 }] },
  { key: 'je3', name: '일본뇌염 3차 (IJEV)', w: [{ m: 24 }, { m: 36, d: -1 }], note: 'IJEV 선택 시. 2차 후 11개월(1차 후 약 1년).' },
  { key: 'dtap5', name: 'DTaP 5차', w: [{ m: 48 }, { m: 72, d: -1 }], group: '4y' },
  { key: 'ipv4', name: '폴리오(IPV) 4차', w: [{ m: 48 }, { m: 72, d: -1 }], group: '4y' },
  { key: 'mmr2', name: 'MMR 2차', w: [{ m: 48 }, { m: 72, d: -1 }], group: '4y' },
  { key: 'je4', name: '일본뇌염 4차 (IJEV)', w: [{ m: 72 }, { m: 84, d: -1 }] },
  { key: 'tdap', name: 'Tdap 6차', w: [{ m: 132 }, { m: 156, d: -1 }] },
  { key: 'je5', name: '일본뇌염 5차 (IJEV)', w: [{ m: 144 }, { m: 156, d: -1 }] },
  { key: 'hpv', name: 'HPV 1·2차', w: [{ m: 144 }, { m: 156, d: -1 }], note: '12~14세에 시작하면 6~12개월 간격 2회. 지원 백신·대상은 해마다 확인(2027년 예산에 9가 전환 포함).' },
];

/* ── 영유아 건강검진 8회 + 구강검진 4회 (확인 완료) ── */
const CHECKUPS = [
  { key: 'hc1', name: '영유아검진 1차', w: [{ d: 14 }, { d: 35 }], note: '신체계측, 문진·진찰, 건강교육(안전사고·영양·수면).' },
  { key: 'hc2', name: '영유아검진 2차', w: [{ m: 4 }, { m: 6 }] },
  { key: 'hc3', name: '영유아검진 3차 (K-DST 시작)', w: [{ m: 9 }, { m: 12 }], note: '발달평가(K-DST) 설문을 미리 작성하면 편함.' },
  { key: 'hc4', name: '영유아검진 4차 + K-DST', w: [{ m: 18 }, { m: 24 }] },
  { key: 'dc1', name: '구강검진 1차', w: [{ m: 18 }, { m: 29 }] },
  { key: 'hc5', name: '영유아검진 5차 + K-DST', w: [{ m: 30 }, { m: 36 }] },
  { key: 'dc2', name: '구강검진 2차', w: [{ m: 30 }, { m: 41 }] },
  { key: 'hc6', name: '영유아검진 6차 + K-DST', w: [{ m: 42 }, { m: 48 }] },
  { key: 'dc3', name: '구강검진 3차', w: [{ m: 42 }, { m: 53 }] },
  { key: 'hc7', name: '영유아검진 7차 + K-DST', w: [{ m: 54 }, { m: 60 }] },
  { key: 'dc4', name: '구강검진 4차', w: [{ m: 54 }, { m: 65 }] },
  { key: 'hc8', name: '영유아검진 8차 + K-DST', w: [{ m: 66 }, { m: 71 }] },
];

/* ── 일회성 할 일 (행정·준비·첫 경험) ── */
const MILESTONE_TASKS = [
  { key: 'birthreg', name: '출생신고', w: [{ d: 0 }, { m: 1 }], note: '출생 후 1개월 이내 신고 의무. 병원 출생증명서 필요. 부모급여·첫만남이용권 등은 출생신고 시 원스톱 신청 가능 여부 확인.', src: ['birthReg'], conf: 90 },
  { key: 'cordoff', name: '배꼽 떨어짐 확인 → 통목욕 시작 가능', w: [{ d: 7 }, { d: 21 }], note: '보통 1~2주. 3주 넘게 안 떨어지거나 붉고 고름·악취가 나면 진료.', src: ['bath'], conf: 85 },
  { key: 'solids', name: '이유식 시작 준비', w: [{ m: 5, d: 15 }, { m: 6, d: 15 }], note: '대략 6개월 전후, 고개 가누기·앉기 지지·음식에 관심 등 준비 신호를 보고 시작. 4개월 이전은 권장하지 않음.', conf: 85 },
  { key: 'dentist1', name: '첫 치과 방문', w: [{ m: 6 }, { m: 12 }], note: '첫돌까지, 또는 첫니 난 뒤 6개월 이내.', src: ['teeth'], conf: 95 },
  { key: 'cribsafe', name: '아기 움직임 대비 집 안전 점검', w: [{ m: 5 }, { m: 7 }], note: '뒤집기·기기 전에: 콘센트, 모서리, 계단, 작은 물건(질식), 가구 고정, 세제·약 보관.', conf: 85 },
];

/* ── 월령별 매일 루틴 (오늘 화면 체크리스트) ── */
const DAILY = [
  { key: 'vitd', name: '비타민D 400 IU', from: { d: 0 }, to: { m: 12 }, note: '모유·혼합수유 아기는 매일. 분유만 하루 약 1 L(32 oz) 이상 먹으면 생략 가능.', src: ['vitD'], conf: 95 },
  { key: 'tummy', name: '터미타임 (깨어 있을 때, 지켜보며)', from: { d: 1 }, to: { m: 6 }, note: '신생아는 한 번에 몇 분씩 하루 여러 번 → 점차 늘려 하루 총 30분 이상을 목표.', src: ['who5'], conf: 85 },
  { key: 'read', name: '책 읽어주기 · 말 걸기', from: { d: 0 }, to: { m: 72 }, note: '하루 몇 분이라도 매일. 그림 가리키며 이름 말하기, 아기 소리에 대답해주기.', src: ['literacy'], conf: 90 },
  { key: 'gums', name: '잇몸 닦아주기 (거즈)', from: { m: 0 }, to: { m: 6 }, note: '선택 사항. 수유 후 젖은 거즈로 가볍게.', conf: 60 },
  { key: 'brush', name: '양치 2회 (불소치약 쌀알 크기)', from: { m: 6 }, to: { m: 36 }, note: '첫니가 나면 바로 시작. 만 3세부터 완두콩 크기.', src: ['teeth'], conf: 95 },
];

/* ── 기록 기반 알림 (마지막 기록 후 n일 지나면 띄움) ── */
const NUDGES = [
  { type: 'bath', name: '목욕', everyDays: 2, from: { d: 7 }, note: '첫 1년은 주 3회 정도면 충분(너무 잦으면 피부 건조). 배꼽 떨어지기 전엔 스펀지 목욕.', src: ['bath'] },
  { type: 'nail', name: '손톱 깎기', everyDays: 4, from: { d: 3 }, note: '아기 손톱은 빨리 자라 얼굴을 긁음. 잠들었을 때 아기용 손톱깎이·줄로.' },
];

/* ── 위험 신호 (항상 접근 가능) ── */
const RED_FLAGS = [
  { t: '생후 3개월 미만 발열 38.0℃ 이상', d: '해열제 먹이지 말고 즉시 소아청소년과/응급실. (항문 체온 기준 100.4°F)', src: 'fever' },
  { t: '숨쉬기 힘들어함', d: '갈비뼈 사이가 쑥 들어감, 코 벌렁임, 끙끙거림, 입술이 파랗게 됨 → 응급실(119).' },
  { t: '처지고 잘 깨지 않음 · 수유 거부', d: '평소보다 축 늘어지거나 연속으로 먹지 않으면 진료.' },
  { t: '초록색(담즙) 구토 · 분수토 반복', d: '즉시 진료.' },
  { t: '소변 감소', d: '생후 5일 이후 하루 젖은 기저귀가 6개 미만이면 수유량 부족 가능성 → 진료.' },
  { t: '흰색·회색·연한 노란 대변', d: '담도폐쇄 등 담즙정체 신호일 수 있음. 사진 찍어 바로 진료.' },
  { t: '노란 황달이 배·다리까지 퍼짐', d: '특히 생후 1주 이내 → 진료.' },
];

/* ── 가이드 문서 ──
   cat: feed | sleep | hygiene | bond | edu | health
   age: [from, to] 개월 (null이면 전 기간) */
const GUIDE = [
  {
    id: 'safe-sleep', cat: 'sleep', age: [0, 12], title: '안전 수면 (SIDS 예방)', pin: true,
    sum: '매번 등을 대고(supine), 단단하고 평평한 아기 침대에, 아무것도 없이. 같은 방, 다른 침대.',
    body: [
      '등 대고 재우기: 낮잠·밤잠 모두. 스스로 뒤집을 수 있게 되면 자다가 엎드려도 다시 돌려놓지 않아도 됨.',
      '침대 위에는 아무것도 두지 않기: 베개, 이불, 범퍼, 인형 X. 추우면 수면조끼(wearable blanket).',
      '경사진 수면 제품(바운서·카시트에서 계속 재우기, 경사 매트) 피하기.',
      '부모 방에서 최소 6개월은 같은 방, 다른 침대(room-sharing, not bed-sharing).',
      '모유수유, 예방접종, 공갈젖꼭지(잠들 때)는 위험을 낮춤. 간접흡연·과열은 위험 요인.',
    ],
    src: ['safeSleep'], conf: 95,
  },
  {
    id: 'sleep-norms', cat: 'sleep', age: [0, 12], title: '월령별 수면 — 무엇이 정상인가',
    sum: '신생아는 낮밤 구분 없이 2~4시간마다 깸이 정상. 수면 패턴은 3~6개월에 걸쳐 서서히 자리 잡음.',
    body: [
      '0~3개월: 하루 총 14~17시간 정도, 짧게 여러 번. 밤에 여러 번 깨서 먹는 것이 정상.',
      '낮밤 구분 돕기: 낮엔 밝게·평소 소음, 밤 수유는 어둡고 조용하게, 말 걸기 최소화.',
      '3~4개월 무렵 수면 패턴 변화(흔히 "4개월 수면 퇴행")가 올 수 있음 — 일시적.',
      '잠 신호(하품, 눈 비비기, 멍해짐)를 보면 졸려도 깬 상태(drowsy but awake)로 눕혀 보기 연습.',
    ],
    src: ['who5'], conf: 80,
  },
  {
    id: 'sleep-training', cat: 'sleep', age: [4, 24], title: '수면교육 — 해도 되나, 언제, 어떻게',
    sum: '결론: 꼭 해야 하는 것은 아님. 부모가 힘들면 6개월 전후부터 행동적 방법을 써도 장기적 해(애착·정서·스트레스)는 RCT에서 보이지 않았음.',
    body: [
      '근거: 호주 RCT 5년 추적에서 controlled comforting(점진적 소거)·camping out(부모 동석 후 점점 멀어지기)은 아이의 정서·행동·스트레스(코르티솔)·부모-자녀 관계에 장기적 해도 이득도 뚜렷하지 않았음.',
      '시작 시기: 보통 6개월 전후(밤중 수유가 영양적으로 필수가 아니게 된 이후, 소아과와 상의). 신생아기에는 하지 않음.',
      '먼저 할 것: 일정한 취침 루틴(목욕 → 수유 → 책 → 자장가 → 눕히기, 20~30분), 일정한 취침 시각.',
      '방법 선택: 울음 견디기 어려우면 camping out, 빠른 효과 원하면 점진적 소거(체크 간격 점점 늘리기). 양육자 3명이 같은 방식으로 일관되게 하는 것이 가장 중요.',
      '중단할 때: 아프거나, 이가 나거나, 큰 환경 변화(이사·어린이집 시작) 중에는 미루기.',
    ],
    src: ['price2012'], conf: 80,
  },
  {
    id: 'feeding-basics', cat: 'feed', age: [0, 6], title: '수유 기본 — 얼마나, 얼마나 자주',
    sum: '배고픔 신호(입 오물거림, 손 빨기, 고개 돌려 찾기)에 맞춰 먹이기. 울음은 늦은 신호.',
    body: [
      '신생아: 대략 2~3시간마다, 하루 8~12회(모유). 분유는 체중·월령에 따라 다르니 소아과 기준으로.',
      '충분히 먹는지 판단: 생후 5일 이후 젖은 기저귀 하루 6개 이상, 체중이 출생체중을 생후 약 2주에 회복.',
      '트림: 수유 중간과 끝에. 침대에 바로 눕힐 때는 등 대고.',
      '분유: 물:분유 비율은 반드시 제품 표기대로. 데운 분유는 손목 안쪽으로 온도 확인. 전자레인지 X.',
      '비타민D: 모유/혼합수유면 하루 400 IU를 생후 첫 며칠부터.',
    ],
    src: ['vitD'], conf: 80,
  },
  {
    id: 'solids', cat: 'feed', age: [4, 12], title: '이유식 시작',
    sum: '6개월 전후 준비 신호를 보고 시작. 4개월 전은 X. 철분이 풍부한 음식(고기·철분강화 곡물)부터.',
    body: [
      '준비 신호: 고개를 잘 가눔, 지지해주면 앉음, 음식에 관심, 혀로 밀어내는 반사 감소.',
      '알레르기 유발 식품(달걀·땅콩 등)을 일부러 늦출 필요는 없다는 쪽으로 권고가 바뀜 — 시작 시기·방법은 소아과와 상의(습진 심한 아기는 특히).',
      '꿀은 12개월 전 금지(영아 보툴리누스증). 질식 위험 음식(통 견과류, 통포도 등) 주의.',
    ],
    conf: 80,
  },
  {
    id: 'bath', cat: 'hygiene', age: [0, 12], title: '목욕 — 얼마나 자주, 어떻게',
    sum: '첫 1년은 주 3회 정도면 충분. 배꼽 떨어지기 전엔 스펀지 목욕. 절대 아기를 혼자 두지 않기.',
    body: [
      '배꼽이 떨어질 때까지(보통 1~2주) 스펀지 목욕. 이후 얕은 물(약 5 cm)에 통목욕.',
      '물 온도는 손목/팔꿈치 안쪽으로 따뜻한(뜨겁지 않은) 정도. 흐르는 물로 직접 씻기지 않기.',
      '목욕 중엔 한 손은 항상 아기에게. 수건·옷을 미리 준비.',
      '자주 씻기면 피부가 건조해짐 → 목욕 후 보습제.',
    ],
    src: ['bath'], conf: 90,
  },
  {
    id: 'cord', cat: 'hygiene', age: [0, 1], title: '배꼽(제대) 관리',
    sum: '깨끗하고 건조하게. 기저귀를 배꼽 아래로 접어 공기 통하게.',
    body: [
      '소독약을 매번 바를 필요는 없음(dry cord care). 오염되면 물로 닦고 말리기.',
      '붉게 퍼지는 발적, 고름, 악취, 출혈 지속 → 진료.',
    ],
    conf: 80,
  },
  {
    id: 'nails', cat: 'hygiene', age: [0, 12], title: '손톱 깎기',
    sum: '자는 동안, 아기 전용 손톱깎이나 손톱줄로. 신생아는 주 1~2회.',
    body: [
      '손가락 끝 살을 아래로 눌러 손톱과 분리한 뒤 손톱 모양대로 둥글게.',
      '피가 나면 깨끗한 거즈로 지그시 눌러 지혈. 밴드는 질식 위험이 있으니 피하기.',
      '발톱은 일자로, 손톱보다 덜 자주.',
    ],
    conf: 70,
  },
  {
    id: 'oral', cat: 'hygiene', age: [0, 36], title: '구강 관리 · 양치',
    sum: '첫니가 나면 바로 불소치약, 쌀알 크기, 하루 2회. 첫 치과는 첫돌까지.',
    body: [
      '치아 전: 수유 후 젖은 거즈로 잇몸 닦기(선택).',
      '첫니 이후: 불소치약 쌀알 크기(smear), 하루 2회(아침 식후·자기 전). 만 3세부터 완두콩 크기.',
      '젖병 물고 잠들기 X(물 제외) — 우유병 우식증.',
      '첫 치과 방문: 첫돌까지 또는 첫니 후 6개월 이내. 국가 구강검진은 18~29개월부터.',
    ],
    src: ['teeth', 'checkup'], conf: 95,
  },
  {
    id: 'diaper', cat: 'hygiene', age: [0, 24], title: '기저귀 · 기저귀 발진',
    sum: '자주 갈고, 물로 닦고 완전히 말린 뒤 아연 연고로 보호막.',
    body: [
      '여아는 앞에서 뒤로 닦기.',
      '발진: 공기 노출 시간 늘리기, 아연산화물 연고 두껍게.',
      '빨갛게 번들거리며 주변에 작은 위성 병변 → 칸디다 가능성, 진료.',
      '대변 색 이상(흰색·회색·연노랑)은 즉시 진료.',
    ],
    conf: 80,
  },
  {
    id: 'attachment', cat: 'bond', age: [0, 36], title: '애착 형성 — 실제로 해야 할 것',
    sum: '특별한 프로그램은 필요 없음. 아기의 신호에 일관되고 따뜻하게 반응하는 것(responsive caregiving)이 핵심.',
    body: [
      '울면 달래주기: 신생아를 안아주는 것은 "버릇이 나빠지는 것"이 아님.',
      '주고받기(serve & return): 아기가 소리·표정·손짓을 하면 눈을 맞추고 말이나 표정으로 대답.',
      '피부 접촉(skin-to-skin), 수유 중 눈맞춤, 안아서 걷기.',
      '여러 양육자(부모 + 이모님)와 애착은 동시에 형성 가능. 일관된 주 양육자 루틴이 중요.',
      '부모의 산후우울(엄마·아빠 모두)은 애착에 영향 → 2주 이상 우울·무기력하면 진료.',
    ],
    conf: 80,
  },
  {
    id: 'screen', cat: 'edu', age: [0, 24], title: '스크린 (TV·스마트폰)',
    sum: '만 1세 미만은 스크린 노출 권장하지 않음(영상통화 예외). 2세 미만도 최소화.',
    body: [
      'WHO 2019: 1세 미만 스크린 타임 권장 안 함, 2세는 1시간 이내(적을수록 좋음).',
      '아기 앞에서 배경으로 TV를 켜두는 것도 상호작용을 줄임.',
      '"교육용 영상"이 언어 발달을 돕는다는 근거는 약함 → 대신 사람과의 대화.',
    ],
    src: ['who5'], conf: 90,
  },
  {
    id: 'edu-honest', cat: 'edu', age: [0, 72], title: '교육 — 전집·몬테소리·프뢰벨, 솔직한 평가', pin: true,
    sum: '근거가 있는 건 "매일 함께 책 읽기 + 많이 대화하기 + 자유로운 놀이". 0~2세에 비싼 전집·교구는 필수 아님(extra).',
    body: [
      '✅ 강한 근거: 영아기부터 함께 책 읽기(shared/dialogic reading). AAP가 2024년 정책성명으로 권고. 하루 몇 분이라도 매일이 핵심.',
      '📚 전집: 책은 필요하지만 "전집"일 이유는 없음. 0~1세는 두꺼운 보드북 몇 권 반복 + 도서관이면 충분. 아기는 같은 책 반복을 좋아함.',
      '🧩 몬테소리: 체계적 고찰(Campbell 2023)에서 학업·비학업 결과에 긍정적 효과. 단 대상은 주로 3세 이후 몬테소리 "교육기관"이며, 영아용 가정 교구 효과의 근거는 아님. 아기가 스스로 해보게 두는 태도는 가져올 만함.',
      '🔷 프뢰벨: 역사적으로 유치원의 원형이지만, 시판 교구 프로그램의 효과를 보여준 대조 연구는 찾지 못함 [확인필요].',
      '👉 추천: 0~12개월은 장난감보다 사람. 18~24개월 무렵 아이 관심사를 보고 그때 구매 결정해도 늦지 않음.',
    ],
    src: ['literacy', 'montessori'], conf: 80,
  },
  {
    id: 'reading-how', cat: 'edu', age: [0, 36], title: '월령별 책 읽어주는 법',
    sum: '0~6개월은 목소리·리듬, 6~12개월은 가리키고 이름 말하기, 12개월 이후는 질문 주고받기.',
    body: [
      '0~6개월: 흑백·고대비 그림책, 운율 있는 문장. 내용보다 목소리 자체가 자극.',
      '6~12개월: 보드북, 촉감책. 그림을 가리키며 "강아지! 멍멍" — 아기가 책을 물고 빨아도 정상.',
      '12~24개월: "어디 있지?" 질문, 아이 대답 기다리기, 대답 확장해주기(dialogic reading).',
      '잠자리 루틴에 책 1~2권을 넣으면 수면교육과 독서 습관이 같이 잡힘.',
    ],
    src: ['literacy'], conf: 80,
  },
  {
    id: 'fever', cat: 'health', age: [0, 72], title: '열이 날 때', pin: true,
    sum: '3개월 미만 38.0℃ 이상은 응급. 그 이후는 열 숫자보다 아이 상태(처짐·수분 섭취·호흡)가 중요.',
    body: [
      '3개월 미만: 38.0℃ 이상이면 해열제 먹이지 말고 바로 진료(응급실).',
      '3개월 이상: 잘 놀고 잘 먹으면 지켜보기 가능. 처짐, 숨쉬기 힘듦, 소변 감소, 경련, 발진 동반 시 진료.',
      '해열제 용량은 반드시 체중 기준, 제품 설명서·소아과 처방대로. 앱에서 용량을 계산하지 않음.',
    ],
    src: ['fever'], conf: 90,
  },
  {
    id: 'development', cat: 'health', age: [0, 72], title: '발달 체크 — K-DST란',
    sum: '국가 영유아검진 3차(9~12개월)부터 K-DST 발달선별검사 설문을 작성. 대근육·소근육·인지·언어·사회성·자조.',
    body: [
      '검진 전 설문을 미리 작성해 가면 시간 절약.',
      '"주의" 결과는 진단이 아니라 정밀평가가 필요하다는 신호.',
      '검진 사이에도 걱정되면(예: 4개월에 목을 못 가눔, 6개월에 소리에 반응 없음, 12개월에 옹알이 없음, 퇴행) 바로 상의.',
    ],
    src: ['checkup'], conf: 85,
  },
];

const CAT_LABEL = { all: '전체', sleep: '수면', feed: '수유·식사', hygiene: '위생', bond: '애착', edu: '놀이·교육', health: '건강' };
