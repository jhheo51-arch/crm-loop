import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot, followupCustomers} from '../public/revisit-followup.js';
import {run, cohort} from '../public/revisit.js';

test('최초 배정과 기존 사건을 유지하고 진입 제외는 비교 분모에서 제거한다', () => {
  const original = new Map(run().map(row=>[row[0],row[2]]));
  const data=snapshot(90);
  assert.equal(data.customers.length,26);
  for(const customer of data.customers) assert.equal(customer.group,original.get(customer.id));
  assert.deepEqual(data.groups.map(g=>g.total),[14,6]);
  assert.equal(data.excluded,6);
  for(const customer of cohort) {
    const events=followupCustomers.find(c=>c.id===customer.id).events;
    if(customer.purchase) assert.ok(events.some(e=>e.type==='재구매' && e.day===customer.purchase));
    if(customer.withdraw) assert.ok(events.some(e=>e.type==='수신거부' && e.day===customer.withdraw));
  }
});
test('관찰 시점 이후와 90일 밖 사건을 노출하지 않고 관찰 중은 실패로 확정하지 않는다', () => {
  for(const day of [14,45,90]) {
    const data=snapshot(day);
    for(const customer of data.customers) {
      assert.ok(customer.observed<=day);
      assert.ok(customer.events.every(e=>e.day<=customer.observed && e.day<=90));
    }
    assert.ok(data.groups.every(g=>g.purchaseRate===null && g.withdrawalRate===null));
  }
  assert.equal(snapshot(90).customers.find(c=>c.id==='DEMO-06').purchase,true);
  assert.equal(snapshot(90).customers.find(c=>c.id==='DEMO-16').purchase,false);
  assert.equal(snapshot(90).customers.find(c=>c.id==='DEMO-04').status,'관찰 중');
  assert.equal(snapshot(90).customers.find(c=>c.id==='DEMO-04').purchase,true);
  assert.deepEqual(snapshot(90).groups.map(g=>[g.complete,g.observing,g.purchase,g.withdrawal]),[[11,3,7,5],[5,1,4,2]]);
  assert.deepEqual(snapshot(14).groups.map(g=>g.purchase),[2,1]);
  assert.throws(()=>snapshot(91));
});
