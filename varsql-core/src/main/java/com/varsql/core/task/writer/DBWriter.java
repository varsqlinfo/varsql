package com.varsql.core.task.writer;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.constants.ColumnJavaType;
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
import com.varsql.core.task.TaskConstants.TRANSFER_TYPE;
import com.varsql.core.task.transfer.TargetVO;

/**
 * db writer
 * @author ytkim
 *
 */
public class DBWriter extends AbstractTargetWriter {
	private final Logger logger = LoggerFactory.getLogger(DBWriter.class);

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
		this.conn = ConnectionFactory.getInstance().getConnection(this.databaseInfo.getVconnid());
		this.handlerVariable = new HandlerVariable(this.conn);
		this.batchCount = targetVO.getCommitCount();

		MetaControlBean metaControlBean = MetaControlFactory.getDbInstanceFactory(databaseInfo.getType());
		DataTypeFactory dataTypeFactory = metaControlBean.getDataTypeImpl();
		
		
		DatabaseParamInfo dpi = new DatabaseParamInfo(databaseInfo);
		dpi.setObjectType(ObjectType.TABLE.getObjectTypeId());
		dpi.setSchema(sql);

		List<TableInfo> tableInfo = metaControlBean.getDBObjectMeta(ObjectType.TABLE.getObjectTypeId(), dpi, targetVO.getTarget());
		
		if(tableInfo.size() < 1) {
			throw new NotFoundException("table not found : " +  targetVO.getTarget());
		}
		
		List<ExportColumnInfo> columnList = new LinkedList<ExportColumnInfo>();
		tableInfo.get(0).getColList().forEach(columnInfo->{
			
			ColumnJavaType columnJavaType = ColumnJavaType.getType(columnInfo.getTypeCode()); 
			columnList.add(ExportColumnInfo.builder()
					.name(columnInfo.getName())
					.alias(columnInfo.getName())
					.type(columnInfo.getTypeName())
					.typeCode(columnInfo.getTypeCode())
					.lob(columnJavaType.isLob())
					.number(columnJavaType.isNumber())
					.build());
			
			
		});
		
		if (DATA_WRITE_TYPE.TABLE.equals(targetVO.getWriteType())) {
			GenQueryInfo insertQueryInfo = SQLUtils.generateInsertQuery(targetVO.getTarget(), columnList, dataTypeFactory);
			this.columnArr = insertQueryInfo.getColumns().toArray(new ExportColumnInfo[0]);
			this.sql = insertQueryInfo.getSql();
		} else {
			this.sql = targetVO.getInfo();
		}
		
		logger.debug("transfer start type :{}", TRANSFER_TYPE.CLEAR_INSERT.name());
		try {
			TRANSFER_TYPE transferType = targetVO.getTransferType();
			
			String beforeQuery = "";
			if(TRANSFER_TYPE.CLEAR_INSERT.equals(transferType)) {
				beforeQuery = SQLUtils.generateTruncateQuery(targetVO.getTarget(), dataTypeFactory);
			}else if(TRANSFER_TYPE.DELETE_INSERT.equals(transferType)) {
				beforeQuery = SQLUtils.generateDeleteQuery(targetVO.getTarget(), dataTypeFactory);
			}
			
			if(!"".equals(beforeQuery)) {
				logger.debug("data delete query start  :{}", beforeQuery);
				this.statement = this.conn.prepareStatement(beforeQuery);
				this.statement.execute();
				logger.debug("data delete success");
			}
			
			this.statement = this.conn.prepareStatement(this.sql);
		} catch (SQLException e) {
			// TODO Auto-generated catch block
			logger.error("create statement error :{}", e.getMessage(), e);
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
			
			try {
				SQLUtils.executeBatch(statement, handlerVariable, batchCount);
			}catch(SQLException e) {
				if(!this.targetVO.isErrorIgnore()) {
					throw e;
				}
			}
		}

	}

	@Override
	public void close() throws Exception {
		if (this.conn != null && !this.conn.isClosed()) {
			if (handlerVariable.getCount() % batchCount != 0) {
				try {
					SQLUtils.executeBatch(statement, handlerVariable, batchCount);
				}catch(SQLException e) {
					if(!this.targetVO.isErrorIgnore()) {
						throw e;
					}
				}
			}
			if(this.statement != null) this.statement.close();
			this.conn.close();
		}

	}

}
