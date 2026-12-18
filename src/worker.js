// 지금 한국은? — 조각보 태극기 서버
// 화면 파일(site/)은 Cloudflare가 그대로 보내고, /api/ 로 오는 요청만 여기서 처리합니다.
//
// 필요한 설정 (wrangler.jsonc / 대시보드)
//   DB                 D1 데이터베이스 연결
//   TURNSTILE_SITEKEY  Turnstile 공개 키 (wrangler.jsonc vars)
//   TURNSTILE_SECRET   Turnstile 비밀 키 (대시보드 비밀값)
//   HASH_SALT          하루 3번 제한용 비밀 소금 (대시보드 비밀값, 아무 긴 문자열)
//
// 글 상태 (pieces.status)
//   approved  공개          pending  확인 대기 (필터가 애매하다고 본 글)
//   reported  신고로 가림   hidden   운영자가 숨김 (태극기 칸도 비움)
//   kept      운영자가 확인하고 다시 공개 (더는 신고로 가려지지 않음)

const MAX_LEN = 100;
const DAILY_LIMIT = 3;
const DAILY_TOTAL = 500;          // 하루 전체 상한: 누가 몰래 대량으로 보내도 태극기가 하루에 다 채워지지 않게
const FLAG_CELLS = 2400;          // 60 × 40 칸
const ALLOWED_COUNTRIES = ['KR'];  // 남길 수 있는 나라 (읽기는 모두 가능)
const REPORT_HIDE = 3;            // 서로 다른 사람 3명이 신고하면 가림
const REPORT_DAILY = 10;          // 한 사람이 하루에 신고할 수 있는 횟수
const CACHE_SECONDS = 30;          // 조회 결과를 30초 동안 재사용 → DB 읽기 줄이기
// 낱말 세기에서 뺄 실명 (대통령). 다른 실명은 검토 단계에서 숨김
const NAMES = ['이승만', '윤보선', '장면', '박정희', '최규하', '전두환', '노태우', '김영삼', '김대중', '노무현', '이명박', '박근혜', '문재인', '윤석열', '이재명'];

// ── 거르기 ─────────────────────────────────────────────────────────────
// 세 단계: 거절(욕설·멸칭) / 확인 대기(처벌 요구·정치인·정당 이름) / 바로 공개(나머지)
// 진영과 상관없이 같은 목록을 씀. 목록을 고치면 10분마다 도는 자동 점검이 대기 글에도 다시 적용함.
const REJECT_SWEAR = ['시발', '시벌', '시팔', '시펄', '병신', '븅신', '빙신', '등신', '좆', '좃같', '존나', '존내', '개새끼', '개새기', '개색기', '개색히', '개세끼',
  '니미', '느금', '엠창', '애미', '지랄', '염병', '닥쳐', '미친놈', '미친년', '미친새', '샹놈', '샹년', '상년', '호로새', '후레자식'];
const REJECT_SLUR = ['빨갱이', '좌빨', '좌좀', '수꼴', '수구꼴통', '토착왜구', '대깨문', '대깨윤', '대깨명', '틀딱', '한남충', '김치녀', '김치남', '된장녀',
  '맘충', '급식충', '일베충', '꼴페미', '페미년', '짱깨', '쪽바리', '똥남아', '전라디언', '기레기', '국개의원', '견찰', '검새', '판새', '개독', '머가리'];
const HOLD_WORDS = ['홍어', '개딸', '일베', '메갈', '종북', '친일파', '매국', '극우', '극좌', '쓰레기', '사형', '처형', '총살', '교수형', '구속', '감옥', '감방',
  '탄핵', '하야', '퇴진', '척결', '처단', '박멸', '숙청', '죽어', '죽여', '죽이', '뒤져', '꺼져', '몰아내', '졸라', '새끼',
  '민주당', '국민의힘', '국힘', '조국혁신당', '혁신당', '개혁신당', '진보당', '정의당', '더불어'];
