// 홈: 조각보 태극기(남긴 조각만큼 채움) + 바람 남기기 + 지금 지표 카드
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
        frag.append(el('div', { style: 'background:' + colors[col], 'data-i': gy * W + gx }));
      }
    }
    box.append(frag);
  }

  // 조각이 들어갈 칸 순서: 태극기 전체에 고르게 퍼지도록 정해진 순서로 섞음 (모든 방문자에게 같음)
  const ORDER = (() => {
    const a = Array.from({ length: 2400 }, (_, i) => i);
    let t = 20250815;
    const rnd = () => { t = (t + 0x6D2B79F5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  })();
  const PIECE_OF = new Map(ORDER.map((cell, r) => [cell, r + 1]));   // 칸 → 조각 번호

  // 사람 확인(Turnstile) 통과증: 남기기와 신고가 함께 씀 (한 번 쓰면 새로 받음)
  const TS = { token: '', widget: null, onChange: () => {} };
  const useToken = () => { const t = TS.token; TS.token = ''; if (TS.widget !== null && window.turnstile) window.turnstile.reset(TS.widget); TS.onChange(); return t; };

  // 신고 버튼: 공개된 글 옆에 붙음
  function reportButton(id) {
    const b = el('button', { type: 'button', class: 'report', title: id + '번 조각 신고' }, '신고');
    b.addEventListener('click', async () => {
      if (!TS.token) { b.textContent = '잠시 뒤 다시 눌러 주세요'; return; }
      b.disabled = true; b.textContent = '보내는 중…';
      try {
        const r = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, token: useToken() }) });
        const out = await r.json();
        b.textContent = !r.ok ? (out.error || '보내지 못했어요') : out.hidden ? '신고가 모여 가려졌어요' : '신고했어요 · 3번 모이면 가려져요';
      } catch { b.textContent = '보내지 못했어요'; b.disabled = false; }
    });
    return b;
  }

  function paint(P) {
    const cells = document.getElementById('flag').children;
    const hidden = new Set(P.hidden);
    for (let r = 0; r < ORDER.length; r++) {
      const id = r + 1, on = id <= P.lastId && !hidden.has(id);
      cells[ORDER[r]].classList.toggle('on', on);
    }
    document.getElementById('flag-count').textContent = '조각 ' + Math.min(P.total, 2400).toLocaleString() + ' / 2,400' + (P.total >= 2400 ? ' · 완성!' : '');
  }

  async function showPiece(cell) {
    const view = document.getElementById('piece-view');
    const id = PIECE_OF.get(cell);
    if (!document.getElementById('flag').children[cell].classList.contains('on')) { view.textContent = '아직 비어 있는 칸이에요'; return; }
    view.textContent = id + '번 조각 불러오는 중…';
    try {
      const r = await (await fetch('/api/piece?id=' + id)).json();
      view.replaceChildren(...(r.state === 'approved'
        ? [el('b', {}, id + '번 조각 · ' + r.at + ' '), '“' + r.text + '” ', r.reportable ? reportButton(id) : '']
        : [el('b', {}, id + '번 조각 '), r.state === 'pending' ? '· 확인 중인 바람이에요' + (r.why === '곧 공개' ? ' (10분 안에 공개돼요)' : r.why ? ' (' + r.why + ')' : '') : r.state === 'reported' ? '· 신고가 모여 잠시 가려진 바람이에요' : '· 볼 수 없는 조각이에요']));
    } catch { view.textContent = '조각을 불러오지 못했어요'; }
  }

  function drawWords(P) {
    const box = document.getElementById('words');
    if (!P.words.length) { box.replaceChildren(el('p', { class: 'small muted', style: 'margin:0' }, '아직 공개된 바람이 없어요. 첫 조각을 이어 주세요!')); return; }
    const max = P.words[0][1], min = P.words[P.words.length - 1][1];
    const COL = ['#CD2E3A', '#0047A0', '#1B1B2F', '#2E8B57', '#B8860B'];
    box.replaceChildren(...P.words.map(([w, n], i) => el('span', {
      title: w + ' · ' + n + '번',
      style: 'font-size:' + Math.round(14 + (max === min ? 10 : (n - min) / (max - min) * 22)) + 'px;color:' + COL[i % COL.length]
    }, w)));
    document.getElementById('recent').replaceChildren(...P.approved.slice(0, 8).map((x) =>
      el('li', {}, el('span', { class: 'small muted' }, x.id + '번 · ' + x.at, ' ', reportButton(x.id)), el('span', {}, x.text))));
  }

  // 바람 남기기
  async function wish() {
    const form = document.getElementById('wish-form'), ta = document.getElementById('wish'),
      send = document.getElementById('wish-send'), msg = document.getElementById('wish-msg'),
      count = document.getElementById('wish-count');
    let cfg, P;
    try {
      const r = await fetch('/api/config');
      cfg = await r.json();
      if (!r.ok || !cfg.ready) throw new Error('not ready');
      P = await (await fetch('/api/pieces')).json();
    } catch {
      msg.replaceChildren(el('b', {}, '준비 중'), ' · 저장 서버와 스팸 방지를 갖춘 뒤 열려요');
      document.getElementById('words').replaceChildren(el('p', { class: 'small muted', style: 'margin:0' }, '조각이 모이면 많이 나온 낱말을 크게 보여 줘요'));
      return;
    }
    paint(P); drawWords(P);
    document.getElementById('flag').addEventListener('click', (e) => { const i = e.target.dataset && e.target.dataset.i; if (i !== undefined) showPiece(Number(i)); });

    ta.disabled = false; ta.maxLength = cfg.maxLen;
    const upd = () => { count.textContent = ta.value.length + ' / ' + cfg.maxLen; send.disabled = ta.value.trim().length < 2 || !TS.token; };
    TS.onChange = upd;
    ta.addEventListener('input', upd);
    msg.textContent = '';

    // 사람 확인 (Cloudflare Turnstile): 필요할 때만 확인 창이 보임
    const sc = document.createElement('script');
    sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    sc.async = true;
    sc.onload = () => {
      TS.widget = window.turnstile.render('#ts', {
        sitekey: cfg.sitekey, language: 'ko', appearance: 'interaction-only',
        callback: (t) => { TS.token = t; upd(); },
        'expired-callback': () => { TS.token = ''; upd(); },
        'error-callback': () => { TS.token = ''; upd(); msg.textContent = '사람 확인을 불러오지 못했어요. 새로고침해 주세요.'; }
      });
    };
    sc.onerror = () => { msg.textContent = '사람 확인을 불러오지 못했어요. 새로고침해 주세요.'; };
    document.head.append(sc);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (send.disabled) return;
      send.disabled = true; msg.textContent = '보내는 중…';
      try {
        const r = await fetch('/api/pieces', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ text: ta.value, token: useToken() }) });
        const out = await r.json();
        if (!r.ok) { msg.textContent = out.error || '보내지 못했어요.'; }
        else {
          msg.replaceChildren(el('b', {}, out.id + '번 조각'), out.status === 'approved'
            ? '이 이어졌어요! 바람이 바로 공개됐어요 · 오늘 남은 횟수 ' + out.left + '번'
            : '이 이어졌어요! 정치인·정당 이름이나 강한 표현이 있어 확인 뒤 공개돼요 · 오늘 남은 횟수 ' + out.left + '번');
          ta.value = '';
          P = await (await fetch('/api/pieces', { cache: 'no-store' })).json();
          paint(P); drawWords(P);
        }
      } catch { msg.textContent = '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.'; }
      upd();
    });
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
      box.replaceChildren(el('p', { class: 'soon-box' }, '지표를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.'));
      console.error(e);
    }
  }

  document.addEventListener('DOMContentLoaded', () => { flag(); quick(); wish(); });
})();
