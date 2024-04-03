package com.varsql.core;

import java.util.ArrayList;

import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.BeanType;
import com.varsql.core.connection.ConnectionInfoConfig;
import com.varsql.core.connection.ConnectionInfoDao;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.vartech.common.crypto.EncryptDecryptException;

@ConnectionInfoConfig(beanName = "connectionInfoDaoTest", primary = true, beanType = BeanType.JAVA)
public class ConnectionInfoComponentTest implements ConnectionInfoDao {

	@Override
	public ConnectionInfo getConnectionInfo(String connid) throws EncryptDecryptException {
		ConnectionInfo connectionInfo = Configuration.getInstance().getVarsqlDB();
		
		connectionInfo.setEnableConnectionPool(true);
		connectionInfo.getJdbcDriverInfo().setDriverFiles(new ArrayList());
		
		return connectionInfo;
	}
}
