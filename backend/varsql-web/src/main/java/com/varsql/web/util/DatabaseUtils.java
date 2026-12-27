package com.varsql.web.util;

import java.sql.SQLException;
import java.util.Arrays;
import java.util.List;
import java.util.stream.Collectors;

import com.varsql.core.connection.ConnectionInfoManager;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.report.VarsqlReportConfig;
import com.varsql.core.db.util.DbMetaUtils;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.web.model.entity.db.DBConnectionEntity;
import com.varsql.web.security.User;
import com.daracl.common.app.beans.EnumMapperValue;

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
	 * dbConnectionEntity to DatabaseParamInfo
	 *
	 * @method : dbConnectionEntityToDatabaseParamInfo
	 * @param vtConnRVO
	 * @return
	 */
	public static DatabaseParamInfo dbConnectionEntityToDatabaseParamInfo(DBConnectionEntity dbConnectionEntity) {
		return new DatabaseParamInfo(dbConnectionEntityToDatabaseInfo(dbConnectionEntity));
	}
	
	/** 읽기 전용 DB 에서 쓰기를 막을 때의 메시지 */
	public static final String READ_ONLY_MESSAGE = "read only database : only SELECT can be executed";

	/**
	 * 읽기 전용 DB 인지(관리자 > Database 관리의 "읽기 전용"). 로그인 때의 값이 아니라 지금의 접속 정보를 본다 —
	 * 관리자가 저장하면 접속 정보를 다시 읽으므로, 이미 로그인한 사용자에게도 바로 적용된다.
	 */
	public static boolean isOnlySelect(String vconnid) {
		try {
			return ConnectionInfoManager.getInstance().getConnectionInfo(vconnid).isOnlySelect();
		} catch (Exception e) {
			// 접속 정보를 읽지 못하면 실행도 되지 않는다
			return false;
		}
	}

	/**
	 * dbConnectionEntity to DatabaseInfo
	 *
	 * @method : dbConnectionEntityToDatabaseInfo
	 * @param dbConnectionEntity
	 * @return
	 */
	public static DatabaseInfo dbConnectionEntityToDatabaseInfo(DBConnectionEntity dbConnectionEntity) {
		return DatabaseInfo.builder()
			.vconnid(dbConnectionEntity.getVconnid())
			.type(dbConnectionEntity.getDbTypeDriverProvider().getDbType())
			.name(dbConnectionEntity.getVname())
			.basetableYn(dbConnectionEntity.getBasetableYn())
			.lazyLoad(dbConnectionEntity.getLazyloadYn())
			.onlySelectYn(dbConnectionEntity.getOnlySelectYn())
			.version(dbConnectionEntity.getVdbversion())
			.schemaViewYn(dbConnectionEntity.getSchemaViewYn())
			.maxSelectCount(ConvertUtils.intValue(dbConnectionEntity.getMaxSelectCount()))
			.maxExportCount(ConvertUtils.intValue(dbConnectionEntity.getExportcount()))
			.build();
	}
	
	/**
	 * db connection uid -> vconnid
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
	
	/**
	 * 스키마 목록.
	 * 
	 * @param conuid
	 * @return
	 * @throws SQLException
	 */
	public static List<String> schemaList(String conuid) throws SQLException {
		DatabaseParamInfo dpi = new DatabaseParamInfo(SecurityUtil.userDBInfo(conuid));
		return schemaList(dpi);
	}
	
	/**
	 * 스키마 목록
	 * @param dpi
	 * @return
	 * @throws SQLException
	 */
	public static List<String> schemaList(DatabaseParamInfo dpi) throws SQLException {
		return DbMetaUtils.schemaList(dpi);
	}
	
}