const REJECT_JAMO = ['ㅅㅂ', 'ㅆㅂ', 'ㅂㅅ', 'ㅄ', 'ㅈㄴ', 'ㅈㄹ', 'ㄱㅅㄲ', 'ㅁㅊ', 'ㄷㅊ'];   // 초성만 쓴 욕
const REJECT_LATIN = ['fuck', 'shit', 'bitch', 'sibal', 'ssibal', 'tlqkf', 'qudtls', 'whssk', 'wlfkf'];
const ALLOW = ['시발점', '시발역', '시발택시'];   // 멀쩡한 말

const CHO = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ', JUNG = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const PLAIN = { 'ㄲ': 'ㄱ', 'ㄸ': 'ㄷ', 'ㅃ': 'ㅂ', 'ㅆ': 'ㅅ', 'ㅉ': 'ㅈ' }, VOW = { 'ㅢ': 'ㅣ', 'ㅟ': 'ㅣ' };
// 낱자를 붙여 쓴 것(ㅆㅣ발)은 글자로 합치고, 된소리·비슷한 모음은 기본형으로 (씨발·씌발·쒸발 → 시발)
function plainSyllables(word) {
  let out = '';
  for (let i = 0; i < word.length; i++) {
    let c = word[i];
    const ci = CHO.indexOf(c), vi = i + 1 < word.length ? JUNG.indexOf(word[i + 1]) : -1;
    if (ci >= 0 && vi >= 0) { c = String.fromCharCode(0xAC00 + (ci * 21 + vi) * 28); i++; }
    const code = c.charCodeAt(0) - 0xAC00;
    if (code >= 0 && code < 11172) {
      let cho = CHO[Math.floor(code / 588)], jung = JUNG[Math.floor((code % 588) / 28)];
      cho = PLAIN[cho] || cho; jung = VOW[jung] || jung;
      c = String.fromCharCode(0xAC00 + (CHO.indexOf(cho) * 21 + JUNG.indexOf(jung)) * 28 + (code % 28));
    }
    out += c;
  }
  return out;
}
const plainList = (list) => list.map(plainSyllables);
const P_SWEAR = plainList(REJECT_SWEAR), P_SLUR = plainList(REJECT_SLUR), P_HOLD = plainList(HOLD_WORDS), P_NAMES = plainList(NAMES);

// 한 낱말 안에서 찾으면 확실(거절), 띄어쓰기를 지워야만 찾으면 피하려 한 것일 수 있음(확인 대기)
function findIn(text, list) {
  let t = text;
  for (const w of ALLOW) t = t.split(w).join(' ');
  const tokens = t.split(/\s+/).map((w) => plainSyllables(w.replace(/[^가-힣ㄱ-ㅎㅏ-ㅣ0-9a-z]/gi, '').replace(/[0-9]/g, ''))).filter(Boolean);
  if (tokens.some((w) => list.some((b) => w.includes(b)))) return 'word';
  // 띄어 쓴 욕(씨 발): 낱말이 시작하는 자리에서 시작하는 것만 셈 (도시 발전 × / 시 발 ○)
  let joined = '', starts = new Set();
  for (const w of tokens) { starts.add(joined.length); joined += w; }
  for (const b of list) {
    for (let i = joined.indexOf(b); i >= 0; i = joined.indexOf(b, i + 1)) if (starts.has(i)) return 'spaced';
  }
  return null;
}

