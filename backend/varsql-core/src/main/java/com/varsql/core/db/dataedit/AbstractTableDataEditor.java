package com.varsql.core.db.dataedit;

import java.io.StringReader;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DatabaseMetaData;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;
import java.sql.Statement;
import java.sql.Types;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.dataedit.TableDataEditConfig.PrimaryKeyLookup;
import com.varsql.core.db.dataedit.TableDataEditConfig.RowIdBind;
import com.varsql.core.db.dataedit.TableEditInfo.KeyType;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.meta.DBVersionInfo;

/**
 * 테이블 데이터 수정의 공통 처리.
 *
 * DB 별 처리기(com.varsql.db.ext.{db}.{Db}DataEditor)는 이 클래스를 상속해 생성자에서 설정을 등록한다.
 * <pre>
 * public H2DataEditor(MetaControlBean dbInstanceFactory) {
 *     super(dbInstanceFactory);
 *     // 기본(최신 버전) 설정
 *     setConfig(TableDataEditConfig.builder().rowIdSelect("{alias}._ROWID_").rowIdWhere("_ROWID_ = ?").rowIdBind(RowIdBind.LONG).build());
 *     // 1.3 이하 버전은 다른 설정
 *     setConfig(DBVersionInfo.builder(1, 3, 0).build(), TableDataEditConfig.defaults());
 * }
 * </pre>
 * 설정을 등록하지 않으면 기본값(TableDataEditConfig.defaults())으로 동작한다.
 * 설정으로 표현할 수 없는 동작은 메서드(isComparable, isEditableType, bindValue, resolveConfig ...)를 재정의한다.
 *
 * <ul>
 *   <li>행을 가리키는 순서 : 행 식별자 → primary key → 비교할 수 있는 모든 컬럼</li>
 *   <li>수정 / 추가 / 삭제 한 건은 정확히 1 행에 반영되어야 한다. 아니면 TableDataEditException(호출한 쪽이 rollback)</li>
 *   <li>commit / rollback 은 하지 않는다(호출한 쪽이 모든 행이 끝난 뒤에 한다)</li>
 * </ul>
 */
public abstract class AbstractTableDataEditor implements TableDataEditor {

	private final Logger logger = LoggerFactory.getLogger(getClass());

	/** 조회 SQL 에서 행 식별자에 붙이는 컬럼 이름 */
	public static final String ROW_ID_COLUMN = "VSQL_ROWID";

	/** 조회 SQL 의 테이블 별칭 */
	protected static final String TABLE_ALIAS = "t";

	protected final MetaControlBean dbInstanceFactory;

	/** 기본(최신 버전) 설정 */
	private TableDataEditConfig defaultConfig = TableDataEditConfig.defaults();

	/** 버전별 설정. 키 = "이 버전 이하" 의 버전(major * 1,000,000 + minor), 오름차순 */
	private final TreeMap<Long, TableDataEditConfig> versionConfigs = new TreeMap<>();

	protected AbstractTableDataEditor(MetaControlBean dbInstanceFactory) {
		this.dbInstanceFactory = dbInstanceFactory;
	}

	/** 기본(최신 버전) 설정을 등록한다 */
	protected final void setConfig(TableDataEditConfig config) {
		this.defaultConfig = config == null ? TableDataEditConfig.defaults() : config;
	}

	/**
	 * 버전별 설정을 등록한다. 접속한 DB 의 버전이 upToVersion 이하이면 이 설정을 쓴다.
	 * 여러 개를 등록하면 접속한 버전 이상인 것 가운데 가장 낮은 버전의 설정을 쓴다.
	 * 비교는 major, minor 로 한다(JDBC 가 알려주는 값. patch 는 보지 않는다).
	 */
	protected final void setConfig(DBVersionInfo upToVersion, TableDataEditConfig config) {
		versionConfigs.put(versionKey(upToVersion.getMajor(), upToVersion.getMinor()), config);
	}

	private static long versionKey(int major, int minor) {
		return major * 1_000_000L + minor;
	}

