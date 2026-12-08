import {cohort} from './revisit.js';
import {snapshot} from './revisit-followup.js';

export const policy = {version:1, leadDays:30, maxSourceAge:120, contactDays:7, maxContacts:2};
export const customerDate = '2026-12-08';
const regions = ['경상남도 거제시','충청남도 논산시','서울특별시 마포구','서울특별시 강서구','부산광역시 중구','강원특별자치도 춘천시'];
const observations = new Map(snapshot(90).customers.map(c=>[c.id,c]));
// 고객 ID와 알려진 동의 철회를 재사용한다. 관심 지역과 연락 날짜는 별도 모의 입력이다.
export const festivalCustomers = cohort.map((c,i) => ({
  id:c.id, regions:i===19 ? [] : [regions[i%regions.length]],
  consent:!!(c.consent?.purpose==='마케팅' && c.consent?.channel==='이메일' && c.consent?.version),
  withdrawn:observations.get(c.id).withdrawal,
  consentNeedsCheck:observations.get(c.id).status==='관찰 중',
  contacts:i%11===0 ? ['2026-12-06','2026-12-07'] : [],
}));
export function dayNumber(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return NaN;
  const time=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(time) && new Date(time).toISOString().slice(0,10)===value ? time/86400000 : NaN;
}
export function evaluateFestival(event, date, confirmed, records=[], customers=festivalCustomers) {
  const day=dayNumber(date), start=dayNumber(event.start), end=dayNumber(event.end), ref=dayNumber(event.referenceDate);
  const shared=[];
  if (!Number.isFinite(day) || date<customerDate) shared.push('고객 기준일 이후의 유효한 안내일 필요');
  if (![start,end].every(Number.isFinite) || start>end) shared.push('행사 일정 누락 또는 오류');
  else if (end<day) shared.push('이미 종료된 행사');
  else if (start-day>policy.leadDays) shared.push('행사 시작 30일 전부터 안내 가능');
  if (!event.region || !event.place) shared.push('행사 지역 또는 장소 확인 필요');
  if (!Number.isFinite(ref) || ref>day || day-ref>policy.maxSourceAge) shared.push('자료 기준일 확인 또는 120일 초과 자료 갱신 필요');
  if (!confirmed) shared.push('행사 일정과 장소의 모의 검수 필요');
  return customers.map(c => {
    const excluded=[], held=[...shared];
    if (!c.consent) excluded.push('마케팅 이메일 동의 기록 미비');
    if (c.withdrawn) excluded.push('수신 동의 철회');
    if (!c.regions.length) held.push('관심 지역 미입력');
    else if (!c.regions.includes(event.region)) excluded.push('관심 지역 불일치');
    if (c.consentNeedsCheck) held.push('고객 관찰 미완료로 현재 동의 재확인 필요');
    const prior=records.filter(r=>r.date<=date && r.rows.some(row=>row.id===c.id && row.status==='안내 가능'));
    if (prior.some(r=>r.event.id===event.id)) excluded.push('같은 행사 모의 안내 기록 있음');
    const contacts=[...c.contacts,...prior.map(r=>r.date)].filter(d=>dayNumber(d)>day-policy.contactDays && dayNumber(d)<=day).length;
    if (contacts>=policy.maxContacts) excluded.push('최근 7일 접촉 상한 2회 도달');
    return {id:c.id,regions:[...c.regions],status:excluded.length?'제외':held.length?'보류':'안내 가능',reasons:[...excluded,...held].length?[...excluded,...held]:['관심 지역 일치, 동의 확인, 행사 조건과 접촉 상한 통과'],contacts};
  });
}
export function createCampaign({event,date,confirmed,reason,message,records=[],source,customers}) {
  if (!reason?.trim() || !message?.trim()) throw new Error('선정 이유와 모의 안내 문구를 입력하세요.');
  // 미래 회차를 먼저 저장한 뒤 과거로 돌아가 중복 접촉을 만드는 것을 막는다.
  if (records.some(r=>r.date>date)) throw new Error('마지막 저장 회차 이후의 안내일을 선택하세요.');
  const rows=evaluateFestival(event,date,confirmed,records,customers);
  if (!rows.some(r=>r.status==='안내 가능')) throw new Error('안내 가능한 고객이 없습니다. 보류와 제외 이유를 확인하세요.');
  return {version:1,id:crypto.randomUUID(),savedAt:new Date().toISOString(),date,event:structuredClone(event),source:structuredClone(source),policy:{...policy},customerDate,confirmed,reason:reason.trim(),message:message.trim(),rows};
}
export const storagePrefix='crm-loop:festival:v1:';
export function loadCampaigns(storage) {
  const records=[];
  for(let i=0;i<storage.length;i++) {
    const key=storage.key(i);
    if(!key?.startsWith(storagePrefix)) continue;
    const record=JSON.parse(storage.getItem(key));
    if(record.version!==1 || !record.event?.id || !record.event.name || !Number.isFinite(dayNumber(record.date)) || typeof record.savedAt!=='string' || !Number.isFinite(Date.parse(record.savedAt)) || typeof record.source?.retrievedAt!=='string' || !Number.isFinite(Date.parse(record.source.retrievedAt)) || record.policy?.version!==1 || typeof record.reason!=='string' || typeof record.message!=='string' || !Array.isArray(record.rows) || record.rows.some(r=>!r.id || !Array.isArray(r.regions) || !Array.isArray(r.reasons) || !Number.isInteger(r.contacts) || !['안내 가능','제외','보류'].includes(r.status))) throw new Error('저장한 회차 형식 오류');
    records.push(record);
  }
  return records.sort((a,b)=>b.savedAt.localeCompare(a.savedAt));
}
