package com.varsql.core.changeset;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.sql.Types;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import com.daracl.common.io.Resource;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

/**
 * 기본 데이터 적재. config/db/data/table/*.json(테이블 데이터 내보내기 JSON)을 테이블에 넣는다.
 *
 * <pre>
 * {
 *   "metadata": { "exportInfo": { "tableName": "VTAI_PROVIDER",
 *       "columns": [ { "name": "PROVIDER_ID", "alias": "A", "typeCode": 12 }, ... ] } },
 *   "items": [ { "A": "...", ... }, ... ]
 * }
 * </pre>
 *
 * <ul>
 *   <li>DB 에 넣기 전에 파일을 읽고 검사한다(JSON 형식, 테이블 / 컬럼 이름, 모르는 alias).</li>
 *   <li>기본 키가 같은 행이 이미 있으면 그 행은 건너뛴다. 기본 키가 없는 테이블은 행이 있으면 모두 건너뛴다.</li>
 *   <li>날짜 컬럼(typeCode DATE / TIME / TIMESTAMP)의 숫자 값은 epoch 밀리초, 문자 값은 ISO 형식(yyyy-MM-ddTHH:mm:ss)으로 읽는다.</li>
 *   <li>commit / rollback 은 부르는 쪽에서 한다.</li>
 * </ul>
 *
 * @author ytkim
 */
public class TableDataLoader {

	/** 테이블 / 컬럼 이름(SQL 에 그대로 넣으므로 이 형식만 허용한다) */
	private static final Pattern IDENTIFIER = Pattern.compile("^[A-Za-z_][A-Za-z0-9_]*$");

	private final ObjectMapper objectMapper = new ObjectMapper();

	/** 파일 하나의 내용 */
	public static class TableData {
		private final String fileName;
		private final String tableName;
		/** alias -> 컬럼 */
		private final Map<String, Column> columns;
		private final List<JsonNode> items;

		TableData(String fileName, String tableName, Map<String, Column> columns, List<JsonNode> items) {
			this.fileName = fileName;
			this.tableName = tableName;
			this.columns = columns;
			this.items = items;
		}

		public String getFileName() {
			return fileName;
		}

		public String getTableName() {
			return tableName;
		}

		public int size() {
			return items.size();
		}
	}

	/** 적재 결과 */
	public static class LoadResult {
		private final int inserted;
		private final int skipped;

		LoadResult(int inserted, int skipped) {
			this.inserted = inserted;
			this.skipped = skipped;
		}

		public int getInserted() {
			return inserted;
		}

		public int getSkipped() {
			return skipped;
		}
	}

	static class Column {
		final String name;
		final int typeCode;

		Column(String name, int typeCode) {
			this.name = name;
			this.typeCode = typeCode;
		}
	}

	/**
	 * 파일을 읽고 검사한다.
	 *
	 * @throws IOException 읽을 수 없거나 형식이 틀릴 때
	 */
	public TableData read(Resource resource) throws IOException {
		String fileName = resource.getFileName();
		JsonNode root;
		try (InputStream is = resource.getInputStream()) {
			root = objectMapper.readTree(is);
		}

		JsonNode exportInfo = root == null ? null : root.path("metadata").path("exportInfo");
		String tableName = exportInfo == null ? "" : exportInfo.path("tableName").asText("");
		if (!IDENTIFIER.matcher(tableName).matches()) {
			throw new IOException("table data : invalid table name. file : " + fileName + ", table : " + tableName);
		}

		Map<String, Column> columns = new LinkedHashMap<>();
		for (JsonNode column : exportInfo.path("columns")) {
			String name = column.path("name").asText("");
			String alias = column.path("alias").asText(name);
			if (!IDENTIFIER.matcher(name).matches()) {
				throw new IOException("table data : invalid column name. file : " + fileName + ", column : " + name);
			}
			if (columns.put(alias, new Column(name, column.path("typeCode").asInt(Types.VARCHAR))) != null) {
				throw new IOException("table data : duplicate column alias. file : " + fileName + ", alias : " + alias);
			}
		}
		if (columns.isEmpty()) {
			throw new IOException("table data : columns not found. file : " + fileName);
		}

		JsonNode itemsNode = root.path("items");
		if (!itemsNode.isArray()) {
			throw new IOException("table data : items is not array. file : " + fileName);
		}
		List<JsonNode> items = new ArrayList<>();
		for (JsonNode item : itemsNode) {
			if (!item.isObject()) {
				throw new IOException("table data : item is not object. file : " + fileName);
			}
			for (java.util.Iterator<String> it = item.fieldNames(); it.hasNext();) {
				String alias = it.next();
				if (!columns.containsKey(alias)) {
					throw new IOException("table data : unknown alias. file : " + fileName + ", alias : " + alias);
				}
			}
			items.add(item);
		}

		return new TableData(fileName, tableName, columns, items);
	}

