package com.varsql.core.changeset;

import java.io.IOException;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.changeset.beans.ChangeLogDTO;
import com.varsql.core.changeset.beans.ChangeSetInfo;
import com.varsql.core.changeset.TableDataLoader.LoadResult;
import com.varsql.core.changeset.TableDataLoader.TableData;
import com.varsql.core.changeset.beans.ChangeSql;
import com.varsql.core.changeset.data.ChangeSetData;
import com.varsql.core.changeset.data.ChangeSetDataDB;
import com.varsql.core.changeset.data.ChangeSetDataFile;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.core.sql.util.JdbcUtils;
import com.daracl.common.io.RESOURCE_TYPE;
import com.daracl.common.io.Resource;
import com.daracl.common.utils.HashUtils;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.DaraclUtils;

/**
 * db 변경 정보 적용 
 * 
 * @author ytkim
 *
 */
public class DatabaseChangeExecutor {
	
	private final Logger logger = LoggerFactory.getLogger(DatabaseChangeExecutor.class);
	
	private String resourcePath = RESOURCE_TYPE.CLASSPATH.getPath("config/db/changeset/%s/*.xml");
	/** 기본 데이터(json) 위치. null 이면 넣지 않는다 */
	private String dataResourcePath = RESOURCE_TYPE.CLASSPATH.getPath("config/db/data/table/*.json");
	/** true 면 선택 데이터(AI 기본 데이터 : VTAI_ 로 시작하는 파일)를 넣지 않고 건너뛴 것으로 변경 이력에 남긴다(설치 선택) */
	private boolean tableDataSkip;
	/** 설치할 때 넣지 않도록 고를 수 있는 데이터 파일의 이름 앞부분. 그 밖의 파일(DB 종류, 드라이버 종류 등)은 항상 넣는다 */
	private static final String OPTIONAL_DATA_PREFIX = "VTAI_";
	private String logPath;
	private ConnectionInfo connectionInfo;
	private boolean failRevertFlag;
	
	public DatabaseChangeExecutor(ConnectionInfo connectionInfo) {
		this(connectionInfo, true, null);
	}
	
	public DatabaseChangeExecutor(ConnectionInfo connectionInfo, boolean failRevertFlag) {
		this(connectionInfo, failRevertFlag, null);
	}
	
	public DatabaseChangeExecutor(ConnectionInfo connectionInfo, boolean failRevertFlag, String logPath) {
		this(connectionInfo, failRevertFlag, logPath, null);
	}
	public DatabaseChangeExecutor(ConnectionInfo connectionInfo, boolean failRevertFlag, String logPath, String resourcePath) {
		this.connectionInfo = connectionInfo;
		this.failRevertFlag = failRevertFlag; 
		if(!StringUtils.isBlank(logPath)) this.logPath = logPath;
		if(!StringUtils.isBlank(resourcePath)) {
			this.resourcePath = resourcePath;
			// 다른 changeset(테스트 db 등)에는 앱 기본 데이터를 넣지 않는다
			this.dataResourcePath = null;
		}
	}
	
	/**
	 * 기본 데이터(json) 위치를 바꾼다. null 이면 넣지 않는다
	 *
	 * @param dataResourcePath
	 */
	public void setDataResourcePath(String dataResourcePath) {
		this.dataResourcePath = dataResourcePath;
	}
	
	/**
	 * 선택 데이터(AI 기본 데이터, VTAI_*.json)를 넣지 않는다. 건너뛴 파일은 변경 이력에 state : skip 으로 남겨 다음 시작 때도 넣지 않는다.
	 * DB 종류(VTDBTYPE), 드라이버 종류(VTDBTYPE_DRIVER_TYPE)처럼 앱이 동작하는 데 필요한 데이터는 이 값과 상관없이 넣는다.
	 *
	 * @param tableDataSkip
	 */
	public void setTableDataSkip(boolean tableDataSkip) {
		this.tableDataSkip = tableDataSkip;
	}
	
	public static void main(String[] args) {
		try {
			System.setProperty("com.varsql.resource.root", "c:/zzz/aavarsql");
			new DatabaseChangeExecutor(Configuration.getInstance().getVarsqlDB()).changeApply();
		} catch (Exception e) {
			e.printStackTrace();
		}
	}

