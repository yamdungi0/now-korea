// 사건 기록부: 대통령별 주요 사건 (게임 기록부 느낌, 움직임 없음)
(function () {
  const { el } = window.JK;
  const STATUS = {
    guilty: ['유죄 확정', 'st-guilty'],
    acquitted: ['무죄 확정', 'st-acq'],
    dropped: ['불기소', 'st-drop'],
    noprosecution: ['공소권 없음', 'st-none'],
    trial: ['재판 중', 'st-trial'],
    suspended: ['재판 중지', 'st-susp'],
    decided: ['헌재 결정', 'st-dec']
  };
  const KIND = { corruption: ['부패 범죄', 'k-cor'], constitution: ['헌정·법치', 'k-con'], other: ['기타', 'k-oth'] };
  let DATA = null, pick = 0;

  function tally(cases) {
    const t = {};
    cases.forEach((c) => { t[c.status] = (t[c.status] || 0) + 1; });
    return t;
  }

  function card(c) {
    const [sLabel, sClass] = STATUS[c.status] || [c.status, ''];
    const [kLabel, kClass] = KIND[c.kind] || ['기타', 'k-oth'];
    return el('article', { class: 'case-card ' + sClass },
      el('div', { class: 'case-top' },
        el('span', { class: 'case-status ' + sClass }, sLabel),
        el('span', { class: 'case-kind ' + kClass }, kLabel),
        el('span', { class: 'case-date' }, c.date || '')),
      el('h4', { class: 'case-title' }, c.title),
      c.charges ? el('div', { class: 'case-charges' }, '혐의 · ', el('b', {}, c.charges)) : null,
      el('p', { class: 'case-detail' }, c.detail),
      el('div', { class: 'case-src' }, '출처 ',
        (c.src || []).flatMap(([t, u], i) => [i ? ' · ' : '', el('a', { href: u, rel: 'noopener noreferrer', target: '_blank' }, t)])));
  }

  function render() {
    const p = DATA.presidents[pick];
    document.querySelectorAll('.case-pick').forEach((b, i) => b.setAttribute('aria-pressed', i === pick ? 'true' : 'false'));
    const t = tally(p.cases);
    const stats = el('div', { class: 'case-stats' },
      Object.keys(STATUS).filter((k) => t[k]).map((k) => el('span', { class: 'stat ' + STATUS[k][1] }, STATUS[k][0] + ' ', el('b', {}, t[k]))));
    const body = p.cases.length
      ? el('div', { class: 'case-list' }, p.cases.map(card))
      : el('div', { class: 'case-empty' }, el('b', {}, '대통령 본인의 확정판결·기소 기록이 없습니다.'),
          el('span', {}, ' 빠진 기록이 있다면 정정 요청으로 알려 주세요.'));
    document.getElementById('case-view').replaceChildren(
      el('div', { class: 'case-head' },
        el('img', { src: 'assets/img/p/' + p.img + '.png', alt: '', width: 64, height: 64 }),
        el('div', {}, el('h3', {}, p.name, el('span', { class: 'case-term' }, ' ' + p.term)),
          p.cases.length ? stats : null)),
      p.note ? el('p', { class: 'case-note' }, p.note) : null,
      body);
  }

  document.addEventListener('DOMContentLoaded', async () => {
    const box = document.getElementById('cases');
    if (!box) return;
    try {
      const r = await fetch('data/cases.json', { cache: 'no-cache' });
      DATA = await r.json();
    } catch (e) {
      box.replaceChildren(el('p', { class: 'soon-box' }, '사건 기록을 불러오지 못했습니다.'));
      return;
    }
    document.getElementById('case-asof').textContent = '기준일 ' + DATA.asOf + ' · ' + DATA.note;
    const picker = el('div', { class: 'case-picker', role: 'group', 'aria-label': '대통령 고르기' },
      DATA.presidents.map((p, i) => el('button', {
        type: 'button', class: 'case-pick', 'aria-pressed': 'false',
        onclick: () => { pick = i; render(); }
      }, el('img', { src: 'assets/img/p/' + p.img + '.png', alt: '', width: 40, height: 40 }),
        el('span', {}, p.name),
        el('small', {}, p.cases.length ? p.cases.length + '건' : '기록 없음'))));
    box.replaceChildren(picker, el('div', { id: 'case-view' }));
    render();
  });
})();
