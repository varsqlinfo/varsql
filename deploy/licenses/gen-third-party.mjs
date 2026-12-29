// 배포판에 넣는 제3자 라이선스 목록을 만든다.
//   node deploy/licenses/gen-third-party.mjs [war 경로]
// 만드는 파일(저장소에 함께 올린다. 의존성을 바꾸면 다시 실행한다):
//   deploy/boot/THIRD-PARTY-LICENSES.txt        백엔드(war 안의 jar) + 화면(frontend 의 배포 의존성) 목록
//   deploy/boot/licenses/OFL-NotoSansKR.txt     PDF 글꼴(Noto Sans KR)의 SIL Open Font License
//   deploy/boot/licenses/FRONTEND-LICENSES.txt  화면 패키지의 라이선스 원문(저작권 문구 포함). 화면은 하나로 묶여 배포되어 원문이 따로 필요하다
//   deploy/boot/licenses/{LGPL-2.1,EPL-2.0,EDL-1.0,MPL-2.0,BSD-NOTICES}.txt   deploy/licenses/texts 의 라이선스 원문을 그대로 복사
// 읽는 곳:
//   - war 의 WEB-INF/lib · lib-provided 의 jar 이름 (먼저 gradlew :varsql-web:bootWar)
//   - Gradle 캐시(~/.gradle/caches/modules-2/files-2.1)의 pom : <licenses>, 없으면 부모 pom
//   - frontend 에서 `pnpm licenses list --prod --json` (패키지 폴더의 LICENSE · NOTICE 파일도 읽는다)
//   - deploy/licenses/overrides.json : 메타 정보에 없는 라이선스(근거와 함께), 자체 구성 요소, 여러 라이선스 중 고른 것, 소스 위치
// 라이선스를 읽지 못했고 overrides.json 에도 없는 것은 추측하지 않고 "확인 필요" 로 적는다.
import { execSync } from 'node:child_process';
import { closeSync, copyFileSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const UNKNOWN = '확인 필요(라이선스 정보 없음)';
const overrides = JSON.parse(readFileSync(join(root, 'deploy/licenses/overrides.json'), 'utf8'));
const withoutNote = (map) => Object.fromEntries(Object.entries(map).filter(([key]) => !key.startsWith('_')));
const ownNames = overrides.own.names;
const licenseOverrides = withoutNote(overrides.licenses);
const chosenLicenses = withoutNote(overrides.chosen);
const sourceLocations = withoutNote(overrides.sources);
/** jar 파일 이름에서 버전 앞까지 (querydsl-jpa-5.1.0-jakarta.jar → querydsl-jpa) */
const jarBaseName = (jar) => jar.replace(/\.jar$/, '').replace(/-\d.*$/, '');

/* ---------- war 안의 jar 이름(zip 의 중앙 디렉터리만 읽는다) ---------- */
function zipEntryNames(file) {
  const fd = openSync(file, 'r');
  try {
    const size = fstatSync(fd).size;
    const tail = Buffer.alloc(Math.min(size, 66000));
    readSync(fd, tail, 0, tail.length, size - tail.length);
    const eocd = tail.lastIndexOf(Buffer.from([0x50, 0x4B, 0x05, 0x06]));
    if (eocd < 0) throw new Error(`zip 형식이 아닙니다: ${file}`);
    const dirSize = tail.readUInt32LE(eocd + 12);
    const dirOffset = tail.readUInt32LE(eocd + 16);
    const dir = Buffer.alloc(dirSize);
    readSync(fd, dir, 0, dirSize, dirOffset);
    const names = [];
    for (let at = 0; at + 46 <= dir.length && dir.readUInt32LE(at) === 0x02014B50;) {
      const nameLength = dir.readUInt16LE(at + 28);
      names.push(dir.toString('utf8', at + 46, at + 46 + nameLength));
      at += 46 + nameLength + dir.readUInt16LE(at + 30) + dir.readUInt16LE(at + 32);
    }
    return names;
  } finally {
    closeSync(fd);
  }
}

function findWar() {
  if (process.argv[2]) return resolve(process.argv[2]);
  const libs = join(root, 'backend/varsql-web/build/libs');
  const wars = existsSync(libs) ? readdirSync(libs).filter((name) => /^varsql\d.*\.war$/.test(name)).map((name) => join(libs, name)) : [];
  if (wars.length === 0) throw new Error('war 가 없습니다. 먼저 backend 에서 gradlew :varsql-web:bootWar 를 실행하세요.');
  return wars.sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
}

/* ---------- Gradle 캐시의 pom ---------- */
const cache = join(process.env.GRADLE_USER_HOME ?? join(homedir(), '.gradle'), 'caches/modules-2/files-2.1');
const poms = new Map(); // artifact-version → [{ group, file }]
if (existsSync(cache)) {
  for (const group of readdirSync(cache)) {
    for (const artifact of readdirSync(join(cache, group))) {
      for (const version of readdirSync(join(cache, group, artifact))) {
        for (const hash of readdirSync(join(cache, group, artifact, version))) {
          const file = join(cache, group, artifact, version, hash, `${artifact}-${version}.pom`);
          if (!existsSync(file)) continue;
          const key = `${artifact}-${version}`;
          poms.set(key, [...(poms.get(key) ?? []), { group, file }]);
        }
      }
    }
  }
}

function pomHead(file) {
  return readFileSync(file, 'utf8')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<dependencyManagement>[\s\S]*?<\/dependencyManagement>/g, '')
    .replace(/<dependencies>[\s\S]*?<\/dependencies>/g, '')
    .replace(/<build>[\s\S]*?<\/build>/g, '');
}

