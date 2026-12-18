// 공통: 데이터 읽기, 숫자 모양, 첫 화면 당부 팝업
window.JK = (function () {
  let cache = null;
  async function data() {
    if (!cache) {
      const r = await fetch('data/data.json', { cache: 'no-cache' });
      if (!r.ok) throw new Error('data.json을 읽지 못했습니다 (' + r.status + ')');
      cache = await r.json();
    }
    return cache;
  }
  // 부호 붙은 숫자: 마이너스는 진짜 빼기표(−)로
  function num(v, unit, signed, dec) {
    if (v === null || v === undefined) return '–';
    const d = dec === undefined ? 2 : dec;
    const sign = v < 0 ? '−' : (signed && v > 0 ? '+' : '');
    return sign + Math.abs(v).toFixed(d) + unit;
  }
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === 'class') e.className = v;
      else if (k === 'style') e.style.cssText = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (v !== false && v !== null && v !== undefined) e.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : String(k));
    return e;
  }
  // 첫 방문 때 한 번만 당부 팝업
  function intro() {
    const m = document.getElementById('intro');
    if (!m) return;
    let seen = false;
    try { seen = localStorage.getItem('jk-intro') === '1'; } catch (e) { /* 저장 불가한 브라우저 */ }
    const close = () => { m.hidden = true; try { localStorage.setItem('jk-intro', '1'); } catch (e) {} };
    m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', close));
    m.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    document.querySelectorAll('[data-open-intro]').forEach((b) => b.addEventListener('click', () => { m.hidden = false; m.querySelector('button').focus(); }));
    if (!seen) { m.hidden = false; m.querySelector('button').focus(); }
  }
  // 큰글씨 모드: 글씨·버튼을 키우고 핵심만 보여 줌 (부모님 세대용) · 브라우저에 기억
  const isBig = () => document.documentElement.classList.contains('big');
  function setBig(on) {
    document.documentElement.classList.toggle('big', on);
    try { localStorage.setItem('jk-big', on ? '1' : '0'); } catch (e) {}
    document.querySelectorAll('.big-toggle').forEach((b) => b.setAttribute('aria-pressed', String(on)));
    document.dispatchEvent(new CustomEvent('jk-big', { detail: on }));
  }
  function bigToggle() {
    const logo = document.querySelector('.site-head .logo');
    if (!logo) return;
    const b = el('button', { type: 'button', class: 'big-toggle', 'aria-pressed': String(isBig()), title: '글씨를 크게, 화면을 단순하게' },
      el('span', { class: 'knob', 'aria-hidden': 'true' }), '큰글씨');
    b.addEventListener('click', () => setBig(!isBig()));
    logo.after(b);
    document.querySelectorAll('[data-big-on]').forEach((x) => x.addEventListener('click', () => setBig(true)));
    document.querySelectorAll('[data-big-off]').forEach((x) => x.addEventListener('click', () => { setBig(false); window.scrollTo(0, 0); }));
  }
  // 문의·정정 요청 이메일: 주소가 생기면 아래 따옴표 안에만 적으면 모든 페이지에 나옵니다
  const CONTACT = 'yamdungi0@gmail.com';
  function contact() {
    document.querySelectorAll('[data-contact]').forEach((s) => {
      if (!CONTACT) { s.textContent = '이메일 준비 중'; return; }
      s.replaceChildren(el('a', { href: 'mailto:' + CONTACT }, CONTACT));
    });
  }
  document.addEventListener('DOMContentLoaded', bigToggle);
  document.addEventListener('DOMContentLoaded', intro);
  document.addEventListener('DOMContentLoaded', contact);
  return { data, num, el, isBig, setBig };
})();
