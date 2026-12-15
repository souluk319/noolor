// node engine/ocr.mjs <쇼케이스 폴더> — 재생에 쓰는 정지 화면의 픽셀만 로컬에서 읽는다.
import { execFile } from 'node:child_process';
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { ENGINE, findSensitive, loadShowcase, say } from './lib.mjs';

const run = promisify(execFile);
const options = { windowsHide: true, timeout: 30000, maxBuffer: 4 * 1024 * 1024 };
const windows = async (file) => {
  const args = ['-NoProfile', '-NonInteractive', '-File', join(ENGINE, 'ocr-windows.ps1'), '-ImagePath', file];
  return JSON.parse((await run('powershell.exe', args, options)).stdout);
};

async function reader() {
  if (process.platform === 'win32') return windows;
  const { stdout } = await run('tesseract', ['--list-langs'], options);
  const installed = stdout.split(/\s+/);
  const langs = ['kor', 'eng'].filter((l) => installed.includes(l));
  if (!langs.length) throw new Error('OCR 언어 없음');
  return async (file) => {
    const args = [file, 'stdout', '-l', langs.join('+'), '--psm', '11'];
    const { stdout } = await run('tesseract', args, options);
    return [{ language: langs.join('+'), lines: stdout.split(/\r?\n/) }];
  };
}

// 한 장면을 여러 단계에서 쓰더라도 한 번만 읽는다. 웹 주소나 폴더 밖 파일은 열지 않는다.
export async function checkImages(sc, makeReader = reader) {
  const images = new Set(), report = { images: [], notChecked: [], problems: 0 };
  for (const { id } of sc.cfg.flows) {
    if (!id || /[\\/:]/.test(id)) throw new Error('잘못된 주제 id');
    const flow = JSON.parse(readFileSync(join(sc.dir, 'flows', id + '.json'), 'utf8'));
    for (const step of flow.steps) {
      if (step.type === 'image') images.add(step.src);
      if (step.background) images.add(step.background);
    }
  }
  if (!images.size) report.notChecked.push('재생에 쓰는 정지 화면이 없다. 먼저 엮기를 실행한다.');
  let read;
  try { read = await makeReader(); }
  catch { report.notChecked.push('로컬 OCR을 시작하지 못했다. Tesseract와 언어 자료(kor, eng)를 확인한다.'); }
  if (!read) return report;
  for (const src of images) {
    if (typeof src !== 'string' || !/^assets\/[^/\\:]+\/[^/\\:]+\.(?:jpe?g|png|webp)$/i.test(src) || src.includes('/../')) {
      report.notChecked.push('정지 화면 경로를 확인할 수 없다.');
      continue;
    }
    try {
      const file = realpathSync(join(sc.dir, src));
      if (!file.startsWith(realpathSync(sc.dir) + sep)) throw new Error('폴더 밖');
      const results = await read(file);
      if (!results.length) {
        report.notChecked.push(src + ' · 사용 가능한 OCR 언어가 없다.');
        continue;
      }
      const lines = new Set(), matches = new Map();
      for (const { lines: raw } of results) for (const line of raw) {
        const value = line.trim();
        if (!value) continue;
        const hits = findSensitive(value, sc.cfg.sensitive, sc.cfg.sensitiveAllow);
        // 검출한 원문은 로그나 보고서에 싣지 않는다.
        if (!hits.length) lines.add(value);
        for (const { kind, v } of hits) matches.set(v.toLowerCase(), kind);
      }
      const kinds = [...matches.values()];
      report.images.push({ src, languages: results.map((r) => r.language), lines: [...lines], kinds });
      report.problems += kinds.length;
      if (!lines.size && !kinds.length) report.notChecked.push(src + ' · 인식한 글자가 없다. 직접 확인한다.');
    } catch {
      report.notChecked.push(src + ' · 그림을 열거나 읽지 못했다. 파일과 로컬 OCR 설치 상태를 확인한다.');
    }
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const sc = loadShowcase(process.argv[2]);
  const report = await checkImages(sc);
  const out = join(sc.work, 'ocr');
  mkdirSync(out, { recursive: true });
  const path = join(out, 'report.json');
  writeFileSync(path, JSON.stringify(report, null, 2));
  say('그림 글자 점검 · 정지 화면만 읽음 (영상 제외)');
  for (const { src, languages, lines, kinds } of report.images) {
    say(src, languages.join('/'), '· 기록한 글자', lines.length + '줄 (민감 정보 후보가 있는 줄 제외)', ...kinds);
  }
  for (const note of report.notChecked) say('확인하지 못함:', note);
  say('민감 정보 후보', report.problems + '건 · 확인하지 못함', report.notChecked.length + '건');
  say('작업용 기록:', path);
  if (report.problems || report.notChecked.length) process.exitCode = 2;
}