/** pom 의 <licenses>. 없으면 부모 pom 을 따라간다 */
function pomLicenses(file, depth = 0) {
  const head = pomHead(file);
  const block = head.match(/<licenses>([\s\S]*?)<\/licenses>/);
  const names = block ? [...block[1].matchAll(/<name>([^<]*)<\/name>/g)].map((match) => match[1].trim()).filter(Boolean) : [];
  if (names.length > 0) return names;
  const parent = head.match(/<parent>([\s\S]*?)<\/parent>/);
  if (!parent || depth > 6) return [];
  const pick = (tag) => parent[1].match(new RegExp(`<${tag}>([^<]*)`))?.[1].trim();
  const hit = (poms.get(`${pick('artifactId')}-${pick('version')}`) ?? []).find((pom) => pom.group === pick('groupId'));
  return hit ? pomLicenses(hit.file, depth + 1) : [];
}

/* ---------- 목록 만들기 ---------- */
const war = findWar();
const jars = zipEntryNames(war)
  .filter((name) => /^WEB-INF\/lib(-provided)?\/[^/]+\.jar$/.test(name))
  .map((name) => name.split('/').pop())
  // 이 프로젝트의 모듈(varsql-core)은 제3자가 아니다
  .filter((name) => !/^varsql-/.test(name))
  .sort((a, b) => a.localeCompare(b));

const backendAll = jars.map((jar) => {
  const base = jarBaseName(jar);
  const hits = poms.get(jar.replace(/\.jar$/, '')) ?? [];
  let licenses = [];
  for (const hit of hits) {
    licenses = pomLicenses(hit.file);
    if (licenses.length > 0) break;
  }
  const fixed = licenseOverrides[base];
  const license = licenses.length > 0 ? [...new Set(licenses)].join(' / ') : fixed ? fixed.license : UNKNOWN;
  return { name: jar, base, group: hits[0]?.group ?? '', license, chosen: chosenLicenses[base] ?? '', basis: licenses.length === 0 && fixed ? fixed.basis : '' };
});
const backend = backendAll.filter((row) => !ownNames.includes(row.base));

