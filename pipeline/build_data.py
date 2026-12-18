"""
지금 한국은? — 지표 데이터 만들기

모든 지표를 한 번에 계산해서 data.json 으로 저장합니다.
새 지표를 넣으려면 아래 INDICATORS 목록에 한 덩어리만 추가하면 됩니다.

준비물 (같은 폴더)
  - presidents.csv          재임표 (권한대행 기간 포함)
  - ti_cpi_2012_2025.csv    국제투명성기구 부패인식지수 (해마다 2월 새 파일로 교체)

인증키는 코드에 적지 말고 환경변수로 넣습니다.
  Colab:  import os; os.environ["ECOS_KEY"] = "..."   그다음  %run build_data.py
"""

import json
import os
import sys
import time
from datetime import datetime, timezone

import numpy as np
import pandas as pd
import requests

try:   # 깃허브 기록에서 출력 순서가 뒤섞이지 않게 한 줄씩 바로 내보냄
    sys.stdout.reconfigure(line_buffering=True)
except Exception:
    pass

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd()
ECOS_KEY = os.environ.get("ECOS_KEY", "")
KOSIS_KEY = os.environ.get("KOSIS_KEY", "")
MINCOV = 30  # 자료가 재임 기간의 30% 미만이면 화면에서 '자료 없음'

# ─────────────────────────────────────────────────────────────
# 1. 지표 목록  ← 새 지표는 여기에 추가
#
#  kor     : 한국 값을 어디서 가져올지
#            ("ecos", 통계표, 주기 A/M, 항목코드) · ("csv", 파일, 나라코드)
#            ("kosis", 기관, 통계표, 항목, 분류) = 통계청 KOSIS 연간 값
#            ("manual", 이름) = manual_series.csv 에 공식 발표 숫자를 손으로 모은 값 (행마다 출처)
#            ("wb", 코드) = 세계은행 한국 값 · ("bis", 나라) = BIS 가계부채/GDP (해마다 4분기 값)
#            ("owid", 차트이름, 나라) = Our World in Data 차트 자료 (예: V-Dem 지수)
#  oecd    : OECD 비교 방법 (없으면 None)
#            ("wb", 코드)      = 위 한국 값 − 세계은행 OECD 평균
#            ("wb_gap", 코드)  = 세계은행 한국 − 세계은행 OECD 평균 (같은 방식끼리)
#            ("csv_mean", 파일) = 같은 파일의 OECD 38개국 단순평균
#            ("kosis_mean", [나라 코드들]) = 같은 KOSIS 표의 OECD 나라 단순평균 (그해 10개국 이상)
#            ("bis_mean", [나라들]) = BIS 자료가 있는 OECD 나라들의 단순평균 (그해 10개국 이상일 때만)
#            ("owid_mean", 차트이름) = 같은 OWID 차트의 OECD 38개국 단순평균
#  transform: "pct" 이면 지수를 전년 대비 상승률(%)로 바꿔서 씀 (예: 물가지수)
#             "x100" 이면 0~1 값을 0~100 으로 (예: 지니계수 0.33 → 33)
#             "real_pct" 이면 명목 금액을 소비자물가로 나눈 뒤 전년 대비 상승률(%)로 (예: 실질임금)
#             "per_gdp" 이면 억원 단위 금액을 명목 GDP 대비 %로 (세계은행 명목 GDP)
#             "diff" 이면 전년 대비 증감(%p)으로 바꿔서 씀 (예: 가계부채/GDP 비율)
#  method  : "derived" 이면 parts 에 적은 지표들의 값을 더함 (예: 경제고통지수 = 물가 + 실업률)
#  method  : "annual"(연간값을 재임 일수로 가중) · "monthly_real"(월별 지수 ÷ 물가, 재임 중 연평균 상승률)
#  lag     : 정책 시차(년). 화면의 '시차 적용'을 켰을 때 쓰는 값
#  better  : "high"(높을수록 좋음) · "low"(낮을수록 좋음) · "neutral"(좋고 나쁨을 나누지 않음)
# ─────────────────────────────────────────────────────────────
BIS_OECD = ['KR', 'US', 'JP', 'DE', 'FR', 'GB', 'IT', 'CA', 'AU', 'ES', 'NL', 'SE', 'CH', 'BE', 'AT', 'DK', 'FI', 'NO', 'IE', 'PT', 'GR', 'NZ', 'MX', 'TR', 'PL', 'CZ', 'HU', 'IL', 'CL', 'CO', 'LU']