	/** 버전에 맞는 설정 */
	public final TableDataEditConfig getConfig(int major, int minor) {
		Map.Entry<Long, TableDataEditConfig> entry = versionConfigs.ceilingEntry(versionKey(major, minor));
		return entry == null ? defaultConfig : entry.getValue();
	}

	/** 접속한 DB 에 쓸 설정. 버전별 설정이 있으면 접속한 DB 의 버전으로 고른다 */
	protected TableDataEditConfig resolveConfig(Connection conn) {
		if (versionConfigs.isEmpty()) {
			return defaultConfig;
		}
		try {
			DatabaseMetaData metaData = conn.getMetaData();
			return getConfig(metaData.getDatabaseMajorVersion(), metaData.getDatabaseMinorVersion());
		} catch (Exception e) {
			// 버전을 알 수 없으면 기본 설정을 쓴다
			logger.warn("table data editor : database version unknown. message : {}", e.getMessage());
			return defaultConfig;
		}
	}

	/** 행 식별자 값을 넣는다 */
	protected void bindRowId(PreparedStatement pstmt, int index, String rowId, TableDataEditConfig config) throws SQLException {
		if (config.getRowIdBind() == RowIdBind.LONG) {
			try {
				pstmt.setLong(index, Long.parseLong(rowId.trim()));
			} catch (NumberFormatException e) {
				throw new SQLException("invalid row id : " + rowId, e);
			}
			return;
		}
		pstmt.setString(index, rowId);
	}

	/** 이름을 감싸는 글자 */
	protected String quoteString(Connection conn, TableDataEditConfig config) throws SQLException {
		String quote = config.getIdentifierQuote();
		if (quote == null || TableDataEditConfig.QUOTE_AUTO.equalsIgnoreCase(quote)) {
			quote = conn.getMetaData().getIdentifierQuoteString();
			return quote == null || quote.trim().isEmpty() ? "\"" : quote.trim();
		}
		return quote;
	}

	/** 이름(스키마, 테이블, 컬럼)을 그 DB 의 방식으로 감싼다 */
	protected String quote(String quote, String name) throws SQLException {
		// 감싸는 글자가 없는 DB 는 이름을 그대로 쓴다(이름에 쓸 수 없는 글자는 막는다)
		if (quote.isEmpty()) {
			if (!name.matches("[\\p{L}\\p{N}_$#]+")) throw new SQLException("invalid name : " + name);
			return name;
		}
		return quote + name.replace(quote, quote + quote) + quote;
	}

	/** primary key 조회(DB 에 따라 스키마가 catalog 자리에 들어간다) */
	protected ResultSet primaryKeys(DatabaseMetaData metaData, String schema, String tableName, TableDataEditConfig config) throws SQLException {
		String name = isBlank(schema) ? null : schema;
		if (config.getPrimaryKeyLookup() == PrimaryKeyLookup.CATALOG) {
			return metaData.getPrimaryKeys(name, null, tableName);
		}
		return metaData.getPrimaryKeys(null, name, tableName);
	}

	/** 조건(=)으로 비교할 수 있는 타입인지. LOB, 바이너리, 실수(오차) 등은 뺀다 */
	protected boolean isComparable(int typeCode) {
		switch (typeCode) {
			case Types.BLOB: case Types.CLOB: case Types.NCLOB:
			case Types.BINARY: case Types.VARBINARY: case Types.LONGVARBINARY:
			case Types.LONGVARCHAR: case Types.LONGNVARCHAR:
			case Types.ARRAY: case Types.STRUCT: case Types.REF: case Types.JAVA_OBJECT: case Types.SQLXML:
			case Types.OTHER: case Types.ROWID: case Types.DATALINK: case Types.DISTINCT: case Types.REF_CURSOR:
			case Types.REAL: case Types.FLOAT: case Types.DOUBLE:
				return false;
			default:
				return true;
		}
	}

	/** 화면에서 값을 고칠 수 있는 타입인지. 글 LOB(CLOB, NCLOB)은 고칠 수 있고 BLOB / 바이너리는 고칠 수 없다 */
	protected boolean isEditableType(int typeCode) {
		switch (typeCode) {
			case Types.BLOB:
			case Types.BINARY: case Types.VARBINARY: case Types.LONGVARBINARY:
			case Types.ARRAY: case Types.STRUCT: case Types.REF: case Types.JAVA_OBJECT: case Types.SQLXML:
			case Types.OTHER: case Types.ROWID: case Types.DATALINK: case Types.DISTINCT: case Types.REF_CURSOR:
				return false;
			default:
				return true;
		}
	}

