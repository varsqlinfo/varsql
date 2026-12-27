package com.varsql.core.db.dataedit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.dataedit.TableEditInfo.KeyType;

/**
 * 테이블 데이터 수정 : 행을 가리키는 순서(행 식별자 → primary key → 모든 컬럼)와 "정확히 1 행" 규칙.
 * H2 메모리 DB 로 확인한다. primary key / 모든 컬럼 방식은 행 식별자를 쓰지 않는 기본 처리기(TableDataEditorOther)로 확인한다.
 */
class TableDataEditorH2Test {

	private Connection conn;
	private MetaControlBean h2;

	@BeforeEach
	void setUp() throws Exception {
		conn = DriverManager.getConnection("jdbc:h2:mem:dataedit_" + System.nanoTime(), "sa", "");
		h2 = MetaControlFactory.getDbInstanceFactory(DBVenderType.H2);
		try (Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T_PK(ID INT PRIMARY KEY, NAME VARCHAR(50), AMT DECIMAL(10,2), REG_DT TIMESTAMP, MEMO CLOB)");
			stmt.execute("INSERT INTO T_PK VALUES (1, '가', 10.50, TIMESTAMP '2026-12-25 10:00:00', 'm1'), (2, '나', NULL, NULL, NULL)");
			stmt.execute("CREATE TABLE T_NOPK(A INT, B VARCHAR(20), C DOUBLE)");
			stmt.execute("INSERT INTO T_NOPK VALUES (1, 'same', 1.5), (1, 'same', 1.5), (2, NULL, 2.5)");
		}
		conn.setAutoCommit(false);
	}

	@AfterEach
	void tearDown() throws Exception {
		conn.close();
	}

	private String value(String sql) throws Exception {
		try (Statement stmt = conn.createStatement(); ResultSet rs = stmt.executeQuery(sql)) {
			rs.next();
			return rs.getString(1);
		}
	}

	private static TableRowEdit row(String rowId, Map<String, Object> original, Map<String, Object> values) {
		TableRowEdit row = new TableRowEdit();
		row.setRowId(rowId);
		row.setOriginal(new java.util.LinkedHashMap<>(original));
		row.setValues(new java.util.LinkedHashMap<>(values));
		return row;
	}

	@Test
	void h2UsesRowId() throws Exception {
		TableDataEditor editor = h2.getTableDataEditor();
		assertEquals("H2DataEditor", editor.getClass().getSimpleName());

		TableEditInfo info = editor.editInfo(conn, "PUBLIC", "T_NOPK");
		assertEquals(KeyType.ROWID, info.getKeyType());
		assertEquals(AbstractTableDataEditor.ROW_ID_COLUMN, info.getRowIdColumn());

		// 조회 SQL 의 첫 컬럼이 행 식별자다. 내용이 같은 두 행 가운데 하나만 고친다
		List<String> rowIds = new ArrayList<>();
		try (Statement stmt = conn.createStatement(); ResultSet rs = stmt.executeQuery(info.getSelectSql() + " ORDER BY 1")) {
			assertEquals(AbstractTableDataEditor.ROW_ID_COLUMN, rs.getMetaData().getColumnLabel(1));
			while (rs.next()) rowIds.add(rs.getString(1));
		}
		assertEquals(3, rowIds.size());

		int updated = editor.applyEdits(conn, "PUBLIC", "T_NOPK", List.of(row(rowIds.get(0), Map.of(), Map.of("B", "changed")))).getUpdated();
		conn.commit();

		assertEquals(1, updated);
		assertEquals("1", value("SELECT COUNT(*) FROM T_NOPK WHERE B = 'changed'"));
		assertEquals("1", value("SELECT COUNT(*) FROM T_NOPK WHERE B = 'same'"));
	}

