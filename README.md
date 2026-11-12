# teli teri — 인테리어 디자인 웹사이트

Rendersol Inc.의 인테리어 브랜드 teli teri 웹사이트입니다. HTML·CSS·JavaScript와 Vercel Node 함수로 구성하며, 갤러리·홈 문구·About은 Notion DB를 사용하고 상담은 Tally 폼을 삽입합니다. 별도 프레임워크, 빌드 명령, 런타임 npm 의존성은 없습니다.

상담 페이지는 Tally 폼 `GxLBvp`를 사용합니다. 질문·제출·Notion 연결·알림은 Tally에서 관리합니다. 기존 `/api/consult`는 호환용으로 보존되어 있으며 현재 화면에서는 호출하지 않습니다. 아래 상담 DB 환경변수와 기존 상담 API 검증은 해당 호환 기능에 관한 안내입니다. 로컬·Preview도 같은 Tally 폼을 사용하므로 시험 제출 전 수신처를 확인합니다.

## 처음 인수받았다면

1. [이관 체크리스트](docs/handover.md)에서 GitHub·Vercel·Notion·도메인의 권한을 확인합니다.
2. [환경변수 설정](docs/environment.md)에 따라 Development 연결을 준비합니다.
3. 아래 명령으로 실행하고 [운영 매뉴얼](docs/manual.md)의 확인 항목을 점검합니다.
4. 운영 반영은 [배포·롤백 절차](docs/deployment.md)에 따라 별도로 진행합니다.

기존 사이트를 인계할 때는 **초기 시딩 스크립트를 실행하지 않습니다.** `scripts/setup.mjs`는 새 DB와 샘플 데이터를 준비하는 도구이며 기존 운영 데이터를 복사하지 않습니다.

## 로컬 실행

Node.js **24.x**와 Git이 필요합니다. Vercel 프로젝트도 현재 Node 24.x입니다. `.nvmrc`를 사용하면 `nvm install` 후 `nvm use`로 맞출 수 있습니다.

```bash
git clone https://github.com/khakiee/teli-teri.git
cd teli-teri
npm install --global vercel
vercel login
vercel link
vercel env ls development
vercel dev --listen 3000
```

인계 후 저장소 소유자가 바뀌었다면 새 저장소 URL로 clone합니다. `vercel link`에서는 **인수받은 팀의 기존 teli-teri 프로젝트**를 선택합니다. 권한이 없거나 프로젝트가 보이지 않으면 소유자에게 확인하고, 같은 이름의 새 프로젝트를 임의로 만들지 않습니다.

