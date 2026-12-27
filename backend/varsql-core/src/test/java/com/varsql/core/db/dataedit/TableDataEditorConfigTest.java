package com.varsql.core.db.dataedit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.dataedit.TableDataEditConfig.PrimaryKeyLookup;
import com.varsql.core.db.dataedit.TableDataEditConfig.RowIdBind;
import com.varsql.core.db.dataedit.TableEditInfo.KeyType;
import com.varsql.core.db.meta.DBVersionInfo;

/**
 * 데이터 수정 처리기의 등록(@MetaBeanConfig.tableDataEditorBean)과 설정(기본 / 버전별).
 */
class TableDataEditorConfigTest {

	private static AbstractTableDataEditor editor(DBVenderType type) {
		return (AbstractTableDataEditor) MetaControlFactory.getDbInstanceFactory(type).getTableDataEditor();
	}

	@Test
	void everyDatabaseHasItsOwnEditor() {
		// DB 종류마다 com.varsql.db.ext.{db}.{Db}DataEditor 가 등록되어 있다
		for (DBVenderType type : DBVenderType.values()) {
			TableDataEditor editor = MetaControlFactory.getDbInstanceFactory(type).getTableDataEditor();
			if (type == DBVenderType.OTHER) {
				assertEquals(TableDataEditorOther.class, editor.getClass());
				continue;
			}
			String name = type.getDbVenderName();
			assertEquals("com.varsql.db.ext." + name + "." + Character.toUpperCase(name.charAt(0)) + name.substring(1) + "DataEditor", editor.getClass().getName(), name);
			// 같은 처리기를 다시 쓴다
			assertSame(editor, MetaControlFactory.getDbInstanceFactory(type).getTableDataEditor());
		}
	}

	@Test
	void builtInConfigs() {
		assertEquals("ROWID = CHARTOROWID(?)", editor(DBVenderType.ORACLE).getConfig(23, 0).getRowIdWhere());
		assertEquals("ROWID = CHARTOROWID(?)", editor(DBVenderType.TIBERO).getConfig(6, 0).getRowIdWhere());
		assertEquals("ctid = CAST(? AS tid)", editor(DBVenderType.POSTGRESQL).getConfig(16, 0).getRowIdWhere());
		assertEquals(RowIdBind.LONG, editor(DBVenderType.H2).getConfig(2, 1).getRowIdBind());
		for (DBVenderType type : List.of(DBVenderType.MYSQL, DBVenderType.MARIADB)) {
			TableDataEditConfig config = editor(type).getConfig(8, 0);
			assertEquals("`", config.getIdentifierQuote());
			assertEquals(PrimaryKeyLookup.CATALOG, config.getPrimaryKeyLookup());
			assertFalse(config.hasRowId());
		}
		// 설정을 등록하지 않은 DB 는 기본값이다
		for (DBVenderType type : List.of(DBVenderType.SQLSERVER, DBVenderType.CUBRID, DBVenderType.SYBASE, DBVenderType.DB2, DBVenderType.DERBY, DBVenderType.HSQLDB, DBVenderType.SQLITE, DBVenderType.FIREBIRD, DBVenderType.ALTIBASE)) {
			TableDataEditConfig config = editor(type).getConfig(1, 0);
			assertTrue(config.isSupported(), type.name());
			assertNull(config.getRowIdSelect(), type.name());
			assertEquals(TableDataEditConfig.QUOTE_AUTO, config.getIdentifierQuote(), type.name());
			assertEquals(PrimaryKeyLookup.SCHEMA, config.getPrimaryKeyLookup(), type.name());
			assertEquals(TableDataEditConfig.DEFAULT_UPDATE_SQL, config.getUpdateSql(), type.name());
		}
	}

	/** 버전별 설정의 예 : 2.x 는 행 식별자, 1.4 이하는 primary key 를 쓰지 않음, 0.9 이하는 지원하지 않음 */
	static class VersionedEditor extends AbstractTableDataEditor {
		static final TableDataEditConfig LATEST = TableDataEditConfig.builder().rowIdSelect("{alias}._ROWID_").rowIdWhere("_ROWID_ = ?").rowIdBind(RowIdBind.LONG).build();
		static final TableDataEditConfig V1_4 = TableDataEditConfig.builder().primaryKeyLookup(PrimaryKeyLookup.NONE).build();
		static final TableDataEditConfig V0_9 = TableDataEditConfig.unsupported();

