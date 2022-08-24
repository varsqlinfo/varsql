package com.varsql.core.test;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.List;

import org.apache.commons.io.FileUtils;

import com.varsql.core.common.beans.FileInfo;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.beans.JDBCDriverInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.valueobject.DatabaseInfo;

public class BaseTest {
	public final static String TEST_CON_UID = "varsql_test_conid";
	public String getResourceContent(String filePath) {
		try {
			return FileUtils.readFileToString(new File(getClass().getResource(filePath).getFile()) ,Charset.defaultCharset());
		} catch (IOException e) {
			// TODO Auto-generated catch block
			e.printStackTrace();
		}
		return null;
	}

	public ConnectionInfo getBaseConnection(){
		
		List<FileInfo> fileInfoList = new ArrayList<>();
		
		FileInfo fileInfo = new FileInfo();
		fileInfo.setPath("C:/zzz/resources/h2-1.4.200.jar");
		fileInfoList.add(fileInfo);
		
		
		ConnectionInfo connInfo  = new ConnectionInfo();

		connInfo.setConnid(TEST_CON_UID);

		connInfo.setAliasName(TEST_CON_UID);

		connInfo.setType(DBVenderType.H2.name());
		connInfo.setJdbcDriverInfo(JDBCDriverInfo.builder().driverId("testid").driverClass("org.h2.Driver").driverFiles(fileInfoList).build());
		connInfo.setUrl("jdbc:h2:file:C:/zzz/resources/varsql");
		connInfo.setUsername("sa");
		connInfo.setPassword("sa");

		connInfo.setValidationQuery("select 1");
		connInfo.setPoolOptions("max_idle=5;min_idle=5;");
		connInfo.setConnectionOptions("sslConnection=true");
		connInfo.setTimebetweenevictionrunsmillis(60000);

		connInfo.setMaxActive(2);
		connInfo.setMinIdle(1);
		try {
			ConnectionFactory.getInstance().createPool(connInfo);
		}catch(Throwable e) {
			throw new RuntimeException(e);
		}
		return connInfo;
	}

	public DatabaseInfo getDatabaseInfo(ConnectionInfo connInfo) {
		return DatabaseInfo.builder()
			.vconnid(TEST_CON_UID)
			.connUUID(TEST_CON_UID)
			.type(connInfo.getType())
			.name(connInfo.getAliasName())
			.schema("PUBLIC")
			.basetableYn("Y")
			.lazyLoad("N")
			.version(1)
			.schemaViewYn("Y")
			.maxSelectCount(-1)
			.useColumnLabel("Y")
			.databaseName("")
			.build();
	}
}