	public void changeApply() throws IOException, Exception {
		ChangeSetData changeLogSQL;
		if(this.logPath != null) {
			changeLogSQL = new ChangeSetDataFile(this.logPath);
		}else {
			changeLogSQL = new ChangeSetDataDB(this.connectionInfo);
		}
		
		Resource[] changeXmls = null;
		
		String resourcePath = String.format(this.resourcePath, connectionInfo.getType().toLowerCase()); 
		try {
			changeXmls = ResourceUtils.getResources(resourcePath);
		} catch (Exception e) {
			logger.error("database changeset not found : {}, message : {}", resourcePath, e.getMessage());
			return ;
		}
		
		if(changeXmls == null || changeXmls.length < 1) {
			logger.info("change apply resource not found : {} ", resourcePath);
			return ; 
		}
		
		List<ChangeSetInfo> changeSetsList = new LinkedList<ChangeSetInfo>();
		
		Map<String, Map> changeLogInfo;
		try {
			changeLogInfo = changeLogSQL.history();
		}catch(Exception e) {
			changeLogInfo = new HashMap();
			// 처음 설치하는 빈 DB 에는 변경 이력 테이블이 아직 없다(아래에서 전체를 적용하며 만든다). 오류가 아니므로 INFO 로 남긴다
			logger.info("change log not found. apply all changesets : {} ", e.getMessage());
		}
		
		ChangeLogParser changeLogParser = new ChangeLogParser();
		
		for (int i = 0; i < changeXmls.length; i++) {
			Resource xml = changeXmls[i];
			String[] fileNameArr =xml.getFileName().replaceAll("\\.(xml|json|yaml|sql)$", "").split("_"); 
	    	String type = fileNameArr[0];
	    	int version = Integer.parseInt(fileNameArr[1]);
	    	
	    	String hash = HashUtils.sha256Hash(xml.getFileName());
	    	
	    	if(changeLogInfo.containsKey(hash)) {
	    		continue; 
	    	}
	    		
	    	changeSetsList.add(changeLogParser.getChangeSetInfo(xml, type, version, hash));
		}
		
		
		logger.info("change log : {} ", changeSetsList.size());
		
		if(changeSetsList.size() < 1) {
			applyTableData(changeLogSQL, changeLogInfo);
			return ; 
		}
		
		ChangeSetInfo[] changeSets = changeSetsList.toArray(new ChangeSetInfo[0]);
		
		
		if (changeXmls != null && changeXmls.length > 0) {
			Arrays.sort(changeSets, new Comparator<ChangeSetInfo>() {
			    @Override
			    public int compare(ChangeSetInfo i1, ChangeSetInfo i2) {
			    	
			    	if ((i1.getType()).equals(i2.getType())) {  
	                    return i1.getVersion()-i2.getVersion();
	                }else{
	                    return i1.getType().compareTo(i2.getType());
	                }
			    }
			});
		}
		
		PreparedStatement pstmt = null;
		
		Connection conn = null;
		try {
			conn = getConnection();
			
			boolean stopFlag = executeApplySql(conn, pstmt, changeSets); 
			
			if(stopFlag && this.failRevertFlag) {
				executeRevertSql(conn, pstmt, changeSets); 
			}
			
			for (int i = 0; i < changeSets.length; i++) {
				ChangeSetInfo xml = changeSets[i];
				
				StringBuffer sqlSb = new StringBuffer();
				StringBuffer logSb = new StringBuffer();
				
				for(ChangeSql item : xml.getApplySqls()) {
					sqlSb.append("<!-- start name ").append(item.getDescription()).append(" -->\n");
					sqlSb.append(item.getSql());
					sqlSb.append("\n<!-- // end -->\n");
					
					if(StringUtils.hasLength(item.getLog())) {
						logSb.append(item.getLog()).append("\n;");
					}
				}
				
				String applySql = sqlSb.toString();
				
				sqlSb.setLength(0);
				for(ChangeSql item : xml.getRevertSqls()) {
					
					sqlSb.append("<!-- start name ").append(item.getDescription()).append(" -->\n");
					sqlSb.append(item.getSql());
					sqlSb.append("\n<!-- // end -->");
					
					if(StringUtils.hasLength(item.getLog())) {
						logSb.append(item.getLog()).append("\n;");
					}
				}
				
				String revertSql = sqlSb.toString();
				
				changeLogSQL.addLog(ChangeLogDTO.builder()
					.id(DaraclUtils.generateUUID())
					.fileName(xml.getFileName())
					.type(xml.getType())
					.version(xml.getVersion()+"")
					.hash(xml.getHash())
					.description(xml.getDescription())
					.applySql(applySql)
					.revertSql(revertSql)
					.state(stopFlag?"fail":"success")
					.sqlLog(logSb.toString())
					.build());
			}
			
			if(!conn.getAutoCommit()) conn.setAutoCommit(true);
			
			conn.close();
			
			if(stopFlag) {
				throw new VarsqlRuntimeException(VarsqlAppCode.EC_DB_CONNECTION, "Changed information cannot be applied. Please check the log");
			}
			
			applyTableData(changeLogSQL, changeLogInfo);
		}finally {
			if(conn != null && !conn.isClosed() && !conn.getAutoCommit()) conn.setAutoCommit(true);
			JdbcUtils.close(conn, pstmt, null);
		}
	}
	
