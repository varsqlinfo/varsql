package com.varsql.core.common.util;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.sql.Driver;
import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.vartech.common.app.beans.FileInfo;
import com.varsql.core.connection.beans.JDBCDriverInfo;

class JdbcDriverLoaderTest {
	@Test
	void test() {
		try {
			String driverClass = "org.h2.Driver";
			
			FileInfo fileInfo = new FileInfo();
			
			fileInfo.setName("driver");
			fileInfo.setPath("c:/zzz/h2-1.4.200.jar");
			
			List<FileInfo> files= Arrays.asList(fileInfo);
			Driver driver2 =  JdbcDriverLoader.checkDriver(JDBCDriverInfo.builder()
			    	.providerId("testProvider")
		    		.driverId("test")
		    		.driverClass(driverClass)
		    		.driverFiles(files)
		    		.build());
			
			assertEquals(1, driver2.getMajorVersion(), "major version not equals");
			assertEquals(4, driver2.getMinorVersion(), "Minor version not equals");
			
			fileInfo.setName("driver");
			fileInfo.setPath("c:/zzz/h2-2.1.214.jar");
			
			files= Arrays.asList(fileInfo);
			driver2 =  JdbcDriverLoader.checkDriver(JDBCDriverInfo.builder()
			    	.providerId("testProvider")
		    		.driverId("test")
		    		.driverClass(driverClass)
		    		.driverFiles(files)
		    		.build());
			
			assertEquals(2, driver2.getMajorVersion(), "major version not equals");
			assertEquals(1, driver2.getMinorVersion(), "Minor version not equals");
		} catch (Exception e) {
			e.printStackTrace();
		}
	}
}
