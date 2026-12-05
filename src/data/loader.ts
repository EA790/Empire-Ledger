/**
 * Data loader: fetches the JSON files bundled with the app (static imports, so
 * they are in the APK and never fetched at runtime), validates each one with
 * zod, then runs cross-file reference checks.
 *
 * No silent fallbacks anywhere: if a file is missing, malformed, or violates a
 * cross reference, boot fails and the error screen lists every problem.
 */

import { SCHEMAS, DATA_FILES, crossValidate, type DataFileName, type GameData } from './schemas';

export interface DataIssue {
  file: string;
  path: string;
  message: string;
}

export type DataLoadResult =
  | { ok: true; data: GameData }
  | { ok: false; issues: DataIssue[] };

type RawModules = Record<DataFileName, unknown>;

/** Every file is statically imported at build time — see main.ts. */
export function loadData(raw: RawModules): DataLoadResult {
  const issues: DataIssue[] = [];
  const parsed: Partial<GameData> = {};

  for (const name of DATA_FILES) {
    const input = raw[name];
    if (input === undefined || input === null) {
      issues.push({ file: `${name}.json`, path: '(root)', message: 'File is missing' });
      continue;
    }
    const result = SCHEMAS[name].safeParse(input);
    if (!result.success) {
      for (const issue of result.error.issues) {
        issues.push({
          file: `${name}.json`,
          path: formatZodPath(issue.path),
          message: issue.message,
        });
      }
      continue;
    }
    (parsed as Record<string, unknown>)[name] = result.data;
  }

  if (issues.length > 0) return { ok: false, issues };

  const data = parsed as GameData;
  const cross = crossValidate(data);
  for (const problem of cross) {
    const [file, ...rest] = problem.split(' ');
    issues.push({ file: file ?? 'data', path: 'cross-reference', message: rest.join(' ') });
  }
  if (issues.length > 0) return { ok: false, issues };

  return { ok: true, data };
}

export function formatZodPath(path: readonly PropertyKey[]): string {
  if (path.length === 0) return '(root)';
  let out = '';
  for (const key of path) {
    if (typeof key === 'number') out += `[${key}]`;
    else out += out ? `.${String(key)}` : String(key);
  }
  return out;
}

/** Render issues as a DOM error card; used by the boot error screen. */
export function renderErrorCard(container: HTMLElement, title: string, issues: DataIssue[]): void {
  const card = document.createElement('div');
  card.className = 'error-card';
  const h = document.createElement('h1');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = `${issues.length} problem${issues.length === 1 ? '' : 's'} found. The game will not boot until every issue is fixed.`;
  const ul = document.createElement('ul');
  for (const issue of issues.slice(0, 60)) {
    const li = document.createElement('li');
    const file = document.createElement('span');
    file.className = 'file';
    file.textContent = issue.file;
    const path = document.createElement('code');
    path.textContent = ` ${issue.path}`;
    li.append(file, path, document.createTextNode(` — ${issue.message}`));
    ul.appendChild(li);
  }
  if (issues.length > 60) {
    const li = document.createElement('li');
    li.textContent = `…and ${issues.length - 60} more.`;
    ul.appendChild(li);
  }
  card.append(h, p, ul);
  container.replaceChildren(card);
}