# OECD 38개국의 KOSIS 국제통계 나라 코드 (ISO 숫자 앞에 A)
OECD_ISO = ["A" + c for c in "036 040 056 124 152 170 188 203 208 233 246 250 276 300 348 352 372 376 380 392 410 428 "
            "440 442 484 528 554 578 616 620 703 705 724 752 756 792 826 840".split()]

# OECD 38개국 ISO3 코드 (OWID 자료 평균용)
OECD_ISO3 = ("AUS AUT BEL CAN CHE CHL COL CRI CZE DEU DNK ESP EST FIN FRA GBR GRC HUN IRL ISL ISR ITA JPN KOR "
             "LTU LUX LVA MEX NLD NOR NZL POL PRT SVK SVN SWE TUR USA").split()

INDICATORS = [
    dict(id="gdp", tab="경제", chip="실질 GDP 성장률", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("ecos", "200Y101", "A", "20101"), oecd=("wb", "NY.GDP.MKTP.KD.ZG"),
         src="한국은행 ECOS 200Y101 국내총생산(실질성장률)", srcD="세계은행 WDI NY.GDP.MKTP.KD.ZG (OECD members)"),
    dict(id="gni", tab="경제", chip="실질 GNI 성장률", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("ecos", "200Y101", "A", "20103"), oecd=("wb", "NY.GNP.MKTP.KD.ZG"),
         src="한국은행 ECOS 200Y101 국민총소득(실질성장률)", srcD="세계은행 WDI NY.GNP.MKTP.KD.ZG (OECD members)"),
    dict(id="infl", tab="경제", chip="소비자물가 상승률", unit="%", unitD="%p", method="annual", lag=1, better="low",
         kor=("ecos", "901Y009", "A", "0"), transform="pct", oecd=("wb", "FP.CPI.TOTL.ZG"),
         src="한국은행 ECOS 901Y009 소비자물가지수(총지수) 전년 대비 상승률", srcD="세계은행 WDI FP.CPI.TOTL.ZG (OECD members)"),
    dict(id="mfg", tab="산업", chip="제조업 실질 성장률", unit="%", unitD="%p", method="annual", lag=2, better="high",
         kor=("ecos", "200Y101", "A", "2010103"), oecd=("wb", "NV.IND.MANF.KD.ZG"),
         src="한국은행 ECOS 200Y101 국내총생산 중 제조업(실질성장률)", srcD="세계은행 WDI NV.IND.MANF.KD.ZG (OECD members, 1998년부터)"),
    dict(id="hhdebt", tab="경제", chip="가계부채/GDP", unit="%p", unitD="%p", method="annual", lag=1, better="low",
         kor=("bis", "KR"), transform="diff", oecd=("bis_mean", BIS_OECD),
         src="국제결제은행(BIS) 가계부채/GDP(연말 기준) 1962~", srcD="BIS 자료가 있는 OECD 30개국 안팎의 단순평균"),
    dict(id="gini", tab="경제", chip="지니계수", unit="", unitD="", method="annual", lag=1, better="low",
         kor=("kosis", "101", "DT_2BS05", "T1", "A410"), transform="x100", oecd=("kosis_mean", OECD_ISO),
         src="OECD 소득분배 자료(KOSIS 국제통계) 가처분소득 지니계수 ×100", srcD="같은 자료의 OECD 회원국 단순평균"),
    dict(id="rnd", tab="산업", chip="GDP 대비 R&D 투자 비중", unit="%", unitD="%p", method="annual", lag=2, better="high",
         kor=("wb", "GB.XPD.RSDV.GD.ZS"), oecd=("wb", "GB.XPD.RSDV.GD.ZS"),
         src="세계은행 WDI GB.XPD.RSDV.GD.ZS (UNESCO 통계, 1996~)", srcD="세계은행 WDI 같은 지표 (OECD members)"),
    dict(id="venture", tab="산업", chip="벤처투자 규모", unit="%", unitD="%p", method="annual", lag=2, better="high",
         kor=("manual", "venture"), transform="per_gdp", oecd=None,
         src="한국벤처캐피탈협회·중소벤처기업부 벤처투자회사·조합 신규투자 ÷ 명목 GDP(세계은행) 2004~", srcD=""),
    dict(id="inv", tab="산업", chip="설비투자 증가율", unit="%", unitD="%p", method="annual", lag=2, better="high",
         kor=("ecos", "200Y101", "A", "30103"), oecd=None,
         src="한국은행 ECOS 200Y101 설비투자(실질증감률)", srcD=""),
    dict(id="export", tab="산업", chip="실질 수출 증가율", unit="%", unitD="%p", method="annual", lag=2, better="high",
         kor=("ecos", "200Y101", "A", "30105"), oecd=("wb", "NE.EXP.GNFS.KD.ZG"),
         src="한국은행 ECOS 200Y101 재화와 서비스의 수출(실질증감률)", srcD="세계은행 WDI NE.EXP.GNFS.KD.ZG (OECD members)"),
    dict(id="house_sale", tab="주거·부동산", chip="실질 집값 상승률(KB)", unit="%", unitD="%p", method="monthly_real", lag=1, better="neutral",
         kor=("ecos", "901Y062", "M", "P63A"), deflator=("ecos", "901Y009", "M", "0"), oecd=None,
         src="한국은행 ECOS 901Y062 KB 주택매매가격지수(전국) ÷ 901Y009 소비자물가지수", srcD=""),
    dict(id="house_rent", tab="주거·부동산", chip="실질 전세가 상승률(KB)", unit="%", unitD="%p", method="monthly_real", lag=1, better="neutral",
         kor=("ecos", "901Y063", "M", "P64A"), deflator=("ecos", "901Y009", "M", "0"), oecd=None,
         src="한국은행 ECOS 901Y063 KB 주택전세가격지수(전국) ÷ 901Y009 소비자물가지수", srcD=""),
    dict(id="house_supply", tab="주거·부동산", chip="주택보급률", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("ecos", "901Y106", "A", "SALL"), oecd=None,
         src="한국은행 ECOS 901Y106 주택보급률(전국, 국토교통부) 2010~", srcD=""),
    dict(id="pir", tab="주거·부동산", chip="연소득 대비 집값(PIR)", unit="배", unitD="배", method="annual", lag=1, better="low",
         kor=("manual", "pir"), oecd=None,
         src="국토교통부 주거실태조사 자가가구 PIR(전국, 중위수) 2006~", srcD=""),
    dict(id="own_rate", tab="주거·부동산", chip="자가보유율", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("manual", "own_rate"), oecd=None,
         src="국토교통부 주거실태조사 자가보유율(전국) 2006~", srcD=""),
    dict(id="emp", tab="일자리", chip="고용률(15세 이상)", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("ecos", "901Y027", "A", "I61E"), oecd=("wb_gap", "SL.EMP.TOTL.SP.ZS"),
         src="한국은행 ECOS 901Y027 경제활동인구 고용률(2000년부터)", srcD="세계은행 WDI SL.EMP.TOTL.SP.ZS (ILO 추정, 한국·OECD members)"),
    dict(id="unemp", tab="일자리", chip="실업률", unit="%", unitD="%p", method="annual", lag=1, better="low",
         kor=("ecos", "901Y027", "A", "I61BC"), oecd=("wb_gap", "SL.UEM.TOTL.ZS"),
         src="한국은행 ECOS 901Y027 경제활동인구 실업률(2000년부터)", srcD="세계은행 WDI SL.UEM.TOTL.ZS (ILO 추정, 한국·OECD members)"),
    dict(id="youth_emp", tab="일자리", chip="청년 고용률", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("kosis", "101", "INH_1DA7015S", "T90", "00"), oecd=("wb_gap", "SL.EMP.1524.SP.ZS"),
         src="통계청 경제활동인구조사 청년(15~29세) 고용률 (KOSIS)", srcD="세계은행 15~24세 고용률: 한국 − OECD 평균 (ILO 추정)"),
    dict(id="ext_unemp", tab="일자리", chip="확장실업률", unit="%", unitD="%p", method="annual", lag=1, better="low",
         kor=("manual", "ext_unemp"), oecd=None,
         src="통계청(국가데이터처) 경제활동인구조사 고용보조지표3 연간 2015~ (해마다 1월 연간 고용동향 통계표)", srcD=""),
    dict(id="nonreg", tab="일자리", chip="비정규직 비율", unit="%", unitD="%p", method="annual", lag=1, better="low",
         kor=("kosis", "101", "DT_1YL15002", "T001", "00"), oecd=None,
         src="통계청 경제활동인구조사 근로형태별 부가조사(8월) 비정규직 비율 (KOSIS)", srcD=""),
    dict(id="integrity", tab="부패", chip="공공기관 청렴도", unit="점", unitD="점", method="annual", lag=1, better="high",
         kor=("manual", "integrity"), oecd=None,
         src="국민권익위원회 공공기관 종합청렴도(10점 만점) 2012~2021 · 같은 측정 방식 구간만", srcD=""),
    dict(id="real_wage", tab="일자리", chip="실질임금 상승률", unit="%", unitD="%p", method="annual", lag=1, better="high",
         kor=("kosis", "101", "DT_1YL15006", "T001", "00"), transform="real_pct", oecd=None,
         src="고용노동부 사업체노동력조사 상용근로자 월평균 임금(KOSIS) ÷ 소비자물가(한국은행)", srcD=""),
    dict(id="cpi_ti", tab="부패", chip="부패인식지수(CPI)", unit="점", unitD="점", method="annual", lag=1, better="high",
         kor=("csv", "ti_cpi_2012_2025.csv", "KOR"), oecd=("csv_mean", "ti_cpi_2012_2025.csv"),
         src="국제투명성기구 부패인식지수(CPI) 2012~2025", srcD="같은 자료의 OECD 38개국 단순평균"),
    # 부패 괴물의 기본 단계에 쓰는 지표 (높을수록 부패)
    dict(id="vdem_exec", tab="부패", chip="행정부 부패 지수(V-Dem)", unit="점", unitD="점", method="annual", lag=1, better="low",
         kor=("owid", "executive-corruption-index", "KOR"), transform="x100", oecd=("owid_mean", "executive-corruption-index"),
         src="V-Dem 행정부 부패 지수(v2x_execorr, 0~1을 ×100) · Our World in Data 가공본",
         srcD="같은 자료의 OECD 38개국 단순평균"),
    # 다른 지표를 더해서 만드는 지표는 맨 뒤에 (재료 지표가 먼저 계산돼야 함)
    dict(id="misery", tab="경제", chip="경제고통지수", unit="", unitD="", method="derived", parts=["infl", "unemp"],
         lag=1, better="low", oecd=None,
         src="소비자물가 상승률 + 실업률 (위 두 지표와 같은 출처, 2000년부터)",
         srcD="세계은행 물가 상승률 차이 + 실업률 차이"),
]

