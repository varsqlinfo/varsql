package com.varsql.core.common.util;

import java.io.IOException;
import java.lang.reflect.InvocationTargetException;
import java.net.URL;
import java.net.URLClassLoader;
import java.sql.Driver;
import java.sql.DriverManager;
import java.util.ArrayList;
import java.util.List;
import java.util.Map.Entry;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;

import com.varsql.core.common.beans.FileInfo;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.beans.JDBCDriverInfo;
import com.varsql.core.exception.JdbcDriverClassException;

public final class JdbcDriverLoader {
	private final Logger logger = LoggerFactory.getLogger(JdbcDriverLoader.class);
	
	private ConcurrentHashMap<String, Driver> DRIVER_CACHE = new ConcurrentHashMap<>();
	
	private JdbcDriverLoader() {}
	
	private static class FactoryHolder {
		private static final JdbcDriverLoader instance = new JdbcDriverLoader();
	}

	public static JdbcDriverLoader getInstance() {
		return FactoryHolder.instance;
	}
	
	public Driver load(JDBCDriverInfo jdbcDriverInfo) throws IOException, InstantiationException, IllegalAccessException, ClassNotFoundException {
		return load(jdbcDriverInfo, false);
	}
	
	public synchronized Driver load(JDBCDriverInfo jdbcDriverInfo, boolean reload) throws IOException, InstantiationException, IllegalAccessException, ClassNotFoundException {
		
		if(!reload) {
			if(!DRIVER_CACHE.containsKey(jdbcDriverInfo.getDriverId())) {
				reload = true; 
			}
		}
		
		if(reload) {
			List<FileInfo> jdbcList = jdbcDriverInfo.getDriverFiles();
	
			if (jdbcList != null && jdbcList.size() > 0) {
				List<URL> urlList = new ArrayList<>();
				for (FileInfo item : jdbcList) {
					Resource resource = ResourceUtils.getResource(item.getPath());
					if (resource != null)
						urlList.add(resource.getURL());
				}
				if (urlList.size() > 0) {
					DRIVER_CACHE.put(jdbcDriverInfo.getDriverId(), getJdbcDriver(jdbcDriverInfo));
				}
			}else {
				DRIVER_CACHE.remove(jdbcDriverInfo.getDriverId());
			}
		}
		
		return DRIVER_CACHE.getOrDefault(jdbcDriverInfo.getDriverId(), null);
	}

	private Driver getJdbcDriver(JDBCDriverInfo jdbcDriverInfo)throws IOException, InstantiationException, IllegalAccessException, ClassNotFoundException {
		List<FileInfo> jdbcList = jdbcDriverInfo.getDriverFiles();
		
		if (jdbcList != null && jdbcList.size() > 0) {
			List<URL> urlList = new ArrayList<>();
			for (FileInfo item : jdbcList) {
				Resource resource = ResourceUtils.getResource(item.getPath());
				if (resource != null)
					urlList.add(resource.getURL());
			}
			if (urlList.size() > 0) {
				URLClassLoader ucl = new URLClassLoader(urlList.<URL>toArray(new URL[0]));
				
				Class<?> driverClass = Class.forName(jdbcDriverInfo.getDriverClass(), true, ucl);
					
				try {
					return (Driver) driverClass.getDeclaredConstructor().newInstance();
				} catch (InstantiationException | IllegalAccessException | IllegalArgumentException
						| InvocationTargetException | NoSuchMethodException | SecurityException e) {
					throw new JdbcDriverClassException(e);
				}
					

  
				//return (Driver) Class.forName(jdbcDriverInfo.getDriverClass(), true, ucl).newInstance(); 
			}
		}
		
		return null; 
	}

	public static Driver checkDriver(JDBCDriverInfo jdbcDriverInfo)
			throws InstantiationException, IllegalAccessException, ClassNotFoundException, IOException {
		return getInstance().getJdbcDriver(jdbcDriverInfo);
	}
	
	public void allDeregisterDriver() {
		for (Entry<String, Driver> entry : DRIVER_CACHE.entrySet()) {
			try {
				logger.info("DeregisterDriver driver id: " + entry.getKey());
				DriverManager.deregisterDriver(entry.getValue());

			} catch (Exception ex) {
				logger.error("Not deregistering JDBC driver id : " + entry.getKey()+" error message : "+ ex.getMessage());
			}
		}
	}

	public void deregisterDriver(String driverId) {
		if(!DRIVER_CACHE.containsKey(driverId)) {
			throw new JdbcDriverClassException("Not deregistering JDBC driver id : "+ driverId);
		}
		
		Driver driver = DRIVER_CACHE.get(driverId);
		try {
			System.out.println("DeregisterDriver driver id: " + driverId);
			DriverManager.deregisterDriver(driver);
		} catch (Exception ex) {
			System.out.println("Not deregistering JDBC driver id : " + driverId+" error message : "+ ex.getMessage());
		}
	}
}
