# 새 환경 초기 설정

[프로젝트 안내](../README.md) · [Notion 스키마와 환경변수](notion.md)

## 다른 환경으로 이전 (온보딩 스크립트)

다른 환경에 새로 설치할 때 `scripts/setup.mjs`로 갤러리·상담·홈 문구 DB를 준비합니다.
기존 DB에 행이 있으면 초기 데이터를 넣지 않습니다. **기존 운영 데이터를 이관하는 스크립트는 아닙니다.**
기존 사이트를 인계한다면 DB를 재생성하지 말고 기존 DB 권한과 환경변수를 전달하세요.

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

스크립트가 하는 일: ① 갤러리/상담/홈문구 DB 생성(또는 재사용) ② 갤러리 샘플 9개·홈 문구 6개
시딩 ③ `.env` 작성 ④ (`--deploy`) Vercel env + 배포.

**3) About DB 준비**

`.env`의 `NOTION_ABOUT_PAGE_ID`에 인테그레이션을 연결한 부모 페이지 ID를 설정합니다.
개발 환경은 `NOTION_TOKEN_DEV`, `NOTION_ABOUT_PAGE_ID_DEV`를 사용합니다.

```bash
node scripts/seed-about.mjs                 # 개발 환경만 (기본)
node scripts/seed-about.mjs --only=prod     # 운영을 대상으로 할 때 명시
```

설정된 `NOTION_ABOUT_DB_ID` 또는 부모 페이지 아래의 `About` DB를 재사용합니다.
기존 행이 있으면 편집 내용을 보존하고 시딩을 생략합니다. DB가 없으면 생성하고, 빈 DB에만 초기 데이터를 넣습니다.
아카이브·삭제는 수행하지 않으며 `--clean`은 지원하지 않습니다.
출력된 DB ID를 `.env`와 Vercel의 `NOTION_ABOUT_DB_ID`에 등록한 뒤 재배포합니다.
DB를 새로 만드는 작업은 기존 콘텐츠의 이전이나 백업을 대신하지 않습니다.

**4) 새 상담 알림** (둘 중 택1)
- **자동(코드)**: 위 `--webhook` 사용 → Slack/Discord 즉시 알림. (env `CONSULT_WEBHOOK_URL`)
- **수동(Notion 푸시, 1클릭)**: 상담 DB → ⚡ 자동화 → "페이지 추가됨 → 나에게 알림".
  *(Notion 자동화는 API 로 못 켜서 이 한 단계만 수동입니다.)*
