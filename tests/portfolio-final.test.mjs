import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {finalPlan,loop,customerValue,validateFinalPlan,finalPortfolioReport,holdout,holdoutMde,holdoutRounds,HOLDOUT_Z,holdoutWait,holdoutGuardrailSource,holdoutEarlySource,obfBounds} from '../public/portfolio-final.js';
import {portfolioView} from '../public/portfolio-final-ui.js';

const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const helpers={btn:(t,a,c,e)=>`<button data-action="${a}" ${e||''}>${t}</button>`,esc,note:(x,t)=>`<div class="${t||''}">${esc(x)}</div>`};

test('고객군 합계와 퍼널은 일관되고 가상 데이터임을 밝힌다',()=>{assert.equal(validateFinalPlan(),true);assert.equal(finalPlan.segments.reduce((n,x)=>n+x.invited,0),240);assert.ok(finalPlan.funnel.every((x,i,a)=>i===0||x.count<=a[i-1].count));assert.ok(finalPlan.status.includes('가상 데이터'));});

test('KPI 산식은 고정된 분모와 일치한다',()=>{const expected=[156/240,116/132,104/116,82/116,47/82,28/82].map(x=>+(x*100).toFixed(1));assert.deepEqual(finalPlan.kpis.map(x=>x.value),expected);assert.ok(finalPlan.kpis.every(x=>x.formula.includes('÷')));});

test('단계 사이 이탈을 삭제하지 않고 모두 담당 업무로 남긴다',()=>{assert.equal(finalPlan.leaks.length,7);assert.ok(finalPlan.leaks.every(x=>x.lost>0&&x.care&&x.owner));assert.equal(finalPlan.leaks.find(x=>x.between==='참석과 동의 사이').lost,34);});

test('화면이 프로젝트 기획안, 본인 판단, 내려받기로 이어진다',()=>{const html=portfolioView(helpers);assert.ok(html.includes('프로젝트 기획안'));assert.ok(html.includes('판단 근거'));assert.ok(html.includes('내려받기'));assert.ok(html.includes('.pdf'));assert.ok(html.includes('.xlsx'));assert.ok(html.includes('실제 브랜드의 CRM 정책, 고객 정보, 매출 또는 행사 성과가 아닙니다'));const report=finalPortfolioReport();assert.ok(report.includes('이 프로젝트를 만든 이유'));assert.ok(report.includes('가상 결과'));assert.ok(report.includes('실제 VIP 행사를 운영한 경험은 없습니다'));});

test('담당자 질문이 데이터와 다음 행동으로 이어진다',()=>{assert.equal(finalPlan.decisionMap.length,7);assert.ok(finalPlan.decisionMap.every(x=>x.question&&x.data&&x.action&&x.owner&&x.sla));const html=portfolioView(helpers);assert.ok(html.includes('담당자가 묻는 7가지 질문'));assert.ok(html.includes('consent_status'));assert.ok(html.includes('동의 고객만 CRM 등록'));});

test('프로젝트명 의미와 협업 기준을 명시하고 이전 공고 문구가 없다',()=>{assert.match(finalPlan.nameMeaning,/CRM/);assert.match(finalPlan.nameMeaning,/LOOP/);assert.match(finalPlan.nameNotice,/실제로 사용한 행사명은 아닙니다/);assert.equal(finalPlan.collaboration.length,3);assert.ok(finalPlan.collaboration.every(x=>x.team&&x.ask&&x.decide&&x.handoff));const html=portfolioView(helpers);assert.match(html,/팀마다 먼저 확인할 내용/);const all=html+finalPortfolioReport();for(const w of ['공고','채용','입사','면접','아이아이컴바인드','Marketing Specialist'])assert.ok(!all.includes(w),w);});

test('docs/PROJECT-PLAN.md는 생성 결과와 같다',()=>{const md=readFileSync(new URL('../docs/PROJECT-PLAN.md',import.meta.url),'utf8').replace(/\r\n/g,'\n');assert.equal(md,finalPortfolioReport());});

test('고객 가치 수치는 분석 결과 파일과 같다',()=>{const j=JSON.parse(readFileSync(new URL('../analysis/results/online_retail.json',import.meta.url),'utf8'));const seg=n=>j.rfm_validation.segments.find(x=>x.segment===n).repurchase;assert.equal(customerValue.atRiskRepurchase,+(seg('이탈 위험')*100).toFixed(1));assert.equal(customerValue.dormantRepurchase,+(seg('휴면')*100).toFixed(1));assert.equal(customerValue.customers,j.meta.customers);});

