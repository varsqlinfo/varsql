package com.varsql.core.sql.executor;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.junit.Ignore;
import org.junit.jupiter.api.Test;

import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.test.BaseTest;

class BaseExecutorTest extends BaseTest {
	
	//@Test
	@Ignore
	void testUpdate() {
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
			
			SQLExecuteResult ser =baseExecutor.update(sqi, new BaseExecutorHandler() {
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
			
			System.out.println("testUpdate ser.getTotalCount(): "+ ser.getTotalCount());
			System.out.println("testUpdate ser.getResult(): "+ ser.getResult());

		} catch (Exception e) {
			e.printStackTrace();
		} 
	}
	
	@Test
	@Ignore
	void testSelect() {
		ConnectionInfo connInfo  = getBaseConnection();
		
		try {
			DatabaseInfo di= getDatabaseInfo(connInfo);
			SqlStatementInfo sqi = new SqlStatementInfo();
			sqi.setSchema("PUBLIC");
			
			sqi.setConuid(connInfo.getConnid(), TEST_CON_UID, di);
			
			BaseExecutor baseExecutor = new BaseExecutor();
			
			sqi.setSqlParam("{}");
			sqi.setSql("select count(1) from zz_test_log");
			
			SQLExecuteResult ser = baseExecutor.select(sqi);
			
			System.out.println("testUpdate ser.getTotalCount(): "+ ser.getTotalCount());
			System.out.println("testSelect ser.getResult(): "+ ser.getResult());
			
		} catch (Exception e) {
			e.printStackTrace();
		} 
	}

}
