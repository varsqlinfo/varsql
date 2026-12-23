package com.varsql.web.configuration;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.Statement;

import org.quartz.Scheduler;
import org.quartz.impl.StdSchedulerFactory;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.util.JdbcDriverLoader;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.ConnectionFactory;
import com.varsql.core.connection.ConnectionInfoManager;
import com.varsql.core.connection.beans.ConnectionInfo;

import ch.qos.logback.classic.LoggerContext;

public class ShutdownHookConfiguration {

    public void destroy() {
    	
    	// quartz shutdown
		try {
			Scheduler scheduler = StdSchedulerFactory.getDefaultScheduler();
			scheduler.shutdown(true);
			Thread.sleep(1000);
		}catch(Exception e) {
			System.out.println("quartz shutdown error : "+ e.getMessage());
		}
		
		try {
            ConnectionInfoManager.getInstance().shutdown();
        } catch (Exception e) {
        	System.out.println("ConnectionInfoManager shutdown error : " +  e.getMessage());
        }
		
		// pool shutdown
		try {
			ConnectionFactory.getInstance().allPoolShutdown();
		} catch (Exception e) {
			System.out.println("pool shutdown error : "+ e.getMessage());
		}
		
		// 내부 DB(H2 파일)를 디스크에 내려 쓴다 : 드라이버를 해제하기 전에 한다
		checkpointInternalDb();
		
		// driver 해제
		JdbcDriverLoader.allDeregister();
		
        LoggerContext loggerContext = (LoggerContext) LoggerFactory.getILoggerFactory();
        loggerContext.stop();

    }

    /**
     * 내부 DB 가 H2 파일이면 CHECKPOINT SYNC 로 아직 파일에 쓰지 않은 변경을 내려 쓰고 디스크와 맞춘다.
     * 종료 직후 프로세스가 끊기거나 파일을 복사 / 교체해도 DB 파일이 온전하게 남게 한다.
     * 정상 종료(Ctrl+C, 서비스 중지, kill -15, Tomcat 종료)일 때만 불린다. 강제 종료(kill -9, taskkill /F)는 막지 못한다.
     * H2 가 아니면 아무것도 하지 않는다. 실패해도 종료는 계속한다.
     */
    static boolean checkpointInternalDb() {
    	try {
    		ConnectionInfo ci = Configuration.getInstance().getVarsqlDB();
    		return checkpointH2(ci == null ? null : ci.getUrl(), ci == null ? null : ci.getUsername(), ci == null ? null : ci.getPassword());
    	} catch (Exception e) {
    		System.out.println("internal db checkpoint error : " + e.getMessage());
    		return false;
    	}
    }

    static boolean checkpointH2(String url, String username, String password) {
    	if (url == null || !url.toLowerCase().startsWith("jdbc:h2:")) {
    		return false;
    	}
    	try (Connection conn = DriverManager.getConnection(url, username, password); Statement statement = conn.createStatement()) {
    		statement.execute("CHECKPOINT SYNC");
    		System.out.println("internal db checkpoint : ok");
    		return true;
    	} catch (Exception e) {
    		System.out.println("internal db checkpoint error : " + e.getMessage());
    		return false;
    	}
    }
}