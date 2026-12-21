package com.varsql.web.app.ai.sql;

import java.util.ArrayList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.varsql.core.db.servicemenu.DBObjectType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.valueobject.BaseObjectInfo;
import com.varsql.core.db.valueobject.ColumnInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.TableInfo;

/**
 * AI 에 넘길 스키마 정보(테이블 / 뷰 이름과 컬럼). 접속 db 의 메타 정보에서 읽는다. 데이터(행)는 읽지 않는다.
 */
@Component
public class AiSchemaReader {

	private final Logger logger = LoggerFactory.getLogger(AiSchemaReader.class);

	/** 테이블 / 뷰 한 건 */
	public static class Table {
		public final String name;
		public final String remarks;
		/** table / view */
		public final String type;
		public final List<Column> columns = new ArrayList<>();

		public Table(String name, String remarks, String type) {
			this.name = name;
			this.remarks = remarks;
			this.type = type;
		}
	}

	public static class Column {
		public final String name;
		public final String type;
		public final String comment;
		public final String constraints;
		public final String nullable;

		public Column(String name, String type, String comment, String constraints, String nullable) {
			this.name = name;
			this.type = type;
			this.comment = comment;
			this.constraints = constraints;
			this.nullable = nullable;
		}
	}

	/** 스키마의 테이블 / 뷰 목록(이름, 설명). 컬럼은 없다 */
	public List<Table> tables(DatabaseParamInfo param) {
		List<Table> result = new ArrayList<>();
		MetaControlBean meta = MetaControlFactory.getDbInstanceFactory(param.getDbType());
		for (DBObjectType objectType : new DBObjectType[] { DBObjectType.TABLE, DBObjectType.VIEW }) {
			try {
				List<? extends BaseObjectInfo> list = meta.getDBObjectList(objectType.getObjectTypeId(), param);
				if (list == null) {
					continue;
				}
				for (BaseObjectInfo info : list) {
					if (info != null && info.getName() != null) {
						result.add(new Table(info.getName(), info.getRemarks(), objectType.getObjectTypeId()));
					}
				}
			} catch (Exception e) {
				// 뷰를 못 읽어도 테이블만으로 진행한다
				logger.warn("ai schema list fail. type : {}, message : {}", objectType.getObjectTypeId(), e.getMessage());
			}
		}
		return result;
	}

	/** 고른 테이블 / 뷰의 컬럼을 채운다. 읽지 못한 것은 컬럼 없이 둔다 */
	public void loadColumns(DatabaseParamInfo param, List<Table> tables) {
		MetaControlBean meta = MetaControlFactory.getDbInstanceFactory(param.getDbType());
		for (DBObjectType objectType : new DBObjectType[] { DBObjectType.TABLE, DBObjectType.VIEW }) {
			List<Table> targets = new ArrayList<>();
			for (Table table : tables) {
				if (table.columns.isEmpty() && objectType.getObjectTypeId().equals(table.type)) {
					targets.add(table);
				}
			}
			if (targets.isEmpty()) {
				continue;
			}
			try {
				String[] names = targets.stream().map(table -> table.name).toArray(String[]::new);
				List<TableInfo> infos = meta.getDBObjectMeta(objectType.getObjectTypeId(), param, names);
				if (infos == null) {
					continue;
				}
				for (TableInfo info : infos) {
					for (Table table : targets) {
						if (table.name.equalsIgnoreCase(info.getName()) && info.getColList() != null) {
							for (ColumnInfo column : info.getColList()) {
								String type = column.getTypeAndLength() != null ? column.getTypeAndLength() : column.getTypeName();
								table.columns.add(new Column(column.getName(), type, column.getComment(), column.getConstraints(), column.getNullable()));
							}
						}
					}
				}
			} catch (Exception e) {
				logger.warn("ai schema column fail. type : {}, message : {}", objectType.getObjectTypeId(), e.getMessage());
			}
		}
	}
}
