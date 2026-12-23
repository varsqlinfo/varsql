// 설치할 때 넣는 AI 프롬프트 기본 데이터를 만든다.
//
//   node deploy/ai/gen-prompt-data.mjs
//
// 원본 : backend/varsql-web/src/main/resources/ai/sql-prompt_{ko,en,ja,zh}.md
// 결과 : backend/varsql-core/src/main/resources/config/db/data/table/VTAI_PROMPT.json, VTAI_PROMPT_VERSION.json
//
// - 구역을 나누는 방법은 com.varsql.web.app.ai.sql.AiSqlPrompts 와 같아야 한다(AiPromptSeedDataTest 가 확인한다).
// - 기본 데이터는 파일마다 한 번만 넣는다. 이미 설치한 곳에는 다시 들어가지 않으므로, 설치한 뒤에는 관리자 화면에서 고친다.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const promptDir = join(root, 'backend/varsql-web/src/main/resources/ai');
const dataDir = join(root, 'backend/varsql-core/src/main/resources/config/db/data/table');

const LANGUAGES = ['ko', 'en', 'ja', 'zh'];
const COMMON_SECTIONS = ['table-selection', 'generation', 'task-fix', 'task-refine', 'selection-only', 'rules-common', 'answer-format', 'labels',
  'retry-invalid', 'retry-format', 'retry-empty', 'more-schema', 'fix-request'];
// 종류 → [구역, 이름, 설명]
const PROMPTS = [
  ['common', null, 'SQL common prompt', 'Instructions, answer format, labels and retry messages shared by every SQL request. Every "# section" must be kept.'],
  ['select', 'rules-select', 'SELECT rules', 'Rules for writing SELECT statements.'],
  ['insert', 'rules-insert', 'INSERT rules', 'Rules for writing INSERT statements.'],
  ['update', 'rules-update', 'UPDATE rules', 'Rules for writing UPDATE statements.'],
  ['delete', 'rules-delete', 'DELETE rules', 'Rules for writing DELETE statements.'],
  ['ddl', 'rules-ddl', 'DDL rules', 'Rules for writing DDL statements (CREATE, ALTER, DROP ...).'],
];
const REG_ID = '$SYSTEM$';
const REG_DT = 1798000000000;

function parseSections(text) {
  const clean = text.replace(/\uFEFF/g, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').replace(/<!--[\s\S]*?-->/g, '').replace(/\n{3,}/g, '\n\n').trim();
  const sections = {};
  let current = null;
  for (const line of clean.split('\n')) {
    if (/^# [a-z][a-z-]*\s*$/.test(line)) {
      current = line.slice(2).trim();
      sections[current] = [];
    } else if (current) {
      sections[current].push(line);
    }
  }
  for (const name of Object.keys(sections)) sections[name] = sections[name].join('\n').trim();
  return sections;
}

const byLanguage = Object.fromEntries(LANGUAGES.map((language) => [language, parseSections(readFileSync(join(promptDir, `sql-prompt_${language}.md`), 'utf8'))]));

function content(type, section, language) {
  const sections = byLanguage[language];
  const need = (name) => {
    if (!sections[name]) throw new Error(`section is missing : # ${name} (${language})`);
    return sections[name];
  };
  if (type === 'common') return COMMON_SECTIONS.map((name) => `# ${name}\n\n${need(name)}\n`).join('\n');
  return `${need(section)}\n`;
}

const column = (name, alias, type, typeCode, extra = {}) => ({ name, alias, type, typeCode, number: false, lob: false, ...extra });
const VARCHAR = ['CHARACTER VARYING', 12];
const INTEGER = ['INTEGER', 4, { number: true }];
const CLOB = ['CHARACTER LARGE OBJECT', 2005, { lob: true }];
const TIMESTAMP = ['TIMESTAMP', 93];

function table(tableName, defs, rows) {
  const columns = defs.map(([name, kind], index) => column(name, String.fromCharCode(65 + index), kind[0], kind[1], kind[2]));
  const items = rows.map((row) => Object.fromEntries(columns.map((item) => [item.alias, row[item.name] ?? null])));
  return `${JSON.stringify({ metadata: { exportInfo: { tableName, columns } }, items }, null, 2)}\n`;
}

const prompts = [];
const versions = [];
for (const [type, section, name, description] of PROMPTS) {
  const promptId = `aiPrompt${type[0].toUpperCase()}${type.slice(1)}`;
  const config = JSON.stringify({ contents: Object.fromEntries(LANGUAGES.map((language) => [language, content(type, section, language)])) });
  prompts.push({ PROMPT_ID: promptId, PROMPT_NAME: name, DESCRIPTION: description, PROMPT_TYPE: type, USE_YN: 'Y', CURRENT_VERSION: 1, PUBLISHED_VERSION: 1,
    PROMPT_CONFIG: config, REG_ID, REG_DT, UPD_ID: REG_ID, UPD_DT: REG_DT });
  versions.push({ PROMPT_ID: promptId, VERSION: 1, VERSION_ACTION: 'CREATE', PROMPT_CONFIG: config, REG_ID, REG_DT, PUBLISHED_ID: REG_ID, PUBLISHED_DT: REG_DT });
}

writeFileSync(join(dataDir, 'VTAI_PROMPT.json'), table('VTAI_PROMPT', [
  ['PROMPT_ID', VARCHAR], ['PROMPT_NAME', VARCHAR], ['DESCRIPTION', VARCHAR], ['PROMPT_TYPE', VARCHAR], ['USE_YN', ['CHARACTER', 1]], ['PROVIDER_ID', VARCHAR],
  ['MODEL_ID', VARCHAR], ['CURRENT_VERSION', INTEGER], ['PUBLISHED_VERSION', INTEGER], ['PROMPT_CONFIG', CLOB], ['REG_ID', VARCHAR], ['REG_DT', TIMESTAMP],
  ['UPD_ID', VARCHAR], ['UPD_DT', TIMESTAMP],
], prompts));
writeFileSync(join(dataDir, 'VTAI_PROMPT_VERSION.json'), table('VTAI_PROMPT_VERSION', [
  ['PROMPT_ID', VARCHAR], ['VERSION', INTEGER], ['VERSION_ACTION', VARCHAR], ['PROMPT_CONFIG', CLOB], ['REG_ID', VARCHAR], ['REG_DT', TIMESTAMP],
  ['PUBLISHED_ID', VARCHAR], ['PUBLISHED_DT', TIMESTAMP],
], versions));
process.stdout.write(`VTAI_PROMPT ${prompts.length} rows, VTAI_PROMPT_VERSION ${versions.length} rows\n`);
