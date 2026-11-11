# 배포·복구

[프로젝트 안내](../README.md) · [환경변수](environment.md) · [이관 체크리스트](handover.md)

## 프로젝트 설정

| 항목 | 값·확인 기준 |
|---|---|
| 호스팅 | Vercel, 정적 파일 + Node 서버 함수 |
| Framework / Root Directory | `Other` / `.` |
| 빌드 / 출력 | 별도 빌드 명령·출력 디렉터리 없음 |
| Node | `24.x` (`.nvmrc`와 일치) |
| 라우팅·이미지 설정 | `vercel.json` |
| Production Branch | 대시보드에서 실제 지정 확인. 작업 브랜치와 구분 |
| 현재 활성 배포 | 대시보드에서 도메인이 가리키는 배포 URL·커밋 SHA 기록 |

저장소에 `package.json`은 없습니다. 프레임워크 자동 감지로 빌드 명령을 추가하지 않습니다. 로컬의 `.vercel` 연결 정보는 인수자가 `vercel link`로 다시 만듭니다.

## Preview 검수

```bash
node --test tests/*.test.cjs
tsc --noEmit -p tsconfig.json
vercel env run -e preview -- node scripts/check-env.mjs --environment=preview
git push -u origin 작업-브랜치
```

`tsc`는 별도 TypeScript CLI가 있는 환경에서 실행합니다. Git 연동이 되어 있으면 운영 브랜치 외의 push로 Preview가 생성됩니다. Preview 변수는 개발·검수 Notion을 가리켜야 합니다. Production 브랜치 push와 `vercel --prod`는 운영 배포를 만들 수 있습니다. [환경별 배포 설명](https://vercel.com/docs/environment-variables)

Git 연동을 쓰지 않는 경우에는 연결 대상 팀·프로젝트를 먼저 확인하고 `vercel`로 Preview를 생성할 수 있습니다. 출력된 공개 주소에서 [운영 매뉴얼의 확인 항목](manual.md#인수변경-후-확인)을 점검합니다. `localhost`에서 통과한 것만으로 공개 배포의 이미지 최적화·캐시·함수를 검증한 것은 아닙니다.

## 운영 반영

1. 인계·검수가 끝난 PR의 변경과 Preview를 담당자가 확인합니다.
2. 현재 활성 운영 배포 URL·SHA와 환경변수 변경 유무를 기록합니다.
3. Production의 토큰·DB 연결·선택 웹훅을 확인합니다.
4. 정해진 운영 브랜치로 병합합니다. Git 자동 배포를 사용하지 않을 때만, 검증한 커밋에서 연결 대상을 확인한 뒤 `vercel --prod`를 실행합니다.
5. 실제 운영 도메인의 홈·갤러리·About·상담 화면, 이미지·함수 응답과 에러 로그를 확인합니다. 시험 접수는 담당자와 합의한 방식으로 식별·정리합니다.

이 문서 작성·브랜치 push·PR 작성 자체는 운영 반영 완료가 아닙니다. 환경변수 변경은 새 배포에만 적용되고 기존 배포에는 소급되지 않습니다. [공식 설명](https://vercel.com/docs/environment-variables)

## 장애 시 복구

**코드·화면 문제**라면 Vercel의 Deployments에서 도메인이 가리키는 배포를 확인하고 이전 정상 배포로 되돌립니다. CLI를 사용할 경우 대상 배포 URL 또는 ID를 명시합니다.

```bash
vercel rollback 이전-정상-배포-URL-또는-ID
```

복구 후 운영 도메인에서 다시 검수합니다. 잘못된 변경이 다음 자동 배포에 재등장하지 않도록 Git에서도 원인 커밋을 수정하거나 revert PR을 만듭니다.

**환경변수·Notion·DNS 문제**는 코드 롤백만으로 복구되지 않을 수 있습니다. 폐기한 토큰을 쓰는 이전 배포는 동작하지 않을 수 있으므로, 유효한 설정으로 새 배포를 만들거나 검증된 복구 배포를 사용합니다. Notion 콘텐츠·상담 삭제는 DB 백업과 운영 절차로 복원하고, DNS는 기록한 이전 레코드로 복구합니다. 재접수 요청 전 DB의 실제 저장 여부를 확인합니다.

## 도메인과 SEO

소스는 `https://teli-teri.vercel.app`을 기준으로 canonical·Open Graph·구조화 데이터·사이트맵을 작성합니다. 도메인 소유자·등록기관·현재 DNS·Vercel 연결은 이관 당일 확인합니다. 저장소에 등장하는 다른 도메인만 보고 실제 소유권이나 활성 사이트를 단정하지 않습니다.

도메인을 변경할 때는 다음 위치를 검색해 새 공식 주소로 갱신합니다.

```bash
rg -n 'https://teli-teri\.vercel\.app' pages assets api robots.txt sitemap.xml scripts
```

- `robots.txt`의 Sitemap, `sitemap.xml`의 URL.
- `pages/*.html`의 canonical, `og:url`, JSON-LD와 절대 이미지 주소.
- 코드·초기 샘플 이미지의 절대 주소. 이미 Notion에 저장된 외부 이미지 주소도 별도로 확인.
- Vercel의 도메인·HTTPS·기존 주소 리다이렉트, Google Search Console·네이버 서치어드바이저의 속성·소유권·사이트맵.

한 공식 주소를 정하고 기존 도메인의 이동 경로를 검증합니다. DNS 소유권 이전과 Vercel 프로젝트 이전은 각각 확인합니다. 검색 도구 등록·색인 상태는 계정에서 직접 확인하며, 메타데이터가 있다는 사실만으로 색인이나 검색 순위를 보장하지 않습니다.
