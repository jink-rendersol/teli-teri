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
- `js/site.js` — 내비 · 스크롤 리빌 · 갤러리 뷰어 · 상담 폼 검증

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

Vercel 정적 호스팅 (`vercel --prod`).
