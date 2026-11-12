# 환경변수 설정

현재 상담 화면은 Tally 폼을 사용하며 사이트의 Notion 토큰·상담 DB 변수로 Tally 저장 대상이 정해지지 않습니다. Tally의 Notion 연결·알림은 Tally에서 별도 설정합니다. 아래 필수 5개 변수와 검사 명령은 보존된 기존 `/api/consult`까지 포함하며, 콘텐츠 화면에는 토큰과 갤러리·홈 문구·About DB 설정을 사용합니다.

[프로젝트 안내](../README.md) · [이관 체크리스트](handover.md) · [환경변수 예시](../.env.example)

## 1. 어디에 등록하는가

웹사이트의 설정 원본은 **Vercel 프로젝트 → Settings → Environment Variables**입니다. 환경을 선택해 값을 등록합니다. 같은 이름이라도 환경마다 다른 값을 가질 수 있습니다.

| Vercel 환경 | 연결할 Notion | 용도 |
|---|---|---|
| Development | 개발·검수 DB | `vercel dev` 로컬 실행 |
| Preview | 개발·검수 DB | 작업 브랜치·PR 미리보기 |
| Production | 운영 DB | 실제 고객이 사용하는 사이트 |

Development와 Preview를 운영 상담 DB에 연결하지 않습니다. 기본 이름으로 등록해도 Vercel의 환경별 값이 분리되므로 `_DEV` 접미사가 반드시 필요한 것은 아닙니다. [Vercel 환경변수](https://vercel.com/docs/environment-variables)

## 2. 필요한 변수

사이트 전체를 운영하려면 다음 5개가 모두 필요합니다. 한 기능의 DB가 빠지면 그 기능만 오류·빈 상태 또는 정적 기본 콘텐츠를 보여줄 수 있습니다.

| 이름 | 값의 출처 | 사용 기능 |
|---|---|---|
| `NOTION_TOKEN` | 해당 워크스페이스의 내부 연결 토큰 | 서버의 Notion 인증 |
| `NOTION_GALLERY_DB_ID` | 갤러리 DB의 ID | Home 커버·대표작, Gallery |
| `NOTION_CONSULT_DB_ID` | 상담 신청 DB의 ID | 상담 저장·첨부 속성 확인 |
| `NOTION_CONTENT_DB_ID` | 홈 문구 DB의 ID | 선언문·상담 유도·About 초대 문구 |
| `NOTION_ABOUT_DB_ID` | About DB의 ID | About 콘텐츠·업로드 이미지 |

DB ID는 DB URL의 32자리 ID 또는 하이픈이 있는 UUID입니다. `?v=` 뒤의 뷰 ID나 전체 URL을 넣지 않습니다. 연결 토큰은 네 DB를 읽을 수 있어야 하며, 상담 저장에는 콘텐츠 삽입 권한도 필요합니다. 각 DB를 내부 연결에 공유하는 절차는 [Notion 스키마](notion.md)를 따릅니다.

| 선택 변수 | 기본·주의점 |
|---|---|
| `CONSULT_WEBHOOK_URL` | 미설정이면 알림 생략. 설정 시 이름·연락처·주소·상담 내용이 수신 채널로 전송됨 |
| `NOTION_VERSION` | 미설정이면 `2022-06-28`. 현재 코드가 사용하는 DB API 구조에 맞춘 값이므로 버전만 임의로 올리지 않음 |
| `NOTION_ABOUT_PAGE_ID` | About DB 생성·시딩의 부모 페이지. 일반 웹 실행에는 불필요 |
| `NOTION_PARENT_URL` | `scripts/setup.mjs`가 새 DB들을 만들 부모 페이지 URL. 웹 실행에는 불필요 |

`CONSULT_WEBHOOK_URL`과 `NOTION_VERSION`에는 **`_DEV` 우선 조회가 없습니다.** 웹훅은 환경별로 테스트/운영 채널을 나눠 등록하거나 Development·Preview에서는 비워둡니다. `VERCEL_ENV`는 플랫폼이 제공하는 값이므로 직접 등록하지 않습니다.

## 3. 현재 프로젝트의 등록 방식

2026-11-12에 `vercel env ls`로 **이름과 적용 범위만** 확인한 상태입니다. 값의 일치 여부·DB 접근 권한을 검증했다는 뜻은 아닙니다.

| 환경 | 등록된 이름 |
|---|---|
| Development | 기본 이름 5개 + `NOTION_ABOUT_PAGE_ID` |
| Production | 기본 이름 5개 + `NOTION_ABOUT_PAGE_ID` |
| Preview | 위 6개 이름의 `_DEV` 버전 |

같은 날 세 환경 모두 `scripts/check-env.mjs`의 필수 값·ID 형식 검사를 통과했습니다. DB의 실제 내용·접근 권한과 개발/운영 분리는 별도로 검수해야 합니다. 이관 직전 다시 확인합니다. Preview의 기존 `_DEV` 등록을 기본 이름으로 바꿀 때는 토큰과 DB 4개를 함께 맞추고, 오래된 `_DEV` 값이 남아 새 기본값을 덮어쓰지 않는지 확인합니다.

## 4. 코드의 조회 우선순위

`api/_notion.js`의 `pick()`은 다음과 같이 선택합니다.

| `VERCEL_ENV` | 우선순위 |
|---|---|
| `production` | 기본 이름만 사용. `_DEV`는 무시 |
| 그 외: development·preview·일반 로컬 | 비어 있지 않은 `이름_DEV` → 기본 이름 |

예를 들어 Preview에 `NOTION_CONSULT_DB_ID_DEV`와 `NOTION_CONSULT_DB_ID`가 함께 있으면 `_DEV`가 선택됩니다. `_DEV`를 안 넣었다고 실행이 차단되는 구조는 아닙니다. 기본값에 운영 DB ID가 들어 있으면 비운영에서도 운영 DB를 사용할 수 있으므로 **등록 범위와 실제 DB를 함께 확인**합니다.

이전 설정과의 호환을 위해 `NOTION_API_KEY`/`NOTION_SECRET`, `NOTION_*_DATABASE_ID`도 코드가 인식합니다. 새 등록에는 표의 정규 이름을 사용합니다. 후보 이름 간에는 코드의 순서가 먼저 적용되므로, 같은 역할의 이름을 중복 등록하지 않습니다.

## 5. 기존 프로젝트를 인수한 경우

```bash
vercel login
vercel link
vercel env ls development
vercel env ls preview
vercel env ls production
```

`vercel link`에서 수신 팀과 기존 프로젝트를 선택합니다. `.vercel/project.json`은 기기별 연결 정보라 전달·커밋하지 않습니다. 팀 이전 후 CLI가 예전 팀을 보고 있으면 `.vercel`을 따로 백업한 뒤 `vercel link`로 다시 연결합니다.

형식 점검은 다음처럼 실행합니다. 검사기는 실제 값을 출력하지 않으며 Notion·웹훅을 호출하지 않습니다.

```bash
vercel env run -e development -- node scripts/check-env.mjs --environment=development
vercel env run -e preview -- node scripts/check-env.mjs --environment=preview
vercel env run -e production -- node scripts/check-env.mjs --environment=production
```

이 검사는 필수 설정의 존재, 서버와 같은 변수 선택, DB ID 형식을 확인합니다. 비어 있는 값·예시 문자열·잘못된 ID에는 종료 코드 1, 잘못된 옵션에는 2를 반환합니다. 성공 코드 0이어도 실제 권한과 올바른 DB 연결은 별도로 확인해야 합니다.

CLI의 `env run`이 없는 버전이라면 Vercel CLI를 갱신하거나, 권한 있는 담당자가 내려받은 파일로 점검합니다. [Vercel CLI env](https://vercel.com/docs/cli/env)

```bash
vercel env pull .env.local --environment=development
node --env-file=.env.local scripts/check-env.mjs --environment=development
```

기존 파일의 덮어쓰기를 먼저 확인합니다. `vercel dev` 자체에는 `env pull`이 필요하지 않습니다. 연결된 프로젝트의 Development 값을 메모리에 내려받습니다. `.env.local`은 별도 Node 명령에 값을 전달하거나 점검할 때 쓰는 파일입니다.

## 6. 새 프로젝트에 등록하는 경우

Vercel 대시보드에서 환경을 선택해 등록하거나 아래 명령을 사용합니다. 실제 값은 프롬프트에 붙여 넣고, 명령줄 인자에 토큰을 쓰지 않습니다.

```bash
vercel env add NOTION_TOKEN development
vercel env add NOTION_GALLERY_DB_ID development
vercel env add NOTION_CONSULT_DB_ID development
vercel env add NOTION_CONTENT_DB_ID development
vercel env add NOTION_ABOUT_DB_ID development
```

Preview는 같은 이름을 `preview` 대상으로 등록하되 개발·검수 DB 값을 사용합니다. Production은 `production` 대상으로 운영 DB 값을 등록합니다. 이미 같은 이름이 있으면 대시보드에서 편집하거나 `vercel env update 이름 환경`을 사용합니다. 선택 웹훅과 초기화용 부모 페이지는 필요한 환경에만 추가합니다.

변경 후 로컬은 `vercel dev`를 재시작합니다. 배포 환경은 **새 배포에만** 새 값이 적용되므로 [배포 절차](deployment.md)를 거쳐 반영합니다. 환경변수를 편집하는 것만으로 현재 운영 배포가 갱신되지는 않습니다. [공식 설명](https://vercel.com/docs/environment-variables)

## 7. 초기화 스크립트의 환경은 별개

- `scripts/setup.mjs`: 기본 토큰과 부모 URL을 프로세스 또는 `.env`에서 읽고 DB·샘플을 생성합니다. `_DEV` 자동 선택이 없으며, `--deploy`는 Production 환경변수 갱신과 운영 배포까지 수행합니다.
- `scripts/seed-about.mjs`: `.env`와 프로세스 환경을 읽습니다. 기본 실행은 `NOTION_TOKEN_DEV`·`NOTION_ABOUT_PAGE_ID_DEV`를 사용하는 **dev만** 대상으로 합니다. `--only=prod` 또는 `--only=both`는 명시적인 운영 작업입니다.
- `.env.local`을 두 도구가 자동으로 읽지는 않습니다. 파일을 사용할 경우 Node 24의 `node --env-file=파일 ...`로 명시적으로 전달합니다.

기존 사이트 인계에는 두 도구를 실행할 필요가 없습니다. 새 환경 생성만 [초기화 안내](setup.md)를 따릅니다.

## 8. 비밀값 전달·교체

비밀값은 수신자가 접근할 수 있는 비밀정보 보관소로 전달합니다. 토큰·웹훅 URL을 README, Git 커밋, PR, 스크린샷에 넣지 않습니다. `.env*`는 Git·배포 제외 대상입니다.

새 소유자 명의의 Notion 연결로 바꿀 때는 새 토큰에 네 DB를 공유하고 비운영에서 검증한 뒤 운영 값을 바꿉니다. 새 배포가 정상임을 확인한 후 이전 토큰을 폐기합니다. 이전 배포가 오래된 토큰을 사용한다면 해당 배포로의 롤백도 실패할 수 있으므로, 새 토큰으로 검증된 복구 기준 배포를 확보합니다.
