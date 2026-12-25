package com.varsql.web;

import java.io.File;
import java.nio.file.Paths;

import jakarta.servlet.ServletContext;
import jakarta.servlet.ServletException;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.servlet.ServletComponentScan;
import org.springframework.boot.web.servlet.support.SpringBootServletInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.context.annotation.Bean;

import com.varsql.core.configuration.Configuration;
import com.varsql.core.configuration.ConfigurationFilePath;
import com.varsql.web.configuration.ShutdownHookConfiguration;
import com.varsql.web.configuration.StopFileWatcher;


// Spring Batch 는 BatchStatus 값만 쓴다(build.gradle). 자동 구성은 내부 DB 종류를 알아내려다
// Spring Batch 가 모르는 DB(CUBRID)에서 "Unable to detect database type" 으로 서버가 뜨지 않으므로 뺀다(2026-12-25 CUBRID 설치에서 발생)
@SpringBootApplication(exclude = org.springframework.boot.autoconfigure.batch.BatchAutoConfiguration.class)
@ServletComponentScan
public class VarsqlApplication extends SpringBootServletInitializer {
	
	static {
//		try {
//			int newSetup = 2; 
//			String configPath = "c:/zzz/aavarsql"; 
//			
//			if(newSetup < 1 && new File(configPath).exists()) {
//				for(File file : new File(configPath).listFiles()) {
//					if(!"logs".equals(file.getName())) {
//						if(file.isDirectory()) {
//							org.apache.commons.io.FileUtils.deleteDirectory(file);
//						}else {
//							file.delete();
//						}
//					}
//				}
//			}
//			System.setProperty("com.varsql.resource.root", configPath);
//			
//		} catch (java.io.IOException e) {
//			// TODO Auto-generated catch block
//			e.printStackTrace();
//		}
		
		ConfigurationFilePath.getInstance().setSystemProperties();
	}

	@Override
    public void onStartup(ServletContext servletContext) throws ServletException {
		super.onStartup(servletContext); 
    }

	@Override
	protected SpringApplicationBuilder configure(SpringApplicationBuilder application) {
		return application.sources(VarsqlApplication.class);
	}

	public static void main(String[] args) {
		ConfigurableApplicationContext context = SpringApplication.run(VarsqlApplication.class, args);
		// java -jar 로 띄웠을 때 : {설치 경로}/varsql.stop 파일이 생기면 정상 종료한다(bin/stop.bat)
		StopFileWatcher.start(context, Paths.get(Configuration.getInstance().getInstallRoot()));
	}
	
	@Bean(destroyMethod = "destroy")
    public ShutdownHookConfiguration shutdownHookConfiguration() {
        return new ShutdownHookConfiguration();
    }
}

