package com.varsql.web.util;

import com.varsql.core.auth.User;
import com.varsql.core.common.util.SecurityUtil;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.security.DatabaseService;

/**
 * -----------------------------------------------------------------------------
* @fileName		: DatabaseUtils.java
* @desc		: 
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 10. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public final class DatabaseUtils {
	
	private DatabaseUtils(){}
	
	/**
	 * 
	 * @Method Name  : reloadUserDatabaseInfo
	 * @Method 설명 : 사용자 권한 있는 db 정보 reload
	 * @작성일   : 2019. 3. 20. 
	 * @작성자   : ytkim
	 * @변경이력  :
	 * @return
	 */
	public static void reloadUserDatabaseInfo(){
		new DatabaseService().getUserDatabaseInfo();
	}
	
	/**
	 * dbConnectionEntity to DatabaseParamInfo
	 *
	 * @method : dbConnectionEntityToDatabaseParamInfo
	 * @param vtConnRVO
	 * @return
	 */
	public static DatabaseParamInfo dbConnectionEntityToDatabaseParamInfo(DBConnectionEntity vtConnRVO) {
		DatabaseParamInfo dpi = new DatabaseParamInfo(DatabaseInfo.builder()
			.vconnid(vtConnRVO.getVconnid())
			.type(vtConnRVO.getDbTypeDriverProvider().getDbType())
			.name(vtConnRVO.getVname())
			.schema(vtConnRVO.getVdbschema())
			.basetableYn(vtConnRVO.getBasetableYn())
			.lazyLoad(vtConnRVO.getLazyloadYn())
			.version(ConvertUtils.longValueOf(vtConnRVO.getVdbversion()))
			.schemaViewYn(vtConnRVO.getSchemaViewYn())
			.maxSelectCount(ConvertUtils.intValue(vtConnRVO.getMaxSelectCount()))
			.useColumnLabel(vtConnRVO.getUseColumnLabel())
			.databaseName(vtConnRVO.getVdatabasename())
			.build());
	
		return dpi;
	}
	
	/**
	 * db connectio uid -> vconnid
	 *
	 * @method : getVconnid
	 * @param conuid
	 * @return
	 */
	public static String convertConUidToVconnid(String conuid) {
		User user = SecurityUtil.loginInfo();
		if(user.getDatabaseInfo().containsKey(conuid)) {
			return user.getDatabaseInfo().get(conuid).getVconnid();
		}
		return null;
	}
	
}
