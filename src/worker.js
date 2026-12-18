// 지금 한국은? — 조각보 태극기 서버
// 화면 파일(site/)은 Cloudflare가 그대로 보내고, /api/ 로 오는 요청만 여기서 처리합니다.
//
// 필요한 설정 (wrangler.jsonc / 대시보드)
//   DB                 D1 데이터베이스 연결
//   TURNSTILE_SITEKEY  Turnstile 공개 키 (wrangler.jsonc vars)
//   TURNSTILE_SECRET   Turnstile 비밀 키 (대시보드 비밀값)
//   HASH_SALT          하루 3번 제한용 비밀 소금 (대시보드 비밀값, 아무 긴 문자열)

const MAX_LEN = 100;
const DAILY_LIMIT = 3;
const DAILY_TOTAL = 500;          // 하루 전체 상한: 누가 몰래 대량으로 보내도 태극기가 하루에 다 채워지지 않게
const FLAG_CELLS = 2400;          // 60 × 40 칸
const ALLOWED_COUNTRIES = ['KR'];  // 남길 수 있는 나라 (읽기는 모두 가능)
const CACHE_SECONDS = 30;          // 조회 결과를 30초 동안 재사용 → DB 읽기 줄이기
// 낱말 세기에서 뺄 실명 (대통령). 다른 실명은 검토 단계에서 숨김
const NAMES = ['이승만', '윤보선', '장면', '박정희', '최규하', '전두환', '노태우', '김영삼', '김대중', '노무현', '이명박', '박근혜', '문재인', '윤석열', '이재명'];

// 거르는 말 (부족한 부분은 검토 단계에서 잡습니다)
const BAD_WORDS = ['씨발', '시발', 'ㅅㅂ', '병신', 'ㅂㅅ', '개새끼', '좆', '존나', 'ㅈㄴ', '니미', '느금', '애미', '애비', '꺼져', '죽어', '틀딱', '한남충', '김치녀', '빨갱이', '토착왜구'];
const URL_RE = /(https?:\/\/|www\.|\.(com|net|org|kr|io|me|xyz|co)\b|t\.me\/|open\.kakao)/i;
const PHONE_RE = /(\d{2,3}[-.\s]?\d{3,4}[-.\s]?\d{4})/;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]+/;

// 낱말 세기에서 뺄 말
const STOP = new Set(['나라', '우리', '대한민국', '한국', '있는', '없는', '하는', '되는', '모두', '함께', '더', '잘', '수', '것', '좀', '꼭', '그', '이', '저', '정말', '너무', '많이', '바랍니다', '좋겠습니다', '좋겠다', '되길', '되기를', '바라요', '원해요']);
const JOSA_RE = /(으로써|으로서|에서는|에게서|으로|에서|에게|까지|부터|처럼|보다|이랑|하고|이며|이고|과|와|은|는|이|가|을|를|의|에|도|만|로|랑|며|고|요)$/;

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