	@Override
	public TableEditInfo editInfo(Connection conn, String schema, String tableName) throws SQLException {
		return editInfo(conn, schema, tableName, resolveConfig(conn));
	}

	private TableEditInfo editInfo(Connection conn, String schema, String tableName, TableDataEditConfig config) throws SQLException {
		TableEditInfo info = new TableEditInfo();
		info.setSchema(schema);
		info.setTableName(tableName);

		if (!config.isSupported()) {
			info.setEditable(false);
			info.setMessage(TableEditInfo.MESSAGE_NOT_SUPPORTED);
			return info;
		}
		if (isBlank(tableName)) {
			throw new SQLException("table name is empty");
		}
		String quote = quoteString(conn, config);
		String qualifiedName = qualifiedName(quote, config.isSchemaQualified() ? schema : null, tableName);

		List<TableEditColumn> columns = readColumns(conn, qualifiedName);
		markDefaults(conn, schema, tableName, columns, config);
		List<String> primaryKeys = readPrimaryKeys(conn, schema, tableName, columns, config);
		for (TableEditColumn column : columns) {
			column.setPrimaryKey(primaryKeys.contains(column.getName()));
		}
		info.setColumns(columns);

		String rowIdExpression = config.hasRowId() ? config.getRowIdSelect().replace("{alias}", TABLE_ALIAS) : null;
		if (rowIdExpression != null) {
			info.setKeyType(KeyType.ROWID);
			info.setRowIdColumn(ROW_ID_COLUMN);
		} else if (!primaryKeys.isEmpty()) {
			info.setKeyType(KeyType.PK);
			info.setKeyColumns(primaryKeys);
		} else {
			info.setKeyType(KeyType.ALL);
			List<String> keyColumns = new ArrayList<>();
			for (TableEditColumn column : columns) {
				if (isComparable(column.getTypeCode())) keyColumns.add(column.getName());
			}
			info.setKeyColumns(keyColumns);
			if (keyColumns.isEmpty()) {
				info.setEditable(false);
				info.setMessage(TableEditInfo.MESSAGE_NO_KEY_COLUMN);
			}
		}

		info.setSelectSql(config.getSelectSql()
			.replace("{rowId}", rowIdExpression != null ? rowIdExpression + " AS " + ROW_ID_COLUMN + ", " : "")
			.replace("{alias}", TABLE_ALIAS)
			.replace("{table}", qualifiedName));
		return info;
	}

