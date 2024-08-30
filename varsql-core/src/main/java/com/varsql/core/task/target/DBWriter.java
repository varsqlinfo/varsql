package com.varsql.core.task.target;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.List;
import java.util.Map;

import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.datatype.DataType;
import com.varsql.core.db.datatype.DataTypeFactory;
import com.varsql.core.db.servicemenu.ObjectType;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.TableInfo;
import com.varsql.core.exception.NotFoundException;
import com.varsql.core.sql.beans.ExportColumnInfo;
import com.varsql.core.sql.beans.GenQueryInfo;
import com.varsql.core.sql.executor.HandlerVariable;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.core.task.TaskConstants.DATA_WRITE_TYPE;
import com.varsql.core.task.transfer.TargetVO;

public class DBWriter extends AbstractTargetWriter {

	private Connection conn;
	private DatabaseInfo databaseInfo;
	private HandlerVariable handlerVariable;
	private PreparedStatement statement;

	private ExportColumnInfo[] columnArr = null;
	private DataType[] dataTypeArr = null;

	private int batchCount;

	private String sql;

	public DBWriter(TargetVO targetVO) {
		super(targetVO);
		init();
	}

	private void init() {
		this.databaseInfo = targetVO.getTypeInfo();
		;
		this.conn = ConnectionFactory.getInstance().getConnection(this.databaseInfo.getVconnid());
		this.handlerVariable = new HandlerVariable(this.conn);
		this.batchCount = 1000;

		MetaControlBean metaControlBean = MetaControlFactory.getDbInstanceFactory(databaseInfo.getType());
		DataTypeFactory dataTypeFactory = metaControlBean.getDataTypeImpl();
		
		
		DatabaseParamInfo dpi = new DatabaseParamInfo(databaseInfo);
		dpi.setObjectType(ObjectType.TABLE.getObjectTypeId());

		List<TableInfo> tableInfo = metaControlBean.getDBObjectMeta(ObjectType.TABLE.getObjectTypeId(), dpi, targetVO.getTarget());
		
		if(tableInfo.size() < 1) {
			throw new NotFoundException("table not found : " +  targetVO.getTarget());
		}
		
		tableInfo.get(0).getColList();
		
		// table 컬럼 정보를 exportColumnList로 변경하는 메소드 만들것. 

		if (DATA_WRITE_TYPE.TABLE.equals(targetVO.getWriteType())) {
			// DBVenderType.getDBType(databaseInfo.getType())
			// 처리 할것. meta 가져와서 추가 하는 방법 
			
			
//			GenQueryInfo insertQueryInfo = SQLUtils.generateInsertQuery(targetVO.getTarget(), columns, dataTypeFactory);
//			this.columns = insertQueryInfo.getColumns();
//			this.sql = insertQueryInfo.getSql();
		} else {
			this.sql = targetVO.getInfo();
		}
	}

	@Override
	public void update(Map rowInfo) throws SQLException {

		for (int i = 0; i < columnArr.length; i++) {
			ExportColumnInfo eci = columnArr[i];

			try {
				dataTypeArr[i].getStatementHandler().setParameter(this.statement, i + 1, rowInfo.get(eci.getAlias()));
			} catch (Exception e) {
				statement.setObject(i + 1, rowInfo.get(eci.getAlias()));
			}
		}

		statement.addBatch();
		statement.clearParameters();

		handlerVariable.addCount();

		if (handlerVariable.getCount() % batchCount == 0) {
			SQLUtils.executeBatch(statement, handlerVariable, batchCount);
		}

	}

	@Override
	public void close() throws Exception {
		if (conn != null) {
			conn.close();
		}

	}

}
