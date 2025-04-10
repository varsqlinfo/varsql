package com.varsql.core.db.meta;

import java.lang.reflect.Constructor;
import java.util.Set;

import org.junit.jupiter.api.Test;
import org.reflections.Reflections;
import org.reflections.scanners.Scanner;
import org.reflections.scanners.SubTypesScanner;
import org.reflections.scanners.TypeAnnotationsScanner;
import org.reflections.util.ClasspathHelper;
import org.reflections.util.ConfigurationBuilder;

import com.varsql.core.db.MetaControlBean;

class MetaBeanConfigTest {
	@Test
	void test() {
		try {
			// 패키지 기본 경로 com.varsql.db.ext
			// mapper 기본 패키지 db.ext.mapper
			// conversion 기본 패키지 db.ext.conversion
			// template 기본 패키지 db.ext.template -> ddl, sql
			
			// 패키지 configuration에서 가져오는부분 삭제 할것. 
			 
			Reflections reflections = new Reflections(new ConfigurationBuilder()
					.setUrls(ClasspathHelper.forPackage("com.varsql.db.ext",
							Thread.currentThread().getContextClassLoader()))
					.setScanners(new Scanner[] { new TypeAnnotationsScanner(), new SubTypesScanner() }));
			Set<Class<?>> types = reflections.getTypesAnnotatedWith(MetaBeanConfig.class);
			StringBuffer sb;
			for (Class type : types) {
				sb = new StringBuffer();
				
				MetaBeanConfig annoInfo = (MetaBeanConfig) type.getAnnotation(MetaBeanConfig.class);
				sb.append("beanType : [").append(annoInfo.dbVenderType());
				sb.append("] metaBean : [").append(annoInfo.metaBean()).append("]");
				sb.append("] ddlBean : [").append(annoInfo.ddlBean()).append("]");
				sb.append("] dataTypeBean : [").append(annoInfo.dataTypeBean()).append("]");
				sb.append("] tableReportBean : [").append(annoInfo.tableReportBean()).append("]");
				sb.append("] commandTypeBean : [").append(annoInfo.commandTypeBean()).append("]");
				sb.append("] statementSetterBean : [").append(annoInfo.statementSetterBean()).append("]");

				Object metaBean = this.getBeanObject(annoInfo.metaBean());
				Object ddlBean = this.getBeanObject(annoInfo.ddlBean());
				Object dataTypeBean = this.getBeanObject(annoInfo.dataTypeBean());
				
				Object tableReportBean = this.getBeanObject(annoInfo.tableReportBean());
				Object commandTypeBean = this.getBeanObject(annoInfo.commandTypeBean());
				Object statementSetterBean = this.getBeanObject(annoInfo.statementSetterBean());

				System.out.println("sbsbsb : " + sb);

				System.out.println("metaBean : " + metaBean);
				System.out.println("ddlBean : " + ddlBean);
				System.out.println("dataTypeBean : " + dataTypeBean);
				System.out.println("tableReportBean : " + tableReportBean);
				System.out.println("commandTypeBean : " + commandTypeBean);
				System.out.println("statementSetterBean : " + statementSetterBean);

			}
		} catch (Exception e) {
			e.printStackTrace();
		}
	}
	
	private <T> T getBeanObject(Class<?> clazz) throws Exception {

		Constructor[] constructorArr = (Constructor[]) clazz.getDeclaredConstructors();
		boolean flag = false;
		for (int i = 0; i < constructorArr.length; i++) {
			Class[] paramArr = constructorArr[i].getParameterTypes();
			for (Class<MetaControlBean> tmpParam : paramArr) {
				if (tmpParam == MetaControlBean.class)
					flag = true;
			}
		}

		if (flag)
			return (T) clazz.getDeclaredConstructor(new Class[] { MetaControlBean.class })
					.newInstance(new Object[] { null });
		return (T) clazz.getDeclaredConstructor(new Class[0]).newInstance(new Object[0]);
	}
}
