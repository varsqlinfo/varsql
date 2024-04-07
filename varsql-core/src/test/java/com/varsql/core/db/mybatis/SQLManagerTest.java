package com.varsql.core.db.mybatis;


import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;

import org.junit.jupiter.api.Test;

import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.TableInfo;
import com.varsql.core.test.BaseTest;

class SQLManagerTest extends BaseTest {
	
	@Test
	void test() {

		ConnectionInfo connInfo  = getBaseConnection();

		try {
			DatabaseInfo di= getDatabaseInfo(connInfo);
			DatabaseParamInfo dpi = new DatabaseParamInfo(di);
			
			List<TableInfo> tblList=MetaControlFactory.getDbInstanceFactory(DBVenderType.H2).getDBObjectMeta("table", dpi);

			assertTrue(tblList.size() > 0, "table empty" );
			
		} catch (Exception e) {
			e.printStackTrace();
		} 

	}

}
