# teli teri — 인테리어 디자인 웹사이트

조용한 갤러리·미술관 톤의 반응형 인테리어 디자인 웹사이트.
운영: Rendersol Inc. · 브랜드: teli teri (intelligence + interior)

## 화면 구성

| 파일 | 화면 | 설명 |
|------|------|------|
| `index.html` | Home | 한 장씩 넘기는 풀스크린 전시 덱 |
| `gallery.html` | Gallery | 온라인 뷰어 — 대형 작품 + 프로젝트 인덱스 + 썸네일 |
| `about.html` | About | 회사 소개·가치관·작업 방식·오시는 길 |
| `consulting.html` | Consulting | 한 질문씩 진행되는 대화형 상담 신청 폼 |

## 공유 시스템

- `css/site.css` — 미술관 톤 디자인 토큰 · 반응형 · 모바일 메뉴
- `js/site.js` — 내비 · 스크롤 리빌 · 갤러리 뷰어 · 상담 폼 검증 · 상담 제출
- `api/` — Vercel 서버리스 함수 (Notion 연동, 서버 전용)
  - `api/gallery.js` — 갤러리 데이터를 Notion에서 읽어 JSON 반환 (`GET /api/gallery`)
  - `api/consult.js` — 상담 신청을 Notion에 저장 (`POST /api/consult`)
  - `api/content.js` — 홈 문구를 Notion에서 읽어 반환 (`GET /api/content`)
  - `api/_notion.js` — 공유 Notion 헬퍼 (라우트 아님)

## 비주얼 시스템

- 웜 화이트 캔버스 → 잉크, 절제된 클레이 액센트
- 디스플레이: Noto Serif KR (명조) · 본문: Pretendard
- 헤어라인·여백·타이포로 위계, 그림자·라운드 최소화

## 로컬 실행

정적 사이트입니다. 아무 정적 서버로 열면 됩니다:

```bash
python3 -m http.server 8000
# http://localhost:8000
```

## 배포

Vercel 호스팅. 정적 파일 + `/api` 서버리스 함수가 함께 배포됩니다.

```bash
vercel --prod
```

별도 빌드 단계·`package.json` 없이 동작합니다(함수는 의존성 없는 Node 런타임, 전역 `fetch` 사용). 현재 운영 주소는 **https://teli-teri.vercel.app** 입니다.

> ⚠️ 정식 도메인을 `teli-teri.vercel.app` 이 아닌 다른 주소(예: `teliteri.com`)로 옮기면,
> `robots.txt` · `sitemap.xml` · 각 HTML `<head>`의 `canonical`/`og:url`/JSON-LD URL을
> 새 주소로 일괄 치환해야 합니다. (현재는 전부 `https://teli-teri.vercel.app` 기준)

---

## Notion 연동

갤러리와 상담 신청은 Notion 데이터베이스 2개와 연결됩니다. 시크릿 토큰이 필요하므로
브라우저에서 직접 호출하지 않고, Vercel 서버리스 함수(`/api`)를 통해 안전하게 처리합니다.

### 1) 인테그레이션 토큰 발급

1. https://www.notion.so/my-integrations → **New integration** → 유형 **Internal**
2. 워크스페이스 선택 후 생성 → **Internal Integration Secret** 복사 (`secret_...` 또는 `ntn_...`)
3. 권한(Capabilities): 갤러리는 **읽기**, 상담 저장은 **콘텐츠 삽입(Insert content)** 이 필요합니다.

### 2) 데이터베이스 만들고 "연결" 공유 (필수)

각 데이터베이스를 만든 뒤, DB 페이지 우상단 **••• → 연결(Connections) → 위 인테그레이션 추가**.
이 공유를 안 하면 모든 API 호출이 `404 object_not_found` 로 실패합니다.

데이터베이스 ID는 DB를 브라우저로 열었을 때 URL에서 확인:
`https://www.notion.so/<워크스페이스>/`**`<DATABASE_ID>`**`?v=<view_id>` — 굵은 32자리 부분.

### 3) 갤러리(프로젝트) 데이터베이스 스키마

속성 이름은 **한글/영문 모두 인식**합니다(대소문자·공백·기호 무시). 아래 중 하나면 됩니다.

