import {snapshot} from './revisit-followup.js';

const get = id => document.getElementById(id);
const element = (tag, text) => Object.assign(document.createElement(tag), {textContent: text});
const prefix = 'crm-loop:revisit-review:v1:';
const drafts = new Map();
let currentDay = 14;

function table(headers, rows) {
  const wrap = element('div', '');
  wrap.className = 'table-wrap';
  wrap.tabIndex = 0;
  wrap.setAttribute('role', 'region');
  wrap.setAttribute('aria-label', headers[0] + ' 표, 좌우로 이동');
  const table = document.createElement('table');
  const heading = table.createTHead().insertRow();
  headers.forEach(text => {
    const cell = element('th', text);
    cell.scope = 'col';
    heading.append(cell);
  });
  const body = table.createTBody();
  rows.forEach(values => {
    const row = body.insertRow();
    values.forEach(value => row.insertCell().textContent = value);
  });
  wrap.append(table);
  return wrap;
}
function eventText(customer, type) {
  const event = customer.events.find(event => event.type === type);
  if (customer.group === '진입 제외') return '집계 제외';
  return event ? event.day + '일째 관찰' : customer.observed === 90 ? '90일 내 미관찰' : '아직 관찰 안 됨';
}
function metrics(data) {
  return table(['최초 배정군', '배정 고객', '90일 완료', '관찰 중', '누적 재구매', '누적 수신거부', '최종 90일 재구매율', '최종 90일 수신거부율'],
    data.groups.map(group => [group.group, group.total+'명', group.complete+'명', group.observing+'명',
      group.purchase+'명', group.withdrawal+'명',
      group.purchaseRate === null ? '미확정' : (group.purchaseRate*100).toFixed(1)+'%',
      group.withdrawalRate === null ? '미확정' : (group.withdrawalRate*100).toFixed(1)+'%']));
}
function render() {
  const data = snapshot(currentDay);
  get('followup-summary').replaceChildren(metrics(data));
  get('followup-customers').replaceChildren(table(
    ['가상 고객', '최초 배정', '마지막 관찰', '관찰 상태', '재구매', '수신거부'],
    data.customers.map(c => [c.id, c.group, c.observed+'일째',
      c.group === '진입 제외' ? '집계 제외' : c.status, eventText(c,'재구매'), eventText(c,'수신거부')])
  ));
}
function showHistory() {
  const list = get('decisions');
  list.replaceChildren();
  try {
    const records = [];
    for (let i=0; i<localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith(prefix)) records.push(JSON.parse(localStorage.getItem(key)));
    }
    records.sort((a,b) => b.time.localeCompare(a.time));
    for (const record of records) {
      const details = element('details','');
      details.append(element('summary',record.data.day+'일째 / '+record.decision+' / '+new Date(record.time).toLocaleString('ko-KR')),
        element('p',record.reason),element('p','재검토 조건: '+record.condition),metrics(record.data));
      details.querySelectorAll('p').forEach(p => p.className='saved-text');
      list.append(details);
    }
    if (!records.length) list.textContent = '아직 저장한 판단이 없습니다.';
  } catch {
    list.textContent = '저장한 판단을 읽지 못했습니다. 브라우저 저장 설정과 기록을 확인하세요.';
  }
}
get('observation-day').onchange = event => {
  drafts.set(currentDay, [get('decision-choice').value, get('decision-reason').value, get('decision-condition').value]);
  currentDay = Number(event.target.value);
  const draft = drafts.get(currentDay) || ['', '', ''];
  ['decision-choice', 'decision-reason', 'decision-condition'].forEach((id,i) => get(id).value=draft[i]);
  get('decision-status').textContent='';
  render();
};
get('followup-form').onsubmit = event => {
  event.preventDefault();
  const decision=get('decision-choice').value;
  const reason=get('decision-reason').value.trim();
  const condition=get('decision-condition').value.trim();
  if (!['확대', '더 기다림'].includes(decision) || !reason || !condition) {
    get('decision-status').textContent='판단, 이유와 재검토 조건을 입력하세요.';
    return;
  }
  const record={time:new Date().toISOString(),decision,reason,condition,data:snapshot(currentDay)};
  try {localStorage.setItem(prefix+crypto.randomUUID(),JSON.stringify(record));}
  catch {get('decision-status').textContent='저장 실패. 입력을 유지했습니다. 브라우저 저장 공간을 확인하세요.';return;}
  showHistory();
  get('followup-form').reset();
  drafts.delete(currentDay);
  get('decision-status').textContent='판단과 당시 집계를 이 브라우저에 저장했습니다.';
};
window.addEventListener('storage', event => {if (!event.key || event.key.startsWith(prefix)) showHistory();});
render();
showHistory();
