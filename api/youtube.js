/* ============================================================
   GET /api/youtube            → 채널 최신 영상 (기본 6개)
   GET /api/youtube?limit=3    → 개수 제한

   YouTube 채널(@designerjinsun)의 공개 RSS 피드를 읽어 최신 영상을
   반환한다. API 키 불필요. 핸들(@...)은 채널 페이지 HTML에서 channelId
   를 추출해 해소하므로 사전 설정이 없어도 동작한다.

   선택 환경변수:
     YOUTUBE_CHANNEL_ID  채널 ID(UC...). 있으면 HTML 해소를 건너뜀(가장 빠르고 안정적)
     YOUTUBE_HANDLE      핸들(기본 'designerjinsun')
   ============================================================ */
'use strict';

var DEFAULT_HANDLE = 'designerjinsun';
// 확인된 채널 ID — 있으면 HTML 스크레이프를 건너뛰어 빠르고 안정적.
var KNOWN_CHANNEL_ID = 'UCsj1ExcVqGNAnLTUVZTZg-A';
var UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function getQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    var u = new URL(req.url, 'http://localhost');
    var o = {}; u.searchParams.forEach(function (v, k) { o[k] = v; });
    return o;
  } catch (e) { return {}; }
}

function decodeEntities(s) {
  return String(s == null ? '' : s)
    .replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(parseInt(n, 10)); })
    .replace(/&#x([0-9a-fA-F]+);/g, function (_, n) { return String.fromCharCode(parseInt(n, 16)); })
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

// 핸들(@xxx) → 채널 ID(UC...). 채널 페이지 HTML에 박혀 있는 raw 식별자를 추출.
async function resolveChannelId(handle) {
  var url = 'https://www.youtube.com/@' + encodeURIComponent(handle);
  var r = await fetch(url, {
    headers: { 'user-agent': UA, 'accept-language': 'ko,en;q=0.8' },
  });
  if (!r.ok) { var e = new Error('channel fetch failed'); e.status = r.status; throw e; }
  var html = await r.text();
  var m = html.match(/"(?:channelId|externalId)"\s*:\s*"(UC[\w-]{20,})"/) ||
          html.match(/channel\/(UC[\w-]{20,})/);
  if (!m) { var e2 = new Error('channelId not found'); e2.status = 502; throw e2; }
  return m[1];
}

// RSS(Atom) 피드 파싱 — DOM 없이 정규식으로 entry 추출.
function parseFeed(xml, limit) {
  var out = [];
  var entries = String(xml).split('<entry>').slice(1);
  for (var i = 0; i < entries.length; i++) {
    var e = entries[i];
    var idm = e.match(/<yt:videoId>([^<]+)<\/yt:videoId>/);
    if (!idm) continue;
    var id = idm[1];
    var tm = e.match(/<title>([\s\S]*?)<\/title>/);
    var pm = e.match(/<published>([^<]+)<\/published>/);
    out.push({
      id: id,
      title: decodeEntities((tm ? tm[1] : '').trim()),
      url: 'https://www.youtube.com/watch?v=' + id,
      thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg',
      published: pm ? pm[1] : '',
    });
    if (out.length >= limit) break;
  }
  return out;
}

module.exports = async function handler(req, res) {
  var handle = process.env.YOUTUBE_HANDLE || DEFAULT_HANDLE;
  try {
    var q = getQuery(req);
    var limit = Math.max(1, Math.min(15, parseInt(q.limit, 10) || 6));

    var channelId = process.env.YOUTUBE_CHANNEL_ID || KNOWN_CHANNEL_ID || (await resolveChannelId(handle));

    var feedUrl = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channelId;
    var fr = await fetch(feedUrl, { headers: { 'user-agent': UA } });
    if (!fr.ok) { var fe = new Error('feed fetch failed'); fe.status = fr.status; throw fe; }
    var xml = await fr.text();
    var videos = parseFeed(xml, limit);

    // 브라우저는 재검증, CDN 은 1시간 캐시 + SWR(영상은 자주 안 바뀜).
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader('CDN-Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).json({
      channel: '@' + handle,
      channelId: channelId,
      url: 'https://www.youtube.com/@' + handle,
      count: videos.length,
      videos: videos,
    });
  } catch (e) {
    console.error('[youtube] 로드 실패', e && (e.status || ''), e && e.message);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(e.status || 500).json({
      error: 'youtube_error', message: e.message || String(e),
      channel: '@' + handle, videos: [],
    });
  }
};
