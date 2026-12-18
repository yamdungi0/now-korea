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
  const EGG = [
    '..........', '...oooo...', '..owwwwo..', '.owwwwwwo.', '.owwgwwwo.',
    '.owwwwwwo.', '.owwwggwo.', '.owwwwwwo.', '..oooooo..', '..........'
  ];
  const LEVELS = [
    { name: '판단 보류', score: '판결 전', warn: '보류', wbg: '#9A9488', wfg: '#1B1B2F', look: '알',
      title: '점수를 매기지 않은 시기', text: '판결이 아직 나오지 않았거나 기록을 확인하는 중입니다. "부패가 없다"는 뜻이 아닙니다.' },
    { name: 'Lv.1', score: '0~20점', warn: '안전', wbg: '#2E8B57', wfg: '#FFFFFF', look: '초록 새끼 괴물',
      title: '감시가 제대로 작동하는 수준', text: '큰 위험 신호는 없습니다. 부패는 감시가 느슨해질 때 자라므로 계속 지켜봐야 합니다.' },
    { name: 'Lv.2', score: '21~40점', warn: '관심', wbg: '#F2B705', wfg: '#1B1B2F', look: '몸집이 커지고 침을 흘림',
      title: '작은 비리가 되풀이되기 시작한 신호', text: '같은 유형의 비리가 반복되면 관행으로 굳어질 수 있습니다.' },
    { name: 'Lv.3', score: '41~60점', warn: '주의', wbg: '#E8772E', wfg: '#1B1B2F', look: '보라색 · 뿔과 얼룩',
      title: '세금과 인사가 사적으로 쓰일 위험', text: '권력 주변에서 확정된 비리가 늘어난 수준입니다. 예산이 새고 연줄로 자리가 정해질 위험이 커집니다.' },
    { name: 'Lv.4', score: '61~80점', warn: '경고', wbg: '#CD2E3A', wfg: '#FFFFFF', look: '짙은 보라 · 세 번째 눈과 송곳니',
      title: '정책이 공정하게 정해졌는지 의심받는 수준', text: '권력 핵심 가까이에서 부패가 확인된 시기입니다. 정책과 예산 결정 전체의 신뢰가 흔들립니다.' },
    { name: 'Lv.5', score: '81~100점', warn: '위험', wbg: '#0D0D1A', wfg: '#FF2E3A', look: '검게 물들고 눈이 붉게 빛남',
      title: '나라 운영 전체의 신뢰가 무너질 수 있는 수준', text: '부패가 제도 곳곳에 퍼진 상태입니다. 법이 공정하게 작동한다는 믿음과 국제 신인도가 약해집니다.' }
  ];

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

  function card(lv) {
    const L = LEVELS[lv];
    // Lv.1 은 작게, 단계가 오를수록 크게
    const pic = lv === 0
      ? svg(EGG, { o: '#1B1B2F', w: '#FFFFFF', g: '#7ED957' }, '판단 보류 알', 9)
      : svg(MAP, palette(lv), L.name + ' 괴물: ' + L.look, [0, 5, 6, 7, 8, 9][lv]);
    return el('article', { class: 'dex-card' },
      el('div', { class: 'dex-pic' }, pic),
      el('div', { class: 'dex-meta' },
        el('div', { class: 'dex-top' },
          el('b', {}, L.name),
          el('span', { class: 'dex-warn', style: `background:${L.wbg};color:${L.wfg}` }, L.warn)),
        el('div', { class: 'small muted' }, L.score + ' · ' + L.look),
        el('div', { class: 'dex-title' }, L.title),
        el('p', {}, L.text)));
  }

  document.addEventListener('DOMContentLoaded', () => {
    const box = document.getElementById('dex');
    if (box) box.replaceChildren(...LEVELS.map((_, i) => card(i)));
  });
})();