		VersionedEditor(MetaControlBean dbInstanceFactory) {
			super(dbInstanceFactory);
			setConfig(LATEST);
			setConfig(DBVersionInfo.builder(1, 4, 200).build(), V1_4);
			setConfig(DBVersionInfo.builder(0, 9, 0).build(), V0_9);
		}
	}

	@Test
	void versionConfigIsChosenByDatabaseVersion() {
		VersionedEditor editor = new VersionedEditor(MetaControlFactory.getDbInstanceFactory(DBVenderType.H2));

		assertSame(VersionedEditor.V0_9, editor.getConfig(0, 5));
		assertSame(VersionedEditor.V0_9, editor.getConfig(0, 9));
		assertSame(VersionedEditor.V1_4, editor.getConfig(0, 10));
		assertSame(VersionedEditor.V1_4, editor.getConfig(1, 3));
		assertSame(VersionedEditor.V1_4, editor.getConfig(1, 4));
		// 등록한 버전보다 높으면 기본(최신) 설정
		assertSame(VersionedEditor.LATEST, editor.getConfig(1, 5));
		assertSame(VersionedEditor.LATEST, editor.getConfig(2, 1));
	}

	@Test
	void versionConfigIsAppliedToTheConnectedDatabase() throws Exception {
		MetaControlBean h2 = MetaControlFactory.getDbInstanceFactory(DBVenderType.H2);
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:dataedit_ver_" + System.nanoTime(), "sa", "")) {
			try (Statement stmt = conn.createStatement()) {
				stmt.execute("CREATE TABLE T1(ID INT PRIMARY KEY, NAME VARCHAR(20))");
			}
			int major = conn.getMetaData().getDatabaseMajorVersion();
			int minor = conn.getMetaData().getDatabaseMinorVersion();

			// 접속한 버전은 기본(최신) 설정 : 행 식별자
			assertEquals(KeyType.ROWID, new VersionedEditor(h2).editInfo(conn, "PUBLIC", "T1").getKeyType());

			// 접속한 버전 이하에 적용되는 설정을 등록하면 그 설정을 쓴다 : primary key 를 쓰지 않아 모든 컬럼
			AbstractTableDataEditor current = new AbstractTableDataEditor(h2) {
				{
					setConfig(VersionedEditor.LATEST);
					setConfig(DBVersionInfo.builder(major, minor, 0).build(), VersionedEditor.V1_4);
				}
			};
			assertEquals(KeyType.ALL, current.editInfo(conn, "PUBLIC", "T1").getKeyType());

			// 지원하지 않는 설정이면 조회 정보에서 막고, 반영도 거부한다
			AbstractTableDataEditor unsupported = new AbstractTableDataEditor(h2) {
				{
					setConfig(DBVersionInfo.builder(major, minor, 0).build(), TableDataEditConfig.unsupported());
				}
			};
			TableEditInfo info = unsupported.editInfo(conn, "PUBLIC", "T1");
			assertFalse(info.isEditable());
			assertEquals(TableEditInfo.MESSAGE_NOT_SUPPORTED, info.getMessage());
			assertThrows(SQLException.class, () -> unsupported.applyEdits(conn, "PUBLIC", "T1", List.of(new TableRowEdit())));
		}
	}

	@Test
	void sqlTemplateFromConfig() throws Exception {
		MetaControlBean h2 = MetaControlFactory.getDbInstanceFactory(DBVenderType.H2);
		AbstractTableDataEditor editor = new AbstractTableDataEditor(h2) {
			{
				setConfig(VersionedEditor.LATEST.toBuilder().selectSql("SELECT {rowId}{alias}.* FROM {table} {alias} ORDER BY 1").build());
			}
		};
		try (Connection conn = DriverManager.getConnection("jdbc:h2:mem:dataedit_tpl_" + System.nanoTime(), "sa", "")) {
			try (Statement stmt = conn.createStatement()) {
				stmt.execute("CREATE TABLE T1(ID INT, NAME VARCHAR(20))");
			}
			assertEquals("SELECT t._ROWID_ AS VSQL_ROWID, t.* FROM \"PUBLIC\".\"T1\" t ORDER BY 1", editor.editInfo(conn, "PUBLIC", "T1").getSelectSql());
		}
	}
}
