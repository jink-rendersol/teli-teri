/* ============================================================
   About 구조 맵 생성기 → api/_about-map.json

   About SSR(getAboutSections)의 콜드 지연 원인은 노션 blocks/children 의
   의존적 3단 왕복(부모→섹션페이지→미니DB)이다. 이 맵에 섹션 순서·유형·
   미니DB id·이미지를 미리 굳혀두면 런타임은 children 왕복을 건너뛰고 DB 행만
   1왕복으로 병렬 조회한다(콜드 대폭 단축). 텍스트/행은 여전히 라이브라 5분 반영 유지.

   ⚠️ About 의 섹션 추가/삭제/순서변경, 이미지 교체, 미니DB 이름변경 후에는
      이 스크립트를 다시 실행해 커밋·배포해야 반영된다(구조성 변경만 해당).

   사용:  node scripts/build-about-map.mjs      # prod(RENDERSOL) 워크스페이스 기준
   ============================================================ */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// .env 로드 (NOTION_TOKEN = RENDERSOL prod 토큰)
for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split(/\n/)) {
  if (!line.trim() || line.startsWith('#') || !line.includes('=')) continue;
  const k = line.slice(0, line.indexOf('=')).trim();
  process.env[k] = line.slice(line.indexOf('=') + 1).trim();
}
// prod 워크스페이스 기준으로 생성 (pick 이 _DEV 를 무시하도록) — require 이전에 설정해야 함
process.env.VERCEL_ENV = 'production';

const { buildAboutMap } = require(join(ROOT, 'api', '_data.js'));

const map = await buildAboutMap();
if (!map) { console.error('✗ 맵 생성 실패: NOTION_TOKEN / NOTION_ABOUT_PAGE_ID 확인'); process.exit(1); }
map.generatedAt = new Date().toISOString();

// 안전장치: 맵은 배포물에 굳어지므로 만료되는 노션 업로드(S3 서명 URL)를 박으면 ~1시간 뒤 깨진다.
// About 이미지는 외부 URL(자체호스팅/유튜브) 규약. 만약 만료성 URL 이 섞이면 생성 거부.
const bad = [];
for (const s of map.sections) for (const im of (s.images || [])) {
  if (/amazonaws\.com|X-Amz-|notion\.so\/image|\/secure\.notion-static\.com/.test(im.src || '')) bad.push(`[${s.type}] ${im.src}`);
}
if (bad.length) {
  console.error('✗ 만료성(노션 업로드) 이미지 URL 이 감지됨 — 맵에 굳히면 깨진다. 외부 URL 로 교체 후 재실행:');
  for (const b of bad) console.error('   ' + b);
  process.exit(1);
}

const out = join(ROOT, 'api', '_about-map.json');
writeFileSync(out, JSON.stringify(map, null, 2) + '\n');
console.log(`✓ ${out}`);
console.log(`  parentId=${map.parentId}  섹션 ${map.sections.length}개`);
for (const s of map.sections) {
  console.log(`   - ${(s.type || '(유형없음)').padEnd(12)} DB ${s.dbs.length}개  이미지 ${s.images.length}개`);
}