# BIS 가계부채 자료가 있는 OECD 나라 (2026-12 확인)

# 이전에 화면에 올린 값. 새로 계산한 값이 크게 다르면 알려 줍니다(통계 개정이면 정상).
EXPECTED = {
    ("gdp", "노무현"): 4.72, ("gdp", "박정희"): 10.76, ("mfg", "박정희"): 18.57,
    ("house_sale", "문재인"): 3.68, ("house_rent", "김대중"): 4.68,
    ("emp", "문재인"): 60.69, ("unemp", "문재인"): 3.74, ("cpi_ti", "문재인"): 59.24,
    ("vdem_exec", "노무현"): 9.17, ("vdem_exec", "박근혜"): 36.31, ("vdem_exec", "전두환"): 66.6,
}


# ─────────────────────────────────────────────────────────────
# 2. 자료 받기
# ─────────────────────────────────────────────────────────────
def get_json(url, label, params=None, tries=3, text=False, headers=None):
    """서버가 느리거나 끊기면 3번까지 다시 시도. 걸린 시간을 기록. text=True 면 글자 그대로 돌려줌."""
    last = None
    for n in range(1, tries + 1):
        t0 = time.time()
        try:
            r = requests.get(url, params=params, timeout=(10, 60), headers=headers)
            r.raise_for_status()
            j = r.text if text else r.json()
            print(f"   ↳ {label}: {time.time() - t0:.1f}초" + (f" ({n}번째 시도)" if n > 1 else ""))
            return j
        except Exception as e:  # 연결 실패, 시간 초과, 이상한 응답
            last = e
            print(f"   ↳ {label}: {time.time() - t0:.1f}초 만에 실패 ({n}/{tries}) {type(e).__name__}")
            if n < tries:
                time.sleep(3 ** n)
    msg = str(last)
    for k in (ECOS_KEY, KOSIS_KEY):            # 로그에 인증키가 찍히지 않게
        if k:
            msg = msg.replace(k, "***")
    raise RuntimeError(f"{label} 를 {tries}번 시도했지만 실패: {msg[:300]}")