// 결과: { reject: '안내 문구' } · { hold: '까닭' } · {}
function classify(text) {
  if (text.length < 2) return { reject: '두 글자 이상 적어 주세요.' };
  if (text.length > MAX_LEN) return { reject: MAX_LEN + '자까지 남길 수 있어요.' };
  if (URL_RE.test(text)) return { reject: '링크는 남길 수 없어요.' };
  if (PHONE_RE.test(text) || EMAIL_RE.test(text)) return { reject: '전화번호나 이메일 같은 개인정보는 남길 수 없어요.' };
  const jamoOnly = text.replace(/[가-힣]+/g, ' ').replace(/[^ㄱ-ㅎㅏ-ㅣ ]/g, '').split(/\s+/).join(' ');
  const latin = text.toLowerCase().replace(/[^a-z]/g, '');
  const swear = findIn(text, P_SWEAR);
  if (swear === 'word' || REJECT_JAMO.some((j) => jamoOnly.includes(j)) || REJECT_LATIN.some((w) => latin.includes(w))) {
    return { reject: '비방이나 욕설 대신 바람을 남겨 주세요.' };
  }
  const slur = findIn(text, P_SLUR);
  if (slur === 'word') return { reject: '누군가를 깎아내리는 말 대신 바람을 남겨 주세요.' };
  if (swear || slur) return { hold: '띄어 쓴 욕설·멸칭일 수 있음' };
  if (findIn(text, P_HOLD)) return { hold: '처벌 요구·정치 표현' };
  if (findIn(text, P_NAMES)) return { hold: '정치인 이름' };
  if ((text.match(/[가-힣]/g) || []).length < 2) return { hold: '한글이 거의 없음' };
  return {};
}

const URL_RE = /(https?:\/\/|www\.|\.(com|net|org|kr|io|me|xyz|co)\b|t\.me\/|open\.kakao)/i;
const PHONE_RE = /(\d{2,3}[-.\s]?\d{3,4}[-.\s]?\d{4})/;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

// 낱말 세기에서 뺄 말
const STOP = new Set(['나라', '우리', '대한민국', '한국', '모두', '함께', '정말', '너무', '많이', '모든', '사람', '사회', '세상', '바랍니다', '좋겠습니다', '좋겠다',
  '바라요', '원해요', '바람', '희망합니다', '기원합니다', '응원합니다', '그런', '이런', '어떤', '앞으로', '항상', '언제나', '다시', '계속', '조금', '아주', '매우', '진짜',
  '위한', '위해', '앞에', '꿈꿀', '같은', '좋은', '많은', '살기', '있는', '없는', '하는', '되는', '이제', '지금', '모두가', '서로']);
// 꾸미는 말·움직임 끝: 떼고 앞부분(명사)만 셈 · 보장되는→보장, 행복한→행복, 평화로운→평화
const ENDINGS = ['되었으면', '됐으면', '되기를', '되도록', '되는', '되고', '되어', '되게', '되길', '됩니다', '돼요', '된', '될',
  '하였으면', '했으면', '하기를', '하도록', '하는', '하고', '하여', '하게', '하길', '합니다', '해요', '한', '할',
  '스러운', '스럽게', '로운', '롭게', '적인', '적으로'].sort((x, y) => y.length - x.length);
// 조사: 받침이 있으면 앞쪽, 없으면 뒤쪽이 붙음 (받침을 보고 뗌 → 정의·아이·민주주의는 그대로)
const JOSA_ANY = ['에서는', '에게서', '까지', '부터', '처럼', '보다', '에서', '에게', '에는', '에도', '만큼', '마다'];   // '도·만·에'는 낱말 끝과 헷갈려(한반도·불만) 떼지 않음
const JOSA_PAIR = [['으로', '로'], ['이랑', '랑'], ['이며', '며'], ['이고', '고'], ['은', '는'], ['이', '가'], ['을', '를'], ['과', '와']];
const KEEP = new Set(['정의', '민주주의', '자본주의', '공산주의', '어린이', '아이', '노인', '청년', '국민', '시민', '경제', '평화', '자유', '미래', '교육', '의료', '나이']);
const NEG = new Set(['없는', '없이', '없고', '없게', '없길', '없기를', '없도록', '없는지', '없었으면', '없으면', '없어요', '없기']);
const hasBatchim = (ch) => { const c = ch.charCodeAt(0) - 0xAC00; return c >= 0 && c < 11172 && c % 28 !== 0; };

