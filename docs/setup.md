# 새 환경 초기화

현재 상담 페이지는 Tally 폼 `GxLBvp`를 삽입합니다. 아래 스크립트가 만드는 상담 DB는 기존 API용이며 Tally 연결을 생성하지 않습니다. Tally 폼·응답·Notion 연결·알림 권한은 별도로 인계합니다.

[프로젝트 안내](../README.md) · [환경변수](environment.md) · [기존 사이트 인계](handover.md)

## 실행 대상

이 절차는 비어 있는 새 Notion 환경에 DB와 샘플을 만드는 경우에만 사용합니다. 기존 사이트 인계에는 기존 DB의 권한·ID를 전달합니다. 아래 스크립트는 운영 콘텐츠·상담·첨부 파일을 복사하지 않습니다.

실행 전 대상 워크스페이스·부모 페이지를 확인하고 기존 `.env`를 안전하게 백업합니다. `setup.mjs`는 출력 경로를 바꿔도 저장소 루트 `.env`를 입력으로 읽고 일부 값을 병합하므로, 기존 환경의 `.env`가 없는 별도 clone에서 새 환경을 준비하는 편이 명확합니다.

## 1. 내부 연결과 부모 페이지 준비

1. Notion의 [내부 연결 관리](https://www.notion.so/my-integrations)에서 워크스페이스 소유자가 대상 워크스페이스의 연결을 생성합니다.
2. 읽기·콘텐츠 삽입 권한을 준비하고, 빈 부모 페이지의 연결 메뉴에서 해당 연결의 접근을 허용합니다. 연결의 권한과 공유 범위는 [Notion 공식 안내](https://developers.notion.com/guides/connections-and-tokens/internal-connections)를 확인합니다.
3. `.env.example`을 `.env.setup`으로 복사해 편집기로 `NOTION_TOKEN`과 `NOTION_PARENT_URL`을 입력합니다. 실제 토큰을 명령줄 인자나 문서에 적지 않습니다.

```bash
cp .env.example .env.setup
```

`.env.setup`과 아래에서 생성할 `.env.generated`는 평문 비밀값을 포함하고 Git 제외 대상입니다. 이미 존재하면 덮어쓰지 말고 먼저 보관합니다.

## 2. 갤러리·상담·홈 문구 생성

`새-프로젝트.vercel.app`을 실제 샘플 이미지 제공 도메인으로 바꿔 실행합니다. 기본 도메인은 `https://teli-teri.vercel.app`이며, 새 도메인을 사용할 경우 해당 저장소 이미지가 공개되어 있어야 합니다.

```bash
node --env-file=.env.setup scripts/setup.mjs \
  --base-url=https://새-프로젝트.vercel.app \
  --env-out=.env.generated
```

스크립트는 부모 아래의 같은 이름 DB를 재사용하거나 생성합니다. 갤러리가 비어 있으면 샘플 프로젝트 9개, 홈 문구가 비어 있으면 키 6개를 추가합니다. 상담 DB는 빈 상태로 두고 결과를 `.env.generated`에 씁니다. 이 단계는 About DB를 생성하지 않습니다.

**`--deploy`는 붙이지 않습니다.** 해당 옵션은 연결된 Vercel 프로젝트의 Production 변수들을 삭제·재등록하고 `vercel --prod --yes`까지 실행합니다. 초기화와 검수·배포는 분리해 진행합니다. 옵션 없이 실행해도 마지막에 운영 배포 명령이 안내되지만, 새 환경 검수 전에 그대로 실행하지 않습니다.

`CONSULT_WEBHOOK_URL`은 `.env.setup`의 프로세스 환경에서 읽을 수 있습니다. 선택 옵션 `--webhook`에 실제 URL을 넣으면 명령 기록에 남을 수 있으므로 파일 또는 비밀정보 보관소를 사용합니다.

## 3. About 생성

`.env.setup`에 **개발 대상의** `NOTION_TOKEN_DEV`, `NOTION_ABOUT_PAGE_ID_DEV`를 설정합니다. 부모 페이지 ID는 URL의 32자리 ID입니다. 기존 About DB를 재사용할 경우 `NOTION_ABOUT_DB_ID_DEV`도 설정합니다.

```bash
node --env-file=.env.setup scripts/seed-about.mjs --only=dev
```

기본 실행도 dev만 대상으로 합니다. 설정된 About DB 또는 부모 아래의 기존 About DB를 재사용하고, 행이 있으면 그대로 보존합니다. 빈 DB에만 초기 45개 행을 넣습니다. 기존 DB가 여러 개 발견되면 ID를 명시해야 합니다. 아카이브·삭제·`--clean` 기능은 없습니다.

출력된 DB ID를 `.env.setup`의 `NOTION_ABOUT_DB_ID_DEV`에 직접 기록합니다. 스크립트가 이 파일을 자동 갱신하지 않습니다. 웹 환경에서는 [환경별 등록 규칙](environment.md)에 맞춰 기본 이름 또는 `_DEV` 이름으로 등록합니다.

운영용 새 About DB를 만드는 경우에만 별도로 기본 `NOTION_TOKEN`, `NOTION_ABOUT_PAGE_ID`, 선택 `NOTION_ABOUT_DB_ID`를 준비하고 `--only=prod`를 사용합니다. `--only=both`는 두 환경을 실제로 변경하므로 일상 검수에 사용하지 않습니다.

## 4. Vercel 등록과 검수

1. 수신 팀의 Vercel 프로젝트에 연결합니다. Framework `Other`, Root Directory `.`, Node `24.x`, 별도 빌드 명령 없음으로 준비합니다.
2. 토큰과 네 DB ID를 [환경변수 안내](environment.md)에 따라 Development·Preview에 먼저 등록합니다. `.env.generated`는 Vercel에 자동 동기화되지 않습니다.
3. `scripts/check-env.mjs`로 형식을 확인하고 `vercel dev --listen 3000`에서 콘텐츠를 검수합니다.
4. 개발 상담 DB에 시험 접수·첨부를 확인하고 샘플 사진·문구를 실제 콘텐츠로 바꿉니다.
5. 운영 DB·Production 변수는 별도로 준비하고 [배포 절차](deployment.md)를 따릅니다.

알림이 필요하면 `CONSULT_WEBHOOK_URL`을 환경별로 등록합니다. Notion 자체 알림·자동화는 운영자가 사용하는 워크스페이스에서 직접 설정하고 시험합니다. 이 저장소가 Notion 알림 자동화를 생성하지는 않습니다.
