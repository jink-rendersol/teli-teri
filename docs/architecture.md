# 전체 구조와 Notion 연계

[프로젝트 안내](../README.md) · [운영 매뉴얼](manual.md) · [환경변수 설정](environment.md)

## 전체 구조

프레임워크와 별도 빌드 과정 없이 HTML·CSS·JavaScript로 화면을 구성합니다. Vercel은 파일을 제공하고 서버 함수(`/api`)를 실행합니다. Notion은 콘텐츠 저장소와 상담 접수 DB 역할을 합니다.

```text
방문자 브라우저
  └─ Vercel
       ├─ HTML / CSS / JavaScript / 이미지 → 화면 표시와 사용자 조작
       └─ 서버 함수 /api → 환경변수로 인증 → Notion DB 읽기·상담 저장
```

브라우저는 Notion 토큰을 받지 않습니다. 서버가 Notion에서 읽은 공개 콘텐츠만 화면에 전달합니다. 환경별 토큰·DB ID는 Vercel의 Development·Preview·Production 설정으로 나눕니다.

| 위치 | 역할 |
|---|---|
| `pages/` | 페이지별 HTML 구조와 기본 콘텐츠 |
| `assets/css/` | 공통 스타일과 페이지별 스타일 |
| `assets/js/site.js` | 공통 내비게이션과 동작 줄이기 설정 |
| `assets/js/pages/` | 페이지별 탐색·애니메이션·폼 동작 |
| `api/` | Notion 조회·상담 저장·이미지 전달·서버 렌더링 |
| `vercel.json` | 공개 주소를 HTML 또는 서버 함수로 연결 |

## 페이지별 역할

| 페이지 | 구현 내용 | 연결된 Notion DB |
|---|---|---|
| Home `/` | 커버, 대표작 3개, 브랜드 문구와 상담·About 안내. 세로 섹션 이동과 대표작 탐색 | 갤러리 + 홈 문구 |
| Gallery `/gallery.html` | 프로젝트 선택, 사진·캡션, 스와이프·화살표 탐색과 확대 보기 | 갤러리 |
| About `/about.html` | 회사·대표 소개, 작업 과정, 영상·오시는 길. 사진·구분선·읽는 단계의 강조 | About |
| Consulting `/consulting.html` | 질문별 입력, 필수값·동의 확인, 첨부와 상담 접수 | 상담 신청 |

각 페이지는 같은 이름의 CSS·JS를 사용합니다. Home의 HTML은 `pages/index.html`, CSS·JS 이름은 `home`입니다. 실제 파일은 [README의 소스 안내](../README.md#화면과-소스)에서 확인할 수 있습니다.

## Notion 데이터를 화면에 전달하는 방식

**Home·Gallery**는 서버가 Notion 데이터를 먼저 읽어 HTML에 초기 데이터로 넣습니다. 브라우저의 페이지 스크립트가 이를 사용해 사진과 문구를 표시합니다. 초기 데이터가 없으면 브라우저가 `/api/gallery`, `/api/content`를 조회합니다. 갤러리는 필요할 때 프로젝트별 사진을 나눠 불러올 수도 있습니다.

**About**은 서버가 Notion 행들을 섹션으로 묶어 HTML 본문을 만듭니다. 브라우저의 `about.js`는 표시된 콘텐츠의 모션을 담당합니다. Notion 조회 실패·시간 초과 시 HTML의 기본 소개가 표시됩니다.

**Consulting**은 Tally 폼 `GxLBvp`를 iframe으로 표시합니다. 질문·검증·제출·완료 안내는 Tally가 담당합니다. Notion 저장과 알림은 Tally에서 별도로 연결해야 하며, 임베드만으로 기존 상담 DB에 자동 연결되지는 않습니다. 기존 `/api/consult`는 호환용으로 보존되어 있으나 현재 상담 화면은 호출하지 않습니다.

Notion 조회와 데이터 변환은 주로 `api/_data.js`, 인증·환경 선택은 `api/_notion.js`에서 공통으로 처리합니다. 상담 저장은 `api/consult.js`가 담당합니다.

## 운영할 때의 기준

- 사진·프로젝트·소개·홈 문구는 **Notion에서 편집**합니다. 제목·속성·키 규칙은 [Notion 안내](notion.md)를 따릅니다.
- 화면 구성·스타일·애니메이션·폼 항목은 **저장소 코드에서 수정**합니다.
- Notion 업로드 이미지의 만료 주소는 서버 이미지 프록시가 처리합니다. 임시 이미지 주소를 코드에 직접 복사하지 않습니다.
- 콘텐츠 변경은 캐시 때문에 즉시 보이지 않을 수 있습니다. 환경변수 변경은 개발 서버 재시작 또는 새 배포가 필요합니다.
- 토큰뿐 아니라 해당 Notion DB에 연결의 접근 권한도 필요합니다. 개발·Preview는 개발 DB, Production은 운영 DB에 연결합니다.

처음 실행할 때는 [README](../README.md#로컬-실행), 콘텐츠를 바꿀 때는 [운영 매뉴얼](manual.md), 계정·프로젝트를 넘길 때는 [이관 체크리스트](handover.md)를 보면 됩니다.
