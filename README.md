# 월급연구소 (Salary Research Lab)

월급·퇴직금·연차·실업급여·대출을 계산하는 무료 도구 5종입니다. 디자인은 **급여 명세 리포트** 콘셉트(네이비 상단 바 + 인디고 포인트 + 슬레이트 바탕, 실수령·공제 비율 막대, 항목별 표, 같은 조건 비교표)로 통일했습니다. 빌드 도구 없이 HTML/CSS/JS만으로 동작하는 정적 사이트라 GitHub Pages나 Cloudflare Pages에 폴더째 올리면 바로 서비스됩니다.

- **연봉 실수령액**: 4대보험·소득세를 뺀 월 실수령액, 공제 합계, 실효 공제율. 연봉/월급 전환, 비과세 식대, 부양가족·자녀 수 반영
- **퇴직금**: 입사일·퇴사일(또는 근속일수)과 최근 3개월 급여·상여금·연차수당으로 1일 평균임금과 세전 퇴직금, 퇴직소득세(근속연수공제·환산급여공제), 일시금 실수령액과 IRP 이체 시 세금 0원 비교
- **연차수당**: 월 통상임금과 1일 소정근로시간으로 1일 통상임금과 미사용 연차 보상액(세전) 계산. 209시간 기준
- **실업급여**: 퇴직 전 3개월 평균 월급·나이·가입기간으로 1일 구직급여액, 수급일수, 총 예상 수령액. 2026년 상한 68,100원·하한 66,048원
- **대출이자**: 원리금균등·원금균등·만기일시의 첫 달 납입액, 월 평균 납입액, 총 이자, 총 상환액

## 파일 구성

```
index.html          계산기 5종 + 결과 아래 '이 계산과 함께 보면 좋은 글' 추천 링크 박스 + 접힌 '계산 기준'(공식·FAQ) 본문
about.html          소개 (계산 기준, 운영 원칙)
privacy.html        개인정보처리방침 (AdSense 대비 광고·쿠키 조항 포함)
contact.html        문의
guides/index.html   정보 글 목록 페이지 (상단 '정보 글' 메뉴가 연결됨)
guides/rent-tax-credit-2026.html   2026년 귀속 연말정산 월세 세액공제 조건·한도 가이드
guides/severance-pay-2026.html      2026년 퇴직금 계산 방법·퇴직소득세·IRP 절세 가이드
favicon.svg
robots.txt
sitemap.xml
assets/css/style.css   디자인 (배경 #F1F5F9, 네이비 #0F172A, 포인트 #4338CA, 카드 #FFFFFF)
assets/js/app.js       계산 로직 (요율·소득세·상환방식 전부 여기)
assets/fonts/          Pretendard 서브셋 woff2 (OFL, 자체 호스팅)
assets/og-image.png    공유 미리보기 이미지 (1200×630, work/og-template.html 로 생성)
work/                  검증 스크립트·스크린샷 (배포에는 올리지 않아도 됩니다)
work/live-desktop.png  실제 index.html 데스크톱(1280×800) 최종 화면
work/live-mobile.png   실제 index.html 모바일(390×844) 최종 화면
```

## 로컬에서 보기

```bash
cd projects/salary-calc
python3 -m http.server 8000
# http://localhost:8000
```

`file://`로 열어도 동작하지만, 폰트 preload 경고가 뜰 수 있어 로컬 서버를 권합니다.

## 검증

```bash
python3 work/verify.py
```

Playwright(Chromium)로 다섯 계산기의 값을 `work/ref_calc.py`가 독립 계산한 값과 비교하고, 탭 전환·키보드 이동·콤마 포맷·초기화·단위 전환·모바일 가로 스크롤·콘솔 오류를 확인합니다. 확정 디자인 요소(브랜드명·색·비율 막대·범례·비교표)와 데스크톱·모바일 5개 탭 가로 넘침도 함께 봅니다. `python3 work/verify_related.py`(5개 탭 결과 아래 '이 계산과 함께 보면 좋은 글' 박스·결과 금액 아래 배치·추천 링크 클릭 이동·데스크톱 1280/모바일 390·360·320 가로 넘침), `python3 work/verify_guide.py`(정보 글 2편·CTA), `python3 work/verify_nav_guides.py`(상단 메뉴 6개·정보 글 목록), 배포 후 `python3 work/verify_live_nav.py --wait`(라이브 확인)를 함께 돌립니다. 결과는 `work/verify-report.json`, 화면은 `work/*.png`(최종 화면은 `work/live-desktop.png`·`work/live-mobile.png`)에 저장됩니다.

공유 이미지를 다시 만들 때는 `python3 work/make_og.py`를 실행합니다.

## 배포

**GitHub Pages** — `https://sgersg-cmd.github.io/salary-lab/` (저장소 `sgersg-cmd/salary-lab`, `main` / `/ (root)`)

1. 이 폴더는 `sgersg-cmd/salary-lab` 저장소의 `main` 브랜치와 연결되어 있습니다. 변경 후 `git push`로 갱신합니다. (`work/`는 `.gitignore`로 제외)
2. 저장소 Settings → Pages → Source: *Deploy from a branch* → `main` / `/ (root)`.
3. 몇 분 뒤 `https://sgersg-cmd.github.io/salary-lab/` 에서 확인합니다.

