// 배포판에 넣는 제3자 라이선스 목록을 만든다.
//   node deploy/licenses/gen-third-party.mjs [war 경로]
// 만드는 파일(저장소에 함께 올린다. 의존성을 바꾸면 다시 실행한다):
//   deploy/boot/THIRD-PARTY-LICENSES.txt        백엔드(war 안의 jar) + 화면(frontend 의 배포 의존성) 목록
//   deploy/boot/licenses/OFL-NotoSansKR.txt     PDF 글꼴(Noto Sans KR)의 SIL Open Font License
// 읽는 곳:
//   - war 의 WEB-INF/lib · lib-provided 의 jar 이름 (먼저 gradlew :varsql-web:bootWar)
//   - Gradle 캐시(~/.gradle/caches/modules-2/files-2.1)의 pom : <licenses>, 없으면 부모 pom
//   - frontend 에서 `pnpm licenses list --prod --json`
// 라이선스를 읽지 못한 것은 추측하지 않고 "확인 필요" 로 적는다.
import { execSync } from 'node:child_process';
import { closeSync, copyFileSync, existsSync, fstatSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const UNKNOWN = '확인 필요(라이선스 정보 없음)';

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

const backend = jars.map((jar) => {
  const hits = poms.get(jar.replace(/\.jar$/, '')) ?? [];
  let licenses = [];
  for (const hit of hits) {
    licenses = pomLicenses(hit.file);
    if (licenses.length > 0) break;
  }
  return { name: jar, group: hits[0]?.group ?? '', license: licenses.length > 0 ? [...new Set(licenses)].join(' / ') : UNKNOWN };
});

const frontendRaw = JSON.parse(execSync('pnpm licenses list --prod --json', { cwd: join(root, 'frontend'), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));
const frontend = Object.entries(frontendRaw)
  .flatMap(([license, list]) => list.map((item) => ({
    name: `${item.name}@${(item.versions ?? [item.version]).join(', ')}`,
    license: !license || license === 'Unknown' ? UNKNOWN : license,
    homepage: item.homepage ?? '',
  })))
  .sort((a, b) => a.name.localeCompare(b.name));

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

이 배포판에는 아래 제3자 소프트웨어가 들어 있습니다. 각 구성 요소는 자체 라이선스를 따릅니다.
라이선스 이름은 각 구성 요소의 메타 정보(Maven pom / npm package.json)에서 읽은 그대로입니다.
이 파일은 deploy/licenses/gen-third-party.mjs 가 만듭니다(직접 고치지 않습니다).

Fonts
-----
Noto Sans KR (PDF export)  -  SIL Open Font License 1.1  -  licenses/OFL-NotoSansKR.txt

Backend (jars in app/varsql.war: WEB-INF/lib, WEB-INF/lib-provided) - ${backend.length}
${'-'.repeat(60)}
${table(backend, [{ key: 'name', label: 'Jar' }, { key: 'group', label: 'Group' }, { key: 'license', label: 'License' }])}

Frontend (JavaScript bundled in app/varsql.war: static/app) - ${frontend.length}
${'-'.repeat(60)}
${table(frontend, [{ key: 'name', label: 'Package' }, { key: 'license', label: 'License' }, { key: 'homepage', label: 'Homepage' }])}
`;

const out = join(root, 'deploy/boot');
mkdirSync(join(out, 'licenses'), { recursive: true });
writeFileSync(join(out, 'THIRD-PARTY-LICENSES.txt'), text.replace(/\r\n/g, '\n'));
const ofl = join(root, 'frontend/node_modules/@daracl/grid/dist/assets/OFL.txt');
if (!existsSync(ofl)) throw new Error(`글꼴 라이선스 파일이 없습니다: ${ofl}`);
copyFileSync(ofl, join(out, 'licenses/OFL-NotoSansKR.txt'));

const unknown = [...backend, ...frontend].filter((row) => row.license === UNKNOWN).map((row) => row.name);
process.stdout.write(`war : ${war}\n백엔드 jar ${backend.length}개, 화면 패키지 ${frontend.length}개 → ${join(out, 'THIRD-PARTY-LICENSES.txt')}\n`);
process.stdout.write(unknown.length > 0 ? `라이선스 정보가 없는 것 ${unknown.length}개: ${unknown.join(', ')}\n` : '라이선스 정보가 없는 것 없음\n');