function stemOf(w) {
  if (KEEP.has(w)) return w;
  if (w.length >= 3 && /들(이|은|을|과|의|에게|도|만|로)?$/.test(w)) w = w.replace(/들(이|은|을|과|의|에게|도|만|로)?$/, '');   // 아이들이 → 아이
  if (KEEP.has(w)) return w;
  for (const e of ENDINGS) if (w.length - e.length >= 2 && w.endsWith(e)) return w.slice(0, -e.length);
  for (const j of JOSA_ANY) if (w.length - j.length >= 2 && w.endsWith(j)) return KEEP.has(w.slice(0, -j.length)) || !KEEP.has(w) ? w.slice(0, -j.length) : w;
  for (const [after, noAfter] of JOSA_PAIR) {
    for (const j of [after, noAfter]) {
      if (!w.endsWith(j) || w.length - j.length < 1) continue;
      const head = w.slice(0, -j.length), prev = head[head.length - 1];
      if ((j === after) !== hasBatchim(prev) && !(j === '로' && prev && (prev.charCodeAt(0) - 0xAC00) % 28 === 8)) continue;   // 받침 규칙이 안 맞으면 조사가 아님 (ㄹ받침+로는 예외)
      if (head.length >= 2 || KEEP.has(head)) return head;
    }
  }
  return w;
}

function wordsOf(text) {
  const raw = text.split(/[\s,.!?~·…"'“”‘’()\[\]]+/).map((w) => w.replace(/[^가-힣a-zA-Z0-9]/g, '')).filter(Boolean);
  const out = [];
  for (let i = 0; i < raw.length; i++) {
    let w = stemOf(raw[i]);
    // '부패 없는' 처럼 뒤에 '없는'이 오면 한 덩어리로 (뜻이 반대가 되지 않게)
    if (i + 1 < raw.length && NEG.has(raw[i + 1]) && w.length >= 2) { out.push(w + ' 없는'); i++; continue; }
    if (NEG.has(raw[i])) continue;
    const joined = raw[i].match(/^(.{2,})없는$/);   // '걱정없는'
    if (joined) { out.push(stemOf(joined[1]) + ' 없는'); continue; }
    if (/(는|하|되)$/.test(w) && !KEEP.has(w)) continue;   // 갖는·일하처럼 움직임 말은 세지 않음
    out.push(w);
  }
  return out;
}

const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'x-content-type-options': 'nosniff',
    'cache-control': 'no-store',
    ...extra
  }
});