function checkText(text) {
  if (text.length < 2) return '두 글자 이상 적어 주세요.';
  if (text.length > MAX_LEN) return MAX_LEN + '자까지 남길 수 있어요.';
  if (URL_RE.test(text)) return '링크는 남길 수 없어요.';
  if (PHONE_RE.test(text) || EMAIL_RE.test(text)) return '전화번호나 이메일 같은 개인정보는 남길 수 없어요.';
  const squashed = text.replace(/[\s.\-_*~!?,]/g, '');
  if (BAD_WORDS.some((w) => squashed.includes(w))) return '비방이나 욕설 대신 바람을 남겨 주세요.';
  return null;
}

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
    for (let w of t.split(/[\s,.!?~·…"'“”‘’()\[\]]+/)) {
      w = w.replace(JOSA_RE, '');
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
async function listPieces(env) {
  if (MEMO && Date.now() - MEMO.t < CACHE_SECONDS * 1000) return MEMO.data;
  const [last, hidden, approved] = await Promise.all([
    env.DB.prepare('SELECT MAX(id) AS n FROM pieces').first(),
    env.DB.prepare("SELECT id FROM pieces WHERE status = 'hidden' ORDER BY id DESC LIMIT 2400").all(),
    env.DB.prepare("SELECT id, text, created_at FROM pieces WHERE status = 'approved' ORDER BY id DESC LIMIT 200").all()
  ]);
  const lastId = (last && last.n) || 0;
  const hiddenIds = hidden.results.map((r) => r.id);
  const data = {
    lastId,
    total: lastId - hiddenIds.length,
    cells: FLAG_CELLS,
    hidden: hiddenIds,
    approved: approved.results.map((r) => ({ id: r.id, text: r.text, at: r.created_at.slice(0, 10) })),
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
  if (r.status !== 'approved') return json({ id, state: 'pending', at: r.created_at.slice(0, 10) });
  return json({ id, state: 'approved', text: r.text, at: r.created_at.slice(0, 10) }, 200, { 'cache-control': 'public, max-age=300' });
}

// POST /api/pieces — 바람 한 줄 남기기
async function addPiece(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  if (origin && origin !== url.origin) return json({ error: '다른 사이트에서는 남길 수 없어요.' }, 403);

  const country = (request.cf && request.cf.country) || 'XX';
  if (!ALLOWED_COUNTRIES.includes(country)) {
    return json({ error: '조각은 한국에서만 남길 수 있어요. 해외에서 보내는 응원(무궁화 조각보)은 준비 중입니다.' }, 403);
  }

  if (!(request.headers.get('content-type') || '').includes('application/json')) return json({ error: '잘못된 요청이에요.' }, 415);
  const len = Number(request.headers.get('content-length') || 0);
  if (len > 4000) return json({ error: '보낸 내용이 너무 길어요.' }, 413);
  const raw = await request.text();
  if (raw.length > 4000) return json({ error: '보낸 내용이 너무 길어요.' }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return json({ error: '잘못된 요청이에요.' }, 400); }
  if (!body || typeof body !== 'object') return json({ error: '잘못된 요청이에요.' }, 400);

  const text = cleanText(body.text);
  const bad = checkText(text);
  if (bad) return json({ error: bad }, 400);

  const ip = request.headers.get('cf-connecting-ip') || '';
  if (!(await verifyTurnstile(env, body.token, ip, url.hostname))) {
    return json({ error: '사람 확인이 끝나지 않았어요. 잠시 뒤 다시 눌러 주세요.' }, 400);
  }

  // 하루 3번 제한: IP는 저장하지 않고, 오늘 날짜·비밀 소금과 섞은 해시만 씀
  const day = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);   // 한국 날짜
  const key = await sha256hex(limitKeyOf(ip) + '|' + day + '|' + env.HASH_SALT);
  const row = await env.DB.prepare(
    'INSERT INTO daily_limits (day, key, n) VALUES (?, ?, 1) ON CONFLICT(day, key) DO UPDATE SET n = n + 1 RETURNING n'
  ).bind(day, key).first();
  if (row && row.n > DAILY_LIMIT) {
    return json({ error: '오늘은 ' + DAILY_LIMIT + '번 모두 남기셨어요. 내일 다시 찾아 주세요.' }, 429);
  }
  // 한 사람 제한을 넘지 않은 요청만 하루 전체 수에 셈
  const all = await env.DB.prepare(
    "INSERT INTO daily_limits (day, key, n) VALUES (?, '*전체*', 1) ON CONFLICT(day, key) DO UPDATE SET n = n + 1 RETURNING n"
  ).bind(day).first();
  if (all && all.n > DAILY_TOTAL) {
    return json({ error: '오늘은 조각이 많이 모였어요. 내일 다시 이어 주세요.' }, 429);
  }

  const saved = await env.DB.prepare(
    "INSERT INTO pieces (text, country, status) VALUES (?, ?, 'pending') RETURNING id"
  ).bind(text, country).first();

  // 이틀 지난 제한 기록은 지움
  await env.DB.prepare("DELETE FROM daily_limits WHERE day < date('now', '-2 days')").run();

  MEMO = null;   // 새 조각이 바로 보이게
  return json({ ok: true, id: saved.id, left: Math.max(0, DAILY_LIMIT - (row ? row.n : 1)),
    message: '조각이 이어졌어요! 글은 검토 뒤 공개돼요.' }, 201);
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
      if (url.pathname === '/api/pieces') {
        if (request.method === 'GET') {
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
  }
};
