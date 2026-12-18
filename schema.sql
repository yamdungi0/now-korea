-- 조각보 태극기 DB 구조. Cloudflare D1 콘솔에서 한 번 실행합니다.

-- 조각(바람 한 줄)
CREATE TABLE IF NOT EXISTS pieces (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  text       TEXT    NOT NULL,                       -- 바람 한 줄 (최대 100자)
  country    TEXT    NOT NULL,                       -- 나라 코드만 저장 (예: KR). IP는 저장하지 않음
  status     TEXT    NOT NULL DEFAULT 'pending',     -- pending(검토 전) · approved(공개) · hidden(숨김)
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_pieces_status ON pieces (status, id);

-- 하루 3번 제한. key 는 (IP + 날짜 + 비밀 소금)을 SHA-256 으로 바꾼 값이라 IP를 되살릴 수 없음.
-- 이틀 지난 줄은 자동으로 지움.
CREATE TABLE IF NOT EXISTS daily_limits (
  day TEXT    NOT NULL,
  key TEXT    NOT NULL,
  n   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, key)
);

-- ─────────────────────────────────────────────
-- 관리할 때 쓰는 명령 (필요할 때만 D1 콘솔에서 실행)
--
-- 검토 기다리는 글 보기:
--   SELECT id, text, created_at FROM pieces WHERE status = 'pending' ORDER BY id;
-- 공개하기 (번호를 쉼표로):
--   UPDATE pieces SET status = 'approved' WHERE id IN (1, 2, 3);
-- 숨기기 (태극기 조각도 사라짐):
--   UPDATE pieces SET status = 'hidden' WHERE id = 4;
-- ─────────────────────────────────────────────

-- 신고 기록: 누가 신고했는지는 되돌릴 수 없는 암호 값으로만 남김 (서버가 처음 신고 때 자동으로 만듦)
CREATE TABLE IF NOT EXISTS reports (
  piece_id   INTEGER NOT NULL,
  key        TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (piece_id, key)
);
