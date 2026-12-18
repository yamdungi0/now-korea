// 부패 괴물 도감: 알 + 5단계를 픽셀 그림으로 (움직임 없음)
(function () {
  const { el } = window.JK;
  const NS = 'http://www.w3.org/2000/svg';
  const MAP = [
    'x..h........h..x', '...hh......hh...', '....hOOOOOOh....', '...OOBBBBBBOO...',
    '..OBBBBTTBBBBO..', '.OBBSBBQTBBBSBO.', '.OBEEEBBBBEEEBO.', '.OBEPEBBBBEPEBO.',
    '.OBBBBBBBBBBBBO.', 'OBcBBmmMMmmBBcBO', 'OBBBBmfMMfmBBBBO', 'OBSBBBmmmmBBBSBO',
    '.OBBBBBgBBBBBBO.', '.OBBSBBBBBBSBBO.', '..OBBOBBBBOBBO..', '..OOO.OOOO.OOO..',
    '...d....d....d..', 'x..D....D....D.x'
  ];
  // 현직이거나 자료가 모자란 정부: 물음표
  const QMARK = [
    '..........', '...oooo...', '..oo..oo..', '......oo..', '.....oo...',
    '....oo....', '....oo....', '..........', '....oo....', '..........'
  ];
  const LEVELS = [
    { name: '?', score: '판정 전', warn: '판정 전', wbg: '#9A9488', wfg: '#1B1B2F', look: '물음표',
      title: '재임 중이거나 자료가 모자람', text: '임기가 끝나고 자료가 쌓이면 판정 · "부패가 없다"는 뜻 아님' },
    { name: 'Lv.1', score: '기본 점수 0~20', warn: '안전', wbg: '#2E8B57', wfg: '#FFFFFF', look: '초록 새끼 괴물',
      title: '행정부 부패가 드문 편', text: '감시가 느슨해지면 자랄 수 있어 계속 지켜보기' },
    { name: 'Lv.2', score: '기본 점수 21~40', warn: '관심', wbg: '#F2B705', wfg: '#1B1B2F', look: '몸집이 커지고 침을 흘림',
      title: '뇌물·횡령이 때때로 보이는 수준', text: '같은 유형이 되풀이되면 관행으로 굳을 위험' },
    { name: 'Lv.3', score: '기본 점수 41~60', warn: '주의', wbg: '#E8772E', wfg: '#1B1B2F', look: '보라색 · 뿔과 얼룩',
      title: '뇌물·횡령이 흔한 편인 수준', text: '예산이 새고 연줄로 자리가 정해질 위험' },
    { name: 'Lv.4', score: '기본 점수 61~80', warn: '경고', wbg: '#CD2E3A', wfg: '#FFFFFF', look: '짙은 보라 · 세 번째 눈과 송곳니',
      title: '권력 핵심의 부패가 일상적인 수준', text: '정책·예산 결정 전체의 신뢰가 흔들림' },
    { name: 'Lv.5', score: '기본 점수 81~100', warn: '위험', wbg: '#0D0D1A', wfg: '#FF2E3A', look: '검게 물들고 눈이 붉게 빛남',
      title: '부패가 나라 운영 전반에 퍼진 수준', text: '법이 공정하다는 믿음과 국제 신인도가 약해짐' }
  ];
  const STEP = 20, EDGE = 2;   // 20점마다 한 단계 · 경계에서 2점 안쪽이면 '경계 근처'

  function palette(lv) {
    const L = Math.max(lv, 1) - 1;
    const body = ['#7ED957', '#4FAE3A', '#8E5BA8', '#5B2C6F', '#15121C'][L];
    const spot = ['#7ED957', '#4FAE3A', '#5DBB3A', '#3A1A48', '#2E2038'][L];
    const slime = ['#B6F25E', '#B6F25E', '#B6F25E', '#9BD13A', '#7A1020'][L];
    const eye = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#F5E6C8', '#F2E06B'][L];
    const pupil = lv >= 5 ? '#FF2E3A' : '#0D0D1A';
    const mouth = '#3A0A14';
    return {
      O: lv >= 5 ? '#4E3A60' : '#0D0D1A', B: body, S: lv >= 3 ? spot : body,
      c: lv <= 2 ? '#FF9EB5' : body, E: eye, P: pupil,
      T: lv >= 4 ? eye : body, Q: lv >= 4 ? pupil : body,
      M: mouth, m: lv >= 2 ? mouth : body, f: lv >= 4 ? '#FFFFFF' : (lv >= 2 ? mouth : body),
      g: lv >= 2 ? slime : body, h: lv >= 3 ? (lv >= 5 ? '#6B0F1A' : '#C9B458') : null,
      d: lv >= 3 ? slime : null, D: lv >= 4 ? slime : null, x: lv >= 5 ? '#CD2E3A' : null
    };
  }

  function svg(rows, pal, label, scale) {
    const w = rows[0].length, h = rows.length;
    const s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', `0 0 ${w} ${h}`);
    s.setAttribute('width', w * scale);
    s.setAttribute('height', h * scale);
    s.setAttribute('shape-rendering', 'crispEdges');
    s.setAttribute('role', 'img');
    s.setAttribute('aria-label', label);
    rows.forEach((row, y) => row.split('').forEach((ch, x) => {
      const c = ch === '.' ? null : pal[ch];
      if (!c) return;
      const r = document.createElementNS(NS, 'rect');
      r.setAttribute('x', x); r.setAttribute('y', y); r.setAttribute('width', 1); r.setAttribute('height', 1);
      r.setAttribute('fill', c);
      s.append(r);
    }));
    return s;
  }

  function pic(lv, scale) {
    return lv === 0
      ? svg(QMARK, { o: '#4A4A5E' }, '판정 전 (물음표)', scale)
      : svg(MAP, palette(lv), LEVELS[lv].name + ' 괴물: ' + LEVELS[lv].look, scale);
  }

  function card(lv) {
    const L = LEVELS[lv];
    return el('article', { class: 'dex-card' },
      el('div', { class: 'dex-pic' }, pic(lv, [9, 5, 6, 7, 8, 9][lv])),
      el('div', { class: 'dex-meta' },
        el('div', { class: 'dex-top' },
          el('b', {}, L.name),
          el('span', { class: 'dex-warn', style: `background:${L.wbg};color:${L.wfg}` }, L.warn)),
        el('div', { class: 'small muted' }, L.score + ' · ' + L.look),
        el('div', { class: 'dex-title' }, L.title),
        el('p', {}, L.text)));
  }

  // 정부별 판정: 기본 단계(V-Dem 재임 평균) + 재임 중 부패 범죄 유죄 확정이면 +1
  function judge(p, D) {
    const ind = D.indicators.vdem_exec;
    const g = D.governments.find((x) => x.name === p.name);
    const x = ind && ind.values.g0[p.name];
    const bump = p.cases.some((c) => c.kind === 'corruption' && c.status === 'guilty' && c.inTerm);
    const score = x && x[0] !== null ? x[0] : null, cov = x ? x[1] : 0;
    if (!ind) return { lv: 0, why: '자료 갱신 전' };
    if (g && !g.end) return { lv: 0, why: '재임 중 · 임기가 끝난 뒤 판정', score, cov, bump };
    if (score === null || cov < D.rules.minCoverage) return { lv: 0, why: '자료가 모자람', score, cov, bump };
    const base = Math.min(5, Math.max(1, Math.ceil(score / STEP)));
    const lv = Math.min(5, base + (bump ? 1 : 0));
    const edge = [20, 40, 60, 80].some((e) => Math.abs(score - e) < EDGE);
    return { lv, base, score, cov, bump, edge };
  }

  function board(cases, D) {
    const n1 = (v) => v.toFixed(1);
    return cases.presidents.map((p) => {
      const r = judge(p, D), L = LEVELS[r.lv];
      const lines = [];
      if (r.lv === 0) {
        lines.push(el('li', {}, r.why));
        if (r.score !== null && r.score !== undefined) lines.push(el('li', {}, '중간 참고값 ' + n1(r.score) + '점 (자료 ' + Math.round(r.cov) + '%)'));
      } else {
        lines.push(el('li', {}, '기본 ' + n1(r.score) + '점 → Lv.' + r.base));
        if (r.bump) lines.push(el('li', { class: 'up' }, '+1 재임 중 부패 범죄 유죄 확정'));
        if (r.edge) lines.push(el('li', { class: 'edge' }, '경계 근처 (구간 경계에서 2점 안)'));
      }
      return el('article', { class: 'judge lv' + r.lv },
        el('div', { class: 'judge-who' },
          el('img', { src: 'assets/img/p/' + p.img + '.png', alt: '', width: 32, height: 32 }),
          el('b', {}, p.name), el('span', {}, p.term)),
        el('div', { class: 'judge-pic' }, pic(r.lv, r.lv === 0 ? 6 : 4)),
        el('div', { class: 'judge-lv' },
          el('b', {}, L.name), el('span', { class: 'dex-warn', style: `background:${L.wbg};color:${L.wfg}` }, L.warn)),
        el('ul', {}, ...lines));
    });
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const box = document.getElementById('dex');
    if (box) box.replaceChildren(...LEVELS.map((_, i) => card(i)));
    const out = document.getElementById('judges');
    if (!out) return;
    try {
      const [D, cases] = await Promise.all([window.JK.data(), fetch('data/cases.json', { cache: 'no-cache' }).then((r) => r.json())]);
      out.replaceChildren(...board(cases, D));
      if (!D.indicators.vdem_exec) out.prepend(el('p', { class: 'soon-box', style: 'grid-column:1/-1' }, 'V-Dem 자료를 다음 자동 갱신 때 받아 옵니다. 그 전까지는 모두 \'?\'로 보입니다.'));
    } catch (e) {
      out.replaceChildren(el('p', { class: 'soon-box' }, '판정을 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'));
      console.error(e);
    }
  });
})();