| 역할 | 추천 속성명 | 타입 | 비고 |
|------|------------|------|------|
| 제목 | `제목` 또는 `Title`/`프로젝트` | **제목(title)** | 필수. 없으면 행 제외 |
| 카테고리 | `카테고리`/`Category` | 선택(select) | 예: 주거 / 카페 다이닝 / 오피스 / 리테일 / 스테이 |
| 메타 | `메타`/`Meta` | 텍스트(rich_text) | 예: `단독주택 · 198㎡ · 2024` |
| 위치 | `위치`/`Location` | 텍스트 | 예: `서울 용산구 한남동` |
| 순서 | `순서`/`Order` | 숫자(number) | 오름차순 정렬·번호 표기. 없으면 입력 순서 |
| 공개 | `공개`/`Published` | 체크박스 | 있고 **체크 해제**면 갤러리에서 제외 |

**이미지 + 캡션은 "각 프로젝트 페이지 본문"에 넣습니다** (Notion 파일 속성은 이미지별 캡션을 지원하지 않음):

1. 데이터베이스에서 프로젝트 행을 열어 페이지로 진입
2. 본문에 **이미지 블록**을 원하는 순서대로 추가 (업로드 또는 외부 URL 모두 가능)
3. 각 이미지의 **캡션**에 한 줄 설명을 적습니다. 형식:
   - `Living — 오후의 빛이 오래 머무는 자리.` → 라벨 `Living`, 캡션 `오후의 빛이…`
   - 구분자(`—`, `|`, `:`)가 없으면 캡션 전체가 한 줄 설명이 됩니다.

> 업로드 이미지(Notion 호스팅) URL은 1시간마다 만료되지만, 갤러리 API가 매 요청 시
> 새 URL을 받아오므로(캐시 10분) 문제 없습니다. 영구 URL이 필요하면 외부 이미지 URL을 사용하세요.

연결이 안 됐거나 환경변수가 없으면 갤러리는 **기존 하드코딩 작품(폴백)** 으로 자동 표시됩니다.

**홈 화면도 같은 DB를 사용합니다** — 커버는 `순서 1` 프로젝트의 첫 컷, 대표작 3개는 순서 1–3,
"전체 작업" 목록은 4번째부터 최대 6개가 자동 표시됩니다. 즉 **Notion 에서 순서 1–3에 둔
프로젝트가 홈의 얼굴**이 됩니다. API 실패 시 홈은 정적 콘텐츠를 그대로 보여줍니다.

### 4) 상담 신청 데이터베이스 스키마

함수가 **DB의 실제 속성과 타입을 읽어** 자동 매핑하므로, 아래 이름 중 하나로 만들면 됩니다.
없는 속성은 건너뜁니다(에러 아님). **선택(select) 옵션은 새 값이 들어오면 자동 생성**됩니다.

| 폼 항목 | 추천 속성명 | 타입 |
|---------|------------|------|
| 성함 | `이름`/`성함`/`Name` | **제목(title)** ← 반드시 하나는 title |
| 연락처 | `연락처`/`전화번호`/`Phone` | 전화(phone_number) 또는 텍스트 |
| 이메일 | `이메일`/`Email` | 이메일(email) 또는 텍스트 |
| 공간 형태 | `공간 형태`/`형태`/`Space Type` | 선택(select) |
| 면적 | `면적`/`Area` | 텍스트(`32평`) 또는 숫자 |
| 방 개수 | `방`/`Rooms` | 선택 또는 텍스트 |
| 화장실 | `화장실`/`Bathrooms` | 선택 또는 텍스트 |
| 주소 | `주소`/`Address` | 텍스트 |
| 예산 | `예산`/`Budget` | 선택 또는 텍스트 |
| 착공 희망일 | `착공 희망일`/`시작일`/`Start Date` | 날짜(date) |
| 통화 시간 | `통화 가능 시간`/`Call Time` | 선택 또는 텍스트 |
| 첨부 도면 | `첨부`/`도면`/`Attachment` | 텍스트(파일 **이름**만 저장 — 아래 참고) |
| 동의 | `개인정보 동의`/`동의`/`Consent` | 체크박스 |
| 상태 | `상태`/`Status` | 선택 또는 상태(status) — 자동으로 `신규 접수` |
| (선택) 메모 | `메모`/`비고` | 텍스트 |

> **첨부 파일**: 현재 버전은 파일 **이름만** 텍스트로 저장합니다(실제 바이너리 업로드는 미구현).
> Vercel 서버리스 본문 한도 4.5MB + 멀티파트 처리 복잡도 때문이며, 도면은 선택 항목이라
> 우선 이름만 기록합니다. 실제 업로드가 필요하면 Notion File Upload API 또는 Vercel Blob
> 직접 업로드로 확장할 수 있습니다(코드에 확장 지점 표시).