const frontendRaw = JSON.parse(execSync('pnpm licenses list --prod --json', { cwd: join(root, 'frontend'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const frontendAll = Object.entries(frontendRaw)
  .flatMap(([license, list]) => list.map((item) => ({
    name: `${item.name}@${(item.versions ?? [item.version]).join(', ')}`,
    base: item.name,
    license: !license || license === 'Unknown' ? UNKNOWN : license,
    chosen: chosenLicenses[item.name] ?? '',
    homepage: item.homepage ?? '',
    paths: item.paths ?? (item.path ? [item.path] : []),
  })))
  .sort((a, b) => a.name.localeCompare(b.name));
const frontend = frontendAll.filter((row) => !ownNames.includes(row.base));
const own = [...backendAll, ...frontendAll].filter((row) => ownNames.includes(row.base)).map((row) => row.name);
const missingOwn = ownNames.filter((name) => ![...backendAll, ...frontendAll].some((row) => row.base === name));
const basisRows = backend.filter((row) => row.basis);

/* ---------- 화면 패키지의 라이선스 원문 ---------- */
// 화면은 빌드하면서 하나로 묶여 패키지 안의 LICENSE 파일이 배포판에 남지 않는다. MIT · BSD · ISC · Apache 는 저작권 문구와 원문을 함께 배포해야 한다.
const noLicenseFile = [];
const frontendTexts = frontend.map((row) => {
  const folder = row.paths.find((path) => existsSync(path));
  const files = folder ? readdirSync(folder).filter((name) => /^(licen[sc]e|copying|notice)/i.test(name) && statSync(join(folder, name)).isFile()).sort((a, b) => a.localeCompare(b)) : [];
  if (files.length === 0) noLicenseFile.push(row.name);
  const body = files.length > 0
    ? files.map((name) => `[${name}]\n${readFileSync(join(folder, name), 'utf8').replace(/\r\n/g, '\n').trim()}`).join('\n\n')
    : `(The package contains no license file. License according to its package.json: ${row.license})`;
  return `${'='.repeat(80)}\n${row.name}  -  ${row.license}${row.homepage ? `  -  ${row.homepage}` : ''}\n${'='.repeat(80)}\n${body}\n`;
});
const frontendLicenseText = `VarSQL - Licenses of the frontend packages
==========================================

The VarSQL screens (app/varsql.war: static/app) are built from the packages below and delivered as bundled JavaScript.
This file reproduces the license and notice files that ship inside each package (copyright notices included).
이 파일은 deploy/licenses/gen-third-party.mjs 가 만듭니다(직접 고치지 않습니다).

${frontendTexts.join('\n')}`;

function table(rows, columns) {
  const widths = columns.map((column) => Math.max(column.label.length, ...rows.map((row) => String(row[column.key]).length)));
  const line = (cells) => cells.map((cell, index) => String(cell).padEnd(widths[index])).join('  ').trimEnd();
  return [line(columns.map((column) => column.label)), line(widths.map((width) => '-'.repeat(width))), ...rows.map((row) => line(columns.map((column) => row[column.key])))].join('\n');
}

const text = `VarSQL - Third-Party Licenses
=============================

VarSQL itself is licensed under the Apache License, Version 2.0 (see LICENSE.txt of the project).
This distribution contains the third-party software listed below. Each component remains under its own license;
the license names are taken from the component's own metadata (Maven pom / npm package.json).
Entries marked "${UNKNOWN}" have no license information in their metadata.
Where a component offers several licenses, the column "Used under" names the one this distribution follows.

License texts
  Apache License 2.0                       LICENSE.txt
  GNU Lesser General Public License 2.1    licenses/LGPL-2.1.txt
  Eclipse Public License 2.0               licenses/EPL-2.0.txt
  Eclipse Distribution License 1.0         licenses/EDL-1.0.txt
  Mozilla Public License 2.0               licenses/MPL-2.0.txt
  BSD notices of backend libraries         licenses/BSD-NOTICES.txt (ANTLR 3 / 4, StringTemplate, Janino, curvesapi)
  Frontend packages (MIT, ISC, BSD, ...)   licenses/FRONTEND-LICENSES.txt
The backend jars are included unmodified; license and notice files inside a jar (META-INF) stay in place.

이 배포판에는 아래 제3자 소프트웨어가 들어 있습니다. 각 구성 요소는 자체 라이선스를 따릅니다.
라이선스 이름은 각 구성 요소의 메타 정보(Maven pom / npm package.json)에서 읽은 그대로입니다.
이 파일은 deploy/licenses/gen-third-party.mjs 가 만듭니다(직접 고치지 않습니다).

Fonts
-----
Noto Sans KR (PDF export)  -  SIL Open Font License 1.1  -  licenses/OFL-NotoSansKR.txt

Components by the VarSQL author - ${own.length}
${'-'.repeat(60)}
These are written by the author of VarSQL and are distributed as part of VarSQL under the same terms (Apache License 2.0).
${own.join('\n')}

Source code of components under LGPL / EPL / MPL
${'-'.repeat(60)}
These components are included unmodified, as separate jar files that can be replaced. Their source code:
${Object.entries(sourceLocations).map(([name, url]) => `${name}\n    ${url}`).join('\n')}

Backend (jars in app/varsql.war: WEB-INF/lib, WEB-INF/lib-provided) - ${backend.length}
${'-'.repeat(60)}
${table(backend, [{ key: 'name', label: 'Jar' }, { key: 'group', label: 'Group' }, { key: 'license', label: 'License' }, { key: 'chosen', label: 'Used under' }])}
${basisRows.length > 0 ? `\nLicense not in the metadata; taken from:\n${basisRows.map((row) => `  ${row.name} : ${row.basis}`).join('\n')}\n` : ''}
Frontend (JavaScript bundled in app/varsql.war: static/app) - ${frontend.length}
${'-'.repeat(60)}
${table(frontend, [{ key: 'name', label: 'Package' }, { key: 'license', label: 'License' }, { key: 'chosen', label: 'Used under' }, { key: 'homepage', label: 'Homepage' }])}
`;

const out = join(root, 'deploy/boot');
mkdirSync(join(out, 'licenses'), { recursive: true });
writeFileSync(join(out, 'THIRD-PARTY-LICENSES.txt'), text.replace(/\r\n/g, '\n'));
const ofl = join(root, 'frontend/node_modules/@daracl/grid/dist/assets/OFL.txt');
if (!existsSync(ofl)) throw new Error(`글꼴 라이선스 파일이 없습니다: ${ofl}`);
copyFileSync(ofl, join(out, 'licenses/OFL-NotoSansKR.txt'));
writeFileSync(join(out, 'licenses/FRONTEND-LICENSES.txt'), frontendLicenseText);
const texts = join(root, 'deploy/licenses/texts');
for (const name of readdirSync(texts)) copyFileSync(join(texts, name), join(out, 'licenses', name));

const unknown = [...backend, ...frontend].filter((row) => row.license === UNKNOWN).map((row) => row.name);
process.stdout.write(`war : ${war}\n백엔드 jar ${backend.length}개, 화면 패키지 ${frontend.length}개 → ${join(out, 'THIRD-PARTY-LICENSES.txt')}\n`);
process.stdout.write(`자체 구성 요소 ${own.length}개: ${own.join(', ')}\n`);
if (missingOwn.length > 0) process.stdout.write(`overrides.json 의 own 에 있지만 배포판에 없는 것: ${missingOwn.join(', ')}\n`);
if (noLicenseFile.length > 0) process.stdout.write(`패키지 안에 라이선스 파일이 없는 화면 패키지 ${noLicenseFile.length}개: ${noLicenseFile.join(', ')}\n`);
process.stdout.write(unknown.length > 0 ? `라이선스 정보가 없는 것 ${unknown.length}개: ${unknown.join(', ')}\n` : '라이선스 정보가 없는 것 없음\n');
