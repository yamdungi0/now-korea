// 지표 화면: data/data.json 을 읽어 탭·칩·막대그래프를 그림
(function () {
  const { el, num, data } = window.JK;

  const TABS = ['경제', '산업', '주거·부동산', '일자리', '부패'];
  // 칩 목록(자료가 없는 칩은 '준비 중'으로 보임). 자료가 있는 칩은 data.json 의 chip 이름과 같아야 함
  const CHIPS = [
    ['실질 GDP 성장률', '실질 GNI 성장률', '소비자물가 상승률', '경제고통지수', '가계부채/GDP', '지니계수'],
    ['제조업 실질 성장률', '설비투자 증가율', '실질 수출 증가율', 'GDP 대비 R&D 투자 비중', '벤처투자 규모'],
    ['실질 집값 상승률(KB)', '실질 전세가 상승률(KB)', '주택보급률', '연소득 대비 집값(PIR)', '자가보유율'],
    ['고용률(15세 이상)', '실업률', '청년 고용률', '확장실업률', '비정규직 비율', '실질임금 상승률'],
    ['행정부 부패 지수(V-Dem)', '부패인식지수(CPI)', '공공기관 청렴도']
  ];
  const ICONS = [
    ['...OOOO...', '.OOYYYYOO.', '.OYYYYYYO.', 'OYYOOOOYYO', 'OYYO..OYYO', 'OYYO..OYYO', 'OYYOOOOYYO', '.OYYYYYYO.', '.OOYYYYOO.', '...OOOO...'],
    ['........SS', '.......SS.', '......OO..', 'O..O..OO..', 'OO.OO.OO..', 'OOOOOOOOOO', 'OAAAAAAAAO', 'OAYAYAYAAO', 'OAAAAAADAO', 'OOOOOOOOOO'],
    ['....OO....', '...ORRO...', '..ORRRRO..', '.ORRRRRRO.', 'ORRRRRRRRO', '.OWWWWWWO.', '.OWBBWWWO.', '.OWBBWDWO.', '.OWWWWDWO.', '.OOOOOOOO.'],
    ['..........', '...OOOO...', '...O..O...', '.OOOOOOOO.', '.OKKKKKKO.', '.OKKKKKKO.', '.OOOYYOOO.', '.OKKKKKKO.', '.OKKKKKKO.', '.OOOOOOOO.'],
    ['..........', '..OOOOOO..', '.OGGGGGGO.', 'OGWPGGWPGO', 'OGWWGGWWGO', 'OGGGGGGGGO', 'OGGMMMMGGO', '.OGGGGGGO.', '..OGOOGO..', '..OO..OO..']
  ];
  const PAL = { S: '#B8B3A8', A: '#9AA0AD', Y: '#F2B705', R: '#CD2E3A', W: '#FFFFFF', B: '#0047A0', D: '#8B5A2B', K: '#A0522D', G: '#7ED957', M: '#3A0A14', P: '#0D0D1A' };

  const PORTRAIT = {
    '이승만': 'rhee-syngman', '윤보선': 'yun-posun', '박정희': 'park-chung-hee', '최규하': 'choi-kyu-hah',
    '전두환': 'chun-doo-hwan', '노태우': 'roh-tae-woo', '김영삼': 'kim-young-sam', '김대중': 'kim-dae-jung',
    '노무현': 'roh-moo-hyun', '이명박': 'lee-myung-bak', '박근혜': 'park-geun-hye', '문재인': 'moon-jae-in',
    '윤석열': 'yoon-suk-yeol', '이재명': 'lee-jae-myung'
  };
  const LABEL = { '윤보선': '윤보선(장면 내각)', '국가재건최고회의': '군정(최고회의)' };

  // 지표마다 화면에 붙이는 설명
  const TEXT = {
    gdp: {
      badge: { g0: '정부별 연평균 실질 GDP 성장률', g1: '시차 1년 · 다음 해 성장률로 계산', d0: 'OECD 평균보다 몇 %p 더(+) 또는 덜(−) 성장했나', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["경제가 커질수록 성장률은 자연히 낮아짐", "먼 시기 정부끼리는 숫자만 보지 말고 OECD 차이도 함께 보기"],
      noteD: ["OECD 평균 = 세계은행의 현재 회원국 기준 (1996년 가입 전 한국도 포함)", "OECD 자료는 1961년부터"] },
    gni: {
      badge: { g0: '정부별 연평균 실질 GNI(국민총소득) 성장률', g1: '시차 1년 · 다음 해 성장률로 계산', d0: 'OECD 평균보다 몇 %p 더(+) 또는 덜(−) 늘었나', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["GNI = 국민이 국내외에서 번 소득", "GDP(나라 안에서 만든 것)와 달리 수출입 가격 변화(교역조건)·해외 소득이 반영됨", "국민이 실제로 쓸 수 있는 소득에 더 가까움"],
      noteD: ["OECD 평균 = 세계은행의 현재 회원국 기준"] },
    infl: {
      badge: { g0: '정부별 연평균 소비자물가 상승률 (낮을수록 안정)', g1: '시차 1년 · 다음 해 물가로 계산', d0: 'OECD 평균보다 물가가 몇 %p 덜(−) 또는 더(+) 올랐나', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["너무 오르면 살림이 빠듯해지고, 너무 내려도 경기가 식었다는 신호", "한국은행 물가안정목표 = 2%", "1970년대 석유파동 같은 바깥 충격의 영향이 큼"],
      noteD: ["−가 좋은 쪽 (OECD보다 덜 오름)", "일부 회원국의 큰 물가 상승 때문에 OECD 평균이 높게 나오는 해가 있음"] },
    inv: {
      badge: { g0: '정부별 연평균 설비투자 증가율 (물가를 뺀 값)', g1: '시차 2년 · 투자 정책은 효과가 늦게 나타나 2년 뒤 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["기업이 기계·장비를 사들인 금액 → 앞으로의 생산 능력", "반도체 같은 몇몇 업종 경기에 따라 해마다 크게 오르내림"],
      noteD: ["세계은행에 설비투자만 모은 OECD 자료가 없어 비교하지 않음"] },
    export: {
      badge: { g0: '정부별 연평균 실질 수출 증가율 (재화·서비스)', g1: '시차 2년 · 2년 뒤 값으로 계산', d0: 'OECD 평균보다 몇 %p 더(+) 또는 덜(−) 늘었나', d1: 'OECD 평균과의 차이 · 시차 2년' },
      note: ["물가 변화를 뺀 수출 물량의 증가율", "세계 경기·환율의 영향이 큼"],
      noteD: ["OECD 평균 = 세계은행의 현재 회원국 기준"] },
    mfg: {
      badge: { g0: '정부별 연평균 제조업 실질 성장률', g1: '시차 2년 · 산업 정책은 효과가 늦게 나타나 2년 뒤 값으로 계산', d0: 'OECD 제조업 평균보다 몇 %p 더(+) 또는 덜(−) · 1998년~', d1: 'OECD 제조업 평균과의 차이 · 시차 2년 · 1998년~' },
      note: ["경제 전체보다 크게 오르내림", "산업이 서비스업 중심으로 바뀌며 낮아지는 흐름도 함께 보기"],
      noteD: ["세계은행의 OECD 제조업 성장률은 1998년부터 → 그 전 정부는 비교할 수 없음"] },
    house_sale: {
      badge: { g0: '재임 중 연평균 실질 집값 상승률 · 물가를 뺀 값', g1: '시차 1년 · 1년 뒤 집값 변화로 계산', d0: 'OECD 비교 자료 준비 중', d1: 'OECD 비교 자료 준비 중' },
      note: ["집이 없는 사람에겐 집 사기가 어려워지고, 있는 사람에겐 자산이 늘어남 → 좋고 나쁨을 색으로 나누지 않음", "전국 모든 주택 평균이라 서울 아파트보다 낮게 나옴"],
      noteD: ["나라별 집값 지수는 OECD 자료를 따로 받아야 해서 아직 연결 전"] },
    house_rent: {
      badge: { g0: '재임 중 연평균 실질 전세가 상승률 · 물가를 뺀 값', g1: '시차 1년 · 1년 뒤 전세가 변화로 계산', d0: 'OECD 비교 자료 준비 중', d1: 'OECD 비교 자료 준비 중' },
      note: ["오르면 세입자 부담이 커짐", "전세가 줄고 월세가 느는 흐름은 이 지수에 담기지 않음"],
      noteD: ["전세는 한국에만 있는 제도라 OECD와 직접 비교할 수 없음"] },
    emp: {
      badge: { g0: '정부별 평균 고용률(15세 이상)', g1: '시차 1년 · 다음 해 고용률로 계산', d0: 'OECD 평균보다 고용률이 몇 %p 높은가(+) 낮은가(−)', d1: 'OECD 평균과의 고용률 차이 · 시차 1년' },
      note: ["높을수록 좋음", "고령화·여성 경제활동 같은 인구 변화로도 오르내림", "같은 기준의 국내 자료가 2000년부터 → 그 전 정부는 OECD 차이(1991년~)로만 볼 수 있음"],
      noteD: ["한국 값도 세계은행(ILO 추정) 값을 써서 같은 방식의 숫자끼리 비교"] },
    unemp: {
      badge: { g0: '정부별 평균 실업률 (낮을수록 좋음)', g1: '시차 1년 · 다음 해 실업률로 계산', d0: 'OECD 평균보다 실업률이 몇 %p 낮은가(−) 높은가(+)', d1: 'OECD 평균과의 실업률 차이 · 시차 1년' },
      note: ["낮을수록 좋음", "1999년 6월 실업자 기준 변경 (\"1주 구직\" → \"4주 구직\") → 그 전 값은 같은 잣대가 아니라 비워 둠", "구직을 포기한 사람은 빠져 있음 → 확장실업률과 함께 보기"],
      noteD: ["−가 좋은 쪽 (OECD보다 실업이 적음)", "그래서 이 그래프에서는 파란 막대가 0보다 작은 쪽에 있음"] },
    misery: {
      badge: { g0: '정부별 평균 경제고통지수 = 물가 상승률 + 실업률 (낮을수록 좋음)', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 평균보다 몇 낮은가(−) 높은가(+)', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["경제고통지수 = 물가 상승률 + 실업률 (미국 경제학자 아서 오쿤이 처음 씀)", "실업률이 1999년 6월 기준 변경 뒤부터 같은 잣대 → 2000년부터 계산", "두 지표를 같은 무게로 더한 단순한 지표"],
      noteD: ["물가 차이 + 실업률 차이", "−가 좋은 쪽 (OECD보다 덜 고통스러움)"] },
    hhdebt: {
      badge: { g0: '정부별로 GDP 대비 가계부채 비율이 한 해 평균 몇 %p 늘었나(+) 줄었나(−)', g1: '시차 1년 · 다음 해 증감으로 계산', d0: 'OECD 평균보다 빚 비율이 몇 %p 더(+) 또는 덜(−) 늘었나', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["빚의 크기가 아니라 재임 중 늘어난 속도를 봄", "비율은 시간이 갈수록 쌓여서, 그대로 비교하면 뒤 정부일수록 불리", "빚이 빨리 늘면 집값·금리 충격에 약해진다는 게 국제결제은행(BIS)·국제통화기금(IMF) 연구의 일반적 견해 → 줄어드는 쪽(−)을 좋은 쪽으로 칠함", "금리·집값·대출 규제가 함께 영향을 줌"],
      noteD: ["BIS 자료가 있는 OECD 나라(해마다 30개국 안팎)의 평균 증감과 비교", "10개국 미만인 해는 비교하지 않음"] },
    rnd: {
      badge: { g0: '정부별 평균 GDP 대비 연구개발(R&D) 투자 비중', g1: '시차 2년 · 투자 정책은 효과가 늦게 나타나 2년 뒤 값으로 계산', d0: 'OECD 평균보다 몇 %p 높은가(+) 낮은가(−)', d1: 'OECD 평균과의 차이 · 시차 2년' },
      note: ["정부와 기업이 연구개발에 쓴 돈의 합계", "대부분 기업 투자라 정부 정책만의 결과는 아님", "꾸준히 올라온 지표라 뒤 정부일수록 높게 나오기 쉬움", "세계은행 자료가 1996년부터 → 그 전 정부는 비어 있음"],
      noteD: ["OECD 평균 = 세계은행의 현재 회원국 기준"] },
    gini: {
      badge: { g0: '정부별 평균 지니계수 ×100 · 0이면 완전 평등, 100이면 한 사람이 다 가짐 (낮을수록 고르게 나눔)', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 평균보다 몇 낮은가(−) 높은가(+)', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["세금을 내고 정부 지원을 받은 뒤의 소득(가처분소득)으로 잰 불평등", "OECD가 나라마다 같은 방식으로 모은 자료라 다른 나라와 비교 가능", "2011년 조사 방식 변경 (가계동향조사 → 가계금융복지조사) → 그 앞뒤 값이 조금 다를 수 있음"],
      noteD: ["OECD 평균 = 그해 자료가 있는 회원국(10개국 이상)의 단순평균", "−가 좋은 쪽"] },
    house_supply: {
      badge: { g0: '정부별 평균 주택보급률 · 가구 수 대비 주택 수 (100% 넘으면 집이 가구보다 많음)', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["나라 전체에 집이 모자라지 않는지 봄", "100%를 넘어도 지역·집 크기·가격에 따라 살 집이 부족할 수 있음", "이 사이트가 받는 한국은행 자료가 2010년부터 → 그 전 정부는 비어 있음"],
      noteD: ["나라마다 주택·가구를 세는 방법이 달라 OECD와 비교하지 않음"] },
    youth_emp: {
      badge: { g0: '정부별 평균 청년(15~29세) 고용률', g1: '시차 1년 · 다음 해 고용률로 계산', d0: 'OECD 평균보다 몇 %p 높은가(+) 낮은가(−) · 15~24세 기준', d1: 'OECD 평균과의 차이 · 15~24세 · 시차 1년' },
      note: ["청년 가운데 일하는 사람의 비율", "대학 진학률이 높고 군 복무가 있어 다른 나라보다 낮게 나오기 쉬움", "일자리의 질(정규직 여부, 임금)은 따로 봐야 함"],
      noteD: ["OECD 비교는 나라마다 같은 기준이 있는 15~24세 자료(세계은행·ILO 추정) 사용", "그래서 위 15~29세 값과 연령대가 다름"] },
    ext_unemp: {
      badge: { g0: '정부별 평균 확장실업률(고용보조지표3) · 낮을수록 좋음', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["공식 실업자 + 더 일하고 싶은 단시간 근로자(주 36시간 미만) + 일하고 싶지만 구직을 쉬는 사람", "체감 실업에 더 가까움", "통계청이 2015년부터 작성 → 그 전 정부는 비어 있음"],
      noteD: ["ILO 국제기준을 따르지만, 같은 방식의 OECD 평균 자료가 없어 비교하지 않음"] },
    nonreg: {
      badge: { g0: '정부별 평균 비정규직 비율 · 임금근로자 가운데 비정규직 (낮을수록 좋음)', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["해마다 8월 조사 기준", "2019년 조사 문항 변경으로 그해부터 비정규직으로 잡히는 사람이 늘었다는 통계청 설명 있음 → 2019년 앞뒤 비교 주의", "자료가 2000년대부터 → 그 전 정부는 비어 있음"],
      noteD: ["나라마다 비정규직의 정의가 달라 OECD와 비교하지 않음"] },
    venture: {
      badge: { g0: '정부별 평균 벤처투자 규모 · 명목 GDP 대비 %', g1: '시차 2년 · 투자 환경 정책은 효과가 늦게 나타나 2년 뒤 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["벤처투자회사·벤처투자조합이 창업·벤처기업에 새로 투자한 금액 ÷ GDP", "정부 모태펀드 출자, 금리, 증시 상황에 크게 흔들림", "2004년부터 같은 기준의 공식 발표 숫자 · 2025년은 중기부 발표의 반올림 값(약 6.8조 원)", "2020년부터 함께 발표되는 신기술금융사 투자는 앞 시기와 비교하려고 넣지 않음"],
      noteD: ["나라마다 벤처투자를 세는 범위가 달라 OECD와 비교하지 않음"] },
    pir: {
      badge: { g0: '정부별 평균 PIR · 집값이 가구 연소득의 몇 배인가 (낮을수록 집 사기 쉬움)', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["자기 집이 있는 가구의 집값 중간값 ÷ 연소득 중간값 (국토교통부 주거실태조사, 전국)", "2016년 전에는 2년마다 조사 → 빈 해가 있어 노무현 정부 시기는 자료가 모자람", "수도권·서울은 이보다 훨씬 높음", "공식 발표 숫자를 한 해씩 모았고, 행마다 출처를 적어 둠"],
      noteD: ["나라마다 집값·소득을 재는 방법이 달라 OECD와 비교하지 않음"] },
    own_rate: {
      badge: { g0: '정부별 평균 자가보유율 · 자기 집을 가진 가구의 비율', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["살고 있는지와 상관없이 집을 한 채 이상 가진 가구의 비율 (국토교통부 주거실태조사, 전국)", "1인 가구가 빠르게 늘면 집이 늘어도 비율은 내려갈 수 있음", "2016년 전에는 2년마다 조사"],
      noteD: ["나라마다 기준이 달라 OECD와 비교하지 않음"] },
    integrity: {
      badge: { g0: '정부별 평균 공공기관 종합청렴도 · 10점 만점 (높을수록 청렴)', g1: '시차 1년 · 다음 해 점수로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["국민권익위원회가 민원인·공무원 설문과 부패 사건 감점으로 매긴 점수", "2008·2012·2022년에 측정 방식이 바뀌어, 같은 방식인 2012~2021년만 씀", "비어 있는 정부 = 비교할 자료가 없다는 뜻 (청렴·부패 판단 아님)"],
      noteD: ["국내 기관만 재는 점수라 OECD와 비교하지 않음"] },
    real_wage: {
      badge: { g0: '정부별 연평균 실질임금 상승률 · 상용근로자, 물가를 뺀 값', g1: '시차 1년 · 다음 해 값으로 계산', d0: 'OECD 비교 자료 없음', d1: 'OECD 비교 자료 없음' },
      note: ["상용근로자 월평균 임금(명목)에서 물가를 뺀 뒤, 한 해 동안 오른 비율", "임시·일용근로자와 자영업자는 빠져 있음", "성과급이 몰린 해, 물가가 크게 오른 해에 크게 오르내림"],
      noteD: ["나라마다 임금 통계 범위가 달라 OECD와 비교하지 않음"] },
    vdem_exec: {
      badge: { g0: '정부별 평균 행정부 부패 지수 · 0~100점, 높을수록 부패 (부패 괴물의 기본 단계)', g1: '시차 1년 · 다음 해 점수로 계산', d0: 'OECD 평균보다 몇 점 낮은가(−) 높은가(+)', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["V-Dem(스웨덴 예테보리대) 전문가들이 대통령·내각의 뇌물과 횡령이 얼마나 흔한지 매긴 점수","고발·수사·재판 여부와 상관없이 모든 정부를 같은 방식으로 평가","전문가 평가라서 평가자의 시각이 섞일 수 있음","해마다 3월에 전년도 점수가 나옴 → 현 정부는 일부 기간만 있음"],
      noteD: ["OECD 평균 = 같은 자료의 현재 회원국 38개국(한국 포함) 단순평균","−가 좋은 쪽 (OECD보다 덜 부패)"] },
    cpi_ti: {
      badge: { g0: '부패인식지수 · 0~100점, 높을수록 청렴하다고 평가', g1: '시차 1년 · 다음 해 점수로 계산', d0: 'OECD 평균보다 몇 점 높은가(+) 낮은가(−)', d1: 'OECD 평균과의 차이 · 시차 1년' },
      note: ["전문가·기업인이 본 나라 전체 공공부문의 부패 인식", "대통령 개인의 부패를 잰 것이 아님", "2012년 계산 방식 변경 → 그 전 점수와 비교하지 않음", "지수의 연도 = 그 전 1~2년 조사를 모은 것"],
      noteD: ["OECD 평균 = 현재 회원국 38개국(한국 포함)의 단순평균"] }
  };

  const state = { tab: 0, chip: 0, era: 0, oecd: false, lag: false };

  // 큰글씨 모드의 쉬운 설명 (평가 없이 무엇을 잰 것인지만)
  const SIMPLE = {
    gdp: '나라 경제가 1년에 얼마나 커졌는지예요. 막대가 길수록 많이 커졌어요.',
    mfg: '공장에서 만드는 물건이 1년에 얼마나 늘었는지예요.',
    house_sale: '물가 오른 만큼을 뺀 집값이 1년에 얼마나 올랐는지예요. 오른쪽은 오름, 왼쪽은 내림이에요.',
    emp: '15세 이상 국민 가운데 일하는 사람이 몇 %인지예요.',
    vdem_exec: '대통령과 장관들 사이에 뇌물·횡령이 얼마나 흔했는지 전문가들이 매긴 점수예요. 높을수록 부패가 많았다는 뜻이에요.'
  };
  let D = null;

  function byChip(tab, chip) {
    const label = CHIPS[tab][chip];
    return Object.values(D.indicators).find((i) => i.tab === TABS[tab] && i.chip === label) || null;
  }

  function fromHash() {
    const id = decodeURIComponent(location.hash.slice(1));
    const ind = D.indicators[id];
    if (!ind) return;
    const t = TABS.indexOf(ind.tab), c = CHIPS[t] ? CHIPS[t].indexOf(ind.chip) : -1;
    if (t >= 0 && c >= 0) { state.tab = t; state.chip = c; }
  }

  function drawTabs() {
    // 사건 기록부·괴물 도감은 '부패'를 골랐을 때만 (한 번에 한 기준만 보이게)
    for (const sec of document.querySelectorAll('.caselog, .dex')) sec.hidden = TABS[state.tab] !== '부패';
    document.getElementById('tabs').replaceChildren(...TABS.map((label, i) => {
      const on = state.tab === i, outline = on ? '#F7F3E8' : '#1B1B2F';
      const ico = el('span', { class: 'ico', 'aria-hidden': 'true' },
        ICONS[i].join('').split('').map((ch) => el('span', { style: 'background:' + (ch === '.' ? 'transparent' : ch === 'O' ? outline : PAL[ch]) })));
      return el('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(on),
        onclick: () => { state.tab = i; state.chip = 0; render(true); } }, ico,
        el('span', { class: 'tl' }, label), el('span', { class: 'ts', 'aria-hidden': 'true' }, label.split('·')[0]));
    }));
  }

  function drawChips() {
    document.getElementById('chips').replaceChildren(...CHIPS[state.tab].map((label, i) => {
      const ready = !!byChip(state.tab, i);
      return el('button', { type: 'button', class: 'chip', 'aria-pressed': String(ready && state.chip === i), disabled: !ready,
        onclick: () => { state.chip = i; render(true); } }, ready ? label : label + ' · 준비 중');
    }));
    document.getElementById('eras').replaceChildren(...['1948년부터 모두', '직선제 이후(1988~)'].map((label, i) =>
      el('button', { type: 'button', class: 'btn', 'aria-pressed': String(state.era === i), onclick: () => { state.era = i; render(); } }, label)));
  }

  function drawChart() {
    if (window.JK.isBig()) { state.oecd = false; state.lag = false; document.getElementById('oecd').checked = false; document.getElementById('lag').checked = false; }
    const ind = byChip(state.tab, state.chip);
    const chart = document.getElementById('chart'), labels = document.getElementById('labels');
    const govs = D.governments.slice().reverse().filter((g) => state.era === 0 || g.start >= '1988-02-25');
    const n = govs.length;
    const grid = 'grid-template-columns:repeat(' + n + ',minmax(0,1fr));min-width:' + (n * 52) + 'px';
    chart.style.cssText = grid; labels.style.cssText = grid;
    if (!ind) { for (const id of ['chart', 'labels', 'hchart', 'legend', 'note', 'rules']) document.getElementById(id).replaceChildren(); return; }

    const mode = (state.oecd ? 'd' : 'g') + (state.lag ? 1 : 0);
    const vals = ind.values[mode] || {};
    const unit = state.oecd ? ind.unitD : ind.unit;
    const MIN = D.rules.minCoverage;
    const ok = (x) => x && x[0] !== null && x[1] >= MIN;
    const shown = govs.map((g) => vals[g.name]).filter(ok).map((x) => x[0]);
    const maxPos = Math.max(0, ...shown), maxNeg = Math.max(0, ...shown.map((v) => -v));
    const k = shown.length ? 170 / (maxPos + maxNeg || 1) : 0;
    const zero = maxNeg > 0 ? Math.round(maxNeg * k) + 24 : 0;
    const t = TEXT[ind.id] || { badge: {}, note: '', noteD: '' };

    // 정부마다 막대 한 개에 필요한 값을 먼저 계산 (넓은 화면 세로 막대 · 좁은 화면 가로 막대 공용)
    const items = govs.map((g) => {
      const x = vals[g.name], name = LABEL[g.name] || g.name;
      if (!ok(x)) return { g, name, why: g.name === '이재명' && state.lag ? '아직 발표 전' : '자료 없음' };
      const [v, cov] = x, neg = v < 0, part = cov < 100;
      const bad = ind.better === 'neutral' ? false : ind.better === 'low' ? (state.oecd && v > 0) : neg;
      const down = ind.better === 'neutral' && neg;
      const base = bad ? '#CD2E3A' : down ? '#6B7A8F' : '#0047A0';
      const fill = part && !bad ? 'repeating-linear-gradient(45deg,' + base + ' 0 6px,' + (down ? '#8E9BAD' : '#3A6FC0') + ' 6px 12px)' : base;
      return { g, name, v, cov, neg, part, bad, fill, val: num(v, unit, state.oecd) };
    });

    const cols = items.map((it) => {
      if (it.why) return el('div', { class: 'col', style: 'padding-bottom:' + zero + 'px', title: it.name + ': ' + it.why },
        el('span', { class: 'val' }, it.why), el('div', { class: 'bar none' }));
      const h = Math.max(4, Math.round(Math.abs(it.v) * k));
      const txt = it.val + (it.part ? ' · 자료 ' + Math.round(it.cov) + '%' : '');
      const bar = el('div', { class: 'bar', style: 'height:' + h + 'px;background:' + it.fill });
      const label = el('span', { class: 'val', style: it.neg ? 'color:' + (it.bad ? '#CD2E3A' : '#4A4A5E') : '' }, txt);
      return it.neg
        ? el('div', { class: 'col', style: 'padding-bottom:' + Math.max(0, zero - h - 24) + 'px', title: it.name + ': ' + txt }, bar, label)
        : el('div', { class: 'col', style: 'padding-bottom:' + zero + 'px', title: it.name + ': ' + txt }, label, bar);
    });
    chart.replaceChildren(...cols, ...(zero > 0 ? [el('div', { class: 'zero', style: 'bottom:' + zero + 'px' })] : []));
    document.getElementById('badge').textContent = t.badge[mode] || '';
    chart.setAttribute('aria-label', ind.chip + ' 정부별 비교 그래프. 막대 위에 마우스를 올리면 값이 보입니다.');

    const face = (g, size) => PORTRAIT[g.name]
      ? el('img', { src: 'assets/img/p/' + PORTRAIT[g.name] + '.png', alt: '', width: size, height: size })
      : el('span', { class: 'junta', 'aria-hidden': 'true' }, '군정');
    const years = (g) => g.start.slice(0, 4) + '–' + (g.end ? g.end.slice(2, 4) : '');
    labels.replaceChildren(...govs.map((g) => el('div', {},
      face(g, 40), el('span', { class: 'nm' }, LABEL[g.name] || g.name), el('span', { class: 'yr' }, years(g)))));

    // 좁은 화면: 정부마다 한 줄, 막대는 가로로 (옆으로 넘기지 않아도 모든 정부가 보임)
    const span = maxPos + maxNeg || 1, z = (maxNeg / span) * 100;
    const hchart = document.getElementById('hchart');
    hchart.setAttribute('aria-label', ind.chip + ' 정부별 비교 그래프');
    hchart.replaceChildren(...items.map((it) => {
      const who = el('div', { class: 'who', title: it.name }, face(it.g, 28), el('span', { class: 'nm' }, it.g.name === '국가재건최고회의' ? '군정' : it.g.name), el('span', { class: 'yr' }, years(it.g)));
      const track = el('div', { class: 'track' }, el('i', { class: 'z', style: 'left:' + z + '%' }));
      if (it.why) return el('div', { class: 'hrow' }, who, track, el('div', { class: 'hv none' }, it.why));
      const w = Math.max(1.5, (Math.abs(it.v) / span) * 100);
      track.prepend(el('i', { class: 'hbar', style: 'left:' + (it.neg ? z - w : z) + '%;width:' + w + '%;background:' + it.fill }));
      return el('div', { class: 'hrow' }, who, track,
        el('div', { class: 'hv', style: it.bad ? 'color:#CD2E3A' : '' }, it.val,
          it.part ? el('small', {}, '자료 ' + Math.round(it.cov) + '%') : ''));
    }));

    // 그래프 읽는 법 (색 견본)
    const sw = (style, text) => el('span', {}, el('i', { style }), text);
    document.getElementById('legend').replaceChildren(...[
      ind.better === 'neutral'
        ? [sw('background:#0047A0', '올랐음'), sw('background:#6B7A8F', '내렸음')]
        : ind.better === 'low' && !state.oecd
          ? [sw('background:#0047A0', '값 (낮을수록 좋음)')]
          : [sw('background:#0047A0', '좋은 쪽'), sw('background:#CD2E3A', '나쁜 쪽')],
      sw('background:repeating-linear-gradient(45deg,#0047A0 0 4px,#3A6FC0 4px 8px)', '재임 일부만 자료'),
      sw('background:transparent;border-style:dashed', '자료 없음')
    ].flat());

    document.getElementById('simple-note').textContent = SIMPLE[ind.id] || [].concat(t.note || [])[0] || '';
    const notes = state.oecd ? t.noteD : t.note;
    document.getElementById('note').replaceChildren(...[].concat(notes || []).map((x) => el('li', {}, x)));
    document.getElementById('src').replaceChildren(
      el('b', {}, '출처 '), ind.src + (state.oecd && ind.srcD ? ', ' + ind.srcD : ''), el('br'), el('b', {}, '기준일 '), D.asOf);
    document.getElementById('rules').replaceChildren(...[
      D.rules.weighting, D.rules.acting,
      '자료가 재임 기간의 ' + MIN + '% 미만이면 "자료 없음"',
      '빗금 막대 = 재임 기간 일부만 자료가 있음',
      ...(state.era === 0 ? ['군정(최고회의) = 1962.3~1963.12 국가재건최고회의 의장이 대통령 권한을 대행한 기간 · 박정희 정부 평균과 따로 계산'] : [])
    ].map((x) => el('li', {}, x)));
  }

  function render(updateHash) {
    drawTabs(); drawChips(); drawChart();
    document.getElementById('oecd').checked = state.oecd;
    document.getElementById('lag').checked = state.lag;
    const ind = byChip(state.tab, state.chip);
    if (updateHash && ind) history.replaceState(null, '', '#' + ind.id);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    document.getElementById('oecd').addEventListener('change', (e) => { state.oecd = e.target.checked; render(); });
    document.getElementById('lag').addEventListener('change', (e) => { state.lag = e.target.checked; render(); });
    try {
      D = await data();
      fromHash();
      render();
      window.addEventListener('hashchange', () => { fromHash(); render(); });
      document.addEventListener('jk-big', () => render());
    } catch (e) {
      document.getElementById('chart').replaceChildren(el('p', { class: 'soon-box', style: 'margin:auto' }, '지표를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'));
      console.error(e);
    }
  });
})();