### 4-b) 홈 문구(키-값) 데이터베이스 스키마

홈 화면의 STATEMENT·상담 유도 문구·STUDIO 문구를 노션에서 편집할 수 있습니다.
`api/content.js`(`GET /api/content`)가 읽어 홈의 `[data-content="키"]` 요소에 적용하고,
미설정/실패 시 HTML의 기존 정적 문구가 그대로 보입니다.

| 속성 이름 | 타입 | 비고 |
|---|---|---|
| `키` / `Key` | **제목(title)** | 아래 키 값 (그대로 두기) |
| `값` / `Value` | 텍스트(rich_text) | 실제 문구 — 여기만 수정. 줄바꿈은 Shift+Enter |
| `설명` | 텍스트 | 무슨 문구인지 메모(선택) |

키 목록: `statement.eyebrow`(STATEMENT 영문 라벨), `statement.body`(큰 문구·타이핑),
`cta.title`/`cta.line`(하단 상담 유도 2줄), `studio.eyebrow`/`studio.title`(맨 끝 About 안내).
**키는 그대로 두고 "값"만 고치면** 약 5분 내 홈에 반영됩니다.

### 5) Vercel 환경변수

`.env.example` 참고. Vercel 대시보드(Settings → Environment Variables) 또는 CLI로 등록:

```bash
vercel env add NOTION_TOKEN          # 인테그레이션 시크릿
vercel env add NOTION_GALLERY_DB_ID  # 갤러리 DB ID
vercel env add NOTION_CONSULT_DB_ID  # 상담 DB ID
vercel env add NOTION_CONTENT_DB_ID  # 홈 문구 DB ID
# (선택) vercel env add NOTION_VERSION   # 기본 2022-06-28
```

등록 후 **재배포**해야 적용됩니다(`vercel --prod`). 시크릿은 클라이언트에 노출되지 않습니다.

### 6) 로컬에서 함수까지 테스트

```bash
npm i -g vercel        # 최초 1회
vercel link            # 프로젝트 연결(최초 1회)
vercel env pull .env   # 환경변수 내려받기 (.env 는 커밋 금지)
vercel dev             # http://localhost:3000 — 정적 + /api 동시 구동
```

순수 정적 미리보기만 필요하면 `python3 -m http.server 8000` 도 됩니다(이 경우 `/api`는
501을 반환하고, 갤러리는 폴백·상담은 에러 메시지를 보여줍니다).

---

## 검색엔진 등록 (SEO)

`인테리어`, `인테리어 상담`, `텔리테리`, `텔리`, `테리`, `인테리`로 검색 시 노출되도록
기술적 SEO는 적용되어 있습니다: 페이지별 `<title>`/설명, `canonical`, Open Graph,
구조화 데이터(JSON-LD: Organization + LocalBusiness, `alternateName`에 브랜드 변형 포함),
숨김 `h1`, `robots.txt`(네이버 Yeti 허용), `sitemap.xml`, `favicon.svg`.

> 메타 `keywords` 태그는 일부러 넣지 않았습니다 — 현재 구글·네이버에서 순위 가치가 없고
> 스팸 신호가 될 수 있어서입니다. 대신 제목·본문·구조화 데이터에 키워드를 자연스럽게 녹였습니다.

**남은 건 "검색엔진에 사이트를 등록"하는 수동 작업입니다** (코드만으론 색인되지 않음):

### 구글 (Google Search Console)
1. https://search.google.com/search-console → 속성 추가 → URL 접두어 `https://teli-teri.vercel.app`
2. 확인 방법 **HTML 태그** 선택 → `content` 값 복사
3. 각 HTML `<head>`의 `<!-- google-site-verification -->` 주석을 풀고 코드 입력 → 재배포
4. **Sitemaps** 메뉴에 `sitemap.xml` 제출 → **URL 검사**로 색인 요청

### 네이버 (네이버 서치어드바이저)
1. https://searchadvisor.naver.com → **웹마스터도구** → 사이트 등록 `https://teli-teri.vercel.app`
2. 소유확인 **HTML 태그** → `content` 값 복사
3. 각 HTML `<head>`의 `<!-- naver-site-verification -->` 주석을 풀고 코드 입력 → 재배포
4. **사이트맵 제출**에 `sitemap.xml`, **웹페이지 수집**에 주요 URL 요청