_WB_CACHE = {}
SERIES = {}   # 계산한 연도별 값 (derived 지표의 재료)


def ecos(stat, cycle, item):
    if not ECOS_KEY:
        sys.exit("ECOS_KEY 가 없습니다. os.environ['ECOS_KEY'] = '...' 로 넣어 주세요.")
    start, end = ("1950", "2030") if cycle == "A" else ("195001", "203012")
    url = f"https://ecos.bok.or.kr/api/StatisticSearch/{ECOS_KEY}/json/kr/1/5000/{stat}/{cycle}/{start}/{end}/{item}"
    j = get_json(url, f"한국은행 {stat}/{item}")
    if "StatisticSearch" not in j:
        raise RuntimeError(f"ECOS {stat}/{item}: {j}")
    df = pd.DataFrame(j["StatisticSearch"]["row"])
    v = pd.to_numeric(df["DATA_VALUE"], errors="coerce")
    if cycle == "A":
        v.index = df["TIME"].astype(int)
    else:
        v.index = pd.to_datetime(df["TIME"], format="%Y%m").dt.to_period("M")
    return v.dropna().sort_index()


def worldbank(code, country):
    if (code, country) in _WB_CACHE:
        return _WB_CACHE[(code, country)]
    r = get_json(f"https://api.worldbank.org/v2/country/{country}/indicator/{code}", f"세계은행 {country}/{code}",
                 params={"format": "json", "per_page": 200})
    if not isinstance(r, list) or len(r) < 2 or r[1] is None:
        raise RuntimeError(f"세계은행 {country}/{code}: {r}")
    s = pd.Series({int(d["date"]): d["value"] for d in r[1] if d["value"] is not None}).sort_index()
    _WB_CACHE[(code, country)] = s
    return s


