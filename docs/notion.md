# Notion 콘텐츠 관리

[프로젝트 안내](../README.md) · [환경변수 예시](../.env.example)

## Notion 연동

갤러리·상담 신청·홈 문구·About은 Notion 데이터베이스 4개와 연결됩니다. 시크릿 토큰이 필요하므로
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

연결 실패 시 갤러리는 오류 안내와 재시도 버튼을 표시합니다. 공개된 프로젝트가 없으면 빈 상태를 표시합니다. 샘플 프로젝트나 다른 작품의 사진으로 대체하지 않습니다.

**홈 화면도 같은 DB를 사용합니다** — 커버는 `순서 1` 프로젝트의 첫 컷, 대표작 3개는 순서 1–3,
"전체 작업" 목록은 4번째부터 최대 6개가 자동 표시됩니다. 즉 **Notion 에서 순서 1–3에 둔
프로젝트가 홈의 얼굴**이 됩니다. 갤러리 조회 실패 시 홈은 브랜드 커버와 오류 안내를 표시합니다. 홈 문구 조회 실패 시에는 기본 브랜드 문구를 유지합니다.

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
| 첨부 도면 | `첨부`/`도면`/`Attachment` | **파일(files)** — 실제 파일 첨부 |
| 동의 | `개인정보 동의`/`동의`/`Consent` | 체크박스 |
| 상태 | `상태`/`Status` | 선택 또는 상태(status) — 자동으로 `신규 접수` |
| (선택) 메모 | `메모`/`비고` | 텍스트 |

> **첨부 파일**: PDF·PNG·JPG·JPEG·HEIC·WEBP, 최대 3MB. 서버가 Notion에 업로드합니다.
> 기존 DB의 첨부 속성이 텍스트면 파일명만 저장하는 하위 호환을 유지합니다.
> 업로드 실패나 파일명만 저장된 경우 상담 접수는 유지하고, 완료 화면에 별도 파일 전달 안내를 표시합니다.
> 새 DB는 `scripts/setup.mjs`가 `files` 속성으로 생성합니다. 기존 DB는 자동 변경하지 않습니다.

서버에서도 화면의 필수 항목, 연락처·이메일·면적·착공일, 개인정보 동의를 검증합니다.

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
vercel env add NOTION_ABOUT_DB_ID    # About DB ID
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
정상 제공되지 않아 갤러리·상담은 오류 안내를 보여줍니다).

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