	@Test
	void primaryKeyWhenNoRowId() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);

		TableEditInfo info = editor.editInfo(conn, "PUBLIC", "T_PK");
		assertEquals(KeyType.PK, info.getKeyType());
		assertEquals(List.of("ID"), info.getKeyColumns());
		assertNull(info.getRowIdColumn());
		// CLOB 은 고칠 수 있는 긴 글 컬럼이다(BLOB 은 unknownAndReadOnlyColumnsAreRejected)
		assertTrue(info.getColumns().stream().filter((column) -> column.getName().equals("MEMO")).findFirst().orElseThrow().isEditable());
		assertTrue(info.getColumns().stream().filter((column) -> column.getName().equals("ID")).findFirst().orElseThrow().isPrimaryKey());

		// 글자 / 숫자 / 날짜 / null, 그리고 primary key 자체의 변경
		int updated = editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(
			row(null, Map.of("ID", 1), Map.of("name", "가나다", "AMT", "99.25", "REG_DT", "2026-12-31 23:59:58.123")),
			row(null, Map.of("ID", "2"), Map.of("ID", 20, "AMT", "", "NAME", "")))).getUpdated();
		conn.commit();

		assertEquals(2, updated);
		assertEquals("가나다", value("SELECT NAME FROM T_PK WHERE ID = 1"));
		assertEquals("99.25", value("SELECT AMT FROM T_PK WHERE ID = 1"));
		assertEquals("2026-12-31 23:59:58.123", value("SELECT FORMATDATETIME(REG_DT, 'yyyy-MM-dd HH:mm:ss.SSS') FROM T_PK WHERE ID = 1"));
		assertNull(value("SELECT AMT FROM T_PK WHERE ID = 20"));
		assertEquals("", value("SELECT NAME FROM T_PK WHERE ID = 20"));
	}

	@Test
	void allColumnsWhenNoPrimaryKey() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);

		TableEditInfo info = editor.editInfo(conn, "PUBLIC", "T_NOPK");
		assertEquals(KeyType.ALL, info.getKeyType());
		// 실수(DOUBLE)는 조건에서 뺀다
		assertEquals(List.of("A", "B"), info.getKeyColumns());

		// 다른 행과 겹치지 않는 행(B 가 null)은 고쳐진다
		java.util.Map<String, Object> original = new java.util.HashMap<>();
		original.put("A", 2);
		original.put("B", null);
		original.put("C", 2.5);
		assertEquals(1, editor.applyEdits(conn, "PUBLIC", "T_NOPK", List.of(row(null, original, Map.of("B", "only")))).getUpdated());
		conn.commit();
		assertEquals("only", value("SELECT B FROM T_NOPK WHERE A = 2"));
	}

	@Test
	void duplicateRowsAreRejectedAndRolledBack() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);

		java.util.Map<String, Object> first = new java.util.HashMap<>();
		first.put("A", 2);
		first.put("B", null);

		// 첫 행은 한 건, 둘째 행은 같은 조건의 행이 2 건 → 예외. 호출한 쪽이 rollback 하면 첫 행도 남지 않는다
		TableDataEditException e = assertThrows(TableDataEditException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_NOPK", List.of(
			row(null, first, Map.of("B", "first")),
			row(null, Map.of("A", 1, "B", "same"), Map.of("B", "dup")))));
		assertEquals(1, e.getRowIndex());
		assertEquals(2, e.getAffected());
		conn.rollback();

		assertEquals("0", value("SELECT COUNT(*) FROM T_NOPK WHERE B IN ('first', 'dup')"));
		assertEquals("2", value("SELECT COUNT(*) FROM T_NOPK WHERE B = 'same'"));
	}

	private static TableRowEdit row(TableRowEdit.Action action, String rowId, Map<String, Object> original, Map<String, Object> values) {
		TableRowEdit row = row(rowId, original, values);
		row.setAction(action);
		return row;
	}

	@Test
	void insertAndDelete() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);

		// 추가(적지 않은 컬럼은 기본값 / null), 삭제(primary key), 수정을 한 번에
		TableEditResult result = editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(
			row(TableRowEdit.Action.INSERT, null, Map.of(), Map.of("ID", "3", "NAME", "다", "REG_DT", "2026-12-25 01:02:03")),
			row(TableRowEdit.Action.DELETE, null, Map.of("ID", 2), Map.of()),
			row(null, Map.of("ID", 1), Map.of("NAME", "수정"))));
		conn.commit();

		assertEquals(1, result.getInserted());
		assertEquals(1, result.getDeleted());
		assertEquals(1, result.getUpdated());
		assertEquals(3, result.getTotal());
		assertEquals("다", value("SELECT NAME FROM T_PK WHERE ID = 3"));
		assertNull(value("SELECT AMT FROM T_PK WHERE ID = 3"));
		assertEquals("0", value("SELECT COUNT(*) FROM T_PK WHERE ID = 2"));
		assertEquals("수정", value("SELECT NAME FROM T_PK WHERE ID = 1"));
	}

	@Test
	void deleteByRowIdRemovesOnlyOneOfIdenticalRows() throws Exception {
		TableDataEditor editor = h2.getTableDataEditor();
		String rowId = value(editor.editInfo(conn, "PUBLIC", "T_NOPK").getSelectSql() + " WHERE t.B = 'same' ORDER BY 1");

		assertEquals(1, editor.applyEdits(conn, "PUBLIC", "T_NOPK", List.of(row(TableRowEdit.Action.DELETE, rowId, Map.of(), Map.of()))).getDeleted());
		conn.commit();
		assertEquals("1", value("SELECT COUNT(*) FROM T_NOPK WHERE B = 'same'"));
	}

	@Test
	void deleteOfDuplicateRowsAndBadInsertAreRolledBack() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);

		// 추가는 됐지만 뒤의 삭제가 같은 값의 행 2 건 → 예외. rollback 하면 추가한 행도 남지 않는다
		TableDataEditException e = assertThrows(TableDataEditException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_NOPK", List.of(
			row(TableRowEdit.Action.INSERT, null, Map.of(), Map.of("A", 9, "B", "new")),
			row(TableRowEdit.Action.DELETE, null, Map.of("A", 1, "B", "same"), Map.of()))));
		assertEquals(1, e.getRowIndex());
		assertEquals(2, e.getAffected());
		conn.rollback();
		assertEquals("3", value("SELECT COUNT(*) FROM T_NOPK"));
		assertEquals("0", value("SELECT COUNT(*) FROM T_NOPK WHERE B = 'new'"));

		// 값이 없는 추가, primary key 가 겹치는 추가는 거부한다
		assertThrows(java.sql.SQLException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(TableRowEdit.Action.INSERT, null, Map.of(), Map.of()))));
		assertThrows(java.sql.SQLException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(TableRowEdit.Action.INSERT, null, Map.of(), Map.of("ID", 1, "NAME", "dup")))));
		conn.rollback();
		assertEquals("2", value("SELECT COUNT(*) FROM T_PK"));
	}

	@Test
	void requiredColumns() throws Exception {
		try (Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T_REQ(ID INT AUTO_INCREMENT PRIMARY KEY, CODE VARCHAR(10) NOT NULL, STATUS VARCHAR(10) DEFAULT 'N' NOT NULL, MEMO VARCHAR(10), DOC CLOB NOT NULL)");
		}
		TableEditInfo info = new TableDataEditorOther(h2).editInfo(conn, "PUBLIC", "T_REQ");
		java.util.Map<String, Boolean> required = new java.util.LinkedHashMap<>();
		info.getColumns().forEach((column) -> required.put(column.getName(), column.isRequired()));
		// 자동 증가, 기본값이 있는 컬럼, null 을 허용하는 컬럼은 필수가 아니다. CLOB 도 입력할 수 있어 NOT NULL 이면 필수다
		assertEquals("{ID=false, CODE=true, STATUS=false, MEMO=false, DOC=true}", required.toString());
	}

	@Test
	void missingRowIsRejected() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);

		TableDataEditException e = assertThrows(TableDataEditException.class,
			() -> editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(null, Map.of("ID", 999), Map.of("NAME", "x")))));
		assertEquals(0, e.getAffected());
		conn.rollback();
	}

	@Test
	void unknownAndReadOnlyColumnsAreRejected() throws Exception {
		TableDataEditor editor = new TableDataEditorOther(h2);
		try (Statement stmt = conn.createStatement()) {
			stmt.execute("CREATE TABLE T_BIN(ID INT PRIMARY KEY, DATA BLOB)");
			stmt.execute("INSERT INTO T_BIN VALUES (1, NULL)");
		}

		assertThrows(java.sql.SQLException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(null, Map.of("ID", 1), Map.of("NO_COLUMN", "x")))));
		assertThrows(java.sql.SQLException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_BIN", List.of(row(null, Map.of("ID", 1), Map.of("DATA", "x")))));
		assertThrows(java.sql.SQLException.class, () -> editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(null, Map.of("ID", 1), Map.of("AMT", "abc")))));
	}

	@Test
	void clobIsEditableAsLongText() throws Exception {
		// 행 식별자 방식(H2)과 primary key 방식 모두 확인한다
		for (TableDataEditor editor : List.of(h2.getTableDataEditor(), new TableDataEditorOther(h2))) {
			TableEditInfo info = editor.editInfo(conn, "PUBLIC", "T_PK");
			TableEditColumn memo = info.getColumns().stream().filter((column) -> "MEMO".equals(column.getName())).findFirst().orElseThrow();
			assertTrue(memo.isEditable());
			assertTrue(memo.isLongText());
			TableEditColumn name = info.getColumns().stream().filter((column) -> "NAME".equals(column.getName())).findFirst().orElseThrow();
			assertFalse(name.isLongText());
			// CLOB 은 행을 찾는 조건에는 쓰지 않는다
			assertFalse(info.getKeyColumns().contains("MEMO"));
		}

		TableDataEditor editor = new TableDataEditorOther(h2);
		// 긴 글(10 만 자, 줄바꿈과 한글 포함)을 그대로 넣는다
		String longText = ("가나다 line\r\n{\"a\":1}\n").repeat(5000);
		assertEquals(1, editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(null, Map.of("ID", 1), Map.of("MEMO", longText)))).getUpdated());
		assertEquals(longText, value("SELECT MEMO FROM T_PK WHERE ID = 1"));

		// 비우면 NULL, 새 행에도 넣을 수 있다
		Map<String, Object> cleared = new java.util.HashMap<>();
		cleared.put("MEMO", null);
		editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(row(null, Map.of("ID", 1), cleared)));
		assertNull(value("SELECT MEMO FROM T_PK WHERE ID = 1"));

		TableRowEdit insert = row(null, Map.of(), Map.of("ID", 9, "MEMO", "<p>new</p>"));
		insert.setAction(TableRowEdit.Action.INSERT);
		assertEquals(1, editor.applyEdits(conn, "PUBLIC", "T_PK", List.of(insert)).getInserted());
		assertEquals("<p>new</p>", value("SELECT MEMO FROM T_PK WHERE ID = 9"));
		conn.rollback();
	}
}
