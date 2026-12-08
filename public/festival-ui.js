import {festivalData} from './festivals-data.js';
import {evaluateFestival,createCampaign,loadCampaigns,storagePrefix,dayNumber,customerDate} from './festival.js';
const get=id=>document.getElementById(id);
const el=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
let selected=null,records=[],storageOK=true,saving=false;
const date=()=>get('send-date').value;
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Seoul'}).format(new Date());
get('send-date').value=today<customerDate?customerDate:today;
get('source-info').textContent=`수집일 ${festivalData.retrievedAt.slice(0,10)} / 원본 ${festivalData.rawCount.toLocaleString()}건 / 같은 행사와 일정 중복 정리 후 ${festivalData.events.length.toLocaleString()}건. 실시간 조회가 아닌 내려받은 시점의 사본입니다.`;
function table(rows) {
  const wrap=el('div','');wrap.className='table-wrap';wrap.tabIndex=0;wrap.setAttribute('role','region');wrap.setAttribute('aria-label','고객별 판단, 좁은 화면에서는 좌우로 이동');
  const t=document.createElement('table');t.append(el('caption','가상 고객 26명의 안내 판단'));
  const h=t.createTHead().insertRow();['가상 고객','관심 지역','판단','최근 7일 접촉','판단 이유'].forEach(title=>{const th=el('th',title);th.scope='col';h.append(th);});
  const body=t.createTBody();
  for(const row of rows) {
    const tr=body.insertRow();[row.id,row.regions.join(', ')||'미입력',row.status,row.contacts+'회'].forEach(value=>tr.insertCell().textContent=value);
    const cell=tr.insertCell();row.reasons.forEach(reason=>cell.append(el('p',reason)));
  }
  wrap.append(t);return wrap;
}
function readHistory() {
  try {records=loadCampaigns(localStorage);storageOK=true;}
  catch {storageOK=false;get('campaign-status').textContent='기존 저장 기록을 읽지 못했습니다. 기록 보호를 위해 새 저장을 중단했습니다. 브라우저 저장 설정을 확인하세요.';}
}
function history() {
  const list=get('history');list.replaceChildren();
  if(!storageOK){list.textContent='저장 기록 조회 실패';return;}
  if(!records.length){list.textContent='아직 저장한 모의 캠페인이 없습니다.';return;}
  for(const record of records) {
    const details=el('details','');
    details.append(el('summary',`${record.date} / ${record.event.name} / 모의 안내 ${record.rows.filter(r=>r.status==='안내 가능').length}명`));
    details.append(el('p','선정 이유: '+record.reason),el('p','모의 안내 문구: '+record.message),el('p',`행사 ${record.event.start} ~ ${record.event.end} / ${record.event.place}\n자료 기준일 ${record.event.referenceDate} / 수집일 ${record.source.retrievedAt.slice(0,10)} / 모의 검수 완료\n저장 시각 ${new Date(record.savedAt).toLocaleString('ko-KR')} / 판단 기준 v${record.policy.version}`),table(record.rows));
    list.append(details);
  }
}
function render() {
  get('review').hidden=!selected;get('confirmed').disabled=!selected;
  if(!selected)return;
  const rows=evaluateFestival(selected,date(),get('confirmed').checked,records);
  get('customer-table').replaceChildren(table(rows));
  get('totals').replaceChildren(...['안내 가능','보류','제외'].map(status=>{const p=el('p',status);p.append(el('strong',rows.filter(r=>r.status===status).length+'명'));return p;}));
  get('campaign-save').disabled=saving || !storageOK || !rows.some(r=>r.status==='안내 가능');
}
function detail() {
  get('event-detail').replaceChildren();get('event-title').textContent=selected?.name||'행사를 고르면 상세 정보가 열립니다';
  if(!selected)return;
  const dl=document.createElement('dl');
  for(const [key,value] of [['일정',selected.start+' ~ '+selected.end],['장소',selected.place],['주소',selected.address||selected.lotAddress],['지역',selected.region],['내용',selected.description],['주관',selected.organizer],['기준일',selected.referenceDate],['제공기관',selected.provider]])dl.append(el('dt',key),el('dd',value||'미제공'));
  get('event-detail').append(dl);
}
function options() {
  const query=get('query').value.trim().toLocaleLowerCase();
  const events=festivalData.events.filter(e=>(get('include-ended').checked || e.end>=date()) && [e.name,e.region,e.place].join(' ').toLocaleLowerCase().includes(query));
  const select=get('festival-select');select.replaceChildren(Object.assign(el('option','행사를 선택하세요'),{value:''}));
  events.forEach(event=>select.append(Object.assign(el('option',`${event.start} / ${event.name} / ${event.region||'지역 미확인'}`),{value:event.id})));
  get('event-count').textContent=Number.isFinite(dayNumber(date()))?`${events.length.toLocaleString()}개 행사`:'유효한 모의 안내일을 입력하세요.';
  if(selected && events.some(e=>e.id===selected.id))select.value=selected.id;
  else {selected=null;get('confirmed').checked=false;detail();}
  render();
}
get('festival-select').onchange=()=>{
  selected=festivalData.events.find(e=>e.id===get('festival-select').value)||null;
  get('confirmed').checked=false;
  if(storageOK)get('campaign-status').textContent='';
  detail();render();
};
get('query').oninput=options;get('include-ended').onchange=options;
get('send-date').onchange=()=>{get('confirmed').checked=false;options();};
get('confirmed').onchange=render;
get('campaign-form').onsubmit=async event=>{
  event.preventDefault();if(saving || !selected)return;
  const draft={event:selected,date:date(),confirmed:get('confirmed').checked,reason:get('campaign-reason').value,message:get('campaign-message').value,source:{url:festivalData.source,retrievedAt:festivalData.retrievedAt}};
  saving=true;render();
  const save=()=>{
    const fresh=loadCampaigns(localStorage);
    const record=createCampaign({...draft,records:fresh});
    localStorage.setItem(storagePrefix+record.id,JSON.stringify(record));
    get('campaign-status').textContent=`모의 안내 ${record.rows.filter(r=>r.status==='안내 가능').length}명과 26명의 판단 이유를 저장했습니다. 실제 발송은 없습니다.`;
    get('campaign-reason').value='';get('campaign-message').value='';
  };
  try {
    if(!navigator.locks)throw new Error('중복 저장 방지를 지원하는 최신 브라우저에서 열어주세요.');
    await navigator.locks.request('crm-loop-festival-save',save);
  } catch(error) {get('campaign-status').textContent='저장하지 못했습니다. 입력을 유지했습니다. '+error.message;}
  finally {saving=false;readHistory();history();render();}
};
window.addEventListener('storage',e=>{if(!e.key || e.key.startsWith(storagePrefix)){readHistory();history();render();}});
readHistory();history();options();