	@Override
	public TableEditResult applyEdits(Connection conn, String schema, String tableName, List<TableRowEdit> rows) throws SQLException {
		TableDataEditConfig config = resolveConfig(conn);
		if (!config.isSupported()) {
			throw new SQLException("table data edit is not supported");
		}
		TableEditInfo info = editInfo(conn, schema, tableName, config);
		if (!info.isEditable()) {
			throw new SQLException(info.getMessage());
		}
		String quote = quoteString(conn, config);
		String qualifiedName = qualifiedName(quote, config.isSchemaQualified() ? schema : null, tableName);
		// 컬럼 이름은 대소문자를 가리지 않고 찾는다(화면이 보내는 이름과 DB 의 이름이 다를 수 있다)
		Map<String, TableEditColumn> columnMap = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
		for (TableEditColumn column : info.getColumns()) {
			columnMap.put(column.getName(), column);
		}

		TableEditResult result = new TableEditResult();
		for (int rowIndex = 0; rowIndex < rows.size(); rowIndex++) {
			TableRowEdit row = rows.get(rowIndex);
			if (row == null) {
				continue;
			}
			TableRowEdit.Action action = row.getAction() == null ? TableRowEdit.Action.UPDATE : row.getAction();
			boolean hasValues = row.getValues() != null && !row.getValues().isEmpty();
			if (action == TableRowEdit.Action.UPDATE && !hasValues) {
				continue;
			}
			if (action == TableRowEdit.Action.INSERT && !hasValues) {
				throw new SQLException(String.format("row %d : no value to insert", rowIndex + 1));
			}

			List<Object[]> binds = new ArrayList<>(); // {컬럼, 값}
			String rowId = null;
			String sql;

			if (action == TableRowEdit.Action.INSERT) {
				StringBuilder columns = new StringBuilder();
				StringBuilder values = new StringBuilder();
				for (Map.Entry<String, Object> entry : row.getValues().entrySet()) {
					TableEditColumn column = editableColumn(columnMap, entry.getKey());
					columns.append(columns.length() == 0 ? "" : ", ").append(quote(quote, column.getName()));
					values.append(values.length() == 0 ? "" : ", ").append("?");
					binds.add(new Object[] { column, entry.getValue() });
				}
				sql = config.getInsertSql().replace("{table}", qualifiedName).replace("{columns}", columns.toString()).replace("{values}", values.toString());
			} else {
				StringBuilder set = new StringBuilder();
				if (action == TableRowEdit.Action.UPDATE) {
					for (Map.Entry<String, Object> entry : row.getValues().entrySet()) {
						TableEditColumn column = editableColumn(columnMap, entry.getKey());
						set.append(set.length() == 0 ? "" : ", ").append(quote(quote, column.getName())).append(" = ?");
						binds.add(new Object[] { column, entry.getValue() });
					}
				}

				// 행을 가리키는 조건(수정과 삭제가 같다)
				StringBuilder where = new StringBuilder();
				if (info.getKeyType() == KeyType.ROWID) {
					rowId = row.getRowId();
					if (isBlank(rowId)) {
						throw new SQLException(String.format("row %d : row id is empty", rowIndex + 1));
					}
					where.append(config.getRowIdWhere());
				} else {
					Map<String, Object> original = new TreeMap<>(String.CASE_INSENSITIVE_ORDER);
					if (row.getOriginal() != null) original.putAll(row.getOriginal());

					for (String keyColumn : info.getKeyColumns()) {
						TableEditColumn column = columnMap.get(keyColumn);
						if (!original.containsKey(keyColumn)) {
							throw new SQLException(String.format("row %d : original value is missing : %s", rowIndex + 1, keyColumn));
						}
						Object value = original.get(keyColumn);
						where.append(where.length() == 0 ? "" : " AND ").append(quote(quote, column.getName()));
						if (isNullValue(column, value)) {
							if (info.getKeyType() == KeyType.PK) {
								throw new SQLException(String.format("row %d : primary key value is empty : %s", rowIndex + 1, keyColumn));
							}
							where.append(" IS NULL");
						} else {
							where.append(" = ?");
							binds.add(new Object[] { column, value });
						}
					}
				}
				sql = action == TableRowEdit.Action.DELETE
					? config.getDeleteSql().replace("{table}", qualifiedName).replace("{where}", where.toString())
					: config.getUpdateSql().replace("{table}", qualifiedName).replace("{set}", set.toString()).replace("{where}", where.toString());
			}

			int affected;
			try (PreparedStatement pstmt = conn.prepareStatement(sql)) {
				int index = 1;
				for (Object[] bind : binds) {
					bindValue(pstmt, index++, (TableEditColumn) bind[0], bind[1]);
				}
				if (rowId != null) {
					bindRowId(pstmt, index, rowId, config);
				}
				affected = pstmt.executeUpdate();
			}

			// 정확히 한 행이 아니면 전체를 되돌리게 한다(0 : 행이 없거나 바뀜, 2 이상 : 같은 조건의 행이 여러 개)
			if (affected != 1) {
				throw new TableDataEditException(rowIndex, affected);
			}
			result.add(action);
		}
		return result;
	}

	/** 값을 넣을 수 있는 컬럼인지 확인하고 돌려준다 */
	private TableEditColumn editableColumn(Map<String, TableEditColumn> columnMap, String name) throws SQLException {
		TableEditColumn column = columnMap.get(name);
		if (column == null) {
			throw new SQLException("unknown column : " + name);
		}
		if (!column.isEditable()) {
			throw new SQLException("column is not editable : " + column.getName());
		}
		return column;
	}