### 브랜드 노출을 빨리 끌어올리는 권장 작업 (네이버 비중 큼)
- **네이버 스마트플레이스** 등록(place.naver.com): 사업자등록증으로 소유확인. 상호 `주식회사 렌더솔`/
  브랜드 `텔리테리`, 주소 `서울특별시 송파구 송파대로 222` — 사이트·플레이스·구글 비즈니스 **NAP 일치**.
- **네이버 블로그** 운영(`blog.naver.com/...`): 시공 사례를 월 2–4회, 글마다 공식 사이트로 링크.
  2026년 네이버 AI 검색이 블로그/플레이스를 크게 반영합니다.
- **구글 비즈니스 프로필**도 동일 NAP로 등록.
- 브랜드어(`텔리테리`)는 보통 2–4주 내 노출 시작, 1–3위 안착까지 2–3개월. 일반어(`인테리어` 등)는
  경쟁이 커 더 오래 걸립니다.

> **주의 — 같은 브랜드 사이트가 둘**: 현재 `teliteri.com`(아임웹)과 이 Vercel 사이트가 모두
> "텔리테리"를 표방하면 검색 노출/권위가 분산됩니다. 한쪽을 정식 사이트로 정하고, 다른 쪽은
> 정식 사이트로 **301 리다이렉트**하거나 `canonical`을 정식 도메인으로 통일하는 것을 권장합니다.

---

## 다른 환경으로 이전 (온보딩 스크립트)

다른 사람의 Notion + Vercel 로 옮길 때 `scripts/setup.mjs` 한 방으로 DB 생성·초기데이터·
환경변수·배포까지 처리합니다. (멱등 — 여러 번 돌려도 중복 생성 안 함)

**1) 수동 사전준비 (약 2분)**
1. https://www.notion.so/my-integrations → New integration(Internal) → 토큰 복사
2. Notion 에 빈 페이지 1개 생성 → 우상단 `•••` → **연결(Connections)** 로 그 인테그레이션 추가
   → 페이지 URL 복사 (API 는 이 페이지 "안"에만 DB 를 만들 수 있음)

**2) 스크립트 실행**
```bash
NOTION_TOKEN=ntn_xxx NOTION_PARENT_URL="https://www.notion.so/..." \
  node scripts/setup.mjs --base-url=https://<새-프로젝트>.vercel.app --deploy \
  --webhook=https://hooks.slack.com/services/...   # 알림 원할 때(선택)
```
- `--base-url` : 갤러리 이미지가 가리킬 도메인(기본 `https://teli-teri.vercel.app`).
  새 사이트에 자체 호스팅하려면 그 사이트를 먼저 한 번 배포해 도메인을 정한 뒤 지정.
- `--deploy` : Vercel 환경변수 등록 + `vercel --prod` 까지 실행(미지정 시 명령만 출력).
- `--webhook` : Slack/Discord Incoming Webhook. 넣으면 새 상담 알림이 자동으로 감.

스크립트가 하는 일: ① 갤러리/상담/홈문구 DB 생성(또는 재사용) ② 갤러리 9개·홈 문구 6개
시딩 ③ `.env` 작성 ④ (`--deploy`) Vercel env + 배포.

**3) 새 상담 알림** (둘 중 택1)
- **자동(코드)**: 위 `--webhook` 사용 → Slack/Discord 즉시 알림. (env `CONSULT_WEBHOOK_URL`)
- **수동(Notion 푸시, 1클릭)**: 상담 DB → ⚡ 자동화 → "페이지 추가됨 → 나에게 알림".
  *(Notion 자동화는 API 로 못 켜서 이 한 단계만 수동입니다.)*

## 환경변수 요약

| 변수 | 용도 | 필수 |
|------|------|------|
| `NOTION_TOKEN` | Notion 인테그레이션 시크릿 | ✅ |
| `NOTION_GALLERY_DB_ID` | 갤러리(프로젝트) DB ID | 갤러리 연동 시 |
| `NOTION_CONSULT_DB_ID` | 상담 신청 DB ID | 상담 저장 시 |
| `NOTION_CONTENT_DB_ID` | 홈 문구(키-값) DB ID | 홈 문구 편집 시 |
| `NOTION_ABOUT_DB_ID` | About 콘텐츠 단일 DB ID(행마다 섹션·종류·내용) | About 편집 시 |
| `NOTION_ABOUT_PAGE_ID` | About DB 를 담는 부모 페이지 ID(시딩 위치) | 시딩 시 |
| `CONSULT_WEBHOOK_URL` | 새 상담 알림 Slack/Discord 웹훅 | ❌ (선택) |
| `NOTION_VERSION` | Notion API 버전(기본 `2022-06-28`) | ❌ |
