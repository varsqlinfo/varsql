package com.varsql.web.configuration;

import java.sql.SQLException;

import javax.servlet.ServletContextEvent;
import javax.servlet.ServletContextListener;

import com.varsql.core.common.util.JdbcDriverLoader;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.exception.ConnectionFactoryException;

/**
 * -----------------------------------------------------------------------------
* @fileName		: ContextLoaderListener.java
* @desc		: varsql 초기화할  servlet listener
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 21. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class ContextLoaderListener  implements ServletContextListener{
	public void contextInitialized(ServletContextEvent event)
    {
		//ServletContext sc = event.getServletContext();
		Configuration.getInstance();
	}

	public void contextDestroyed(ServletContextEvent event){
		System.out.println("contextDestroyed-------------------------");
		
		JdbcDriverLoader.getInstance().allDeregisterDriver();
		
		try {
			ConnectionFactory.getInstance().allPoolShutdown();
		} catch (Exception e) {
			System.out.println("pool shutdown error : "+ e.getMessage());
		}
	}
}