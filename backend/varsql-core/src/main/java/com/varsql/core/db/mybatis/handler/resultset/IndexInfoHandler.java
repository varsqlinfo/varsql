package com.varsql.core.db.mybatis.handler.resultset;

import java.util.ArrayList;
import java.util.List;

import org.apache.ibatis.session.ResultContext;
import org.apache.ibatis.session.ResultHandler;

import com.varsql.core.db.datatype.DataTypeFactory;
import com.varsql.core.db.meta.column.MetaColumnConstants;
import com.varsql.core.db.valueobject.IndexInfo;
import com.varsql.core.db.valueobject.ObjectColumnInfo;
import com.daracl.common.app.beans.DataMap;

public class IndexInfoHandler implements ResultHandler<DataMap> {
	private List<IndexInfo> indexInfoList = new ArrayList<IndexInfo>();
	
	private IndexInfo currentIndexInfo; 
	private String beforeIndexName = ""; 
	
	private DataTypeFactory dataTypeFactory; 
	
	public IndexInfoHandler(DataTypeFactory DataTypeFactory){
		this.dataTypeFactory = DataTypeFactory; 
	}
	
	public List<IndexInfo> getIndexInfoList() {
		return indexInfoList;
	}
	@Override
	public void handleResult(ResultContext<? extends DataMap> paramResultContext) {
		DataMap rowData = paramResultContext.getResultObject();
		
		String tableName = rowData.getString(MetaColumnConstants.TABLE_NAME);
		String indexName = rowData.getString(MetaColumnConstants.INDEX_NAME);
		
		String tableIndexKey = tableName+'_'+ indexName; 
		
		// 같은 테이블의 같은 인덱스 행은 한 인덱스의 칼럼으로 모은다(전에는 인덱스 이름과 "테이블_인덱스" 를 비교해 칼럼마다 인덱스가 하나씩 생겼다)
		if(!tableIndexKey.equals(this.beforeIndexName)){
			currentIndexInfo = new IndexInfo();
			
			currentIndexInfo.setName(indexName);
			currentIndexInfo.setBufferPool(rowData.getString(MetaColumnConstants.BUFFER_POOL));
			currentIndexInfo.setStatus(rowData.getString(MetaColumnConstants.STATUS));
			currentIndexInfo.setTableSpace(rowData.getString(MetaColumnConstants.TABLE_SPACE));
			currentIndexInfo.setTblName(tableName);
			currentIndexInfo.setType(rowData.getString(MetaColumnConstants.INDEX_TYPE));
			currentIndexInfo.setColList(new ArrayList<ObjectColumnInfo>());
			
			indexInfoList.add(currentIndexInfo);
		}
		 
		ObjectColumnInfo column = new ObjectColumnInfo();
		
		column.setName(rowData.getString(MetaColumnConstants.COLUMN_NAME));
		column.setNo(rowData.getInt(MetaColumnConstants.ORDINAL_POSITION));
		column.setAscOrdesc(rowData.getString(MetaColumnConstants.ASC_OR_DESC));
		
		currentIndexInfo.addColInfo(column);
		
		this.beforeIndexName = tableIndexKey;
		
	}

}
