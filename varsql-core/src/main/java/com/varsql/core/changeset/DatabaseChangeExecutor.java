package com.varsql.core.changeset;

import java.io.IOException;
import java.io.InputStream;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.LinkedList;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.changeset.beans.ChangeSetInfo;
import com.varsql.core.changeset.beans.ChangeSql;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.util.ResourceUtils;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.connection.beans.ConnectionInfo;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.core.sql.util.JdbcUtils;
import com.vartech.common.io.RESOURCE_TYPE;
import com.vartech.common.io.Resource;
import com.vartech.common.utils.HashUtils;
import com.vartech.common.utils.StringUtils;
import com.vartech.common.xml.AbstractXmlNode;
import com.vartech.common.xml.XMLParser;
import com.vartech.common.xml.XmlObjectNode;

/**
 * db 변경 정보 적용 
 * 
 * @author ytkim
 *
 */
public class DatabaseChangeExecutor {
	
	private final Logger logger = LoggerFactory.getLogger(DatabaseChangeExecutor.class);
	
	private String resourcePath = RESOURCE_TYPE.CLASSPATH.getPath("config/db/changeset/%s/*.xml");
	private ConnectionInfo connectionInfo;
	
	private final String selectQuery = "select id, type, version, hash, state from VTDATABASE_CHANGELOG order by APPLIED_DT desc ";
	
	private final String insertQuery = "insert into VTDATABASE_CHANGELOG ( "
			+ "    ID, "
			+ "    TYPE, "
			+ "    VERSION, "
			+ "    HASH, "
			+ "    APPLIED_DT, "
			+ "    DESCRIPTION, "
			+ "    APPLY_SQL, "
			+ "    REVERT_SQL, "
			+ "    STATE, "
			+ "    SQL_LOG "
			+ " ) values ( "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    CURRENT_TIMESTAMP, "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    ?, "
			+ "    ? "
			+ ")";
	
	public DatabaseChangeExecutor(ConnectionInfo connectionInfo) {
		this.connectionInfo = connectionInfo;
	}
	
	public DatabaseChangeExecutor(String resourcePath, ConnectionInfo connectionInfo) {
		this.connectionInfo = connectionInfo;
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
		Resource[] changeXmls = null;
		
		String resourcePath = String.format(this.resourcePath, connectionInfo.getType().toLowerCase()); 
		logger.info("change apply resource path : {} ", resourcePath);
		try {
			changeXmls = ResourceUtils.getResources(resourcePath);
		} catch (IOException e) {
			logger.error("database changeset not found : {}", e.getMessage());
		}
		
		if(changeXmls == null || changeXmls.length < 1) {
			logger.info("change apply resource path not found : {} ", changeXmls);
			return ; 
		}
		
		logger.info("size: {} ", changeXmls.length);
		
		ChangeSetInfo[] changeSets = new ChangeSetInfo[changeXmls.length];
		
		for (int i = 0; i < changeXmls.length; i++) {
			Resource xml = changeXmls[i];
			String[] fileNameArr =xml.getFileName().replaceAll("\\.(xml|json|yaml|sql)$", "").split("_"); 
	    	String type = fileNameArr[0];
	    	int version = Integer.parseInt(fileNameArr[1]);
	    	
	    	try(InputStream is = xml.getInputStream()){
	    		String hash = HashUtils.sha256Hash(is);
	    		XmlObjectNode node = XMLParser.parseXml(is, XMLParser.Options.TRIM_VALUE);
	    		
	    		ChangeSetInfo changeSetInfo= ChangeSetInfo.builder()
    	    		.type(type)
    	    		.hash(hash)
    	    		.fileName(xml.getFileName())
    	    		.version(version)
    	    		.resource(xml)
    	    		.description(node.get("description").nodeValue())
    	    		.applySqls(getApplyList(node))
    	    		.revertSqls(getRevertList(node))
    	    	.build();
    	    	
    	    	changeSets[i] = changeSetInfo;
	    	    	
	    	}
		}
		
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
		
		Connection connChk = null;
		try {
			connChk = getConnection();
			
			boolean stopFlag = executeApplySql(connChk, pstmt, changeSets); 
			
			if(stopFlag) {
				executeRevertSql(connChk, pstmt, changeSets); 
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
				
				executeSQL(insertQuery, xml.getType(), xml.getVersion(), xml.getHash(), xml.getDescription(), applySql, revertSql, stopFlag?"fail":"success", sqlSb.toString()) ;
			}
			
			if(stopFlag) {
				throw new VarsqlRuntimeException(VarsqlAppCode.EC_DB_CONNECTION, "Changed information cannot be applied. Please check the log");
			}
			
			connChk.close();
			
			
		}finally {
			JdbcUtils.close(connChk, pstmt, null);
		}
	}
	
