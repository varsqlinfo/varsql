package com.varsql.web.configuration;

import javax.servlet.ServletContextEvent;
import javax.servlet.ServletContextListener;

import org.quartz.Scheduler;
import org.quartz.impl.StdSchedulerFactory;

import com.varsql.core.common.util.JdbcDriverLoader;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.ConnectionFactory;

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
		
		// quartz shutdown
		try {
			Scheduler scheduler = StdSchedulerFactory.getDefaultScheduler();
			scheduler.shutdown(true);
			Thread.sleep(1000);
		}catch(Exception e) {
			System.out.println("quartz shutdown error : "+ e.getMessage());
		}
		
		// driver 해제
		JdbcDriverLoader.getInstance().allDeregisterDriver();
		
		// pool shutdown
		try {
			ConnectionFactory.poolShutdown();
		} catch (Exception e) {
			System.out.println("pool shutdown error : "+ e.getMessage());
		}
		
		
	}
}