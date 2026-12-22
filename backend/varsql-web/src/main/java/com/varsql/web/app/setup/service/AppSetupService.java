package com.varsql.web.app.setup.service;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.validation.FieldError;

import com.fasterxml.jackson.dataformat.xml.XmlMapper;
import com.varsql.core.changeset.DatabaseChangeExecutor;
import com.varsql.core.common.TemplateFactory;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.ConnectionContext;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.core.sql.util.JdbcUtils;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SampleDBSqlVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
import com.varsql.web.util.FileServiceUtils;
import com.varsql.web.util.PasswordUtils;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.crypto.password.PasswordType;
import com.daracl.common.crypto.password.PasswordUtil;
import com.daracl.common.io.RESOURCE_TYPE;
import com.daracl.common.io.Resource;
import com.daracl.common.prop.PropertyResource;
import com.daracl.common.utils.FileUtils;
import com.daracl.common.utils.IOUtils;
import com.daracl.common.utils.StringUtils;

@Service
public class AppSetupService{
	private final static Logger logger = LoggerFactory.getLogger(AppSetupService.class);

	/** 설치 진행 단계 */
	public static final String STAGE_CONFIG = "CONFIG";
	public static final String STAGE_META_DB = "META_DB";
	public static final String STAGE_ADMIN = "ADMIN";
	public static final String STAGE_TEST_DB = "TEST_DB";

	/** 설치 진행 상태. 설치 화면이 주기적으로 읽는다(READY / RUNNING / DONE / FAILED) */
	private volatile Map<String, Object> progress = progressOf("READY", 0, 0, null);

	private static Map<String, Object> progressOf(String state, int step, int total, String stage) {
		Map<String, Object> info = new LinkedHashMap<>();
		info.put("state", state);
		info.put("step", step);
		info.put("total", total);
		info.put("stage", stage);
		return info;
	}

	/**
	 * 설치 진행 상태
	 *
	 * @return state, step(1 부터), total, stage
	 */
	public Map<String, Object> progress() {
		return this.progress;
	}

	public ResponseResult install(SetupConfigDTO setupConfigDTO) {
		
		logger.info("install start ");
		logger.info("config info :{} ", setupConfigDTO);
		
		
		List<FieldError> validateResult;
		try {
			validateResult = VarsqlUtils.validationCheck(setupConfigDTO, "userInfo", "appInfo","dbInfo");
			
			if(validateResult != null && validateResult.size() > 0) {
		    	FieldError errorInfo = validateResult.get(0);
		    	// header.resultCode: DATA_NOT_VALID, body.item: 실패한 field
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, VarsqlUtils.errorMessage(errorInfo), ItemResponse.of(errorInfo.getField()));
			}
			
		} catch (Exception e) {
			// 기존 동작 유지: resultCode 는 SUCCESS 그대로 두고 메시지만 내려준다
			return ResponseResult.of(ResponseHeader.builder().resultMessage(e.getMessage()).build(), null);
		}
		
		boolean useTestDb = "Y".equals(setupConfigDTO.getAppInfo().getUseTestDb());
		int total = useTestDb ? 4 : 3;
		int step = 0;
		String stage = null;
		