function cleanText(raw) {
  return String(raw || '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

// DB 시각(세계 표준시) → 한국 날짜
const kstDate = (t) => new Date(Date.parse(t.replace(' ', 'T') + 'Z') + 9 * 3600 * 1000).toISOString().slice(0, 10);

function limitKeyOf(ip) {
  if (!ip.includes(':')) return ip;                       // IPv4 그대로
  const full = ip.split('::');                            // IPv6 → 앞 4묶음(/64)
  const head = full[0].split(':').filter(Boolean);
  const tail = full.length > 1 ? full[1].split(':').filter(Boolean) : [];
  const parts = [...head, ...Array(8 - head.length - tail.length).fill('0'), ...tail];
  return parts.slice(0, 4).map((x) => x.toLowerCase().replace(/^0+(?=.)/, '')).join(':') + '::/64';
}

async function sha256hex(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function verifyTurnstile(env, token, ip, host) {
  if (!token || typeof token !== 'string' || token.length > 2048) return false;
  const body = new FormData();
  body.append('secret', env.TURNSTILE_SECRET);
  body.append('response', token);
  if (ip) body.append('remoteip', ip);
  const r = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body });
  const out = await r.json();
  return out.success === true && (!out.hostname || out.hostname === host);
}

function topWords(texts, limit = 18) {
  const count = new Map();
  for (const t of texts) {
    const seen = new Set();
    for (const w of wordsOf(t)) {
      if (w.length < 2 || STOP.has(w) || /^\d+$/.test(w) || seen.has(w) || NAMES.some((n) => w.includes(n))) continue;
      seen.add(w);                                   // 한 사람 글에서는 한 번만 셈
      count.set(w, (count.get(w) || 0) + 1);
    }
  }
  return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}

// GET /api/pieces — 태극기 채우기에 필요한 것만 (DB 읽기를 적게: 인덱스로 수백 줄 이내)
//   조각 번호 id 는 칸 (id-1) % 2400 에 들어감. 숨긴 조각의 칸은 비워 둠.
let MEMO = null;   // 같은 서버 안에서 30초 동안 재사용
let LAST_SWEEP = 0; // 자동 점검: Cron 외에도 목록을 볼 때 10분에 한 번
async function listPieces(env) {
  if (MEMO && Date.now() - MEMO.t < CACHE_SECONDS * 1000) return MEMO.data;
  const [last, hidden, approved] = await Promise.all([
    env.DB.prepare('SELECT MAX(id) AS n FROM pieces').first(),
    env.DB.prepare("SELECT id FROM pieces WHERE status = 'hidden' ORDER BY id DESC LIMIT 2400").all(),
    env.DB.prepare("SELECT id, text, created_at FROM pieces WHERE status IN ('approved', 'kept') ORDER BY id DESC LIMIT 200").all()
  ]);
  const lastId = (last && last.n) || 0;
  const hiddenIds = hidden.results.map((r) => r.id);
  const data = {
    lastId,
    total: lastId - hiddenIds.length,
    cells: FLAG_CELLS,
    hidden: hiddenIds,
    approved: approved.results.map((r) => ({ id: r.id, text: r.text, at: kstDate(r.created_at) })),
    words: topWords(approved.results.map((r) => r.text))
  };
  MEMO = { t: Date.now(), data };
  return data;
}

// GET /api/piece?id=123 — 조각 하나 (공개된 글만)
async function onePiece(env, id) {
  if (!Number.isInteger(id) || id < 1) return json({ error: '조각 번호가 올바르지 않아요.' }, 400);
  const r = await env.DB.prepare('SELECT id, text, status, created_at FROM pieces WHERE id = ?').bind(id).first();
  if (!r || r.status === 'hidden') return json({ id, state: 'none' }, 404);
  if (r.status === 'reported') return json({ id, state: 'reported', at: kstDate(r.created_at) });
  if (r.status !== 'approved' && r.status !== 'kept') {
    // 확인 중인 까닭 (글 내용은 내보내지 않고 분류만)
    const v = classify(r.text);
    return json({ id, state: 'pending', at: kstDate(r.created_at), why: v.hold || (v.reject ? '부적절한 표현' : '곧 공개') });
  }
  return json({ id, state: 'approved', text: r.text, at: kstDate(r.created_at), reportable: r.status === 'approved' }, 200, { 'cache-control': 'public, max-age=60' });
}

// 남기기·신고 공통: 우리 사이트에서, 한국에서, 사람이 보낸 JSON 인지 확인
async function readRequest(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return { error: json({ error: '다른 사이트에서는 보낼 수 없어요.' }, 403) };
  const country = (request.cf && request.cf.country) || 'XX';
  if (!ALLOWED_COUNTRIES.includes(country)) {
    return { error: json({ error: '한국에서만 남길 수 있어요. 해외에서 보내는 응원(무궁화 조각보)은 준비 중이에요.' }, 403) };
  }
  if (!(request.headers.get('content-type') || '').includes('application/json')) return { error: json({ error: '잘못된 요청이에요.' }, 415) };
  if (Number(request.headers.get('content-length') || 0) > 4000) return { error: json({ error: '보낸 내용이 너무 길어요.' }, 413) };
  const raw = await request.text();
  if (raw.length > 4000) return { error: json({ error: '보낸 내용이 너무 길어요.' }, 413) };
  let body;
  try { body = JSON.parse(raw); } catch { return { error: json({ error: '잘못된 요청이에요.' }, 400) }; }
  if (!body || typeof body !== 'object') return { error: json({ error: '잘못된 요청이에요.' }, 400) };
  const ip = request.headers.get('cf-connecting-ip') || '';
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);   // 한국 날짜
  return { url, country, body, ip, day };
}

