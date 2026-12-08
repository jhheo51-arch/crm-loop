import test from 'node:test';
import assert from 'node:assert/strict';
import {festivalData} from '../public/festivals-data.js';
import {festivalCustomers,evaluateFestival,createCampaign,loadCampaigns,storagePrefix,dayNumber} from '../public/festival.js';
import {cohort} from '../public/revisit.js';
import {server} from '../server.mjs';
const event={id:'test-event',name:'검사용 가상 행사',start:'2026-12-11',end:'2026-12-13',referenceDate:'2026-11-01',place:'가상 장소',region:'검사 지역'};
const customer={id:'test-customer',regions:['검사 지역'],consent:true,withdrawn:false,consentNeedsCheck:false,contacts:[]};
const check=(e=event,c=customer,date='2026-12-08',confirmed=true,records=[])=>evaluateFestival(e,date,confirmed,records,[c])[0];
const input={event,date:'2026-12-08',confirmed:true,reason:'관심 지역 행사',message:'모의 안내',customers:[customer],source:{url:festivalData.source,retrievedAt:festivalData.retrievedAt}};
test('공식 원본의 출처와 날짜를 보존하고 고객 26명을 재사용한다',()=>{
  assert.equal(festivalData.source,'https://www.data.go.kr/data/15013104/standard.do');
  assert.ok(festivalData.rawCount>=festivalData.events.length);
  assert.equal(new Set(festivalData.events.map(e=>e.id)).size,festivalData.events.length);
  assert.ok(festivalData.events.some(e=>e.name==='장승포항송년불꽃축제' && e.start==='2026-12-31'));
  assert.deepEqual(festivalCustomers.map(c=>c.id),cohort.map(c=>c.id));
  assert.equal(festivalCustomers.filter(c=>c.consentNeedsCheck).length,4);
});
test('동의, 철회, 관심 지역, 관찰 미완료의 원인을 모두 표시한다',()=>{
  assert.equal(check().status,'안내 가능');
  assert.equal(check(event,{...customer,consent:false}).status,'제외');
  assert.match(check(event,{...customer,withdrawn:true}).reasons.join(),/철회/);
  assert.match(check(event,{...customer,regions:['다른 지역']}).reasons.join(),/불일치/);
  assert.equal(check(event,{...customer,regions:[]}).status,'보류');
  assert.equal(check(event,{...customer,consentNeedsCheck:true}).status,'보류');
  assert.equal(check(event,customer,'2026-12-08',false).status,'보류');
});
test('종료일, 30일 사전 안내, 120일 자료와 잘못된 날짜 경계를 검사한다',()=>{
  assert.equal(check(event,customer,'2026-12-13').status,'안내 가능');
  assert.equal(check(event,customer,'2026-12-14').status,'보류');
  assert.equal(check({...event,start:'2027-01-07',end:'2027-01-07'}).status,'안내 가능');
  assert.equal(check({...event,start:'2027-01-08',end:'2027-01-08'}).status,'보류');
  assert.equal(check({...event,referenceDate:'2026-08-10'}).status,'안내 가능');
  assert.equal(check({...event,referenceDate:'2026-08-09'}).status,'보류');
  for(const date of ['','2026-02-30','2026-12-07'])assert.equal(check(event,customer,date).status,'보류');
  assert.ok(Number.isNaN(dayNumber('2026-02-30')));
  assert.equal(check({...event,start:'',end:''}).status,'보류');
  assert.equal(check({...event,referenceDate:'2026-12-09'}).status,'보류');
});
test('기존 접촉과 저장한 모의 안내를 합산하며 7일 전은 제외한다',()=>{
  assert.equal(check(event,{...customer,contacts:['2026-12-01','2026-12-07']}).status,'안내 가능');
  assert.equal(check(event,{...customer,contacts:['2026-12-02','2026-12-07']}).status,'제외');
  const first=createCampaign(input);
  assert.match(check(event,customer,'2026-12-08',true,[first]).reasons.join(),/같은 행사/);
  assert.equal(check({...event,id:'another'},customer,'2026-12-08',true,[first]).status,'안내 가능');
  const second=createCampaign({...input,event:{...event,id:'another'},records:[first]});
  assert.equal(check({...event,id:'third'},customer,'2026-12-08',true,[first,second]).status,'제외');
  assert.throws(()=>createCampaign({...input,records:[first]}),/안내 가능한 고객/);
  assert.throws(()=>createCampaign({...input,records:[{...first,date:'2026-12-09'}]}),/마지막 저장 회차/);
});
test('저장 당시 행사와 판단을 보존하고 빈 입력과 손상 기록을 거부한다',()=>{
  const original=structuredClone(event), record=createCampaign({...input,event:original});original.name='변경';
  assert.equal(record.event.name,event.name);
  assert.throws(()=>createCampaign({...input,reason:'  '}),/선정 이유/);
  assert.throws(()=>createCampaign({...input,confirmed:false}),/안내 가능한 고객/);
  const storage={length:1,key:()=>storagePrefix+'test',getItem:()=>JSON.stringify(record)};
  assert.deepEqual(loadCampaigns(storage),[record]);
  assert.throws(()=>loadCampaigns({...storage,getItem:()=>'{broken'}));
  assert.throws(()=>loadCampaigns({...storage,getItem:()=>JSON.stringify({...record,source:null})}),/형식 오류/);
});
test('행사 화면과 모든 모듈을 로컬 서버에서 제공한다',async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {for(const file of ['festival.html','festival.css','festival-ui.js','festival.js','festivals-data.js']){
    const response=await fetch(`http://127.0.0.1:${server.address().port}/${file}`);assert.equal(response.status,200);await response.text();
  }}finally{await new Promise(resolve=>server.close(resolve));}
});
