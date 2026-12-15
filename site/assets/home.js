// 홈: 조각보 태극기(아직 빈 조각) + 지금 지표 카드
(function () {
  const { el, num, data } = window.JK;

  // 태극기 60×40 칸. 국기 작도법(가로:세로 3:2, 태극 지름 = 세로의 1/2, 괘 위치·크기 비율)을 칸에 옮김
  function flag() {
    const box = document.getElementById('flag');
    const W = 60, H = 40, cx = 30, cy = 20, R = H / 4, s13 = Math.sqrt(13);
    const d = [3 / s13, 2 / s13], d2 = [3 / s13, -2 / s13];
    const tri = [
      { dir: [-d[0], -d[1]], bars: [1, 1, 1] },   // 건
      { dir: [d[0], d[1]], bars: [0, 0, 0] },     // 곤
      { dir: [d2[0], d2[1]], bars: [0, 1, 0] },   // 감
      { dir: [-d2[0], -d2[1]], bars: [1, 0, 1] }  // 리
    ];
    const colors = { w: '#FFFFFF', r: '#CD2E3A', b: '#0047A0', k: '#1B1B2F' };
    const frag = document.createDocumentFragment();
    for (let gy = 0; gy < H; gy++) {
      for (let gx = 0; gx < W; gx++) {
        const px = gx + 0.5 - cx, py = gy + 0.5 - cy;
        let col = 'w';
        if (px * px + py * py < R * R) {
          const s = (3 * py - 2 * px) / s13;
          const lx = px + d[0] * R / 2, ly = py + d[1] * R / 2;
          const rx = px - d[0] * R / 2, ry = py - d[1] * R / 2;
          const inL = lx * lx + ly * ly < R * R / 4, inR = rx * rx + ry * ry < R * R / 4;
          col = ((s < 0 && !inR) || inL) ? 'r' : 'b';
        } else {
          for (const t of tri) {
            const tx = px - t.dir[0] * 11 * H / 24, ty = py - t.dir[1] * 11 * H / 24;
            const a = tx * t.dir[0] + ty * t.dir[1], b = -tx * t.dir[1] + ty * t.dir[0];
            if (Math.abs(b) > H / 8) continue;
            for (let k = 0; k < 3; k++) {
              if (Math.abs(a - (k - 1) * H / 16) < H / 48 && (t.bars[k] || Math.abs(b) > 0.6)) col = 'k';
            }
          }
        }
        // 아직 채워진 조각이 없으므로 모두 옅게
        frag.append(el('div', { style: 'background:' + colors[col] + ';opacity:.22' }));
      }
    }
    box.append(frag);
  }

  const CARDS = [
    { id: 'gdp', title: '경제 · 실질 GDP 성장률', shadow: '#CD2E3A' },
    { id: 'mfg', title: '산업 · 제조업 실질 성장률', shadow: '#2E8B57' },
    { id: 'house_sale', title: '주거 · 실질 집값', shadow: '#0047A0' },
    { id: 'emp', title: '일자리 · 고용률(15세 이상)', shadow: '#F2B705' },
    { id: 'cpi_ti', title: '부패 · 부패인식지수', shadow: '#1B1B2F' }
  ];

  async function quick() {
    const box = document.getElementById('quick');
    try {
      const d = await data();
      const cur = d.governments[d.governments.length - 1];
      box.replaceChildren(...CARDS.map((c) => {
        const ind = d.indicators[c.id];
        if (!ind) return null;
        let title, big, sub;
        if (ind.latest) {
          title = c.title + ' (' + ind.latest.label + ')';
          big = num(ind.latest.value, ind.unit, false, ind.unit === '점' ? 0 : 1);
          sub = ind.latest.gap !== null ? 'OECD 평균보다 ' + num(ind.latest.gap, ind.unitD, true) : (ind.src.split(' ')[0] + ' ' + ind.src.split(' ')[1]);
        } else {
          const g = ind.values.g0[cur.name];
          title = c.title + ' (현 정부 연평균)';
          big = g ? num(g[0], ind.unit, true) : '–';
          sub = cur.start.slice(0, 7).replace('-', '.') + '~ · 물가를 뺀 KB 전국 지수';
        }
        return el('a', { class: 'qcard', href: 'indicators.html#' + c.id, style: 'box-shadow:6px 6px 0 ' + c.shadow },
          el('span', { class: 'muted', style: 'font-size:13px' }, title),
          el('span', { class: 'big' }, big),
          el('span', { class: 'small muted' }, sub));
      }).filter(Boolean));
      document.getElementById('asof').textContent = '기준일 ' + d.asOf + ' · 출처: 한국은행 ECOS, 세계은행, 국제투명성기구';
    } catch (e) {
      box.replaceChildren(el('p', { class: 'soon-box' }, '지표를 불러오지 못했습니다. 잠시 뒤 다시 열어 주세요.'));
      console.error(e);
    }
  }

  document.addEventListener('DOMContentLoaded', () => { flag(); quick(); });
})();
