/* eslint-disable no-template-curly-in-string -- JEXL 템플릿(${식}) 문자열을 그대로 쓴다 */
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { Dialog } from '@/common/components/ui/dialog';
import { t } from '@/common/i18n';
import { tn } from '@/common/i18n/rich';
import { cn } from '@/common/utils/cn';

/**
 * 사용자 템플릿(JEXL) 도움말. 코드 생성(DB 설정 > 코드 생성 설정), 텍스트 변환, SQL 동적 파라미터 문법.
 * 예전 /webstatic/html/help/contextmenu(Handlebars) 도움말을 대신한다.
 */
export type HelpTopic = 'syntax' | 'code' | 'text' | 'helpers' | 'sql';

const TOPICS: { key: HelpTopic; label: string }[] = [
  { key: 'syntax', label: t('템플릿 문법') },
  { key: 'code', label: t('코드 생성 템플릿') },
  { key: 'text', label: t('텍스트 변환 템플릿') },
  { key: 'helpers', label: t('도우미 함수(h:)') },
  { key: 'sql', label: t('SQL 파라미터 / 동적 SQL') },
];

/** 예제 코드(줄 목록 → 한 덩어리) */
const lines = (...items: string[]) => items.join('\n');

function Code({ children, caption }: { children: string; caption?: string }) {
  return (
    <figure className="flex flex-col gap-1">
      {caption && <figcaption className="text-xs font-medium text-muted-foreground">{caption}</figcaption>}
      <pre className="overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs leading-5 whitespace-pre">{children}</pre>
    </figure>
  );
}

function H({ children }: { children: ReactNode }) {
  return <h3 className="mt-2 border-b pb-1 text-sm font-semibold">{children}</h3>;
}

