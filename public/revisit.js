/** 고정 가상 회차. 날짜는 최초 배정일로부터 경과한 일수입니다. */
export const cohort = Array.from({length: 26}, (_, index) => ({
  id: 'DEMO-' + String(index + 1).padStart(2, '0'),
  match: index % 2 === 0,
  recency: 2, frequency: 4, sincePurchase: 60,
  consent: {purpose: '마케팅', channel: '이메일', day: -30, version: 'v1'},
  otherMail: [], assigned: false,
  ...[
    {purchase: 4}, {withdraw: 5}, {click: 3}, {otherMail: [3, 6]},
    {purchase: 19}, {}, {withdraw: 11}, {click: 9}
  ][index % 8],
  ...([{consent: null}, {sincePurchase: 8}, {otherMail: [-2, -1]},
       {assigned: true}, {recency: 4}, {consent: {channel: '이메일'}}][index - 20] || {})
}));

export function exclusion(c) {
  if (c.assigned) return '이전 회차 배정 이력';
  if (c.recency > 2 || c.frequency < 3) return '이탈 위험군 기준 미충족';
  if (c.consent?.purpose !== '마케팅' || c.consent.channel !== '이메일' ||
      !Number.isInteger(c.consent.day) || !c.consent.version) return '마케팅 이메일 동의 기록 미비';
  if (c.sincePurchase < 14) return '최근 14일 내 구매';
  if (atLimit(c.otherMail, 0)) return '최근 7일 접촉 상한 도달';
  return '';
}

function atLimit(history, day) {
  return history.filter(d => d > day - 7 && d <= day).length >= 2;
}

// 같은 예제를 다시 열면 품목 일치 여부별 최초 모의 배정을 재현합니다.
function assign(customers) {
  let seed = 20261207;
  const groups = new Map();
  for (const match of [true, false]) {
    const eligible = customers.filter(c => c.match === match && !exclusion(c));
    for (let i = eligible.length - 1; i > 0; i--) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i + 1));
      [eligible[i], eligible[j]] = [eligible[j], eligible[i]];
    }
    eligible.forEach((c, i) => groups.set(c.id, i < Math.round(eligible.length * 0.7) ? '발송군' : '미발송 비교군'));
  }
  return groups;
}

export function run(customers = cohort) {
  const groups = assign(customers);
  return customers.map(c => {
    const reason = exclusion(c);
    const group = groups.get(c.id) || '진입 제외';
    const history = [...c.otherMail];
    let stop = reason || (group === '미발송 비교군' ? '무작위 미발송 배정' : '');
    const steps = [0, 7, 14].map((day, i) => {
      if (stop) return '미발송 / ' + stop;
      if (c.withdraw <= day) stop = '수신 동의 철회';
      else if (c.purchase <= day) stop = '재구매로 여정 종료';
      else if (c.click < day) stop = '이전 안내 클릭';
      else if (atLimit(history, day)) stop = '최근 7일 접촉 상한 도달';
      if (stop) return '미발송 / ' + stop;
      history.push(day);
      return '모의 발송 / ' + ['신상품과 재입고 안내', '무반응으로 연관 품목 추천', '무반응으로 선호 갱신 안내'][i];
    });
    const outcome = reason ? '집계 제외' : c.purchase <= 14 ? '재구매 관찰' : '관찰 중';
    return [c.id, c.match ? '일치' : '불일치', group, ...steps, outcome];
  });
}

export const columns = ['가상 고객', '품목 일치', '최초 배정', '첫날', '7일째', '14일째', '14일째 구매 상태'];
// 배정과 계산 원본은 보존하고 화면과 내보내기에 같은 표시 값을 사용합니다.
export function stoppedOnDay7(row) {
  return row[2] === '발송군' && row[3].startsWith('모의 발송 / ') && row[4].startsWith('미발송 / ');
}
export function operatingRows(rows, filter = 'all') {
  return rows.filter(row => filter !== 'day7' || stoppedOnDay7(row)).map(row => row.map((value, index) => {
    if (index === 2 && value === '진입 제외') return '최초 제외';
    if (index < 3 || index > 5 || !value.startsWith('미발송 / ')) return value;
    const label = row[2] === '진입 제외' ? '최초 제외'
      : row[2] === '미발송 비교군' ? '비교군 미발송'
      : index === 3 ? '첫날 중단'
      : row[index - 1].startsWith('미발송 / ') ? '후속 중단 유지' : '후속 중단';
    return label + value.slice('미발송'.length);
  }));
}
export function csv(rows) {
  return '\uFEFF' + [columns, ...rows].map(row => row.map(value => '"' + value.replaceAll('"', '""') + '"').join(',')).join('\r\n');
}