test('첫 부분은 캠페인 기획서 세 편을 앞에 두고 분석은 기획 근거로 둔다',()=>{assert.deepEqual(loop.cases.map(c=>c.key),['R','B','C','A','V']);assert.deepEqual(loop.cases.map(c=>c.group),['plan','plan','plan','basis','basis']);assert.ok(loop.cases.every(c=>c.decision));const html=portfolioView(helpers);assert.ok(html.indexOf('캠페인 기획서')<html.indexOf('기획 근거'));for(const w of ['업리프트','Qini','BG/NBD'])assert.ok(!html.slice(0,html.indexOf('portfolio-proposal')).includes(w),w);});

test('사례 B는 기획 항목을 앞에 두고 실행 항목을 부록으로 내린다',()=>{const order=['01 행사 목표','02 초청 대상과 기준','03 경험 설계','04 후속 메시지','05 성과 기준','<h2>실행 부록</h2>','담당자가 묻는 7가지 질문'];const html=portfolioView(helpers);const at=order.map(x=>html.indexOf(x));assert.ok(at.every(i=>i>=0),order.join());assert.deepEqual([...at].sort((a,b)=>a-b),at);const md=finalPortfolioReport();const mdOrder=['## 1. 행사 목표','## 2. 초청 대상과 기준','## 3. 경험 설계','## 4. 후속 메시지','## 5. 성과 기준','## 실행 부록','### 담당자가 묻는 7가지 질문'].map(x=>md.indexOf(x));assert.ok(mdOrder.every(i=>i>=0));assert.deepEqual([...mdOrder].sort((a,b)=>a-b),mdOrder);assert.ok(finalPlan.followups.some(x=>x.who==='동의하지 않은 고객'));});

test('포트폴리오 첫 부분에 다섯 요약과 연결 근거, 홀드아웃 실험이 있다',()=>{assert.equal(loop.cases.length,5);const html=portfolioView(helpers);assert.ok(html.indexOf('portfolio-loop')<html.indexOf('portfolio-proposal'));assert.equal(finalPlan.links.length,4);assert.match(html,/다른 사례와 이어지는 점/);assert.equal(finalPlan.experiments.length,4);assert.ok(finalPlan.experiments.some(x=>x.b.includes('미초청군')));assert.match(finalPortfolioReport(),/다음에 확인할 네 가지/);});

test('이전 시장 구분과 화살표, 실제 브랜드 행사 표기가 남지 않는다',()=>{const all=portfolioView(helpers)+finalPortfolioReport();for(const w of ['→','·','중국','HQ','Local','본사','현지','국가별','Global CRM','카디퓨저 VIP 프리뷰'])assert.ok(!all.includes(w),w);});

