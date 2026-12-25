package com.varsql.core.db.mybatis;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.util.Map;
import java.util.TreeMap;
import java.util.TreeSet;

import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.mapping.MappedStatement;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;

import com.daracl.common.app.beans.DataMap;
import com.varsql.core.db.valueobject.CommentInfo;
import com.varsql.core.db.valueobject.ConstraintInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ObjectInfo;
import com.varsql.core.db.valueobject.SequenceInfo;
import com.varsql.core.db.valueobject.TableInfo;
import com.varsql.core.db.valueobject.TriggerInfo;

/**
 * SQL Server 매퍼는 버전별로 두 개다(기본 sqlserverMapper.xml, 2008 이하 sqlserverMapper-10.0.0.xml).
 * 한쪽만 고쳐 어긋나는 것을 막는다. 실제 SQL Server 로 돌리는 테스트가 아니라 파일 구성만 본다.
 */
class SqlserverMapperTest {

	private static final String DEFAULT_MAPPER = "db/ext/sqlserverMapper.xml";
	private static final String OLD_MAPPER = "db/ext/sqlserverMapper-10.0.0.xml";
	/** 시퀀스 카탈로그를 읽는 쿼리인지(주석에 적힌 이름은 빼고 FROM 절만 본다) */
	private static final String FROM_SEQUENCES = "(?is).*from \\S*sys\\.sequences.*";

	/** 매퍼를 읽어 쿼리 id → SQL(동적 조건을 뺀 원문) 을 돌려준다 */
	private static Map<String, String> statements(String path) throws Exception {
		Configuration configuration = new Configuration();
		for (Class<?> type : new Class<?>[] { DatabaseParamInfo.class, TableInfo.class, com.varsql.core.db.valueobject.ColumnInfo.class, TriggerInfo.class, SequenceInfo.class, ObjectInfo.class,
				com.varsql.core.db.valueobject.ObjectColumnInfo.class, ConstraintInfo.class, CommentInfo.class }) {
			configuration.getTypeAliasRegistry().registerAlias(type);
		}
		configuration.getTypeAliasRegistry().registerAlias("dataMap", DataMap.class);

		Resource resource = new ClassPathResource(path);
		try (InputStream in = resource.getInputStream()) {
			new XMLMapperBuilder(in, configuration, resource.getFilename(), configuration.getSqlFragments()).parse();
		}

		DatabaseParamInfo param = new DatabaseParamInfo();
		param.setSchema("dbo");
		param.setObjectName("T1");

		Map<String, String> result = new TreeMap<>();
		for (Object item : configuration.getMappedStatements()) {
			if (!(item instanceof MappedStatement statement)) continue;
			String id = statement.getId();
			result.put(id.substring(id.lastIndexOf('.') + 1), statement.getBoundSql(param).getSql().replaceAll("\\s+", " ").trim());
		}
		return result;
	}

	@Test
	void 두_버전의_매퍼는_쿼리_id_가_같다() throws Exception {
		assertEquals(new TreeSet<>(statements(DEFAULT_MAPPER).keySet()), new TreeSet<>(statements(OLD_MAPPER).keySet()));
	}

	@Test
	void 두_버전은_시퀀스_조회만_다르다() throws Exception {
		Map<String, String> base = statements(DEFAULT_MAPPER);
		Map<String, String> old = statements(OLD_MAPPER);

		for (Map.Entry<String, String> entry : base.entrySet()) {
			String id = entry.getKey();
			if (id.startsWith("sequence")) {
				// 2008 이하에는 sys.sequences 가 없다
				assertTrue(entry.getValue().matches(FROM_SEQUENCES), id);
				assertFalse(old.get(id).matches(FROM_SEQUENCES), id);
				continue;
			}
			assertEquals(entry.getValue(), old.get(id), id);
		}
	}

	@Test
	void 목록_조회는_고른_스키마로_거른다() throws Exception {
		Map<String, String> base = statements(DEFAULT_MAPPER);
		// #{schema} 는 바인딩되어 ? 로 바뀐다. 스키마 칼럼 · SCHEMA_NAME 비교가 있는지 본다
		for (String id : new String[] { "tableList", "viewList", "procedureList", "functionList", "indexList", "triggerList", "sequenceList" }) {
			String sql = base.get(id);
			assertTrue(sql.matches("(?i).*(_SCHEMA\\)?|SCHEMA_NAME\\([a-z_.]+\\)) = (upper\\()?\\?.*"), id + " : " + sql);
		}
	}
}