function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <table className="w-full border-collapse text-xs">
      <thead>
        <tr>{head.map((item) => <th key={item} className="border bg-muted/50 px-2 py-1 text-left font-medium">{item}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={index}>{row.map((cell, cellIndex) => <td key={cellIndex} className="border px-2 py-1 align-top">{cell}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}

const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-muted px-1 font-mono">{children}</code>;

function SyntaxHelp() {
  return (
    <>
      <p>
        {tn('사용자 템플릿은 {0}(Apache Commons JEXL) 문법을 씁니다. 템플릿은 서버에서 실행되고, 예전 Handlebars({1}, {2}) 문법은 더 이상 쓰지 않습니다. 예전 템플릿은 설정에서 {3} 를 눌러 다시 만드세요.', <b>{t('JEXL 템플릿')}</b>, <C>{'{{#each}}'}</C>, <C>{'{{name}}'}</C>, <b>{t('기본값으로')}</b>)}
      </p>
      <Table
        head={[t('문법'), t('뜻')]}
        rows={[
          [<C key="a">{t('${식}')}</C>, t('식의 값을 출력합니다. 값이 없으면(null) 빈 값입니다.')],
          [<C key="b">{t('$$ 문장')}</C>, t('줄의 맨 앞(0열)이 $$ 이면 스크립트 줄입니다. if / for / var 를 쓰고, 이 줄은 출력되지 않습니다.')],
          [<C key="c">{'\\${  \\#{'}</C>, t('${ , #{ 를 글자 그대로 출력합니다. SQL 바인드 자리 #{이름} 은 ${h:bind(이름)} 으로도 만듭니다.')],
          [<C key="d">{t('${h:함수(…)}')}</C>, t('도우미 함수(도우미 함수(h:) 메뉴 참고)')],
          [<C key="e">{t('$$ // 설명')}</C>, t('주석(출력되지 않음)')],
        ]}
      />
      <H>{t('조건 / 반복')}</H>
      <Code caption="if / else">
        {lines(
          '$$ if (table.remarks != null) {',
          '-- ${table.remarks}',
          '$$ } else {',
          t('-- 설명 없음'),
          '$$ }',
        )}
      </Code>
      <Code caption={t('for : 목록의 항목마다')}>
        {lines(
          '$$ for (var c : columns) {',
          '${c.name} ${c.typeName}',
          '$$ }',
        )}
      </Code>
      <Code caption={t('순번이 필요할 때(첫 항목만 다르게)')}>
        {lines(
          '$$ for (var i = 0; i < size(columns); ++i) { var c = columns[i];',
          '${i == 0 ? \'where\' : \'  and\'} ${c.name} = ${h:bind(c.name)}',
          '$$ }',
        )}
      </Code>
      <Code caption={t('변수')}>
        {lines(
          '$$ var cls = h:pascalCase(table.name) + \'Entity\';',
          'public class ${cls} {',
          '}',
        )}
      </Code>
      <H>{t('식')}</H>
      <Table
        head={[t('식'), t('예')]}
        rows={[
          [t('비교 / 논리'), <C key="a">{'a == b, a != b, a > 1, a && b, a || b, !a'}</C>],
          [t('조건'), <C key="b">{'${c.nullable == \'N\' ? \'not null\' : \'\'}'}</C>],
          [t('없을 때 기본값'), <C key="c">{t('${table.remarks ?: \'설명 없음\'}')}</C>],
          [t('비었는지 / 크기'), <C key="d">empty(c.comment), size(columns)</C>],
          [t('포함'), <C key="e">{'c.name =~ [\'REG_DT\', \'UPD_DT\']'}</C>],
          [t('문자열'), <C key="f">{'\'a\' + c.name, c.name.toLowerCase(), c.name.substring(0, 3), c.name.replace(\'_\', \'\')'}</C>],
          [t('목록 / 맵'), <C key="g">{'columns[0].name, [\'a\', \'b\'], {\'key\': \'value\'}'}</C>],
        ]}
      />
      <H>{t('주의')}</H>
      <ul className="list-disc pl-5">
        <li>
          {tn('{0} 는 줄의 맨 앞에 써야 합니다(앞에 공백이나 탭이 있으면 글자로 출력됩니다).', <C>$$</C>)}
        </li>
        <li>
          {tn('{0} 안에서 값을 바꾸는 식({1})은 반영되지 않습니다. 값은 {2} 줄에서 바꿉니다.', <C>{'${ }'}</C>, <C>i++</C>, <C>$$</C>)}
        </li>
        <li>
          {tn('여러 항목을 한 줄에 쓰려면 {0} 처럼 도우미 함수를 씁니다.', <C>{'${h:join(h:names(columns), \', \')}'}</C>)}
        </li>
        <li>{t('보안을 위해 객체 생성(new), 자바 클래스 / 리플렉션, 파일 / 시스템 접근은 할 수 없습니다.')}</li>
        <li>{t('실행 시간은 3초, 결과는 2MB, 템플릿은 64KB 까지입니다. 끝나지 않는 반복문은 오류로 멈춥니다.')}</li>
        <li>{t('오류 메시지의 (줄, 열)은 오류가 난 식 안에서의 위치입니다.')}</li>
      </ul>
    </>
  );
}

function CodeHelp() {
  return (
    <>
      <p>
        {tn('객체 목록 / 메타 정보의 테이블 메뉴 > {0} 에서 고른 테이블의 컬럼 정보로 코드를 만듭니다. 설정 : SQL 화면 > 설정 > DB 설정 > 코드 생성 설정. 결과는 앞뒤 공백을 지운 뒤 편집기에 넣거나(편집기에 넣기) 결과 창에 보여 줍니다.', <b>{t('사용자 템플릿')}</b>)}
      </p>
      <H>{t('변수')}</H>
      <Table
        head={[t('변수'), t('내용')]}
        rows={[
          [<C key="a">table.name</C>, t('테이블 이름')],
          [<C key="b">table.remarks</C>, t('테이블 설명(객체 목록에서 부를 때)')],
          [<C key="c">columns</C>, t('컬럼 목록(메타 정보에서는 고른 컬럼만)')],
          [<C key="d">c.name</C>, t('컬럼 이름')],
          [<C key="e">c.typeName / c.typeCode</C>, t('DB 타입 이름 / JDBC 타입 코드(예 VARCHAR / 12)')],
          [<C key="f">c.typeAndLength</C>, t('타입과 길이(예 VARCHAR(100))')],
          [<C key="g">c.length, c.dataPrecision, c.decimalDigits</C>, t('길이, 정밀도, 소수 자리')],
          [<C key="h">c.nullable</C>, t('null 허용(Y / N)')],
          [<C key="i">c.constraints</C>, t('제약(PK 등). PK 여부는 h:isPk(c)')],
          [<C key="j">c.comment</C>, t('컬럼 설명')],
          [<C key="k">c.defaultVal, c.autoincrement</C>, t('기본값, 자동 증가')],
        ]}
      />
      <H>{t('예제')}</H>
      <Code caption={t('select : 조건절에 모든 컬럼')}>
        {lines(
          'select * from ${table.name}',
          '$$ for (var i = 0; i < size(columns); ++i) { var c = columns[i];',
          '${i == 0 ? \'where\' : \'  and\'} ${c.name} = ${h:bind(h:camelCase(c.name))}',
          '$$ }',
        )}
      </Code>
      <Code caption={t('insert : 한 줄에 컬럼 목록')}>
        {lines(
          'insert into ${table.name} (${h:join(h:names(columns), \', \')})',
          'values (${h:join(h:bind(h:camelCase(h:names(columns))), \', \')});',
        )}
      </Code>
      <Code caption={t('update : PK 는 조건절')}>
        {lines(
          '$$ var cols = h:pkExcludeColumns(columns);',
          '$$ var pks = h:pkColumns(columns);',
          'update ${table.name}',
          'set',
          '$$ for (var i = 0; i < size(cols); ++i) { var c = cols[i];',
          '\t${h:sep(i, \', \')}${c.name} = ${h:bind(c.name)}',
          '$$ }',
          '$$ for (var i = 0; i < size(pks); ++i) { var c = pks[i];',
          '${i == 0 ? \'where\' : \'  and\'} ${c.name} = ${h:bind(c.name)}',
          '$$ }',
        )}
      </Code>
      <Code caption={t('자바 클래스 : 등록 / 수정 컬럼 빼기, 설명은 주석')}>
        {lines(
          '$$ var cols = h:excludeColumns(columns, [\'REG_ID\', \'REG_DT\', \'UPD_ID\', \'UPD_DT\']);',
          'public class ${h:pascalCase(table.name)} {',
          '$$ for (var c : cols) {',
          '$$   if (h:isPk(c)) {',
          '\t@Id',
          '$$   }',
          '\tprivate ${h:javaType(c)} ${h:camelCase(c.name)};${empty(c.comment) ? \'\' : \' // \' + c.comment}',
          '$$ }',
          '}',
        )}
      </Code>
      <p className="text-xs text-muted-foreground">
        {t('설정 화면의 결과 확인은 예제 테이블(test_table)로 실행합니다. 적용할 때 모든 템플릿을 실행해 오류가 있으면 저장하지 않습니다.')}
      </p>
    </>
  );
}

function TextHelp() {
  return (
    <>
      <p>
        {tn('SQL 편집기의 {0} 은 편집기 텍스트(또는 선택 영역)를 나누는 문자(줄바꿈, 탭, 쉼표, 공백)로 나눠 템플릿에 넣습니다. Single / Javascript 템플릿은 작은따옴표와 \\ 를, Double / Java 템플릿은 큰따옴표와 \\ 를 미리 escape 합니다. 결과는 앞뒤 공백을 지웁니다. 기본 템플릿은 설정 값이 없을 때 쓰고, 고친 템플릿은 DB 설정 > 고급 설정(JSON) > 텍스트 변환에 저장합니다.', <b>{t('텍스트 변환')}</b>)}
      </p>
      <H>{t('변수')}</H>
      <Table
        head={[t('변수'), t('내용')]}
        rows={[
          [<C key="a">datas</C>, t('나눈 텍스트 목록. 항목은 text 를 가진다(datas[i].text)')],
          [<C key="b">items</C>, t('나눈 텍스트 문자열 목록(datas 와 같은 순서)')],
        ]}
      />
      <H>{t('예제')}</H>
      <Code caption={t('\'a\', \'b\' 를 줄마다(둘째 줄부터 쉼표)')}>
        {lines(
          '$$ for (var i = 0; i < size(datas); ++i) {',
          '${h:sep(i, \',\')}\'${datas[i].text}\'',
          '$$ }',
        )}
      </Code>
      <Code caption={t('IN 절 한 줄')}>
        {lines(
          'where id in (${h:join(h:quote(items), \', \')})',
        )}
      </Code>
      <Code caption={t('자바 StringBuilder')}>
        {lines(
          'StringBuilder sb = new StringBuilder();',
          '$$ for (var d : datas) {',
          'sb.append(" ${d.text} ");',
          '$$ }',
        )}
      </Code>
    </>
  );
}

function HelpersHelp() {
  return (
    <>
      <p>
        {tn('{0} 또는 {1} 로 부릅니다. 글자를 바꾸는 함수는 목록을 넣으면 항목마다 바꾼 목록을 돌려줍니다(예 {2}).', <C>{t('${h:함수(인수)}')}</C>, <C>{t('$$ var x = h:함수(인수);')}</C>, <C>h:camelCase(h:names(columns))</C>)}
      </p>
      <Table
        head={[t('함수'), t('결과'), t('예')]}
        rows={[
          [<C key="1">{t('camelCase(글자)')}</C>, t('밑줄 기준 카멜 표기'), <C key="1e">USER_NAME → userName</C>],
          [<C key="2">{t('pascalCase(글자)')}</C>, t('클래스 이름 표기'), <C key="2e">USER_NAME → UserName</C>],
          [<C key="3">{t('capitalize(글자)')}</C>, t('첫 글자만 대문자'), <C key="3e">userName → UserName</C>],
          [<C key="4">{t('upperCase / lowerCase(글자)')}</C>, t('대문자 / 소문자'), ''],
          [<C key="5">{t('bind(이름)')}</C>, t('SQL 바인드 파라미터'), <C key="5e">{'userId → #{userId}'}</C>],
          [<C key="6">{t('quote(글자)')}</C>, t('작은따옴표로 감싼다(안의 \' 는 \'\')'), <C key="6e">{'a → \'a\''}</C>],
          [<C key="7">{t('sqlStr(글자)')}</C>, t('\' 를 \'\' 로(따옴표는 붙이지 않음)'), <C key="7e">{'O\'Neil → O\'\'Neil'}</C>],
          [<C key="8">{t('join(목록, 구분자)')}</C>, t('목록을 구분자로 잇는다'), <C key="8e">[a, b] → a, b</C>],
          [<C key="9">names(columns)</C>, t('컬럼 이름 목록'), ''],
          [<C key="10">{t('sep(순번, 구분자)')}</C>, t('순번이 0 이면 빈 값, 아니면 구분자'), <C key="10e">{'${h:sep(i, \', \')}'}</C>],
          [<C key="11">{t('addChar(순번, 첫값, 다른값)')}</C>, t('순번 0(또는 true)이면 첫값'), <C key="11e">{'${h:addChar(i, \'where\', \'and\')}'}</C>],
          [<C key="12">{t('isPk(컬럼)')}</C>, t('PK 컬럼인지'), ''],
          [<C key="13">pkColumns / pkExcludeColumns(columns)</C>, t('PK 컬럼만 / PK 가 아닌 컬럼만'), ''],
          [<C key="14">{t('excludeColumns(columns, 이름 목록)')}</C>, t('이름이 목록에 있는 컬럼을 뺀다(대소문자 / 밑줄 무시)'), <C key="14e">{'h:excludeColumns(columns, [\'REG_DT\'])'}</C>],
          [<C key="15">{t('javaType(컬럼)')}</C>, t('JDBC 타입 → 자바 타입(모르면 Object)'), <C key="15e">VARCHAR → String, INTEGER → int</C>],
        ]}
      />
    </>
  );
}

function SqlHelp() {
  return (
    <>
      <p>
        {tn('SQL 편집기, 작업(SQL), 여러 DB SQL 실행의 SQL 은 {0} 을 쓸 수 있습니다(사용자 템플릿과는 다른 문법입니다). 값은 SQL 파라미터 영역에 이름 / 값으로 넣습니다. 실행 전에 SQL 에 쓰인 이름 중 값이 없는 것을 물어봅니다.', <b>{t('동적 SQL')}</b>)}
      </p>
      <Table
        head={[t('문법'), t('뜻')]}
        rows={[
          [<C key="a">{t('#{이름}')}</C>, t('바인드 파라미터(?)로 바꾸고 값을 넣는다')],
          [<C key="b">{t('#{이름, jdbcType=VARCHAR}')}</C>, t('타입을 정해 넣는다(INTEGER, DATE, TIMESTAMP …). 프로시저는 mode=OUT / INOUT')],
          [<C key="c">{t('{{if 조건}} … {{/if}}')}</C>, t('조건이 참일 때만 넣는다. else 는 없다(choose 를 쓴다)')],
          [<C key="d">{'{{where}} … {{/where}}'}</C>, t('안에 내용이 있으면 WHERE 를 붙이고 앞의 and / or 를 지운다')],
          [<C key="e">{'{{set}} … {{/set}}'}</C>, t('update 의 SET. 끝의 쉼표를 지운다')],
          [<C key="f">{t('{{choose}}{{when 조건}}…{{/when}}{{otherwise}}…{{/otherwise}}{{/choose}}')}</C>, t('여러 조건 중 처음 맞는 것 하나')],
          [<C key="g">{'{{foreach collection="ids" item="id" open="(" separator="," close=")"}}#{id}{{/foreach}}'}</C>, t('목록 값마다 반복(IN 절)')],
          [<C key="h">{'{{trim prefix="where" prefixOverrides="and"}} … {{/trim}}'}</C>, t('앞 / 뒤 글자 붙이기 / 지우기')],
          [<C key="i">{'{{@fn:uuid()}}, {{@fn:currentDate()}}, {{@fn:currentDateTime()}}'}</C>, t('함수 값을 바인드한다(예전 #{fn=uuid})')],
        ]}
      />
      <Code caption={t('예제')}>
        {lines(
          'select * from TB_USER',
          '{{where}}',
          '  {{if name != null and name != \'\'}} and USER_NM like #{name} {{/if}}',
          '  {{if status != null}} and STATUS = #{status} {{/if}}',
          '{{/where}}',
        )}
      </Code>
      <H>{t('바뀐 점')}</H>
      <ul className="list-disc pl-5">
        <li>
          {tn('{0} 문자 치환은 SQL 인젝션 위험이 있어 쓸 수 없습니다. 값은 {1} 으로 바인드합니다.', <C>{t('${이름}')}</C>, <C>{t('#{이름}')}</C>)}
        </li>
        <li>
          {tn('따옴표 / 주석 안의 {0} 는 파라미터가 아닙니다({1} 처럼 바깥에 씁니다).', <C>{'#{}'}</C>, <C>{'\'%\' || #{name} || \'%\''}</C>)}
        </li>
        <li>
          {tn('파라미터 값은 문자열입니다. 빈 값은 null 이 아니므로 조건은 {0} 처럼 씁니다.', <C>{'name != null and name != \'\''}</C>)}
        </li>
        <li>{t('조건에 쓴 이름도 파라미터 영역에 있어야 합니다(값이 없으면 실행하지 않고 알려 줍니다).')}</li>
      </ul>
    </>
  );
}

/** 템플릿 도움말 창 */
export function TemplateHelpDialog({ open, topic = 'syntax', onClose }: { open: boolean; topic?: HelpTopic; onClose: () => void }) {
  const [current, setCurrent] = useState<HelpTopic>(topic);
  useEffect(() => {
    if (open) setCurrent(topic);
  }, [open, topic]);

  return (
    <Dialog open={open} title={t('템플릿 도움말(JEXL)')} onClose={onClose} className="h-[85vh] max-w-5xl">
      <div className="flex h-full min-h-0 gap-3">
        <nav aria-label={t('도움말 목차')} className="w-48 shrink-0 border-r pr-3">
          <ul className="flex flex-col gap-1">
            {TOPICS.map((item) => (
              <li key={item.key}>
                <button
                  type="button"
                  aria-current={current === item.key ? 'page' : undefined}
                  className={cn('w-full rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent', current === item.key && 'bg-accent font-medium')}
                  onClick={() => setCurrent(item.key)}
                >
                  {item.label}
                </button>
              </li>
            ))}
          </ul>
        </nav>
        <article aria-label={TOPICS.find((item) => item.key === current)?.label} className="flex min-w-0 flex-1 flex-col gap-3 overflow-auto pr-1 text-sm leading-6">
          {current === 'syntax' && <SyntaxHelp />}
          {current === 'code' && <CodeHelp />}
          {current === 'text' && <TextHelp />}
          {current === 'helpers' && <HelpersHelp />}
          {current === 'sql' && <SqlHelp />}
        </article>
      </div>
    </Dialog>
  );
}