test('비교군 설계는 손 계산과 같고 문서와 화면에 같은 숫자가 나온다',()=>{
 assert.ok(Math.abs(HOLDOUT_Z-2.8016)<1e-4);
 // 기준 28/240, 초청 210명 미초청 90명: 2.8016 * sqrt(p(1-p)(1/210+1/90))
 const p=28/240;assert.ok(Math.abs(holdoutMde(p,210,90)-HOLDOUT_Z*Math.sqrt(p*(1-p)*(1/210+1/90)))<1e-12);
 assert.deepEqual(holdout.groups.map(x=>[x.code,x.invited,x.hold]),[['VIP_REPEAT',70,30],['HIGH_INTENT',80,34],['DORMANT_VIP',60,26]]);
 assert.equal(holdout.invited+holdout.excluded[0].invited,finalPlan.funnel[0].count);
 const k=holdout.rounds;assert.ok(holdoutMde(p,210*k,90*k)<=0.05&&holdoutMde(p,210*(k-1),90*(k-1))>0.05);
 assert.equal(holdoutRounds(p,210,90,1),1);
 const mde=(holdout.mde1*100).toFixed(1)+'%p',md=finalPortfolioReport(),html=portfolioView(helpers),readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
 for(const s of [md,html,readme]){assert.ok(s.includes(mde));assert.ok(s.includes(`${k}회 행사`));}
 assert.match(md,/### 비교군 설계/);assert.ok(html.includes('portfolio-holdout'));
});

test('기다리는 동안의 운영 규칙은 효과 대신 표본과 보호 지표로 보고하고 가정값을 밝힌다',()=>{
 const w=holdoutWait,p=holdout.base,k=holdout.rounds;
 assert.equal(w.mid.round,3);assert.equal(w.mid.invited,630);assert.equal(w.mid.hold,270);assert.equal(w.mid.left,k-3);
 // 3회 누적: 2.8016 * sqrt(p(1-p)(1/630+1/270)) = 6.5%p, 목표 5%p보다 커서 효과 판단을 내릴 수 없다
 assert.ok(Math.abs(w.mid.mde-holdoutMde(p,630,270))<1e-12);assert.equal((w.mid.mde*100).toFixed(1),'6.5');assert.ok(w.mid.mde>holdout.target);
 assert.equal(w.progress.length,k);assert.ok(w.progress.at(-1).mde<=holdout.target&&w.progress.at(-1).left===0);
 for(const s of w.scenarios)assert.equal(s.rounds,holdoutRounds(s.base,210,90,0.05));
 assert.ok(w.cannot.some(x=>x.includes('6.5%p')));
 for(const g of w.guardrails)assert.match(g.basis,/가정값|설계 조건/);
 assert.ok(w.guardrails.some(g=>g.source));assert.equal(holdoutGuardrailSource.url,'https://support.google.com/a/answer/81126');
 for(const r of w.reporting)assert.ok(!/\d+(\.\d+)?%p/.test(r),'보고 문구에 효과 크기를 넣지 않는다');
 const md=finalPortfolioReport(),html=portfolioView(helpers);
 assert.match(md,/### 판단까지 기다리는 동안의 운영 규칙/);assert.match(md,/#### 중단 조건/);assert.ok(md.includes(holdoutGuardrailSource.url));assert.ok(md.includes(w.example));
 assert.ok(html.includes('portfolio-holdout-wait'));assert.ok(html.includes(holdoutGuardrailSource.url));
 for(const s of [md,html])for(const c of ['·','→'])assert.ok(!s.includes(c),c);
});

test("3회차 조기 종료 경계는 O'Brien-Fleming 값이고 필요한 행사 수를 바꾸지 않는다",()=>{
 const b=obfBounds(0.5),e=holdoutWait.early;
 // 두 번 보는 O'Brien-Fleming 경계의 교과서 값 2.797, 1.977
 assert.equal(b.interim.toFixed(3),'2.797');assert.equal(b.final.toFixed(3),'1.977');
 assert.equal(e.round,3);assert.ok(e.powerSeq>=0.8&&e.powerSeq<=e.powerFixed);assert.equal(holdout.rounds,6);
 assert.equal((e.diffMid*100).toFixed(1),'6.5');
 for(const g of holdoutWait.guardrails){assert.ok(g.check&&g.hold);assert.match(g.action,/확인: .*보류: /);}
 const md=finalPortfolioReport(),html=portfolioView(helpers),readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
 for(const s of [md,html]){assert.ok(s.includes('O&#39;Brien')||s.includes(holdoutEarlySource));assert.ok(s.includes('보류 기준'));}
 assert.ok(md.includes(holdoutWait.earlyNote));
 assert.ok(readme.includes('docs/PROJECT-PLAN.md#판단까지-기다리는-동안의-운영-규칙'));
 for(const s of [md,html,readme])for(const c of ['·','→'])assert.ok(!s.includes(c),c);
});

test('전체 초청과 비교 대상 초청은 문서마다 같은 기준으로 설명한다',()=>{
 const h=holdout,ex=h.excluded.reduce((n,x)=>n+x.invited,0);
 // 전체 초청 240명 = 비교 대상 초청 210명 + 비교에서 뺀 크리에이터 30명, 선정 300명 = 210명 + 미초청 90명
 assert.equal(h.invited+ex,h.total);assert.equal(h.invited+h.hold,h.selected);
 const md=finalPortfolioReport(),readme=readFileSync(new URL('../README.md',import.meta.url),'utf8');
 for(const s of [md,readme]){
  for(const n of [h.total,h.invited,h.hold,h.selected])assert.ok(s.includes(n+'명'),n);
 }
 const savedPlan=readFileSync(new URL('../docs/PROJECT-PLAN.md',import.meta.url),'utf8');
 const sections=[
  [readme,'**비교군:**'],
  ...[md,savedPlan].flatMap(plan=>[
   [plan,'- **초청 수는 그대로 두고 선정 범위를 넓힙니다.**'],
   [plan,'- 비교군을 두어도 회차당 전체 초청 정원은'],
  ]),
 ];
 for(const [document,start] of sections){
  const matches=document.split(/\r?\n/).filter(line=>line.startsWith(start));
  assert.equal(matches.length,1,start);
  assert.ok(matches[0].includes(h.total+'명'),start+' 전체 초청');
  assert.ok(matches[0].includes(h.invited+'명'),start+' 비교 대상 초청');
 }
});
