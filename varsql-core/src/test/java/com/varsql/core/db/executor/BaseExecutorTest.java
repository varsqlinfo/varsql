package com.varsql.core.db.executor;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.Resource;

import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.test.BaseTest;

class BaseExecutorTest extends BaseTest {

	@Test
	void test() {
		ConnectionInfo connInfo  = getBaseConnection();

		try {
			DatabaseInfo di= getDatabaseInfo(connInfo);
			SqlStatementInfo sqi = new SqlStatementInfo();
			sqi.setSchema("PUBLIC");

			sqi.setConuid(connInfo.getConnid(), TEST_CON_UID, di);
			
			BaseExecutor baseExecutor = new BaseExecutor();
			
			sqi.setSqlParam("{}");
			
			String insertQuery = getResourceContent("/db/importdata/insertdata.sql");
			sqi.setSql(insertQuery);
			
			baseExecutor.update(sqi, new BaseExecutorHandler() {
				@Override
				public boolean updateHandle(String sql, Map parameter) {
					System.out.println(sql);
					return true;
				}
				
				@Override
				public void selectHandle(Map rowObject, List<GridColumnInfo> columnInfoList) {
					// TODO Auto-generated method stub
				}
			});


		} catch (Exception e) {
			e.printStackTrace();
		} 
	}

}
