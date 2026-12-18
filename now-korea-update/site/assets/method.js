// 계산 방법 페이지: 지표별 출처 표를 data.json 에서 자동으로 만듦
(function () {
  const { el, data } = window.JK;
  const ORDER = ['경제', '산업', '주거·부동산', '일자리', '부패'];
  document.addEventListener('DOMContentLoaded', async () => {
    const body = document.querySelector('#src-table tbody');
    try {
      const d = await data();
      const rows = Object.values(d.indicators).sort((a, b) => ORDER.indexOf(a.tab) - ORDER.indexOf(b.tab));
      body.replaceChildren(...rows.map((i) => {
        const years = Object.keys((i.series && i.series.kor) || {});
        const span = years.length ? years[0] + '~' + years[years.length - 1] : '–';
        return el('tr', {},
          el('td', {}, i.tab), el('td', {}, el('b', {}, i.chip)), el('td', {}, i.src),
          el('td', {}, span), el('td', {}, i.srcD || '없음'), el('td', {}, i.lag + '년'));
      }));
      document.getElementById('src-asof').textContent = '숫자 파일 기준일 ' + d.asOf + ' · 지표 ' + rows.length + '개';
    } catch (e) {
      body.replaceChildren(el('tr', {}, el('td', { colspan: 6 }, '표를 불러오지 못했습니다.')));
      console.error(e);
    }
  });
})();
