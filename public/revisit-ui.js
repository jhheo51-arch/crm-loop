import {run, csv, columns, operatingRows, stoppedOnDay7} from './revisit.js';
let rows = [];
let visibleRows = [];
const filter = document.querySelector('#customer-filter');
const save = document.querySelector('#save');
function appendRow(parent, values, tag) {
  const tr = parent.insertRow();
  for (const value of values) {
    const cell = document.createElement(tag);
    if (tag === 'th') cell.scope = 'col';
    cell.textContent = value;
    if (tag === 'td') {
      if (value.startsWith('최초 제외')) cell.className = 'state-excluded';
      else if (value.startsWith('비교군 미발송') || value === '미발송 비교군') cell.className = 'state-control';
      else if (value.startsWith('후속 중단') || value.startsWith('첫날 중단')) cell.className = 'state-stopped';
    }
    tr.append(cell);
  }
}
appendRow(document.querySelector('#operations-table thead'), columns, 'th');
function render() {
  visibleRows = operatingRows(rows, filter.value);
  const body = document.querySelector('#operations-table tbody');
  body.replaceChildren();
  for (const row of visibleRows) appendRow(body, row, 'td');
  document.querySelector('.operations-wrap').scrollTop = 0;
  document.querySelector('#view-status').textContent = (filter.value === 'day7'
    ? '첫날 모의 발송 후 7일째 중단한 고객 ' : '전체 고객 ') + visibleRows.length + '명 표시. CSV에는 현재 보이는 고객과 처리 이유를 저장합니다.';
  document.querySelector('#operations-table caption').textContent = '가상 재방문 캠페인 1회차 / ' + (filter.value === 'day7' ? '7일째 후속 중단' : '전체 고객') + ' / ' + visibleRows.length + '명';
  save.textContent = '현재 보기 CSV 저장 (' + visibleRows.length + '명)';
  save.disabled = !visibleRows.length;
}
filter.onchange = render;
document.querySelector('#run').onclick = () => {
  rows = run();
  const totals = ['발송군','미발송 비교군','진입 제외'].map(group => (group === '진입 제외' ? '최초 제외' : group) + ' ' + rows.filter(row => row[2] === group).length + '명');
  document.querySelector('#status').textContent = '1회차 완료. ' + totals.join(', ') + '. 발송군 중 7일째 후속 중단 ' + rows.filter(stoppedOnDay7).length + '명.';
  document.querySelector('#result').hidden = false;
  document.querySelector('#followup').hidden = false;
  render();
};
save.onclick = () => {
  if (!visibleRows.length) return;
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv(visibleRows)], {type:'text/csv;charset=utf-8'}));
  link.download = 'CRM-LOOP_가상재방문_1회차_' + (filter.value === 'day7' ? '7일째후속중단' : '전체고객') + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
