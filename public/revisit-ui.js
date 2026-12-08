import {run, csv, columns} from './revisit.js';
let rows;
function appendRow(parent, values, tag) {
  const tr = parent.insertRow();
  for (const value of values) {
    const cell = document.createElement(tag);
    if (tag === 'th') cell.scope = 'col';
    cell.textContent = value;
    tr.append(cell);
  }
}
appendRow(document.querySelector('thead'), columns, 'th');
document.querySelector('#run').onclick = () => {
  rows = run();
  const body = document.querySelector('tbody');
  body.replaceChildren();
  for (const row of rows) appendRow(body, row, 'td');
  const totals = ['발송군','미발송 비교군','진입 제외'].map(group => group + ' ' + rows.filter(row => row[2] === group).length + '명');
  document.querySelector('#status').textContent = '1회차 완료. ' + totals.join(', ');
  document.querySelector('#result').hidden = false;
  document.querySelector('#followup').hidden = false;
  document.querySelector('#save').disabled = false;
};
document.querySelector('#save').onclick = () => {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([csv(rows)], {type:'text/csv;charset=utf-8'}));
  link.download = 'CRM-LOOP_가상재방문_1회차.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