`vercel dev`는 연결된 프로젝트의 **Development 환경변수를 메모리에 내려받습니다.** `.env.example`에 값을 적거나 `.env.local`만 편집하는 것으로 Vercel 설정을 대신할 수 없습니다. 환경변수 변경 후에는 개발 서버를 재시작합니다. [공식 동작 설명](https://vercel.com/docs/environment-variables#development-environment-variables)

- 컴퓨터: `http://localhost:3000`
- 같은 Wi-Fi의 휴대전화: `http://컴퓨터의-사설-IP:3000`. macOS에서는 `ipconfig getifaddr en0`로 확인합니다.
- 로컬호스트·사설 IP에서는 원본 이미지를 사용하고, 공개 배포에서는 Vercel 이미지 최적화를 사용합니다.
- `python3 -m http.server`는 CSS·HTML 확인용입니다. API·SSR·상담 접수 검증에는 사용할 수 없습니다.

이 저장소에는 `package.json`이 없습니다. 앱 의존성을 설치하기 위한 `npm install`이나 `npm run dev`는 필요하지 않습니다.

## 환경변수 확인

필수 이름은 `NOTION_TOKEN`, `NOTION_GALLERY_DB_ID`, `NOTION_CONSULT_DB_ID`, `NOTION_CONTENT_DB_ID`, `NOTION_ABOUT_DB_ID`입니다. 실제 값은 Vercel 또는 별도의 비밀정보 보관소로 전달합니다.

```bash
# 값은 출력하지 않고, 선택되는 변수 이름·필수 값·ID 형식만 확인합니다.
vercel env run -e development -- node scripts/check-env.mjs --environment=development
vercel env run -e preview -- node scripts/check-env.mjs --environment=preview
```

파일 기반 점검이 필요한 경우에만 Development 값을 내려받습니다. 기존 `.env.local`을 덮어쓰는지 먼저 확인하세요.

```bash
vercel env pull .env.local --environment=development
node --env-file=.env.local scripts/check-env.mjs --environment=development
```

`.env.local`은 평문 비밀값을 담습니다. Git·배포·문서 첨부에서 제외합니다. 환경별 우선순위, 선택 변수와 시딩 전용 변수는 [환경변수 설정](docs/environment.md)을 따릅니다.

## 검증

```bash
node --test tests/*.test.cjs
tsc --noEmit -p tsconfig.json  # TypeScript CLI가 있는 경우의 서버 코드 타입 검사
```

자동 테스트는 Notion·웹훅 호출을 대체하며 외부 DB에 쓰지 않습니다. 다음 브라우저 검사는 별도로 실행 중인 `vercel dev`와 Aside CLI를 사용합니다.

```bash
aside repl --file tests/browser/gallery-touch.browser.js
aside repl --file tests/browser/about-motion.browser.js
```

갤러리 검사는 첫 공개 프로젝트에 사진 2장 이상이 필요합니다. 두 검사는 브라우저 내 동작을 확인하며 실제 iPhone·Android 검증을 대신하지 않습니다. **상담 폼을 수동 제출하면 연결된 Notion DB에 실제 저장**되므로 Development DB를 먼저 확인합니다.

## 화면과 소스

전체 구성과 페이지별 역할, Notion 데이터 흐름은 [전체 구조와 Notion 연계](docs/architecture.md)를 참고합니다.

| 공개 경로 | 마크업 | 동작 |
|---|---|---|
| `/` | `pages/index.html` | 세로 전시 덱, 대표작 수동 탐색과 선택적 자동 넘김 |
| `/gallery.html` | `pages/gallery.html` | 프로젝트 인덱스, 사진·캡션, 터치·드래그·트랙패드, 확대 보기 |
| `/about.html` | `pages/about.html` | 회사·대표·작업 과정·영상·오시는 길 |
| `/consulting.html` | `pages/consulting.html` | 질문별 상담 폼, 첨부·동의·접수 결과 |

```text
assets/css/site.css       공통 색상·서체·내비·표면
assets/css/pages/         페이지별 스타일
assets/js/site.js        공통 내비·모션 설정
assets/js/utils.js       브라우저·서버 공용 표시 유틸리티
assets/js/pages/         home.js · gallery.js · about.js · consulting.js
assets/images/          저장소 이미지와 초기 샘플
api/                    Notion 조회·이미지 프록시·상담 저장·서버 렌더링
pages/                  HTML 구조·SEO·메타데이터
scripts/                설정 검사와 새 환경 초기화 도구
tests/                  자동 회귀·브라우저 검사
docs/                   인계·환경변수·운영·배포 문서
```

`vercel.json`이 공개 URL을 HTML 또는 서버 렌더러에 연결합니다. `<!-- server:data -->`는 초기 JSON 삽입 위치입니다. 기존 `/photo-*.jpg`, `/about-*.jpg`, `/gallery/*.jpg` 주소는 호환 라우트로 유지합니다.

## 문서

- [전체 구조와 Notion 연계](docs/architecture.md): 페이지별 역할과 데이터 전달 흐름.
- [이관 체크리스트](docs/handover.md): 권한·데이터·소유권 이전 순서와 인수 완료 기준.
- [환경변수 설정](docs/environment.md): 환경별 등록, `_DEV` 우선순위, 안전한 확인 방법.
- [운영 매뉴얼](docs/manual.md): 콘텐츠 편집, 상담 처리, 점검·장애 대응.
- [Notion 스키마](docs/notion.md): DB별 속성·키·이미지 규칙.
- [배포·롤백](docs/deployment.md): Preview 검수, 운영 반영, 도메인·복구.
- [새 환경 초기화](docs/setup.md): 비어 있는 새 환경을 만드는 경우에만 사용.
- [디자인 시스템](design.md): 현재 색상·타이포·레이아웃·모션 기준.

`.env*`, `.vercel/`, 개인 도구 설정과 진단 캐시는 인계용 소스에 포함하지 않습니다. `.impeccable/config.json`은 프로젝트 공용 디자인 검사 예외이며 앱 실행에 필요하지 않습니다. 폴더 전체는 웹 배포에서 제외됩니다.
