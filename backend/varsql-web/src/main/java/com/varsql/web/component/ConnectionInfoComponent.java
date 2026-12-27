package com.varsql.web.component;

import java.io.IOException;
import java.util.List;

import org.apache.commons.lang3.math.NumberUtils;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import com.varsql.core.common.constants.PathType;
import com.varsql.core.common.util.VarsqlJdbcUtil;
import com.varsql.core.configuration.prop.ValidationProperty;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.connection.beans.JDBCDriverInfo;
import com.varsql.core.connection.beans.JdbcURLFormatParam;
import com.varsql.core.crypto.PasswordCryptionFactory;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.meta.DBVersionInfo;
import com.varsql.web.repository.db.DBConnectionEntityRepository;
import com.varsql.web.model.entity.db.DBTypeDriverEntity;
import com.varsql.web.repository.db.DBTypeDriverFileEntityRepository;
import com.varsql.web.util.FileServiceUtils;
import com.daracl.common.app.beans.FileInfo;
import com.daracl.common.crypto.EncryptDecryptException;
import com.daracl.common.utils.StringUtils;

import lombok.RequiredArgsConstructor;

@Component("connectionInfoDao")
@RequiredArgsConstructor
public class ConnectionInfoComponent {

	private final Logger logger = LoggerFactory.getLogger(ConnectionInfoComponent.class);

	private final DBConnectionEntityRepository dbConnectionEntityRepository;

	private final DBTypeDriverFileEntityRepository dbTypeDriverFileEntityRepository;

	public ConnectionInfo getConnectionInfo(String connid) throws EncryptDecryptException {

		logger.debug("create connection info : {}", connid);

		ConnectionInfoDTO dto = dbConnectionEntityRepository.findByConnInfo(connid);

		String type = dto.getProvider().getDbType().toLowerCase(); 
		String pw = dto.getConnection().getVpw();
		String validation_query = dto.getProvider().getValidationQuery();
		String version =dto.getConnection().getVdbversion(); 
		
		List<DBVersionInfo> versionList = MetaControlFactory.getDbInstanceFactory(DBVenderType.getDBType(type)).getVenderVersionInfo();
		
		DBVersionInfo versionInfo = versionList.stream().filter(item->item.getVersion().equals(version)).findFirst().orElse(MetaControlFactory.getDbInstanceFactory(DBVenderType.getDBType(type)).getDefaultVenderVersion());
		
		ConnectionInfo.ConnectionInfoBuilder builder = ConnectionInfo.builder()
			.connid(dto.getConnection().getVconnid())
			.aliasName(dto.getConnection().getVname())
			.type(type)
			.version(versionInfo)
			.username(dto.getConnection().getVid())
			.useColumnLabel(dto.getConnection().getUseColumnLabel())
			.connectionOptions(dto.getConnection().getVconnopt())
			.maxActive(NumberUtils.toInt(dto.getConnection().getMaxActive()+"", 10))
			.minIdle(NumberUtils.toInt(dto.getConnection().getMinIdle()+"", 5))
			.connectionTimeOut(NumberUtils.toInt(dto.getConnection().getTimeout()+"", 18000))
			.exportCount(NumberUtils.toInt(dto.getConnection().getExportcount()+"", 1000))
			.maxSelectCount(NumberUtils.toInt(dto.getConnection().getMaxSelectCount()+"", 1000))
			.testWhileIdle("Y".equals(dto.getConnection().getTestWhileIdle()))
			.onlySelect("Y".equals(dto.getConnection().getOnlySelectYn()))
			.enableConnectionPool(!"N".equals(dto.getConnection().getEnableConnectionPool()))
			.validationQuery(StringUtils.isBlank(validation_query) ? ValidationProperty.getInstance().validationQuery(type) : validation_query)
			.password(StringUtils.isBlank(pw)?"":PasswordCryptionFactory.getInstance().decrypt(pw));
			
		String urlDirectYn = dto.getConnection().getUrlDirectYn();
		
		// 제공자에 드라이버 클래스를 직접 입력한 경우(directYn=Y)에는 드라이버 목록의 항목(driver)이 없다.
		// 예전에는 여기서 NullPointerException 이 나 그 제공자를 쓰는 DB 를 열 수 없었다(2026-12-24, 연결 확인은 되는데 작업 화면에서 열리지 않음)
		DBTypeDriverEntity driver = dto.getDriver();

		if ("Y".equals(urlDirectYn) || driver == null) {
			// URL 형식을 알 수 없으면 입력된 URL 을 그대로 쓴다(연결 확인과 같다)
			builder.url(driverUrl(type, dto.getConnection().getVurl()));
		} else {
			builder.url(driverUrl(type, VarsqlJdbcUtil.getJdbcUrl(driver.getUrlFormat(), JdbcURLFormatParam.builder()
					.serverIp(dto.getConnection().getVserverip())
					.port(Integer.parseInt(dto.getConnection().getVport()+""))
					.databaseName(dto.getConnection().getVdatabasename())
					.build())));
		}
		
		List<FileInfo> driverFileInfos;
		
		if(PathType.PATH.equals(PathType.getPathType(dto.getProvider().getPathType()))){
			try {
				driverFileInfos = FileServiceUtils.getFileInfos(dto.getProvider().getDriverPath().split(";"));
			} catch (IOException e) {
				logger.error("driver load fail : "+ dto.getProvider().getDriverPath());
				driverFileInfos = null; 
			}
		}else {
			driverFileInfos = FileServiceUtils.getFileInfos(dbTypeDriverFileEntityRepository.findByFileContId(dto.getProvider().getDriverProviderId()));
		}
		
	    builder.jdbcDriverInfo(JDBCDriverInfo.builder()
	    	.providerId(dto.getProvider().getDriverProviderId())
    		.driverId(driver != null ? driver.getDriverId() : dto.getProvider().getDriverId())
    		// 직접 입력한 클래스가 있으면 그것을 쓴다(드라이버 확인 · 연결 확인과 같다)
    		.driverClass(driver == null || ("Y".equals(dto.getProvider().getDirectYn()) && !StringUtils.isBlank(dto.getProvider().getDriverClass())) ? dto.getProvider().getDriverClass() : driver.getDbdriver())
    		.driverFiles(driverFileInfos)
    		.build());

		return builder.build();
	}

	/**
	 * DB 별로 꼭 필요한 접속 속성을 URL 에 붙인다.
	 * ClickHouse 드라이버(clickhouse-jdbc 0.11)는 트랜잭션이 없어 setAutoCommit(false) 에서 예외를 낸다. 메타 조회(MyBatis 세션)가 autoCommit 을 끄므로
	 * 지원하지 않는 값을 무시하는 속성(jdbc_ignore_unsupported_values)이 없으면 작업 화면이 열리지 않는다(2026-12-26 ClickHouse 26.8 에서 확인)
	 */
	static String driverUrl(String type, String url) {
		if (url != null && DBVenderType.getDBType(type) == DBVenderType.CLICKHOUSE && !url.contains("jdbc_ignore_unsupported_values")) {
			return url + (url.contains("?") ? "&" : "?") + "jdbc_ignore_unsupported_values=true";
		}
		return url;
	}
}