_BIS_CACHE = {}


def bis(country):
    """BIS 가계부채/GDP(%) 분기 자료 → 해마다 4분기 값"""
    if country in _BIS_CACHE:
        return _BIS_CACHE[country]
    t = get_json(f"https://stats.bis.org/api/v2/data/dataflow/BIS/WS_TC/2.0/Q.{country}.H.A.M.770.A",
                 f"BIS {country}", params={"format": "csv"}, text=True)
    import io
    df = pd.read_csv(io.StringIO(t)).dropna(subset=["OBS_VALUE"])
    q4 = df[df["TIME_PERIOD"].astype(str).str.endswith("Q4")]
    s = pd.Series(pd.to_numeric(q4["OBS_VALUE"]).values, index=q4["TIME_PERIOD"].str[:4].astype(int)).sort_index()
    _BIS_CACHE[country] = s
    return s


_OWID_CACHE = {}


def owid(slug):
    """Our World in Data 차트 전체 자료 → 표 (행: 연도, 열: ISO3 나라 코드)"""
    if slug in _OWID_CACHE:
        return _OWID_CACHE[slug]
    import io
    t = get_json(f"https://ourworldindata.org/grapher/{slug}.csv", f"OWID {slug}",
                 params={"v": 1, "csvType": "full", "useColumnShortNames": "true"}, text=True,
                 headers={"User-Agent": "Our World In Data data fetch/now-korea (github.com/yamdungi0/now-korea)"})
    df = pd.read_csv(io.StringIO(t))
    df.columns = [c.lower() for c in df.columns]
    val = [c for c in df.columns if c not in ("entity", "code", "year", "owid_region")][0]
    df = df.dropna(subset=["code", val])
    piv = df.pivot_table(index="year", columns="code", values=val)
    piv.index = piv.index.astype(int)
    _OWID_CACHE[slug] = piv
    return piv


_KOSIS_CACHE = {}


def kosis(org, tbl, itm, obj1):
    """KOSIS 연간 자료 → {분류코드: 연도별 값}. obj1 = "ALL" 이면 모든 분류.
    분류 단계가 둘 이상인 표는 2단계부터 '계/전체' 줄만 씀."""
    key = (org, tbl, itm, obj1)
    if key in _KOSIS_CACHE:
        return _KOSIS_CACHE[key]
    if not KOSIS_KEY:
        raise RuntimeError("KOSIS_KEY 가 없습니다 (깃허브 Secrets 에 넣어 주세요)")
    import re
    rows = None
    for extra in range(0, 4):          # 분류 단계가 몇 개인지 모르므로 하나씩 늘려 가며 시도
        params = {"method": "getList", "apiKey": KOSIS_KEY, "orgId": org, "tblId": tbl, "itmId": itm,
                  "objL1": obj1, "format": "json", "jsonVD": "Y", "prdSe": "Y",
                  "startPrdDe": "1960", "endPrdDe": "2035"}
        for n in range(2, 2 + extra):
            params[f"objL{n}"] = "ALL"
        t = get_json("https://kosis.kr/openapi/Param/statisticsParameterData.do", f"통계청 {tbl}",
                     params=params, text=True)
        t = re.sub(r'([{,])\s*([A-Za-z_][A-Za-z0-9_]*)\s*:', r'\1"\2":', t)   # 따옴표 없는 키 고치기
        rows = json.loads(t)
        if isinstance(rows, dict) and "objL" in str(rows.get("errMsg", "")):
            continue                   # 분류 단계가 더 있음 → 하나 더 붙여서 다시
        break
    if isinstance(rows, dict):
        raise RuntimeError(f"KOSIS {tbl}: {rows}")
    df = pd.DataFrame(rows)
    TOTAL = {"계", "전체", "합계", "총계", "소계", "전국", "Total", "TOTAL", "전 연령", "전연령", "전체 인구", "전체인구", "Total population", "전체가구", "전체 가구", "총인구", "총 인구", "전체 연령"}
    for n in range(2, 9):              # 2단계 이후 분류는 '계' 줄만 남김
        c, nm = f"C{n}", f"C{n}_NM"
        if c in df.columns and df[c].nunique() > 1:
            keep = df[nm].astype(str).str.strip().isin(TOTAL)
            if not keep.any():
                raise RuntimeError(f"KOSIS {tbl} {n}단계 분류에서 '계'를 못 찾음: {sorted(df[nm].astype(str).unique())[:12]}")
            df = df[keep]
    df["v"] = pd.to_numeric(df["DT"], errors="coerce")
    df["y"] = df["PRD_DE"].astype(str).str[:4].astype(int)
    out = {c: g.dropna(subset=["v"]).groupby("y")["v"].last().sort_index() for c, g in df.groupby("C1")}
    _KOSIS_CACHE[key] = out
    return out


