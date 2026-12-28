package com.varsql.web.app.setup.service;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.sql.SQLException;
import java.util.LinkedHashMap;
import java.util.ArrayList;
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
import com.varsql.web.app.setup.support.SetupDatabaseType;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.dto.setup.AdminVO;
import com.varsql.web.dto.setup.AppVO;
import com.varsql.web.dto.setup.DatabaseVO;
import com.varsql.web.dto.setup.SampleDBSqlVO;
import com.varsql.web.dto.setup.SetupConfigDTO;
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
	/** 로그인 추가 인증(OTP) 사용 여부 설정 키(Configuration.isLoginOtpEnabled 가 읽는다) */
	static final String OTP_ENABLED_KEY = "varsql.login.otp.enabled";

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
		
		// 내부 db 정보는 설정 파일을 만들기 전에 확인한다(연결이 안 되면 아무것도 쓰지 않는다)
		ResponseResult dbCheckResult = prepareDbInfo(setupConfigDTO.getDbInfo());
		if(dbCheckResult != null) {
			return dbCheckResult;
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
		
		// 이번 설치가 만든 설정 파일. 실패하면 지워서 다시 설치할 수 있게 한다
		List<File> createdFiles = new ArrayList<>();
		try {
			this.progress = progressOf("RUNNING", ++step, total, stage = STAGE_CONFIG);
			installAppProp(setupConfigDTO, createdFiles);
			installDbInfo(setupConfigDTO, createdFiles);
			installDbTypeConfig(setupConfigDTO.getDbInfo(), createdFiles);
			installSpringConfig(createdFiles);
			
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
			deleteCreatedFiles(createdFiles);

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
		// 상대 경로만 만든다. FileServiceUtils.getSaveRelativePath 는 폴더도 만드는데, 설치 전에는 업로드 경로 설정이 없어
		// 서버를 실행한 위치(설치 경로 밖)에 빈 jdbcDriver 폴더가 생겼다
		String filePath = FileUtils.pathConcat(setupConfigDTO.getAppInfo().getDataPath(), Configuration.DEFAULT_UPLOAD_FOLDER, FileUtils.pathConcat(fileType.getSavePathRoot(), fileContId), resource.getFileName());
		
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
		
		// UID 는 Oracle / Tibero 의 예약어라 db 방식으로 감싼다. 문장 끝의 ; 는 db 에 따라 오류가 된다
		SetupDatabaseType setupDbType = SetupDatabaseType.of(setupConfigDTO.getDbInfo().getType());
		String uidColumn = setupDbType == null ? "UID" : setupDbType.quote("UID");
		
		// 설치 화면에서 고른 언어를 관리자 계정의 언어로 넣는다(로그인하면 이 언어로 화면이 나온다)
		dce.executeSQL("insert into VTUSER ( VIEWID, " + uidColumn + ", UPW, UNAME, UEMAIL, LANG, USER_ROLE, REG_ID, UPD_ID, ACCEPT_YN)\n"
				+ " values('0000001', ?, ?, ?, ?, ?, 'ADMIN', 'varsqladmin', 'varsqladmin', 'Y')", 
				userInfo.getId(), PasswordUtils.encode(userInfo.getPw()), userInfo.getName(), userInfo.getEmail(), adminLang(userInfo.getLang()));
		
	}

	/** 관리자 계정에 넣을 언어 코드. 지원 언어(ko / en / ja / zh)가 아니거나 없으면 영어 */
	static String adminLang(String lang) {
		return com.varsql.core.common.constants.LocaleConstants.getLocaleConstantsVal(lang).getLocaleCode();
	}

	/**
	 * db 설정 정보 생성
	 * 
	 * @param setupConfigDTO 
	 * @throws IOException
	 */
	private void installDbInfo(SetupConfigDTO setupConfigDTO, List<File> createdFiles) throws IOException {
		DatabaseVO dbInfo = setupConfigDTO.getDbInfo();
		
		String configPath = Configuration.getInstance().appDbConfigFilePath();
		File file = new File(Configuration.getInstance().getInstallRoot(), configPath);
		if(!file.exists()) {
			String xmlTemplate = ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath(configPath));
			
			File dbFile = ResourceUtils.getInstallPathFile(configPath);
			logger.info("db file path : {}", dbFile);
			
			if(!dbFile.getParentFile().exists()) {
				dbFile.getParentFile().mkdirs();
			}
			
			// 비밀번호는 암호화해서 넣는다(h2 와 다른 db 모두)
			String dbXmlInfo = TemplateFactory.getInstance().render(xmlTemplate, dbInfoForConfigFile(dbInfo, installedAppProps()));
			
			// 스트림을 닫아야 설치가 실패했을 때 지울 수 있다(writeConfigIfAbsent 참고)
			try (FileOutputStream out = new FileOutputStream(dbFile)) {
				IOUtils.write(dbXmlInfo, out, VarsqlConstants.CHAR_SET);
			}
			createdFiles.add(dbFile);
		}
	}

	/** 올릴 수 있는 드라이버 jar 하나의 크기(50MB) */
	static final long DRIVER_JAR_MAX_SIZE = 50L * 1024 * 1024;
	/** 한 번에 올릴 수 있는 jar 수(oracle 처럼 jar 가 여럿인 드라이버) */
	static final int DRIVER_JAR_MAX_COUNT = 5;
	private static final java.util.regex.Pattern DRIVER_JAR_NAME = java.util.regex.Pattern.compile("^[A-Za-z0-9][A-Za-z0-9._+-]{0,150}\\.jar$");

	/**
	 * 내부 db 의 JDBC 드라이버 jar 올리기(설치 전에만).
	 * 고른 db 의 드라이버 클래스가 들어 있는 jar 만 받아 {설치 경로}/jdbcDriver/meta 에 둔다.
	 * 다시 시작하지 않고 바로 설치에 쓰고, 다시 시작한 뒤에도 그 폴더에서 읽는다(MetaDbDriverLoader).
	 *
	 * @param type db 종류
	 * @param files jar 파일
	 * @return 고를 수 있는 db 목록(dbTypes). 문제가 있으면 실패 응답
	 */
	public synchronized ResponseResult uploadDriver(String type, List<org.springframework.web.multipart.MultipartFile> files) {
		if(Configuration.getInstance().existsAppConfigFile()) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "already installed", ItemResponse.of("file"));
		}

		SetupDatabaseType setupDbType = SetupDatabaseType.of(type);
		if(setupDbType == null || setupDbType.isEmbedded()) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "unsupported database type : " + type, ItemResponse.of("dbInfo.type"));
		}

		if(setupDbType.availableDriverClass() != null) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "jdbc driver already exists : " + setupDbType.getType(), ItemResponse.of("file"));
		}

		if(files == null || files.isEmpty() || files.size() > DRIVER_JAR_MAX_COUNT) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "select 1 to " + DRIVER_JAR_MAX_COUNT + " jar files", ItemResponse.of("file"));
		}

		List<String> names = new ArrayList<>();
		for (org.springframework.web.multipart.MultipartFile file : files) {
			String name = driverJarName(file.getOriginalFilename());
			if(name == null || names.contains(name)) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid jar file name : " + file.getOriginalFilename(), ItemResponse.of("file"));
			}
			if(file.isEmpty() || file.getSize() > DRIVER_JAR_MAX_SIZE) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "jar file size must be 1 byte to 50MB : " + name, ItemResponse.of("file"));
			}
			names.add(name);
		}

		File driverDir = com.varsql.core.common.util.MetaDbDriverLoader.driverDir();
		File tempDir = new File(driverDir, ".upload-" + java.util.UUID.randomUUID());
		try {
			if(!tempDir.mkdirs()) {
				throw new IOException("can't create directory : " + tempDir.getAbsolutePath());
			}

			List<File> tempFiles = new ArrayList<>();
			for (int i = 0; i < files.size(); i++) {
				File tempFile = new File(tempDir, names.get(i));
				try (InputStream in = files.get(i).getInputStream()) {
					java.nio.file.Files.copy(in, tempFile.toPath());
				}
				tempFiles.add(tempFile);
			}

			// 고른 db 의 드라이버 클래스가 들어 있어야 받는다(클래스를 읽기만 하고 실행하지 않는다)
			String driverClass;
			try (java.net.URLClassLoader loader = com.varsql.core.common.util.MetaDbDriverLoader.newClassLoader(tempFiles)) {
				driverClass = setupDbType.driverClassIn(loader);
			}
			if(driverClass == null) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null
					, "jdbc driver class not found in the jar : " + setupDbType.primaryDriverClass(), ItemResponse.of("file"));
			}

			// 읽고 있던 jar 를 닫은 뒤 옮긴다(Windows 는 열린 파일을 바꾸지 못한다)
			com.varsql.core.common.util.MetaDbDriverLoader.reset();
			for (File tempFile : tempFiles) {
				java.nio.file.Files.move(tempFile.toPath(), new File(driverDir, tempFile.getName()).toPath(), java.nio.file.StandardCopyOption.REPLACE_EXISTING);
			}
			logger.info("setup jdbc driver upload : type={}, driver={}, files={}", setupDbType.getType(), driverClass, names);
		} catch (IOException e) {
			logger.error("setup jdbc driver upload error : {}", e.getMessage(), e);
			return VarsqlUtils.failResult(ResultStatusCode.ERROR, null, "jdbc driver upload error : " + e.getMessage(), ItemResponse.of("file"));
		} finally {
			File[] remains = tempDir.listFiles();
			if(remains != null) {
				for (File remain : remains) {
					remain.delete();
				}
			}
			tempDir.delete();
			com.varsql.core.common.util.MetaDbDriverLoader.reset();
		}

		Map<String, Object> result = new LinkedHashMap<>();
		result.put("dbTypes", SetupDatabaseType.toList());
		return ResponseResult.item(result);
	}

	/** 올린 파일 이름에서 폴더를 뗀 jar 이름. 받을 수 없는 이름이면 null */
	static String driverJarName(String originalFilename) {
		if(originalFilename == null) {
			return null;
		}
		String name = originalFilename.replace('\\', '/');
		name = name.substring(name.lastIndexOf('/') + 1).trim();
		return DRIVER_JAR_NAME.matcher(name).matches() ? name : null;
	}

	/**
	 * 내부 db 정보 확인. h2 는 기본 값으로 채우고, 다른 db 는 입력 값 · 드라이버 · 연결을 확인한다.
	 * 
	 * @param dbInfo
	 * @return 문제가 있으면 실패 응답, 없으면 null
	 */
	private ResponseResult prepareDbInfo(DatabaseVO dbInfo) {
		SetupDatabaseType setupDbType = SetupDatabaseType.of(dbInfo.getType());
		
		if(setupDbType == null) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "unsupported database type : " + dbInfo.getType(), ItemResponse.of("dbInfo.type"));
		}
		
		dbInfo.setType(setupDbType.getType());
		
		// h2인 경우 기본 정보로 생성
		if(setupDbType.isEmbedded()) {
			dbInfo.setUrl(Configuration.DEFAULT_JDBC_URL);
			dbInfo.setDriverClass(Configuration.DEFAULT_JDBC_DRIVER);
			dbInfo.setUsername("sa");
			// 비밀번호는 설치 화면에서 받는다(예전에는 정해진 값을 썼다)
			String pwError = embeddedDbPasswordError(dbInfo.getPw(), dbInfo.getConfirmPw());
			if(pwError != null) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, pwError, ItemResponse.of("dbInfo.pw"));
			}
			return null;
		}
		
		String url = dbInfo.getUrl() == null ? "" : dbInfo.getUrl().trim();
		dbInfo.setUrl(url);
		
		// 종류와 맞지 않는 주소(다른 드라이버로 가는 주소)는 받지 않는다
		if(!url.toLowerCase().startsWith(setupDbType.getUrlPrefix())) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "jdbc url must start with " + setupDbType.getUrlPrefix(), ItemResponse.of("dbInfo.url"));
		}
		
		if(StringUtils.isBlank(dbInfo.getUsername())) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "database username is required", ItemResponse.of("dbInfo.username"));
		}
		
		if(dbInfo.getPw() == null) {
			dbInfo.setPw("");
		}
		
		String driverClass = setupDbType.availableDriverClass();
		if(driverClass == null) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null
				, "jdbc driver not found : " + setupDbType.primaryDriverClass() + " (upload the driver jar on the setup screen, or add it to the server classpath and restart)", ItemResponse.of("dbInfo.type"));
		}
		dbInfo.setDriverClass(driverClass);
		
		try {
			JdbcUtils.connectionTest(DBVenderType.getDBType(setupDbType.getType())
		    		, driverClass, url, dbInfo.getUsername(), dbInfo.getPw() , 30, 20);
		} catch (Exception e) {
			logger.error("setup db connection error : {}", e.getMessage(), e);
			return VarsqlUtils.failResult(ResultStatusCode.ERROR, null, "db connection error : " + e.getMessage(), ItemResponse.of("dbInfo.url"));
		}
		
		return null;
	}

	/** 내장 db(h2) 비밀번호 길이 */
	static final int EMBEDDED_DB_PW_MIN = 4;
	static final int EMBEDDED_DB_PW_MAX = 100;

	/**
	 * 내장 db(h2) 비밀번호 확인. h2 는 비밀번호의 공백을 파일 암호와 사용자 암호의 구분으로 쓰므로 공백은 받지 않는다
	 *
	 * @param pw 비밀번호
	 * @param confirmPw 비밀번호 확인(보내지 않았으면 비교하지 않는다)
	 * @return 문제가 있으면 메시지, 없으면 null
	 */
	static String embeddedDbPasswordError(String pw, String confirmPw) {
		if(pw == null || pw.isEmpty()) {
			return "database password is required";
		}
		if(pw.length() < EMBEDDED_DB_PW_MIN || pw.length() > EMBEDDED_DB_PW_MAX) {
			return "database password length must be " + EMBEDDED_DB_PW_MIN + " to " + EMBEDDED_DB_PW_MAX;
		}
		if(pw.chars().anyMatch(ch -> Character.isWhitespace(ch) || Character.isISOControl(ch))) {
			return "database password must not contain whitespace";
		}
		if(confirmPw != null && !pw.equals(confirmPw)) {
			return "database password and confirm password are different";
		}
		return null;
	}

	/**
	 * db.xml 에 넣을 내부 db 정보. 비밀번호만 암호화한 값으로 바꾼 복사본이다(원본은 db 를 만들 때 쓴다).
	 * 키는 방금 만든 varsql.properties 의 값을 쓴다(서버를 다시 시작하면 그 키로 푼다).
	 */
	static DatabaseVO dbInfoForConfigFile(DatabaseVO dbInfo, java.util.Properties appProps) {
		return DatabaseVO.builder()
			.type(dbInfo.getType())
			.driverClass(dbInfo.getDriverClass())
			.url(dbInfo.getUrl())
			.username(dbInfo.getUsername())
			.pw(com.varsql.core.crypto.DbConfigPassword.encrypt(appProps, dbInfo.getPw()))
			.build();
	}

	/** 설치 경로의 varsql.properties(installAppProp 이 먼저 만든다) */
	private java.util.Properties installedAppProps() throws IOException {
		java.util.Properties appProps = new java.util.Properties();
		File appFile = ResourceUtils.getInstallPathFile(Configuration.getInstance().appConfigFilePath());
		try (InputStream is = new java.io.FileInputStream(appFile)) {
			appProps.load(is);
		}
		return appProps;
	}

	/**
	 * 내부 db 종류에 따라 달라지는 설정 파일을 설치 경로에 만든다(h2 는 기본 설정을 그대로 쓴다).
	 * - hibernate.properties : dialect 를 비워 db 종류에 맞는 dialect 를 고르게 한다
	 * - quartz.properties : db 별 driverDelegateClass
	 * 
	 * @param dbInfo
	 * @param createdFiles
	 * @throws IOException
	 */
	private void installDbTypeConfig(DatabaseVO dbInfo, List<File> createdFiles) throws IOException {
		SetupDatabaseType setupDbType = SetupDatabaseType.of(dbInfo.getType());
		
		if(setupDbType == null || setupDbType.isEmbedded()) {
			return ;
		}
		
		writeConfigIfAbsent("config/hibernate.properties", createdFiles, text -> 
			text.replaceAll("(?m)^hibernate\\.dialect\\s*=.*$", "# dialect 를 비워 두면 내부 db 종류(" + setupDbType.getType() + ")에 맞는 것을 쓴다\nhibernate.dialect=")
				.replaceAll("(?m)^hibernate\\.(show_sql|format_sql|use_sql_comments)\\s*=.*$", "hibernate.$1=false")
		);
		
		writeConfigIfAbsent("config/quartz.properties", createdFiles, text -> {
			String result = text.replaceAll("(?m)^org\\.quartz\\.jobStore\\.driverDelegateClass\\s*=.*$"
					, "org.quartz.jobStore.driverDelegateClass=" + setupDbType.getQuartzDelegate());
			if(setupDbType.getQuartzLockSql() != null) {
				result = result.replaceAll("(?m)^(org\\.quartz\\.jobStore\\.driverDelegateClass=.*)$"
						, "$1\norg.quartz.jobStore.selectWithLockSQL=" + java.util.regex.Matcher.quoteReplacement(setupDbType.getQuartzLockSql()));
			}
			return result;
		});
	}

	/** 설치 경로에 만드는 서버 설정 안내 파일의 원본(war 안). classpath 의 config/ 에 두면 Spring 이 직접 읽으므로 다른 폴더에 둔다 */
	static final String SPRING_CONFIG_TEMPLATE = "config-template/application.properties";
	static final String SPRING_CONFIG_FILE = "config/application.properties";

	/**
	 * 서버 설정(Spring Boot)을 바꿀 수 있는 config/application.properties 를 설치 경로에 만든다.
	 * 값은 모두 주석이라 만든 직후에는 war 안의 기본 값이 그대로 쓰인다. 바꿀 줄의 주석을 풀고 다시 시작하면 그 값이 쓰인다
	 * (읽는 위치는 ConfigurationFilePath.setSpringConfigLocation). 이미 있으면 그대로 둔다.
	 */
	private void installSpringConfig(List<File> createdFiles) throws IOException {
		writeConfigIfAbsent(SPRING_CONFIG_TEMPLATE, SPRING_CONFIG_FILE, createdFiles, text -> text);
	}

	private void writeConfigIfAbsent(String configPath, List<File> createdFiles, java.util.function.UnaryOperator<String> change) throws IOException {
		writeConfigIfAbsent(configPath, configPath, createdFiles, change);
	}

	/** classpath 의 sourcePath 를 고쳐서 설치 경로의 configPath 에 만든다. 이미 있으면 그대로 둔다 */
	private void writeConfigIfAbsent(String sourcePath, String configPath, List<File> createdFiles, java.util.function.UnaryOperator<String> change) throws IOException {
		File target = ResourceUtils.getInstallPathFile(configPath);
		if(target.exists()) {
			return ;
		}
		
		String text = ResourceUtils.getResourceString(RESOURCE_TYPE.CLASSPATH.getPath(sourcePath));
		
		if(!target.getParentFile().exists()) {
			target.getParentFile().mkdirs();
		}
		
		// 스트림을 닫지 않으면 Windows 에서 파일이 잠겨, 설치가 실패했을 때 지워지지 않는다(deleteCreatedFiles).
		// 그러면 다시 설치할 때 옛 db.xml 이 남아 새로 만든 암호화 키와 맞지 않아 서버가 뜨지 않는다(2026-12-25 발생)
		try (FileOutputStream out = new FileOutputStream(target)) {
			IOUtils.write(change.apply(text), out, VarsqlConstants.CHAR_SET);
		}
		createdFiles.add(target);
		logger.info("config file created : {}", target);
	}

	private void deleteCreatedFiles(List<File> createdFiles) {
		for (File file : createdFiles) {
			if(file.exists() && !file.delete()) {
				logger.warn("config file delete fail : {}", file);
			}
		}
	}

	/** 설치 화면의 "로그인 추가 인증(OTP)" 선택을 설정 값으로 바꾼다. Y 일 때만 true(보내지 않으면 사용 안 함) */
	static String otpEnabledValue(AppVO appInfo) {
		return appInfo != null && "Y".equalsIgnoreCase(appInfo.getUseOtp()) ? "true" : "false";
	}

	/**
	 * application 설정 정보 생성
	 * 
	 * @param setupConfigDTO
	 * @throws IOException
	 */
	private void installAppProp(SetupConfigDTO setupConfigDTO, List<File> createdFiles) throws IOException {
		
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
			// 로그인 추가 인증(OTP) : 설치 화면에서 "사용" 을 골랐을 때만 켠다. 나중에 이 값을 바꾸고 다시 시작하면 바뀐다
			props.replaceProperty(OTP_ENABLED_KEY, otpEnabledValue(setupConfigDTO.getAppInfo()));
			
			if(!isExsits) {
				props.replaceProperty("varsql.db.pw.secret.key", PasswordUtil.createPassword(PasswordType.MULTIPLE, 45));
			}
			
			File installFile = ResourceUtils.getInstallPathFile(configPath);
			logger.info("install file path : {}", installFile);
			
			if(!installFile.getParentFile().exists()) {
				installFile.getParentFile().mkdirs();
			}
			
			try (FileOutputStream out = new FileOutputStream(installFile)) {
				props.store(out, "");
			}
			if(!isExsits) {
				createdFiles.add(installFile);
			}
		}
		
	}

}
