package com.varsql.core.test;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.List;

import org.apache.commons.io.FileUtils;

import com.vartech.common.app.beans.FileInfo;
import com.varsql.core.configuration.prop.ValidationProperty;
import com.varsql.core.connection.ConnectionContext;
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
			e.printStackTrace();
		}
		return null;
	}

	public ConnectionInfo getBaseConnection(){
		
		List<FileInfo> fileInfoList = new ArrayList<>();
		
		FileInfo fileInfo = new FileInfo();
		fileInfo.setPath("C:/zzz/resources/h2-1.4.200.jar");
		fileInfoList.add(fileInfo);
		
		
		ConnectionInfo connInfo = ConnectionInfo.builder()
			.connid(TEST_CON_UID)
			.aliasName(TEST_CON_UID)
			.type(DBVenderType.H2.name().toLowerCase())
			
			.url("jdbc:h2:file:C:/zzz/resources/varsql")
			.username("sa")
			.password("sa")
			.initialSize(5)
			.minIdle(3)
			.maxIdle(10)
			.maxActive(10)
			.connectionOptions("sslConnection=true")
			.timebetweenevictionrunsmillis(60000)
			.validationQuery(ValidationProperty.getInstance().validationQuery(DBVenderType.H2.name().toLowerCase()))
			.jdbcDriverInfo(
				JDBCDriverInfo.builder().driverId("testid").driverClass("org.h2.Driver").driverFiles(fileInfoList).build()
			)
		.build();
	
		try {
			ConnectionFactory.getInstance().getPoolBean().createDataSource(connInfo);
		}catch(Throwable e) {
			throw new RuntimeException(e);
		}
		return connInfo;
	}

	public DatabaseInfo getDatabaseInfo(ConnectionInfo connInfo) {
		return DatabaseInfo.builder()
			.vconnid(TEST_CON_UID)
			.type(connInfo.getType())
			.name(connInfo.getAliasName())
			.schema("PUBLIC")
			.basetableYn("Y")
			.lazyLoad("N")
			.version("1")
			.schemaViewYn("Y")
			.maxSelectCount(-1)
			.databaseName("")
			.build();
	}
}