def manual(name):
    df = pd.read_csv(os.path.join(HERE, "manual_series.csv"))
    df = df[df["id"] == name]
    if df.empty:
        raise RuntimeError(f"manual_series.csv 에 {name} 이 없습니다")
    return pd.Series(df["value"].astype(float).values, index=df["year"].astype(int).values).sort_index()


_GDP_CACHE = {}


def nominal_gdp_won():
    """명목 GDP(원). 한국은행 ECOS(십억원)를 먼저 쓰고, 안 되면 세계은행"""
    if "v" in _GDP_CACHE:
        return _GDP_CACHE["v"]
    try:
        g = ecos("200Y105", "A", "1400") * 1e9      # 국내총생산(시장가격), 명목, 십억원
        if g.empty or not (1e15 < g.get(2023, 0) < 6e15):   # 2023년 약 2,400조 원이어야 정상
            raise RuntimeError("값이 예상 범위를 벗어남")
    except Exception as e:
        print(f"   ↳ 한국은행 명목 GDP 실패({type(e).__name__}) → 세계은행으로")
        g = worldbank("NY.GDP.MKTP.CN", "KOR")
    _GDP_CACHE["v"] = g
    return g


def apply_transform(ind, s):
    if ind.get("transform") == "real_pct":     # 명목 → 물가 뺀 실질 → 전년 대비 %
        cpi = ecos("901Y009", "A", "0")
        return ((s / cpi).dropna().pct_change() * 100).dropna().round(2)
    if ind.get("transform") == "per_gdp":      # 억원 → 명목 GDP 대비 %
        gdp = nominal_gdp_won()
        return (s * 1e8 / gdp * 100).dropna().round(3)
    if ind.get("transform") == "x100":         # 0~1 → 0~100 (이미 0~100 이면 그대로)
        return (s * 100).round(2) if s.max() <= 1.5 else s
    if ind.get("transform") == "pct":          # 지수 → 전년 대비 상승률(%)
        return (s.pct_change() * 100).dropna().round(2)
    if ind.get("transform") == "diff":         # 비율 → 전년 대비 증감(%p)
        return s.diff().dropna().round(2)
    return s


def from_csv(fname, iso3=None, mean=False):
    df = pd.read_csv(os.path.join(HERE, fname))
    piv = df.pivot_table(index="year", columns="ISO3", values="score")
    return piv.mean(axis=1) if mean else piv[iso3]


def load_korea(ind):
    k = ind["kor"]
    if k[0] == "ecos":
        s = ecos(k[1], k[2], k[3])
    elif k[0] == "wb":
        s = worldbank(k[1], "KOR")
    elif k[0] == "bis":
        s = bis(k[1])
    elif k[0] == "manual":
        s = manual(k[1])
    elif k[0] == "owid":
        s = owid(k[1])[k[2]].dropna()
    elif k[0] == "kosis":
        tbl = kosis(k[1], k[2], k[3], "ALL" if (ind.get("oecd") or ("",))[0] == "kosis_mean" else k[4])
        if k[4] not in tbl:
            raise RuntimeError(f"KOSIS {k[2]} 에 {k[4]} 가 없습니다: {list(tbl)[:10]}")
        s = tbl[k[4]]
    else:
        s = from_csv(k[1], iso3=k[2])
    return apply_transform(ind, s)