	public void executeSQL(String sql, Object... params) throws ClassNotFoundException, SQLException {
		Connection connChk = null;
		PreparedStatement pstmt = null;
		try {
			connChk = getConnection();
			
			pstmt = connChk.prepareStatement(sql);
			
			for (int i = 0; i < params.length; i++) {
				pstmt.setObject(i+1, params[i]);
			}
			pstmt.execute();
			
			connChk.close();
		}finally {
			JdbcUtils.close(connChk, pstmt, null);
		}
	}

	private Connection getConnection() throws ClassNotFoundException, SQLException {

		DBVenderType dbType = DBVenderType.getDBType(connectionInfo.getType());
		Class.forName(dbType.getDriverClass());

		return DriverManager.getConnection(connectionInfo.getUrl(), connectionInfo.getUsername(),
				connectionInfo.getPassword());
	}
	/**
	 * 적용 sql 실행
	 * 
	 * @param connChk
	 * @param pstmt
	 * @param changeSets
	 * @return
	 * @throws SQLException
	 */
	private boolean executeApplySql(Connection connChk, PreparedStatement pstmt, ChangeSetInfo[] changeSets) throws SQLException {
		boolean stopFlag = false; 
		for (int i = 0; i < changeSets.length; i++) {
			ChangeSetInfo xml = changeSets[i];
			
			String changeSetInfo = xml.getFileName()+", type : " +xml.getType() +", version : "+xml.getVersion();
			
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
					
					connChk.setAutoCommit(false);
					try {
						pstmt = connChk.prepareStatement(sql);
						pstmt.execute();
						connChk.setAutoCommit(true);
					}catch(Exception e) {
						item.setLog(e.getMessage());
						logger.error("error info :{} sql : {}", changeSetInfo, sql, e);
						connChk.rollback();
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
		}
		
		return stopFlag;
	}
	
	/**
	 * 적용된 sql 되돌리기
	 * 
	 * @param connChk
	 * @param pstmt
	 * @param changeSets
	 * @param applyLogs 
	 */
	private void executeRevertSql(Connection connChk, PreparedStatement pstmt, ChangeSetInfo[] changeSets) {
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
						pstmt = connChk.prepareStatement(sql);
						pstmt.execute();
						connChk.setAutoCommit(true);
					}catch(Exception e) {
						logger.error("error info :{}, sql : {}, error message: {}", changeSetInfo, sql, e.getMessage());
					}
				}
				
			}
		}
	}

	private List<ChangeSql> getApplyList(XmlObjectNode node) {
		LinkedList<ChangeSql> result = new LinkedList<>();
		
		try {
			
			AbstractXmlNode apply = node.get("apply");
			
			if(apply == null) {
				return result;
			}
			
			AbstractXmlNode sql = apply.get("sql");
			
			if(sql instanceof XmlObjectNode) {
				
				result.add(ChangeSql.builder()
						.description(sql.getAttribute("description"))
						.delimiter(sql.getAttribute("delimiter"))
						.multiple(Boolean.parseBoolean(sql.getAttribute("multiple")))
						.sql(sql.nodeValue())
						.build());
			}else  {
				for (AbstractXmlNode jsonNode : apply.get("sql").toList()) {
					result.add(ChangeSql.builder()
							.description(jsonNode.getAttribute("description"))
							.delimiter(jsonNode.getAttribute("delimiter"))
							.multiple(Boolean.parseBoolean(jsonNode.getAttribute("multiple")))
							.sql(jsonNode.nodeValue())
							.build());
				}
			}
		} catch (Exception io) {
			throw new Error(io);
		}
		
		return result; 
	}
	
	private List<ChangeSql> getRevertList(XmlObjectNode node) {
		LinkedList<ChangeSql> result = new LinkedList<>();
		
		try {
			
			AbstractXmlNode revert = node.get("revert");
			
			if(revert == null) {
				return result;
			}
			
			AbstractXmlNode sql = revert.get("sql");
			
			if(sql instanceof XmlObjectNode) {
				
				result.add(ChangeSql.builder()
						.description(sql.getAttribute("description"))
						.delimiter(sql.getAttribute("delimiter"))
						.multiple(Boolean.parseBoolean(sql.getAttribute("multiple")))
						.sql(sql.nodeValue())
						.build());
			}else  {
				for (AbstractXmlNode jsonNode : revert.get("sql").toList()) {
					result.add(ChangeSql.builder()
							.description(jsonNode.getAttribute("description"))
							.delimiter(jsonNode.getAttribute("delimiter"))
							.multiple(Boolean.parseBoolean(jsonNode.getAttribute("multiple")))
							.sql(jsonNode.nodeValue())
							.build());
				}
			}
		} catch (Exception io) {
			throw new Error(io);
		}
		
		return result; 
	}
}
