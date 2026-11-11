# 배포와 검색엔진 등록

[프로젝트 안내](../README.md) · [Notion 설정](notion.md)

## 배포

Vercel 호스팅. 정적 파일 + `/api` 서버리스 함수가 함께 배포됩니다.

```bash
vercel --prod
```

별도 빌드 단계·`package.json` 없이 동작합니다(함수는 의존성 없는 Node 런타임, 전역 `fetch` 사용). 현재 운영 주소는 **https://teli-teri.vercel.app** 입니다.

> ⚠️ 정식 도메인을 `teli-teri.vercel.app` 이 아닌 다른 주소(예: `teliteri.com`)로 옮기면,
> `robots.txt` · `sitemap.xml` · 각 HTML `<head>`의 `canonical`/`og:url`/JSON-LD URL을
> 새 주소로 일괄 치환해야 합니다. (현재는 전부 `https://teli-teri.vercel.app` 기준)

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

> **주의 — 같은 브랜드 사이트가 둘**: 현재 `teliteri.com`(아임웹)과 이 Vercel 사이트가 모두
> "텔리테리"를 표방하면 검색 노출/권위가 분산됩니다. 한쪽을 정식 사이트로 정하고, 다른 쪽은
> 정식 사이트로 **301 리다이렉트**하거나 `canonical`을 정식 도메인으로 통일하는 것을 권장합니다.
