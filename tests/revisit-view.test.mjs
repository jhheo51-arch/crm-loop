import assert from 'node:assert/strict';
import test from 'node:test';
import {run, cohort, operatingRows, stoppedOnDay7, csv} from '../public/revisit.js';

test('최초 제외와 비교군은 후속 중단과 구분하고 원본 배정과 이유를 보존한다', () => {
  const source = run();
  const before = structuredClone(source);
  const displayed = operatingRows(source);
  assert.deepEqual(source, before);
  assert.equal(displayed.filter(row => row[2] === '최초 제외').length, 6);
  assert.equal(displayed.filter(row => row[2] === '미발송 비교군').length, 6);
  assert.equal(displayed.filter(row => row[2] === '발송군').length, 14);
  for (const [index, row] of displayed.entries()) {
    for (let day = 3; day <= 5; day++) {
      assert.equal(row[day].split(' / ')[1], source[index][day].split(' / ')[1]);
      if (row[2] === '최초 제외') assert.match(row[day], /^최초 제외 \/ /u);
      if (row[2] === '미발송 비교군') assert.match(row[day], /^비교군 미발송 \/ /u);
    }
  }
  assert.equal(displayed.find(row => row[0] === 'DEMO-23')[4], '최초 제외 / 최근 7일 접촉 상한 도달');
  assert.equal(displayed.find(row => row[0] === 'DEMO-04')[4], '후속 중단 / 최근 7일 접촉 상한 도달');
  assert.equal(displayed.find(row => row[0] === 'DEMO-04')[5], '후속 중단 유지 / 최근 7일 접촉 상한 도달');
});

test('7일째 필터는 첫날 발송 후 중단한 8명만 포함하고 14일째 처음 중단한 고객은 제외한다', () => {
  const source = run();
  const filtered = operatingRows(source, 'day7');
  assert.deepEqual(filtered.map(row => row[0]), ['DEMO-03','DEMO-04','DEMO-09','DEMO-12','DEMO-17','DEMO-18','DEMO-19','DEMO-20']);
  assert.ok(filtered.every(row => row[2] === '발송군' && row[4].startsWith('후속 중단 / ')));
  assert.equal(source.filter(stoppedOnDay7).length, 8);
  assert.equal(stoppedOnDay7(['late', '', '발송군', '모의 발송 / 첫날', '모의 발송 / 7일', '미발송 / 철회']), false);
  assert.equal(stoppedOnDay7(['early', '', '발송군', '미발송 / 철회', '미발송 / 철회']), false);
  assert.deepEqual(operatingRows([], 'day7'), []);
});

test('현재 보기 CSV는 표시 행만 내보내고 전체 보기로 복원하면 동일한 26명을 반환한다', () => {
  const source = run();
  const all = operatingRows(source);
  const filtered = operatingRows(source, 'day7');
  assert.equal(csv(filtered).split('\r\n').length, 9);
  assert.equal(csv(all).split('\r\n').length, 27);
  assert.ok(!csv(filtered).includes('DEMO-23'));
  assert.ok(csv(filtered).includes('후속 중단 / 수신 동의 철회'));
  assert.ok(csv(all).startsWith('\uFEFF'));
  assert.deepEqual(operatingRows(run(cohort)), all);
});