	/**
	 * 기본 데이터 적재. config/db/data/table/*.json 을 파일 이름 순서로 넣는다.
	 * 넣은 파일은 변경 이력(type : data)에 남겨 한 번만 넣는다. 그래서 관리자가 지운 행이 다시 생기지 않는다.
	 * 파일 하나가 실패하면 그 파일만 되돌리고 다음 시작 때 다시 시도한다(시작을 막지 않는다).
	 *
	 * @param changeLogSQL
	 * @param changeLogInfo
	 */
	private void applyTableData(ChangeSetData changeLogSQL, Map<String, Map> changeLogInfo) {
		if(this.dataResourcePath == null) {
			return ;
		}
		
		Resource[] dataFiles = null;
		try {
			dataFiles = ResourceUtils.getResources(this.dataResourcePath);
		} catch (Exception e) {
			logger.info("table data resource not found : {}, message : {}", this.dataResourcePath, e.getMessage());
			return ;
		}
		
		if(dataFiles == null || dataFiles.length < 1) {
			return ;
		}
		
		dataFiles = dataFiles.clone();
		Arrays.sort(dataFiles, Comparator.comparing(Resource::getFileName));
		
		TableDataLoader loader = new TableDataLoader();
		
		for (Resource dataFile : dataFiles) {
			String fileName = dataFile.getFileName();
			String hash = HashUtils.sha256Hash("data/table/" + fileName);
			
			if(changeLogInfo.containsKey(hash)) {
				continue;
			}
			
			if(this.tableDataSkip && fileName.startsWith(OPTIONAL_DATA_PREFIX)) {
				skipTableData(changeLogSQL, fileName, hash);
				continue;
			}
			
			Connection conn = null;
			try {
				TableData data = loader.read(dataFile);
				
				conn = getConnection();
				conn.setAutoCommit(false);
				LoadResult result = loader.load(conn, data);
				conn.commit();
				conn.setAutoCommit(true);
				
				String description = String.format("table data : %s, insert : %d, skip : %d", data.getTableName(), result.getInserted(), result.getSkipped());
				logger.info("{} file : {}", description, fileName);
				
				changeLogSQL.addLog(ChangeLogDTO.builder()
					.id(DaraclUtils.generateUUID())
					.fileName(fileName)
					.type("data")
					.version("0")
					.hash(hash)
					.description(description)
					.applySql("data/table/" + fileName)
					.revertSql("")
					.state("success")
					.sqlLog("")
					.build());
			}catch(Exception e) {
				logger.error("table data load fail. file : {}", fileName, e);
				if(conn != null) {
					try {
						conn.rollback();
					}catch(SQLException re) {
						logger.error("table data rollback fail. file : {}, message : {}", fileName, re.getMessage());
					}
				}
			}finally {
				JdbcUtils.close(conn, null, null);
			}
		}
	}
	
	/**
	 * 기본 데이터 파일을 넣지 않고 변경 이력에만 남긴다.
	 *
	 * @param changeLogSQL
	 * @param fileName
	 * @param hash
	 */
	private void skipTableData(ChangeSetData changeLogSQL, String fileName, String hash) {
		try {
			changeLogSQL.addLog(ChangeLogDTO.builder()
				.id(DaraclUtils.generateUUID())
				.fileName(fileName)
				.type("data")
				.version("0")
				.hash(hash)
				.description("table data skip")
				.applySql("data/table/" + fileName)
				.revertSql("")
				.state("skip")
				.sqlLog("")
				.build());
			logger.info("table data skip. file : {}", fileName);
		}catch(Exception e) {
			logger.error("table data skip log fail. file : {}", fileName, e);
		}
	}
	