	/**
	 * 행을 넣는다. 이미 있는 행(기본 키 기준)은 건너뛴다.
	 */
	public LoadResult load(Connection conn, TableData data) throws SQLException {
		List<String> pkAliases = primaryKeyAliases(conn, data);

		if (pkAliases.isEmpty()) {
			// 기본 키를 알 수 없으면 행을 구분할 수 없다. 테이블이 비어 있을 때만 넣는다
			if (hasRow(conn, data.tableName)) {
				return new LoadResult(0, data.items.size());
			}
		}

		List<String> aliases = new ArrayList<>(data.columns.keySet());
		StringBuilder insert = new StringBuilder("insert into ").append(data.tableName).append(" (");
		StringBuilder values = new StringBuilder();
		for (int i = 0; i < aliases.size(); i++) {
			if (i > 0) {
				insert.append(", ");
				values.append(", ");
			}
			insert.append(data.columns.get(aliases.get(i)).name);
			values.append('?');
		}
		insert.append(") values (").append(values).append(')');

		StringBuilder exists = new StringBuilder("select count(*) from ").append(data.tableName).append(" where ");
		for (int i = 0; i < pkAliases.size(); i++) {
			if (i > 0) exists.append(" and ");
			exists.append(data.columns.get(pkAliases.get(i)).name).append(" = ?");
		}

		int inserted = 0;
		int skipped = 0;
		try (PreparedStatement insertStmt = conn.prepareStatement(insert.toString());
				PreparedStatement existsStmt = pkAliases.isEmpty() ? null : conn.prepareStatement(exists.toString())) {
			for (JsonNode item : data.items) {
				if (existsStmt != null) {
					for (int i = 0; i < pkAliases.size(); i++) {
						String alias = pkAliases.get(i);
						bind(existsStmt, i + 1, data.columns.get(alias), item.get(alias));
					}
					try (ResultSet rs = existsStmt.executeQuery()) {
						if (rs.next() && rs.getInt(1) > 0) {
							skipped++;
							continue;
						}
					}
				}
				for (int i = 0; i < aliases.size(); i++) {
					String alias = aliases.get(i);
					bind(insertStmt, i + 1, data.columns.get(alias), item.get(alias));
				}
				insertStmt.executeUpdate();
				inserted++;
			}
		}
		return new LoadResult(inserted, skipped);
	}

	/** 기본 키 컬럼의 alias. 파일에 기본 키 컬럼이 모두 있을 때만 돌려준다 */
	private List<String> primaryKeyAliases(Connection conn, TableData data) throws SQLException {
		List<String> pkColumns = new ArrayList<>();
		// DB 마다 이름을 저장하는 대소문자가 다르다
		for (String name : new String[] { data.tableName, data.tableName.toUpperCase(), data.tableName.toLowerCase() }) {
			try (ResultSet rs = conn.getMetaData().getPrimaryKeys(conn.getCatalog(), null, name)) {
				while (rs.next()) {
					pkColumns.add(rs.getString("COLUMN_NAME"));
				}
			}
			if (!pkColumns.isEmpty()) break;
		}

		List<String> aliases = new ArrayList<>();
		for (String pkColumn : pkColumns) {
			String found = null;
			for (Map.Entry<String, Column> entry : data.columns.entrySet()) {
				if (entry.getValue().name.equalsIgnoreCase(pkColumn)) {
					found = entry.getKey();
					break;
				}
			}
			if (found == null) return new ArrayList<>();
			aliases.add(found);
		}
		return aliases;
	}

	private boolean hasRow(Connection conn, String tableName) throws SQLException {
		try (PreparedStatement pstmt = conn.prepareStatement("select count(*) from " + tableName); ResultSet rs = pstmt.executeQuery()) {
			return rs.next() && rs.getInt(1) > 0;
		}
	}

	private void bind(PreparedStatement pstmt, int index, Column column, JsonNode value) throws SQLException {
		if (value == null || value.isNull()) {
			pstmt.setNull(index, column.typeCode);
			return;
		}

		switch (column.typeCode) {
		case Types.DATE:
		case Types.TIME:
		case Types.TIMESTAMP:
		case Types.TIMESTAMP_WITH_TIMEZONE:
			if (value.isNumber()) {
				pstmt.setTimestamp(index, new Timestamp(value.asLong()));
			} else {
				String text = value.asText().trim().replace(' ', 'T');
				try {
					pstmt.setTimestamp(index, Timestamp.valueOf(LocalDateTime.parse(text)));
				} catch (RuntimeException e) {
					throw new SQLException("table data : invalid date value. column : " + column.name + ", value : " + value.asText(), e);
				}
			}
			return;
		default:
			break;
		}

		if (value.isNumber()) {
			if (value.isIntegralNumber() && value.canConvertToLong()) {
				pstmt.setLong(index, value.asLong());
			} else {
				pstmt.setBigDecimal(index, new BigDecimal(value.asText()));
			}
		} else if (value.isBoolean()) {
			pstmt.setBoolean(index, value.asBoolean());
		} else if (value.isTextual()) {
			pstmt.setString(index, value.asText());
		} else {
			// 객체 / 배열은 JSON 문자열로 넣는다
			pstmt.setString(index, value.toString());
		}
	}
}
