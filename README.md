# 지금 한국은?

경제·산업·주거·일자리·부패를 모든 정부에 같은 잣대로, 출처와 함께 보여 주는 사이트입니다.

## 폴더

| 폴더/파일 | 내용 |
| --- | --- |
| `site/` | 사이트 화면(HTML·CSS·JS, 글꼴, 초상화). `site/data/data.json` 이 모든 숫자 |
| `pipeline/` | 숫자를 계산하는 `build_data.py` 와 재임표·부패인식지수 자료 |
| `.github/workflows/update-data.yml` | 매달 5일 자동으로 숫자를 다시 계산해 `data.json` 갱신 |
| `wrangler.jsonc` | Cloudflare 배포 설정 |

## 돌아가는 방식

1. 매달 5일, GitHub Actions 가 `pipeline/build_data.py` 를 실행합니다.
2. 숫자가 바뀌면 `site/data/data.json` 을 저장(커밋)합니다.
3. 저장이 되면 Cloudflare 가 알아서 사이트를 다시 배포합니다.

한 지표라도 계산에 실패하면 기존 숫자를 그대로 둡니다.

## 비밀값

ECOS 인증키는 저장소에 넣지 않고 GitHub 의 `Settings → Secrets and variables → Actions` 에 `ECOS_KEY` 로 넣습니다.

## 해마다 손으로 할 일

- 2월 중순: 국제투명성기구 부패인식지수 새 파일을 받아 `pipeline/ti_cpi_2012_2025.csv` 갱신
- 대통령이 바뀌면 `pipeline/presidents.csv` 에 한 줄 추가