const bump = (env, day, key) => env.DB.prepare(
  'INSERT INTO daily_limits (day, key, n) VALUES (?, ?, 1) ON CONFLICT(day, key) DO UPDATE SET n = n + 1 RETURNING n'
).bind(day, key).first();

// POST /api/pieces — 바람 한 줄 남기기
async function addPiece(request, env) {
  const q = await readRequest(request, env);
  if (q.error) return q.error;
  const { url, country, body, ip, day } = q;

  const text = cleanText(body.text);
  const verdict = classify(text);
  if (verdict.reject) return json({ error: verdict.reject }, 400);

  if (!(await verifyTurnstile(env, body.token, ip, url.hostname))) {
    return json({ error: '사람 확인이 끝나지 않았어요. 잠시 뒤 다시 눌러 주세요.' }, 400);
  }

  // 하루 3번 제한: IP는 저장하지 않고, 오늘 날짜·비밀 소금과 섞은 해시만 씀
  const key = await sha256hex(limitKeyOf(ip) + '|' + day + '|' + env.HASH_SALT);
  const row = await bump(env, day, key);
  if (row && row.n > DAILY_LIMIT) {
    return json({ error: '오늘은 ' + DAILY_LIMIT + '번 모두 남기셨어요. 내일 다시 찾아 주세요.' }, 429);
  }
  // 한 사람 제한을 넘지 않은 요청만 하루 전체 수에 셈
  const all = await bump(env, day, '*전체*');
  if (all && all.n > DAILY_TOTAL) {
    return json({ error: '오늘은 조각이 많이 모였어요. 내일 다시 이어 주세요.' }, 429);
  }

  const status = verdict.hold ? 'pending' : 'approved';   // 필터를 깨끗이 통과하면 바로 공개
  const saved = await env.DB.prepare(
    'INSERT INTO pieces (text, country, status) VALUES (?, ?, ?) RETURNING id'
  ).bind(text, country, status).first();

  // 이틀 지난 제한 기록은 지움
  await env.DB.prepare("DELETE FROM daily_limits WHERE day < date('now', '-2 days')").run();

  MEMO = null;   // 새 조각이 바로 보이게
  return json({ ok: true, id: saved.id, status, left: Math.max(0, DAILY_LIMIT - (row ? row.n : 1)) }, 201);
}

// 신고 기록 표 (없으면 만듦 — 데이터베이스 콘솔에서 따로 만들 필요 없게)
let REPORTS_READY = false;
async function ensureReports(env) {
  if (REPORTS_READY) return;
  await env.DB.prepare('CREATE TABLE IF NOT EXISTS reports (piece_id INTEGER NOT NULL, key TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT (datetime(\'now\')), PRIMARY KEY (piece_id, key))').run();
  REPORTS_READY = true;
}

// POST /api/report — 공개된 글 신고. 서로 다른 사람 3명이면 가림 (운영자가 다시 살릴 수 있음)
async function reportPiece(request, env) {
  const q = await readRequest(request, env);
  if (q.error) return q.error;
  const { url, body, ip, day } = q;
  const id = Number(body.id);
  if (!Number.isInteger(id) || id < 1) return json({ error: '조각 번호가 올바르지 않아요.' }, 400);
  if (!(await verifyTurnstile(env, body.token, ip, url.hostname))) {
    return json({ error: '사람 확인이 끝나지 않았어요. 잠시 뒤 다시 눌러 주세요.' }, 400);
  }
  const daily = await bump(env, day, await sha256hex('report|' + limitKeyOf(ip) + '|' + day + '|' + env.HASH_SALT));
  if (daily && daily.n > REPORT_DAILY) return json({ error: '오늘은 신고를 많이 하셨어요. 내일 다시 해 주세요.' }, 429);

  const piece = await env.DB.prepare('SELECT status FROM pieces WHERE id = ?').bind(id).first();
  if (!piece || piece.status !== 'approved') return json({ ok: true, hidden: piece && piece.status === 'reported' });

  await ensureReports(env);
  // 같은 사람이 같은 글을 여러 번 신고해도 한 번만 셈 (날짜 없이 섞은 암호 값)
  const who = await sha256hex('reporter|' + limitKeyOf(ip) + '|' + env.HASH_SALT);
  await env.DB.prepare('INSERT OR IGNORE INTO reports (piece_id, key) VALUES (?, ?)').bind(id, who).run();
  const c = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE piece_id = ?').bind(id).first();
  let hidden = false;
  if (c && c.n >= REPORT_HIDE) {
    await env.DB.prepare("UPDATE pieces SET status = 'reported' WHERE id = ? AND status = 'approved'").bind(id).run();
    hidden = true; MEMO = null;
  }
  return json({ ok: true, hidden });
}