	/** 스키마.테이블 */
	private String qualifiedName(String quote, String schema, String tableName) throws SQLException {
		return isBlank(schema) ? quote(quote, tableName) : quote(quote, schema) + "." + quote(quote, tableName);
	}

	/** 컬럼 목록(이름, 타입). 데이터를 읽지 않게 조건을 거짓으로 준다 */
	protected List<TableEditColumn> readColumns(Connection conn, String qualifiedName) throws SQLException {
		List<TableEditColumn> columns = new ArrayList<>();
		try (Statement stmt = conn.createStatement(); ResultSet rs = stmt.executeQuery("SELECT * FROM " + qualifiedName + " WHERE 1 = 0")) {
			ResultSetMetaData metaData = rs.getMetaData();
			for (int i = 1; i <= metaData.getColumnCount(); i++) {
				int typeCode = metaData.getColumnType(i);
				boolean autoIncrement = isAutoIncrement(metaData, i);
				boolean editable = isEditableType(typeCode) && !autoIncrement;
				// NOT NULL 이면 일단 필수로 두고, 기본값이 있는 컬럼은 markDefaults 에서 뺀다
				boolean required = editable && isNotNull(metaData, i);
				columns.add(new TableEditColumn(metaData.getColumnName(i), typeCode, metaData.getColumnTypeName(i), editable, false, required, editable && isLongTextType(typeCode)));
			}
		}
		return columns;
	}

	private boolean isNotNull(ResultSetMetaData metaData, int index) {
		try {
			return metaData.isNullable(index) == ResultSetMetaData.columnNoNulls;
		} catch (SQLException e) {
			return false;
		}
	}

	/**
	 * 기본값이 있는 컬럼은 필수에서 뺀다(적지 않으면 DB 가 채운다).
	 * 기본값을 읽지 못하는 DB 는 NOT NULL 컬럼이 그대로 필수로 남는다.
	 */
	protected void markDefaults(Connection conn, String schema, String tableName, List<TableEditColumn> columns, TableDataEditConfig config) {
		boolean anyRequired = false;
		for (TableEditColumn column : columns) {
			anyRequired |= column.isRequired();
		}
		if (!anyRequired) return;

		String name = isBlank(schema) ? null : schema;
		boolean catalog = config.getPrimaryKeyLookup() == PrimaryKeyLookup.CATALOG;
		try (ResultSet rs = conn.getMetaData().getColumns(catalog ? name : null, catalog ? null : name, tableName, null)) {
			while (rs.next()) {
				// COLUMN_DEF 를 COLUMN_NAME 보다 먼저 읽는다(Oracle 은 LONG 컬럼이라 순서대로 읽어야 한다)
				String defaultValue = rs.getString("COLUMN_DEF");
				String columnName = rs.getString("COLUMN_NAME");
				if (defaultValue == null || defaultValue.trim().isEmpty() || "NULL".equalsIgnoreCase(defaultValue.trim())) continue;
				for (TableEditColumn column : columns) {
					if (column.getName().equalsIgnoreCase(columnName)) column.setRequired(false);
				}
			}
		} catch (Exception e) {
			logger.warn("table data editor : column default unknown. table : {}, message : {}", tableName, e.getMessage());
		}
	}

	private boolean isAutoIncrement(ResultSetMetaData metaData, int index) {
		try {
			return metaData.isAutoIncrement(index);
		} catch (SQLException e) {
			return false;
		}
	}

