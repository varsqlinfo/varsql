package com.varsql.core.db.ddl.conversion;

import java.io.IOException;
import java.util.HashMap;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.Resource;

import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.db.DBVenderType;
import com.vartech.common.utils.VartechUtils;

/**
 * -----------------------------------------------------------------------------
* @fileName		: SQLTemplateFactory.java
* @desc		: sql template load factory
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 9. 20. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public class DDLConversionFactory {
	private final Logger logger = LoggerFactory.getLogger(DDLConversionFactory.class);

	private final String TEMPLATE_PACKAGE= "classpath:db/conversion/*DataType.json";

	private Map<String, ConversionInfo> ddlConversionTypeMap = new HashMap<String, ConversionInfo>();

	private DDLConversionFactory(){
		initialize();
	}

	protected void initialize() {
		try{
			initConfig();
		}catch(Exception e){
			logger.error(this.getClass().getName(), e);
			throw new RuntimeException(e);
		}
	}
	
	private void initConfig() throws IOException {

		logger.debug("default sql template file path : {} ", TEMPLATE_PACKAGE);
		Resource[] resources = ResourceUtils.getPackageResources(TEMPLATE_PACKAGE);

		for (Resource resource: resources){

			String fileName = resource.getFilename();

			String dbVender = fileName.replace("DataType.json", "");

			String json = ResourceUtils.getResourceString(resource);

			ConversionInfo conversionInfo = VartechUtils.jsonStringToObject(json, ConversionInfo.class);
			
			ddlConversionTypeMap.put(dbVender, conversionInfo);
		}
	}
	
	private static class FactoryHolder{
        private static final DDLConversionFactory instance = new DDLConversionFactory();
    }

	public static DDLConversionFactory getInstance() {
		return FactoryHolder.instance;
    }
	
	
	public String getConversionType(DBVenderType source, DBVenderType target, String typeName) {
		typeName = typeName.toUpperCase();
		
		if(!ddlConversionTypeMap.containsKey(source.getDbVenderName())){
			return null; 
		}
		
		if(!ddlConversionTypeMap.get(source.getDbVenderName()).containsKey(typeName)) {
			return null;
		}
		
		if(!ddlConversionTypeMap.get(source.getDbVenderName()).get(typeName).containsKey(target.getDbVenderName())) {
			return null; 
		}
		
		ConversionType conversionType = ddlConversionTypeMap.get(source.getDbVenderName()).get(typeName).get(target.getDbVenderName());
		
		return conversionType.getType(); 
	}
	
	public static void main(String[] args) {
		System.out.println(DDLConversionFactory.getInstance().getConversionType(DBVenderType.SQLSERVER, DBVenderType.ORACLE, "bigint"));
	}

	
}
