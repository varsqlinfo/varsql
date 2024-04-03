package com.varsql.core.test;

import java.io.File;
import java.io.IOException;
import java.nio.charset.Charset;
import java.util.ArrayList;
import java.util.List;

import org.apache.commons.io.FileUtils;

import com.vartech.common.app.beans.FileInfo;
import com.varsql.core.configuration.Configuration;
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
		ConnectionInfo connInfo = Configuration.getInstance().getVarsqlDB();
	
		try {
			ConnectionFactory.getInstance().getPoolBean().createDataSource(connInfo);
		}catch(Throwable e) {
			e.printStackTrace();
		}
		return connInfo;
	}

	public DatabaseInfo getDatabaseInfo(ConnectionInfo connInfo) {
		return DatabaseInfo.builder()
			.vconnid(connInfo.getConnid())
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