// 10분마다: 확인 대기 글을 지금 필터로 다시 보고, 깨끗하면 공개 · 오래된 기록 지우기
async function sweep(env) {
  const { results } = await env.DB.prepare("SELECT id, text FROM pieces WHERE status = 'pending' ORDER BY id LIMIT 500").all();
  const ok = results.filter((r) => { const v = classify(r.text); return !v.reject && !v.hold; }).map((r) => r.id);
  for (let i = 0; i < ok.length; i += 50) {
    const ids = ok.slice(i, i + 50);
    await env.DB.prepare(`UPDATE pieces SET status = 'approved' WHERE status = 'pending' AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).run();
  }
  await env.DB.prepare("DELETE FROM daily_limits WHERE day < date('now', '-2 days')").run();
  await ensureReports(env);
  await env.DB.prepare("DELETE FROM reports WHERE created_at < datetime('now', '-30 days')").run();
  return ok.length;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);   // 화면 파일

    // 데이터베이스·사람 확인 설정이 아직 없으면 '준비 중'
    // 빠진 설정은 '이름'만 알려 줌 (값은 절대 내보내지 않음)
    const missing = ['DB', 'TURNSTILE_SITEKEY', 'TURNSTILE_SECRET', 'HASH_SALT'].filter((k) => !env[k]);
    if (missing.length) {
      return json({ error: '조각보는 준비 중이에요.', ready: false, missing }, 503);
    }

    try {
      if (url.pathname === '/api/config') {
        return json({ ready: true, sitekey: env.TURNSTILE_SITEKEY, limit: DAILY_LIMIT, maxLen: MAX_LEN },
          200, { 'cache-control': 'public, max-age=300' });
      }
      if (url.pathname === '/api/piece' && request.method === 'GET') {
        return await onePiece(env, Number(url.searchParams.get('id')));
      }
      if (url.pathname === '/api/report') {
        if (request.method === 'POST') return await reportPiece(request, env);
        return json({ error: '허용되지 않는 방식이에요.' }, 405, { allow: 'POST' });
      }
      if (url.pathname === '/api/pieces') {
        if (request.method === 'GET') {
          if (Date.now() - LAST_SWEEP > 10 * 60 * 1000) {
            LAST_SWEEP = Date.now();
            ctx.waitUntil(sweep(env).then((n) => { if (n) MEMO = null; }).catch((e) => console.error('점검 실패', e)));
          }
          return json(await listPieces(env), 200, { 'cache-control': 'public, max-age=' + CACHE_SECONDS });
        }
        if (request.method === 'POST') return await addPiece(request, env);
        return json({ error: '허용되지 않는 방식이에요.' }, 405, { allow: 'GET, POST' });
      }
      return json({ error: '없는 주소예요.' }, 404);
    } catch (e) {
      console.error(e);
      return json({ error: '잠시 문제가 생겼어요. 조금 뒤 다시 시도해 주세요.' }, 500);
    }
  },

  // 10분마다 Cloudflare가 부름 (wrangler.jsonc 의 triggers)
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    ctx.waitUntil(sweep(env).then((n) => console.log('자동 공개', n)));
  }
};
