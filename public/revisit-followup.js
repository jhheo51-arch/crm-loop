import {cohort, run} from './revisit.js';

// 기존 구매와 동의 철회일을 유지하고 14일 이후의 가상 이벤트를 추가한다.
const additions = {
  'DEMO-03': {purchase: 32},
  'DEMO-04': {purchase: 54},
  'DEMO-06': {purchase: 90},
  'DEMO-08': {withdraw: 42},
  'DEMO-11': {purchase: 65},
  'DEMO-12': {withdraw: 75},
  'DEMO-14': {purchase: 44},
  'DEMO-16': {purchase: 91},
  'DEMO-19': {purchase: 84}
};
const lastObserved = {'DEMO-04': 60, 'DEMO-08': 45, 'DEMO-14': 50, 'DEMO-18': 30};

export const followupCustomers = cohort.map(customer => {
  const extra = additions[customer.id] || {};
  const events = [
    {type: '재구매', day: customer.purchase ?? extra.purchase},
    {type: '수신거부', day: customer.withdraw ?? extra.withdraw}
  ].filter(event => Number.isInteger(event.day)).sort((a,b) => a.day - b.day);
  return {id: customer.id, lastObserved: lastObserved[customer.id] ?? 90, events};
});

export function snapshot(day) {
  if (![14, 45, 90].includes(day)) throw new Error('지원하지 않는 관찰 시점');
  const assignments = new Map(run().map(row => [row[0], row[2]]));
  const customers = followupCustomers.map(customer => {
    const observed = Math.min(day, customer.lastObserved);
    const events = customer.events.filter(event => event.day <= observed && event.day <= 90);
    return {
      id: customer.id, group: assignments.get(customer.id), observed,
      status: observed === 90 ? '90일 관찰 완료' : '관찰 중',
      events,
      purchase: events.some(event => event.type === '재구매'),
      withdrawal: events.some(event => event.type === '수신거부')
    };
  });
  const groups = ['발송군', '미발송 비교군'].map(group => {
    const members = customers.filter(customer => customer.group === group);
    const complete = members.filter(customer => customer.observed === 90);
    return {
      group, total: members.length, complete: complete.length,
      observing: members.length - complete.length,
      purchase: members.filter(customer => customer.purchase).length,
      withdrawal: members.filter(customer => customer.withdrawal).length,
      // 최초 배정군 전원의 90일 관찰이 끝나야 최종 비율을 확정한다.
      purchaseRate: complete.length === members.length ? members.filter(c => c.purchase).length / members.length : null,
      withdrawalRate: complete.length === members.length ? members.filter(c => c.withdrawal).length / members.length : null
    };
  });
  return {version: 1, day, excluded: customers.filter(c => c.group === '진입 제외').length, groups, customers};
}