	/** primary key 컬럼(순서대로). 컬럼 목록에 있는 이름으로 맞춘다 */
	protected List<String> readPrimaryKeys(Connection conn, String schema, String tableName, List<TableEditColumn> columns, TableDataEditConfig config) throws SQLException {
		if (config.getPrimaryKeyLookup() == PrimaryKeyLookup.NONE) {
			return new ArrayList<>();
		}
		Map<Integer, String> keys = new TreeMap<>();
		try (ResultSet rs = primaryKeys(conn.getMetaData(), schema, tableName, config)) {
			while (rs.next()) {
				keys.put(rs.getInt("KEY_SEQ"), rs.getString("COLUMN_NAME"));
			}
		}
		List<String> result = new ArrayList<>();
		for (String key : keys.values()) {
			String matched = null;
			for (TableEditColumn column : columns) {
				if (column.getName().equalsIgnoreCase(key)) {
					matched = column.getName();
					break;
				}
			}
			// 컬럼 목록에서 찾지 못한 key 가 있으면 primary key 로 행을 가리킬 수 없다
			if (matched == null) return new ArrayList<>();
			result.add(matched);
		}
		return result;
	}

	/** null 로 볼 값인지. 글자 타입이 아니면 빈 글자도 null 이다(숫자 / 날짜 칸을 비운 경우) */
	protected boolean isNullValue(TableEditColumn column, Object value) {
		if (value == null) return true;
		return !isCharType(column.getTypeCode()) && String.valueOf(value).trim().isEmpty();
	}

	protected boolean isCharType(int typeCode) {
		switch (typeCode) {
			case Types.CHAR: case Types.VARCHAR: case Types.LONGVARCHAR:
			case Types.NCHAR: case Types.NVARCHAR: case Types.LONGNVARCHAR:
				return true;
			default:
				return false;
		}
	}

	/** 긴 글 타입인지(화면은 폼의 여러 줄 입력칸에서 고친다) */
	protected boolean isLongTextType(int typeCode) {
		switch (typeCode) {
			case Types.CLOB: case Types.NCLOB: case Types.LONGVARCHAR: case Types.LONGNVARCHAR:
				return true;
			default:
				return false;
		}
	}

	/**
	 * 글 LOB(CLOB, NCLOB) 값 넣기. 길이에 상관없이 넣을 수 있게 문자 스트림으로 넣고, 스트림을 지원하지 않는 드라이버는 글자로 넣는다.
	 */
	protected void bindClob(PreparedStatement pstmt, int index, String text) throws SQLException {
		try {
			pstmt.setCharacterStream(index, new StringReader(text), text.length());
		} catch (SQLFeatureNotSupportedException | AbstractMethodError e) {
			pstmt.setString(index, text);
		}
	}

	/** 값 넣기. 화면에서 온 값(글자 / 숫자)을 컬럼 타입에 맞게 바꾼다 */
	protected void bindValue(PreparedStatement pstmt, int index, TableEditColumn column, Object value) throws SQLException {
		int typeCode = column.getTypeCode();
		if (isNullValue(column, value)) {
			pstmt.setNull(index, typeCode);
			return;
		}
		String text = String.valueOf(value);
		try {
			switch (typeCode) {
				case Types.TINYINT: case Types.SMALLINT: case Types.INTEGER: case Types.BIGINT:
				case Types.DECIMAL: case Types.NUMERIC: case Types.REAL: case Types.FLOAT: case Types.DOUBLE:
					pstmt.setBigDecimal(index, new BigDecimal(text.trim()));
					return;
				case Types.BOOLEAN: case Types.BIT:
					pstmt.setBoolean(index, toBoolean(text.trim()));
					return;
				case Types.CLOB: case Types.NCLOB:
					bindClob(pstmt, index, text);
					return;
				default:
					break;
			}
			DataType dataType = dbInstanceFactory.getDataTypeImpl().getDataType(typeCode, column.getTypeName());
			dataType.getStatementHandler().setParameter(pstmt, index, text);
		} catch (IllegalArgumentException e) {
			// 숫자 / 날짜 형식이 아닌 값
			throw new SQLException(String.format("invalid value. column : %s, value : %s", column.getName(), text), e);
		}
	}

	private boolean toBoolean(String text) {
		if ("true".equalsIgnoreCase(text) || "1".equals(text) || "y".equalsIgnoreCase(text)) return true;
		if ("false".equalsIgnoreCase(text) || "0".equals(text) || "n".equalsIgnoreCase(text)) return false;
		throw new IllegalArgumentException("not a boolean : " + text);
	}

	protected static boolean isBlank(String value) {
		return value == null || value.trim().isEmpty();
	}
}
