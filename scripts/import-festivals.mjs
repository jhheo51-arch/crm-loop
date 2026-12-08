import {readFile, writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';

// 포털 다운로드 화면과 동일한 공개 JSON 요청. 인증키나 개인정보는 저장하지 않는다.
const source = 'https://www.data.go.kr/data/15013104/standard.do';
async function json(url) {
  const response = await fetch(url, {signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error('공공데이터 다운로드 실패: ' + response.status);
  return response.json();
}
let rows;
if (process.argv[2]) rows = JSON.parse(await readFile(process.argv[2], 'utf8'));
else {
  const header = await json('https://www.data.go.kr/download/columList.json?pk=15013104&ext=JSON');
  const params = new URLSearchParams({publicDataPk:'15013104', page:'1', perPage:'10000', totalCount:String(header.totalCount), svcTableNm:header.tableVO.svcTableNm});
  header.tableVO.colNmList.forEach(col => params.append('colNmList', col));
  rows = await json('https://www.data.go.kr/download/standard.json?' + params);
  if (rows.length !== header.totalCount) throw new Error('일부만 다운로드되어 기존 자료를 유지합니다.');
}
if (!Array.isArray(rows) || !rows.length || rows.some(r => !r.FSTVL_NM)) throw new Error('축제 원본 형식 오류');
const fields = {name:'FSTVL_NM',place:'OPAR',start:'FSTVL_START_DATE',end:'FSTVL_END_DATE',description:'FSTVL_CO',organizer:'MNNST_NM',address:'RDNMADR',lotAddress:'LNMADR',referenceDate:'REFERENCE_DATE',provider:'INSTT_NM',homepage:'HOMEPAGE_URL'};
const events = rows.map(row => {
  const event = Object.fromEntries(Object.entries(fields).map(([key,value]) => [key, String(row[value] ?? '').trim()]));
  const address = event.address || event.lotAddress;
  event.region = address.split(/\s+/).slice(0,2).join(' ');
  // 같은 행사와 일정의 중복 제공 행은 하나의 행사로 다룬다.
  event.id = createHash('sha256').update([event.name,event.region,event.start,event.end].join('|')).digest('hex').slice(0,20);
  return event;
});
const unique = new Map();
for (const event of events) {
  const previous = unique.get(event.id);
  if (!previous || previous.referenceDate < event.referenceDate) unique.set(event.id,event);
}
const data = {source, retrievedAt:new Date().toISOString(), rawCount:rows.length, events:[...unique.values()].sort((a,b)=>a.start.localeCompare(b.start)||a.name.localeCompare(b.name))};
await writeFile(new URL('../public/festivals-data.js',import.meta.url), '// 전국문화축제표준데이터의 내려받은 시점 사본. scripts/import-festivals.mjs로 갱신합니다.\nexport const festivalData = '+JSON.stringify(data,null,2)+';\n');
console.log(JSON.stringify({rawCount:rows.length,uniqueCount:data.events.length,retrievedAt:data.retrievedAt}));