def load_gap(ind, kor):
    o = ind.get("oecd")
    if not o:
        return None
    if o[0] == "wb":
        return (kor - worldbank(o[1], "OED")).dropna()
    if o[0] == "wb_gap":
        return (worldbank(o[1], "KOR") - worldbank(o[1], "OED")).dropna()
    if o[0] == "kosis_mean":
        k = ind["kor"]
        tbl = kosis(k[1], k[2], k[3], "ALL")
        panel = pd.DataFrame({c: apply_transform(ind, tbl[c]) for c in o[1] if c in tbl})
        avg = panel.mean(axis=1)[panel.notna().sum(axis=1) >= 10]
        return (kor - avg).dropna().round(2)
    if o[0] == "bis_mean":
        cols = {}
        for c in o[1]:
            try:
                cols[c] = apply_transform(ind, bis(c))
            except Exception as e:   # 한두 나라가 실패해도 평균은 계속
                print(f"   ↳ BIS {c} 건너뜀: {type(e).__name__}")
        panel = pd.DataFrame(cols)
        avg = panel.mean(axis=1)[panel.notna().sum(axis=1) >= 10]
        return (kor - avg).dropna().round(2)
    if o[0] == "owid_mean":
        panel = owid(o[1])[[c for c in OECD_ISO3 if c in owid(o[1]).columns]]
        avg = apply_transform(ind, panel.mean(axis=1)[panel.notna().sum(axis=1) >= 10])
        return (kor - avg).dropna().round(2)
    if o[0] == "csv_mean":
        return (kor - from_csv(o[1], mean=True)).dropna()
    raise ValueError(o)


# ─────────────────────────────────────────────────────────────
# 3. 재임 기간 → 하루하루의 주인
# ─────────────────────────────────────────────────────────────
def load_terms(today):
    t = pd.read_csv(os.path.join(HERE, "presidents.csv"), encoding="utf-8-sig", parse_dates=["시작일", "종료일"])
    t["종료일"] = t["종료일"].fillna(today)
    days = pd.Series(None, index=pd.date_range("1948-07-24", today), dtype=object)
    for _, r in t[t["구분"].isin(["대통령", "별도"])].iterrows():
        days[r["시작일"]:r["종료일"]] = r["이름"]
    for _, r in t[t["구분"] == "권한대행"].iterrows():
        days[r["시작일"]:r["종료일"]] = None          # 권한대행 기간은 어느 정부에도 넣지 않음
    days = days.dropna()
    year_days = days.groupby([days.values, days.index.year]).size().reset_index()
    year_days.columns = ["이름", "연도", "일수"]
    mc = days.groupby([days.index.to_period("M"), days.values]).size().reset_index()
    mc.columns = ["월", "이름", "일수"]
    month_owner = mc[mc["일수"] >= 15].set_index("월")["이름"]   # 그 달에 15일 이상 재임한 정부
    govs = t[t["구분"].isin(["대통령", "별도"])].sort_values("순서")
    return govs, year_days, month_owner


# ─────────────────────────────────────────────────────────────
# 4. 정부별 계산
# ─────────────────────────────────────────────────────────────
def by_gov_annual(series, year_days, lag):
    c = year_days.copy()
    c["v"] = (c["연도"] + lag).map(series)
    out = {}
    for name, g in c.groupby("이름"):
        ok = g.dropna(subset=["v"])
        val = round(float((ok["v"] * ok["일수"]).sum() / ok["일수"].sum()), 2) if len(ok) else None
        out[name] = [val, round(float(ok["일수"].sum() / g["일수"].sum() * 100), 1)]
    return out


def by_gov_monthly(change, month_owner, lag):
    v = pd.Series(month_owner.index + 12 * lag, index=month_owner.index).map(change)
    df = pd.DataFrame({"이름": month_owner.values, "v": v.values})
    out = {}
    for name, g in df.groupby("이름"):
        ok = g["v"].dropna()
        val = round(float((np.exp(ok.mean() * 12) - 1) * 100), 2) if len(ok) else None
        out[name] = [val, round(len(ok) / len(g) * 100, 1)]
    return out


