package com.varsql.core.db.valueobject;

import java.util.HashMap;
import java.util.Map;

import org.apache.ibatis.type.Alias;

import com.varsql.core.connection.ConnectionInfoManager;
import com.daracl.common.utils.StringUtils;

import lombok.Getter;
import lombok.Setter;

/**
 *
 * @FileName : DatabaseParamInfo.java
 * @Author   : ytkim
 * @Program desc : database parameter vo
 * @Hisotry :
 */
@Getter
@Setter
@Alias("databaseParamInfo")
public class DatabaseParamInfo{

	// varsql connection id
	private String vconnid;

	// base schema info
	private String baseSchema="PUBLIC";

	// schema info
	private String databaseName;
	
	// schema info
	private String schema;

	// base schema
	private boolean baseSchemaFlag;

	// db type
	private String type;

	// db object name
	private String objectName;
	
	// db object names
	private String[] objectNames;

	// objet type
	private String objectType;

	// db vender name
	private String dbType;

	private boolean refresh; 

	private boolean basetableYn;

	private boolean lazyLoad;

	private boolean schemaViewYn;

	private Map<String , Object> custom;
	
	public DatabaseParamInfo(){}
	
	public DatabaseParamInfo(DatabaseInfo databaseInfo){
		setDatabaseInfo(databaseInfo);
	}
	
	public void setDatabaseInfo(DatabaseInfo databaseInfo) {
		this.vconnid = databaseInfo.getVconnid();
		this.type = databaseInfo.getType();
		this.dbType = databaseInfo.getType();
		this.baseSchema = ConnectionInfoManager.getInstance().getConnectionInfo(this.vconnid).getSchema() ;
		// REST 경로의 {conuid} 는 요청 파라미터(schema) 다음에 채워진다. 먼저 받은 스키마가 있으면 그대로 둔다
		this.schema = StringUtils.isBlank(this.schema) ? this.baseSchema : this.schema;
		this.basetableYn = databaseInfo.isBasetableYn();
		this.lazyLoad =databaseInfo.isLazyLoad();
		this.schemaViewYn =databaseInfo.isSchemaViewYn();
		
		setDatabaseName(StringUtils.isBlank(this.databaseName) ? ConnectionInfoManager.getInstance().getConnectionInfo(this.vconnid).getDatabaseName() : this.databaseName);
	}

	public void addCustom(String key, Object val) {
		if(this.custom ==null){
			this.custom = new HashMap<String ,Object>();
		}

		this.custom.put(key, val);
	}
	
	public void setRefresh(String refresh) {
		this.refresh = Boolean.parseBoolean(refresh);
	}
	
	public void setSchema(String schema) {
		// DB 정보(setDatabaseInfo) 전이면 비워 두고 DB 정보를 받을 때 접속 기본 스키마로 채운다
		this.schema = StringUtils.isBlank(schema) ? (this.vconnid == null ? null : this.baseSchema) : schema;
	}
	
	/** 식별자를 백틱으로 감싼다(MySQL / MariaDB / CUBRID SHOW CREATE 처럼 바인딩할 수 없는 곳). 이름 안의 백틱은 두 번 쓴다 */
	public static String backtickQuote(String name) {
		return name == null ? null : '`' + name.replace("`", "``") + '`';
	}

	/** mapper 의 SHOW CREATE 용: `objectName` */
	public String getQuotedObjectName() {
		return backtickQuote(this.objectName);
	}

	/** mapper 의 SHOW CREATE 용: `schema` */
	public String getQuotedSchema() {
		return backtickQuote(this.schema);
	}

	public void setDatabaseName(String databaseName) {
		this.databaseName = StringUtils.isBlank(databaseName) ? "" : StringUtils.removeSpecialCharacter(databaseName);
	}
	
}
