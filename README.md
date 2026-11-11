# teli teri — 인테리어 디자인 웹사이트

조용한 갤러리·미술관 톤의 반응형 인테리어 디자인 웹사이트.
운영: Rendersol Inc. · 브랜드: teli teri (intelligence + interior)

## 화면 구성

| 파일 | 화면 | 설명 |
|------|------|------|
| `pages/index.html` | Home | 한 장씩 넘기는 풀스크린 전시 덱 |
| `pages/gallery.html` | Gallery | 온라인 뷰어 — 대형 작품 + 프로젝트 인덱스 + 썸네일 |
| `pages/about.html` | About | 회사 소개·가치관·작업 방식·오시는 길 |
| `pages/consulting.html` | Consulting | 한 질문씩 진행되는 대화형 상담 신청 폼 |

## 디자인과 폴더 구조

현재 디자인 규칙은 [design.md](design.md)에 정리합니다.
HTML은 화면 구조와 메타데이터, CSS·JS는 `assets/` 아래의 공통 파일과 페이지별 파일에 둡니다.
페이지 HTML의 `<!-- server:data -->`는 서버가 초기 JSON 데이터를 삽입하는 위치입니다.
HTML은 `pages/`에 두고 `vercel.json`과 서버 렌더러가 기존 공개 URL에 연결합니다.
내부 링크와 에셋 경로는 루트 기준 절대 경로를 사용합니다.

```text
assets/
  images/           사이트 이미지와 gallery/ 초기 샘플
  css/
    site.css        디자인 토큰·공통 표면·내비·버튼·푸터
    pages/          페이지별 스타일
  js/
    site.js         공통 내비·reveal 초기화
    utils.js        표시용 공통 유틸리티
    pages/          home.js · gallery.js · consulting.js
api/                Vercel HTTP 함수·Notion 조회·서버 렌더링
scripts/            Notion 초기 설정 도구
docs/               Notion 설정·배포·초기 설치 가이드
tests/              외부 서비스 호출 없이 실행하는 회귀 테스트
pages/              페이지 마크업·SEO·공유 메타데이터
README.md           실행·운영·인계 안내
design.md           현재 디자인 규칙
```

기존 `/photo-*.jpg`, `/about-*.jpg`, `/gallery/*.jpg` 주소는 `vercel.json`의 호환 경로로 유지합니다.
Notion의 기존 이미지 링크도 계속 사용할 수 있습니다. 새 링크는 `/assets/images/` 경로를 사용하세요.

## 로컬 실행

```bash
vercel login      # 최초 1회
vercel dev        # http://localhost:3000
```

이 프로젝트는 Vercel **Development** 환경변수를 서버 함수에 사용합니다.
로컬 `.env.local` 파일이 있다고 해서 이 정적 HTML 프로젝트의 함수에 자동으로 전달되는 것은 아닙니다.
연결 설정은 `vercel env ls development`로 확인하고, 변경 후 `vercel dev`를 재시작하세요.
로컬에서는 원본 이미지를 사용하고, 배포 환경에서 Vercel 이미지 최적화를 적용합니다.
Production은 운영 Notion, Development는 개인 개발 Notion으로 분리합니다.
개발 대상의 토큰과 DB ID를 Development 범위에 등록하고 Production 범위를 변경하지 마세요.
`*_DEV` 변수가 있으면 비운영 환경에서 우선 사용하며, 없으면 기본 변수 이름의 값을 사용합니다.

화면만 확인할 때는 `python3 -m http.server 8000`도 사용할 수 있지만 `/api` 기능과 이미지 호환 경로는 제공되지 않습니다.

## 검증

```bash
node --test tests/*.test.cjs
tsc --noEmit -p tsconfig.json  # TypeScript CLI가 설치된 환경에서
```

회귀 테스트는 외부 서비스 호출을 대체합니다. 브라우저 검증은 `vercel dev`에서 진행하고,
상담 제출은 연결된 Notion DB에 실제 저장된다는 점을 확인하세요.

## 상세 문서

- [디자인 시스템](design.md): 현재 색상·서체·레이아웃·모션·확장 기준.
- [Notion 관리](docs/notion.md): DB 스키마·편집 방법·환경변수.
- [배포](docs/deployment.md): Vercel 배포·도메인 변경·검색엔진 등록.
- [새 환경 초기 설정](docs/setup.md): 초기 샘플과 About 시딩. 기존 운영 DB 인계와 구분.