def build_one(ind, year_days, month_owner, cache):
    lag = ind["lag"]
    if ind["method"] in ("annual", "derived"):
        if ind["method"] == "annual":
            kor = load_korea(ind)
            gap = load_gap(ind, kor)
        else:
            missing = [p for p in ind["parts"] if p not in SERIES]
            if missing:
                raise RuntimeError("재료 지표가 없습니다: " + ", ".join(missing))
            kor = sum(SERIES[p][0] for p in ind["parts"]).dropna()
            gaps = [SERIES[p][1] for p in ind["parts"]]
            gap = sum(gaps).dropna() if all(g is not None for g in gaps) else None
        SERIES[ind["id"]] = (kor, gap)
        res = {"g0": by_gov_annual(kor, year_days, 0), "g1": by_gov_annual(kor, year_days, lag)}
        res["d0"] = by_gov_annual(gap, year_days, 0) if gap is not None else {}
        res["d1"] = by_gov_annual(gap, year_days, lag) if gap is not None else {}
        y = int(kor.index.max())
        latest = {"label": f"{y}년", "value": round(float(kor[y]), 2),
                  "gap": round(float(gap[y]), 2) if gap is not None and y in gap.index else None}
        series = {"kor": {int(k): round(float(v), 2) for k, v in kor.items()},
                  "gap": {int(k): round(float(v), 2) for k, v in gap.items()} if gap is not None else {}}
    elif ind["method"] == "monthly_real":
        key = ind["deflator"]
        if key not in cache:
            cache[key] = ecos(key[1], key[2], key[3])
        price = load_korea(ind)
        real = (price / cache[key]).dropna()
        change = np.log(real).diff().dropna()
        res = {"g0": by_gov_monthly(change, month_owner, 0), "g1": by_gov_monthly(change, month_owner, lag),
               "d0": {}, "d1": {}}
        latest = None   # 화면에서는 현 정부 값(g0)을 씀
        yearly = (real.groupby(real.index.year).mean().pct_change() * 100).dropna()
        series = {"kor": {int(k): round(float(v), 2) for k, v in yearly.items()}, "gap": {}}
    else:
        raise ValueError(ind["method"])
    return res, latest, series


# ─────────────────────────────────────────────────────────────
# 5. 실행
# ─────────────────────────────────────────────────────────────
def main(out_path=None, today=None):
    out_path = out_path or os.environ.get("DATA_OUT", "data.json")
    today = pd.Timestamp(today) if today else pd.Timestamp.today().normalize()
    govs, year_days, month_owner = load_terms(today)
    cache, indicators, problems = {}, {}, []
    for ind in INDICATORS:
        print(f"· {ind['tab']} · {ind['chip']}")
        try:
            res, latest, series = build_one(ind, year_days, month_owner, cache)
        except Exception as e:  # 한 지표가 실패해도 나머지는 계속
            problems.append(f"{ind['id']}: {e}")
            print(f"✗ {ind['id']} 실패: {e}")
            continue
        meta = {k: v for k, v in ind.items() if k not in ("kor", "oecd", "deflator", "transform", "parts")}
        indicators[ind["id"]] = {**meta, "values": res, "latest": latest, "series": series}
        print(f"✓ {ind['tab']} · {ind['chip']}")

    # 검산: 이전에 올린 값과 비교
    print("\n[검산] 이전 값과 비교 (차이 0.1 넘으면 표시)")
    for (iid, name), old in EXPECTED.items():
        new = indicators.get(iid, {}).get("values", {}).get("g0", {}).get(name, [None])[0]
        flag = "" if new is not None and abs(new - old) <= 0.1 else "  ← 확인 필요 (통계 개정일 수 있음)"
        print(f"  {iid:10s} {name:6s} 이전 {old:7.2f} → 지금 {new}{flag}")

    data = {
        "generated": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "asOf": str(today.date()),
        "rules": {"minCoverage": MINCOV, "weighting": "재임 일수 가중(연간), 15일 이상 재임한 달(월간)",
                  "acting": "권한대행 기간은 어느 정부에도 넣지 않음"},
        "governments": [{"name": r["이름"], "order": float(r["순서"]), "kind": r["구분"],
                         "start": str(r["시작일"].date()),
                         "end": None if r["종료일"] >= today else str(r["종료일"].date())}
                        for _, r in govs.iterrows()],
        "indicators": indicators,
        "problems": problems,
    }
    if problems and os.environ.get("STRICT") == "1":
        sys.exit("실패한 지표가 있어 data.json 을 바꾸지 않았습니다: " + "; ".join(problems))
    with open(os.path.join(HERE, out_path), "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=1)
    print(f"\n저장: {out_path} · 지표 {len(indicators)}개" + (f" · 실패 {len(problems)}개" if problems else ""))
    return data


if __name__ == "__main__":
    main()
