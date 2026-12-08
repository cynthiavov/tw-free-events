import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(PUBLIC_DIR, 'data');

// 文化部 iCulture 官方公開資料分類
const CATEGORIES = [
  { id: '6', label: '展覽' },
  { id: '4', label: '親子' },
  { id: '7', label: '講座' },
  { id: '11', label: '藝文綜合' },
];

const TW_CITIES = [
  '台北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '苗栗縣',
  '台中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '台南市',
  '高雄市', '屏東縣', '宜蘭縣', '花蓮縣', '台東縣', '澎湖縣', '金門縣', '連江縣',
];

function getTaipeiDateStr(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const y = parts.find((p) => p.type === 'year').value;
  const m = parts.find((p) => p.type === 'month').value;
  const d = parts.find((p) => p.type === 'day').value;
  return `${y}-${m}-${d}`;
}

function getUpcomingWeekendRange() {
  const todayStr = getTaipeiDateStr();
  const base = new Date(`${todayStr}T00:00:00+08:00`);
  const dayOfWeek = base.getDay(); // 0=Sun, 6=Sat

  let satOffset;
  let sunOffset;
  if (dayOfWeek === 0) {
    // Today is Sunday: cover today
    satOffset = -1;
    sunOffset = 0;
  } else if (dayOfWeek === 6) {
    // Today is Saturday: cover Sat-Sun
    satOffset = 0;
    sunOffset = 1;
  } else {
    satOffset = 6 - dayOfWeek;
    sunOffset = 7 - dayOfWeek;
  }

  const sat = new Date(base.getTime() + satOffset * 86400000);
  const sun = new Date(base.getTime() + sunOffset * 86400000);
  return {
    todayStr,
    satStr: getTaipeiDateStr(sat),
    sunStr: getTaipeiDateStr(sun),
  };
}

function normalizeDate(raw) {
  if (!raw) return '';
  const match = String(raw).match(/(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (!match) return '';
  return `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
}

function detectCity(location = '', locationName = '', title = '') {
  const combined = `${location} ${locationName} ${title}`.replace(/臺/g, '台');
  for (const city of TW_CITIES) {
    if (combined.includes(city)) return city;
  }
  // 簡稱比對（如「台北」「台中」）
  for (const city of TW_CITIES) {
    const shortName = city.slice(0, 2);
    if (combined.includes(shortName)) return city;
  }
  return '其他地區';
}

function detectIsFree(showInfoList, discountInfo = '', description = '') {
  const prices = showInfoList.map((s) => (s.price || '').trim()).filter(Boolean);
  const priceText = prices.join(' ');
  const anyOnSalesY = showInfoList.some((s) => s.onSales === 'Y');
  const allOnSalesN = showInfoList.length > 0 && showInfoList.every((s) => s.onSales === 'N');

  const freeKeywords = /免費|自由入場|免票|免門票|無料|自由參觀|0元|無須購票|不收費/;
  const paidAmountPattern = /[1-9]\d{1,4}\s*元|NT\$?\s*[1-9]\d+/i;

  if (freeKeywords.test(priceText) && !paidAmountPattern.test(priceText)) {
    return true;
  }
  if (allOnSalesN && !paidAmountPattern.test(priceText)) {
    return true;
  }
  if (!anyOnSalesY && priceText === '' && freeKeywords.test(`${discountInfo} ${description}`)) {
    return true;
  }
  return false;
}

function cleanText(text = '') {
  return String(text)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\r?\n+/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

async function fetchCategory(cat) {
  const url = `https://cloud.culture.tw/frontsite/trans/SearchShowAction.do?method=doFindTypeJ&category=${cat.id}`;
  console.log(`Fetching [${cat.label}] from iCulture API...`);
  const res = await fetch(url, {
    headers: { 'User-Agent': 'TaiwanFreeEventsBot/1.0 (+https://cloud.culture.tw)' },
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for category ${cat.id}`);
  }
  const items = await res.json();
  return items.map((item) => ({ ...item, _catLabel: cat.label }));
}

async function main() {
  const { todayStr, satStr, sunStr } = getUpcomingWeekendRange();
  console.log(`Today (Taipei): ${todayStr} | Weekend: ${satStr} ~ ${sunStr}`);

  const results = await Promise.allSettled(CATEGORIES.map(fetchCategory));
  const rawItems = [];
  for (const r of results) {
    if (r.status === 'fulfilled') {
      rawItems.push(...r.value);
    } else {
      console.warn('Category fetch failed:', r.reason?.message || r.reason);
    }
  }

  const seen = new Set();
  const events = [];

  for (const item of rawItems) {
    const uid = item.UID || `${item.title}-${item.startDate}`;
    if (seen.has(uid)) continue;
    seen.add(uid);

    const showInfoList = Array.isArray(item.showInfo) ? item.showInfo : [];
    const primaryShow = showInfoList[0] || {};

    const startDate = normalizeDate(item.startDate) || normalizeDate(primaryShow.time);
    const endDate = normalizeDate(item.endDate) || normalizeDate(primaryShow.endTime) || startDate;

    // 過濾掉已經結束的過期活動
    if (!endDate || endDate < todayStr) continue;

    const title = cleanText(item.title);
    if (!title) continue;

    const location = cleanText(primaryShow.location || '').replace(/臺/g, '台');
    const locationName = cleanText(primaryShow.locationName || '');
    const city = detectCity(location, locationName, title);
    const description = cleanText(item.descriptionFilterHtml || item.comment || '');
    const price = cleanText(primaryShow.price || '');
    const isFree = detectIsFree(showInfoList, item.discountInfo, description);

    const isThisWeekend = startDate <= sunStr && endDate >= satStr;
    const isOngoing = startDate <= todayStr && endDate >= todayStr;

    const url = (item.sourceWebPromote || item.webSales || '').trim();
    const safeUrl = /^https?:\/\//i.test(url) ? url : '';

    events.push({
      id: uid,
      title,
      category: item._catLabel,
      city,
      locationName: locationName || city,
      address: location,
      startDate,
      endDate,
      isFree,
      price: isFree ? (price || '免費入場') : (price || '依主辦單位公告'),
      isThisWeekend,
      isOngoing,
      organizer: Array.isArray(item.masterUnit) ? item.masterUnit.filter(Boolean).join('、') : '',
      description: description.slice(0, 600),
      url: safeUrl,
    });
  }

  // 排序：免費優先 -> 本週末優先 -> 開始日期近的優先
  events.sort((a, b) => {
    if (a.isFree !== b.isFree) return a.isFree ? -1 : 1;
    if (a.isThisWeekend !== b.isThisWeekend) return a.isThisWeekend ? -1 : 1;
    return a.startDate.localeCompare(b.startDate);
  });

  const payload = {
    updatedAt: new Date().toISOString(),
    updatedDateTaipei: todayStr,
    weekendRange: { start: satStr, end: sunStr },
    totalCount: events.length,
    freeCount: events.filter((e) => e.isFree).length,
    weekendCount: events.filter((e) => e.isThisWeekend).length,
    events,
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(
    path.join(DATA_DIR, 'events.json'),
    JSON.stringify(payload, null, 2),
    'utf-8'
  );

  // 自動產生 SEO sitemap.xml
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://example.netlify.app/</loc>
    <lastmod>${todayStr}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
</urlset>
`;
  await fs.writeFile(path.join(PUBLIC_DIR, 'sitemap.xml'), sitemap, 'utf-8');

  console.log(
    `Done! Saved ${payload.totalCount} active events (${payload.freeCount} free, ${payload.weekendCount} this weekend).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