**Cloudflare Pages**: 저장소를 연결하고 빌드 명령은 비워 둔 채 출력 디렉터리를 루트(`/`)로 지정하면 됩니다. 프레임워크 없이 그대로 배포됩니다.

## 도메인을 연결한 뒤 바꿀 곳

현재 GitHub Pages 주소 `https://sgersg-cmd.github.io/salary-lab` 기준으로 canonical·og·sitemap이 맞춰져 있습니다. 도메인을 사서 연결하면 아래 값을 실제 도메인으로 바꿉니다. 문의 이메일은 2026-12-18에 `sgersg@naver.com`으로 바꿨습니다.

| 파일 | 바꿀 값 |
| --- | --- |
| `index.html`, `about.html`, `privacy.html`, `contact.html` | `<link rel="canonical">`, `og:url` |
| `index.html` | JSON-LD의 `url` |
| `robots.txt` | `Sitemap:` 주소 |
| `sitemap.xml` | 각 `<loc>` |
| 모든 페이지 | `og:image`, `twitter:image` 주소 |
| `contact.html`, `privacy.html` | `mailto:` 이메일 — 2026-12-18에 `sgersg@naver.com`으로 교체 완료 |

## AdSense 신청 전에

1. 도메인 연결 후 2~3주 운영하며 색인을 만듭니다. (계산기 5종 + 접힌 계산 기준 5편이 `index.html`에, 정보 글 2편은 `guides/index.html`에 있습니다)
2. Search Console에 사이트와 `sitemap.xml`을 등록합니다.
3. `index.html` `<head>`의 AdSense 주석을 풀고 `ca-pub-XXXXXXXXXXXXXXXX`을 본인 게시자 ID로 바꿉니다. 광고 단위는 입력칸과 결과 금액 사이에는 넣지 말고(결과 금액 아래에 배치), 계산기 카드 바깥쪽에만 넣습니다.
4. `privacy.html` 3항(쿠키·제3자 광고)은 광고 게재를 시작해도 그대로 두면 됩니다. 광고가 실제로 붙은 뒤 문구를 지우면 정책 위반이 됩니다.
5. 문의 이메일은 `sgersg@naver.com`으로 바꿔 두었습니다(2026-12-18). AdSense 심사에서 확인하는 항목입니다.

## 2026년 기준값 (숫자를 고칠 때)

| 항목 | 값 | 근거·적용 시점 |
| --- | --- | --- |
| 국민연금 근로자 | 4.75% (총 9.5%) | 2026년부터 매년 0.5%p 인상, 2033년 13% |
| 국민연금 기준소득월액 | 41만~659만 원 | 2026.7.1~2027.6.30 |
| 건강보험 근로자 | 3.595% (총 7.19%) | 2026년 |
| 장기요양 | 건강보험료의 13.14% (월급 대비 근로자 몫 0.4724%·총 0.9448%) | 2026년 11월분~ |
| 고용보험 근로자 | 0.9% | 실업급여분 |
| 비과세 식대 | 월 20만 원 | 소득세법 시행령 제12조 |
| 근로소득공제·세율·세액공제 | 코드 상단 `BRACKETS`, `earnedDeduction()`, `earnedTaxCredit()`, `childCredit()` | 소득세법 제47·55·59·59의2조 |
| 실업급여 1일 상한·하한 | 68,100원 / 66,048원 | 2026.1.1 이후 이직자 |
| 실업급여 수급일수 | 120~270일 | 고용보험법 별표 1 |
| 월 소정근로시간 | 209시간 | 주 40시간제 |
| 월세 세액공제 | 총급여 8,000만 원 이하·연 1,000만 원 한도·17%/15% | 조세특례제한법 제95조의2·시행령 제95조, 2026년 귀속(2027년 1~2월 연말정산) |
| 퇴직금 | 1일 평균임금 × 30일 × (재직일수 ÷ 365), 1년 이상·주 15시간 이상 | 근로자퇴직급여 보장법 제4조·제8조 |
| 퇴직소득세 | 근속연수공제(5년 이하 100만×연수…) → 환산급여 → 환산급여공제 → 기본세율 6~45% → ×근속연수÷12, 지방소득세 10% | 소득세법 제48조·제55조·제129조, 시행령 제159조 |
| IRP 이체·연금 감면 | 이체 시 과세이연(당장 0원), 연금 수령 1~10년차 70%·11~20년차 60%·21년차 이후 50% | 소득세법 제129조·제146조 (2026년 수령분 기준) |

값을 고치면 `index.html` 가이드의 표·본문 숫자와 푸터의 “최근 고친 날”, `about.html`의 기준 시점도 함께 바꿔 주세요. `work/ref_calc.py`에도 같은 값이 들어 있으니 검증할 때 같이 고쳐야 합니다.

## 아직 남은 일

- 실제 광고 슬롯 삽입, 방문자 분석(GA4 등) — 지금은 넣지 않았습니다.
- 도메인 교체(위 표). 문의 이메일은 2026-12-18에 `sgersg@naver.com`으로 교체 완료.
- 계산기를 페이지 단위로 나누고(`salary.html` 등) 가이드 글을 늘리는 확장은 나중에 쉽게 할 수 있습니다. 지금은 탭 구조라 한 페이지에서 다 됩니다.