	public void executeSQL(String sql, Object... params) throws ClassNotFoundException, SQLException {
		Connection conn = null;
		PreparedStatement pstmt = null;
		try {
			conn = getConnection();
			
			pstmt = conn.prepareStatement(sql);
			
			for (int i = 0; i < params.length; i++) {
				pstmt.setObject(i+1, params[i]);
			}
			pstmt.execute();
			
			conn.close();
		}finally {
			JdbcUtils.close(conn, pstmt, null);
		}
	}

	private Connection getConnection() throws ClassNotFoundException, SQLException {
		// 클래스 경로의 드라이버, 없으면 설치 화면에서 올린 jar 의 드라이버로 연결한다
		return com.varsql.core.common.util.MetaDbDriverLoader.getConnection(connectionInfo);
	}
	/**
	 * 적용 sql 실행
	 * 
	 * @param conn
	 * @param pstmt
	 * @param changeSets
	 * @return
	 * @throws SQLException
	 */
	private boolean executeApplySql(Connection conn, PreparedStatement pstmt, ChangeSetInfo[] changeSets) throws SQLException {
		boolean stopFlag = false; 
		
		for (int i = 0; i < changeSets.length; i++) {
			ChangeSetInfo xml = changeSets[i];
			
			String changeSetInfo = xml.getFileName()+", type : " +xml.getType() +", version : "+xml.getVersion();
			
			conn.setAutoCommit(false);
			
			for(ChangeSql item : xml.getApplySqls()) {
				String executeSql = item.getSql(); 
				
				logger.info("execute sql info : {} delimeter : {} desc : {}", changeSetInfo, item.getDelimiter() ,item.getDescription());
				logger.info(executeSql);

				String[] sqlArr = null; 
				if(StringUtils.hasLength(item.getDelimiter())) {
					sqlArr = StringUtils.split(executeSql, item.getDelimiter());
				}else {
					sqlArr = new String[]{executeSql};
				}
				
				for (String sql: sqlArr) {
					
					if(!StringUtils.hasLength(sql)) {
						continue; 
					}
					
					try {
						pstmt = conn.prepareStatement(sql);
						pstmt.execute();
						
					}catch(Exception e) {
						item.setLog(e.getMessage());
						logger.error("error info :{} sql : {}", changeSetInfo, sql, e);
						conn.rollback();
						stopFlag = true;
						break;
					}
				}
				
				if(stopFlag) {
					break; 	
				}
			}
			
			if(stopFlag) {
				break; 
			}
			
			conn.setAutoCommit(true);
		}
		
		return stopFlag;
	}
	
	/**
	 * 적용된 sql 되돌리기
	 * 
	 * @param conn
	 * @param pstmt
	 * @param changeSets
	 * @param applyLogs 
	 */
	private void executeRevertSql(Connection conn, PreparedStatement pstmt, ChangeSetInfo[] changeSets) {
		for (int i = 0; i < changeSets.length; i++) {
			ChangeSetInfo xml = changeSets[i];
			
			String changeSetInfo = xml.getFileName()+", type " +xml.getType() +", version "+xml.getVersion();
			
			for(ChangeSql item : xml.getRevertSqls()) {
				String executeSql = item.getSql(); 
				
				String[] sqlArr = null; 
				if(StringUtils.hasLength(item.getDelimiter())) {
					sqlArr = StringUtils.split(executeSql, item.getDelimiter());
				}else {
					sqlArr = new String[]{executeSql};
				}
				
				for (String sql: sqlArr) {
					
					if(!StringUtils.hasLength(sql)) {
						continue; 
					}
					
					try {
						pstmt = conn.prepareStatement(sql);
						pstmt.execute();
						conn.setAutoCommit(true);
					}catch(Exception e) {
						item.setLog(e.getMessage());
						logger.error("error info :{}, sql : {}, error message: {}", changeSetInfo, sql, e.getMessage());
					}
				}
				
			}
		}
	}

	
}
