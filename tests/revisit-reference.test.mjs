import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { csv, run } from '../public/revisit.js';

test('재방문 한 회차의 26행 CSV가 README 기준 파일과 바이트 단위로 일치한다', async (t) => {
  const root = new URL('../', import.meta.url);
  const readme = await readFile(new URL('README.md', root), 'utf8');
  const link = readme.match(/\[26행 운영표 기준 CSV 바로 받기\]\(([^)]+)\)/u);
  assert.ok(link, 'README에서 기준 CSV 링크를 찾을 수 없습니다.');
  const prefix = 'https://raw.githubusercontent.com/jhheo51-arch/crm-loop/main/';
  assert.ok(link[1].startsWith(prefix), '현재 저장소 main의 기준 파일이어야 합니다.');
  const path = link[1].slice(prefix.length);
  assert.match(path, /^public\/downloads\/[\w.-]+\.csv$/u);
  const reference = await readFile(new URL(path, root));
  const rows = run();
  assert.equal(rows.length, 26);
  assert.equal(new Set(rows.map(row => row[0])).size, 26);
  const generated = Buffer.from(csv(rows), 'utf8');
  if (!generated.equals(reference)) {
    const command = process.platform === 'win32' ? 'python' : 'python3';
    const diff = spawnSync(command, ['scripts/diff_revisit_csv.py', path], {
      cwd: fileURLToPath(root), input: generated, encoding: 'utf8',
    });
    const detail = diff.stdout?.trim() || diff.stderr?.trim() || diff.error?.message;
    assert.fail(`모의 회차 CSV와 README 기준 파일의 바이트가 다릅니다.\n${detail}`);
  }
  t.diagnostic(`일치: 고객 ${rows.length}명, ${generated.length}바이트`);
});