		synchronized (this) {
			// 설치하는 동안 다시 요청하면 파일과 db 를 함께 건드리므로 막는다
			if("RUNNING".equals(this.progress.get("state"))) {
				return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN, null, "install is already running");
			}
			this.progress = progressOf("RUNNING", 0, total, null);
		}
		
		try {
			this.progress = progressOf("RUNNING", ++step, total, stage = STAGE_CONFIG);
			installAppProp(setupConfigDTO);
			installDbInfo(setupConfigDTO);
			
			this.progress = progressOf("RUNNING", ++step, total, stage = STAGE_META_DB);
			DatabaseChangeExecutor mainDce = createDbInfo(setupConfigDTO);
			
			this.progress = progressOf("RUNNING", ++step, total, stage = STAGE_ADMIN);
			createManagerInfo(mainDce, setupConfigDTO);
			
			if(useTestDb) {
				this.progress = progressOf("RUNNING", ++step, total, stage = STAGE_TEST_DB);
				createTestDbInfo(setupConfigDTO, mainDce);
			}
		} catch (Exception e) {
			logger.error("install error : {}", e.getMessage(), e); 
			this.progress = progressOf("FAILED", step, total, stage);

			return VarsqlUtils.failResult(ResultStatusCode.ERROR, null, e.getMessage());
		}
		
		this.progress = progressOf("DONE", total, total, stage);
		
		return ResponseResult.item("success");
	}

	private void createTestDbInfo(SetupConfigDTO setupConfigDTO, DatabaseChangeExecutor mainDce) throws IOException, Exception {
		
		String installPath = Configuration.getInstance().getInstallRoot(); 
		ConnectionInfo connectionInfo= ConnectionInfo.builder()
			.connid("00002")
			.aliasName("testdb")
			.type("h2")
			.url("jdbc:h2:file:#resourePath#/testdb/testdb;AUTO_SERVER=TRUE;CACHE_SIZE=131072;".replace("#resourePath#", installPath))
			.username("sa")
			.password("")
		.build();
		
		//db.test.h2
		DatabaseChangeExecutor dce = new DatabaseChangeExecutor(connectionInfo, false,
				Configuration.getInstance().getInstallRoot(), RESOURCE_TYPE.CLASSPATH.getPath("db/test/h2/*.xml"));
		dce.changeApply();
		
		
		XmlMapper xmlMapper = new XmlMapper();

        // XML 데이터를 Java 객체로 변환
		SampleDBSqlVO sampleDBSqlVO = xmlMapper.readValue(ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath("db/test/testdb-info.xml")), SampleDBSqlVO.class);

		String fileContId = "643fe89742fe42b6bdc824e9edfe24e4";
		
		mainDce.executeSQL(sampleDBSqlVO.getProviderInfo(), fileContId);
		
		mainDce.executeSQL(sampleDBSqlVO.getProviderFileInfo(), fileContId, String.format("jdbcDriver/%s/h2-2.5.252.jar",fileContId));
		
		final UploadFileType fileType = UploadFileType.JDBC_DIRVER;
		Resource resource = ResourceUtils.getResource(RESOURCE_TYPE.CLASSPATH.getPath("db/test/lib/h2-2.5.252.jar"));
		String filePath = FileUtils.pathConcat(setupConfigDTO.getAppInfo().getDataPath(), Configuration.DEFAULT_UPLOAD_FOLDER, FileServiceUtils.getSaveRelativePath(fileType, fileContId), resource.getFileName());
		
		File libWritePath = new File(filePath);
		
		if(!libWritePath.getParentFile().exists()) {
			libWritePath.getParentFile().mkdirs();
		}
		
		IOUtils.write(resource.getInputStream(), libWritePath);
		
		mainDce.executeSQL(sampleDBSqlVO.getConnectionInfo(), connectionInfo.getUsername(), connectionInfo.getUrl());
	}


	/**
	 * db table & 초기 data 생성.
	 * @param setupConfigDTO
	 * @throws Exception 
	 * @throws IOException 
	 */
	private DatabaseChangeExecutor createDbInfo(SetupConfigDTO setupConfigDTO) throws IOException, Exception {
		DatabaseVO dbInfo = setupConfigDTO.getDbInfo();
		
		ConnectionInfo connectionInfo= ConnectionInfo.builder()
			.connid(ConnectionContext.DEFAULT_CONN_ID)
			.aliasName(ConnectionContext.DEFAULT_ALIAS)
			.type(dbInfo.getType())
			.url(dbInfo.getUrl().replace("#resourePath#", Configuration.getInstance().getInstallRoot()))
			.username(dbInfo.getUsername())
			.password(dbInfo.getPw())
		.build();
		
		DatabaseChangeExecutor dce = new DatabaseChangeExecutor(connectionInfo);
		// 설치 화면에서 AI 기본 데이터를 넣지 않기로 하면 건너뛴다(값이 없으면 넣는다)
		dce.setTableDataSkip("N".equals(setupConfigDTO.getAppInfo().getUseAiData()));
		dce.changeApply();
		
		return dce; 
	}
	
	/**
	 * 관리자 계정 생성
	 * 
	 * @param dce
	 * @param setupConfigDTO
	 * @throws ClassNotFoundException
	 * @throws SQLException
	 */
	private void createManagerInfo(DatabaseChangeExecutor dce, SetupConfigDTO setupConfigDTO) throws ClassNotFoundException, SQLException {
		AdminVO userInfo = setupConfigDTO.getUserInfo();
		
		dce.executeSQL("insert into VTUSER ( viewid, uid, upw, uname, uemail, user_role, reg_id, upd_id, accept_yn)\n"
				+ " values('0000001', ?, ?, ?, ?, 'ADMIN', 'varsqladmin', 'varsqladmin', 'Y');", 
				userInfo.getId(), PasswordUtils.encode(userInfo.getPw()), userInfo.getName(), userInfo.getEmail());
		
	}

	/**
	 * db 설정 정보 생성
	 * 
	 * @param setupConfigDTO 
	 * @throws IOException
	 */
	private void installDbInfo(SetupConfigDTO setupConfigDTO) throws IOException {
		DatabaseVO dbInfo = setupConfigDTO.getDbInfo();
		
		DBVenderType dbType =DBVenderType.getDBType(dbInfo.getType());
		
		// h2인 경우 기본 정보로 생성
		if(DBVenderType.H2.equals(dbType)) {
			dbInfo.setUrl(Configuration.DEFAULT_JDBC_URL);
			dbInfo.setDriverClass(Configuration.DEFAULT_JDBC_DRIVER);
			dbInfo.setUsername("sa");
			dbInfo.setPw("sa");
		}else {
			dbInfo.setDriverClass(DBVenderType.getDBType(dbInfo.getType()).getDriverClass());
			
			try {
				JdbcUtils.connectionTest( dbType
				    		, dbInfo.getDriverClass()
				    		, dbInfo.getUrl(), dbInfo.getUsername(), dbInfo.getPw() , 30, 20);
			} catch (Exception e) {
				throw new VarsqlRuntimeException(VarsqlAppCode.EC_DB_CONNECTION, "db connection error "+ e.getMessage(), e);
			}
		}
		
		String configPath = Configuration.getInstance().appDbConfigFilePath();
		File file = new File(Configuration.getInstance().getInstallRoot(), configPath);
		if(!file.exists()) {
			String xmlTemplate = ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath(configPath));
			
			File dbFile = ResourceUtils.getInstallPathFile(configPath);
			logger.info("db file path : {}", dbFile);
			
			if(!dbFile.getParentFile().exists()) {
				dbFile.getParentFile().mkdirs();
			}
			
			String dbXmlInfo = TemplateFactory.getInstance().render(xmlTemplate, dbInfo);
			
			IOUtils.write(dbXmlInfo, new FileOutputStream(dbFile), VarsqlConstants.CHAR_SET);
		}
	}

	/**
	 * application 설정 정보 생성
	 * 
	 * @param setupConfigDTO
	 * @throws IOException
	 */
	private void installAppProp(SetupConfigDTO setupConfigDTO) throws IOException {
		
		Resource resource = null;
		boolean isExsits = false; 
		String configPath = Configuration.getInstance().appConfigFilePath();
		File file = new File(Configuration.getInstance().getInstallRoot(), configPath);
		if(file.exists()) {
			isExsits = true; 
			resource = ResourceUtils.getResource(RESOURCE_TYPE.FILE.getPath(file.getPath()));
		}else {
			resource = ResourceUtils.getResource(RESOURCE_TYPE.CLASSPATH.getPath(configPath));
		}
			
		try(InputStream is = resource.getInputStream();){
			PropertyResource props = new PropertyResource(is);

			props.replaceProperty("varsql.default.charset", StringUtils.isBlank(setupConfigDTO.getAppInfo().getCharset())? VarsqlConstants.CHAR_SET :setupConfigDTO.getAppInfo().getCharset());
			props.replaceProperty("backup.cleanup.retention.days", setupConfigDTO.getAppInfo().getFileRetentionPeriod()+"");
			props.replaceProperty("file.upload.path", FileUtils.pathConcat(setupConfigDTO.getAppInfo().getDataPath(), Configuration.DEFAULT_UPLOAD_FOLDER));
			
			if(!isExsits) {
				props.replaceProperty("varsql.db.pw.secret.key", PasswordUtil.createPassword(PasswordType.MULTIPLE, 45));
			}
			
			File installFile = ResourceUtils.getInstallPathFile(configPath);
			logger.info("install file path : {}", installFile);
			
			if(!installFile.getParentFile().exists()) {
				installFile.getParentFile().mkdirs();
			}
			
			props.store(new FileOutputStream(installFile), "");
		}
		
	}

}
