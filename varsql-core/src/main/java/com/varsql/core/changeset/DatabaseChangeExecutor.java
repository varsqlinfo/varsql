package com.varsql.core.changeset;

import java.io.IOException;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Iterator;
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
			// TODO Auto-generated catch block
			e.printStackTrace();
		}
	}

	public void changeApply() throws IOException, Exception {
		Resource[] changeXmls = null;
		try {
			changeXmls = ResourceUtils.getResources(String.format(RESOURCE_TYPE.CLASSPATH.getPath(this.resourcePath), connectionInfo.getType()));
		} catch (IOException e) {
			logger.error("database changeset not found : {}", e.getMessage());
		}
		
		ChangeSetInfo[] changeSets = new ChangeSetInfo[changeXmls.length];
		
		for (int i = 0; i < changeXmls.length; i++) {
			Resource xml = changeXmls[i];
			String[] fileNameArr =xml.getFileName().replaceAll("\\.(xml|json|yaml|sql)$", "").split("_"); 
	    	String type = fileNameArr[0];
	    	int version = Integer.parseInt(fileNameArr[1]);
	    	
	    	XmlObjectNode node = XMLParser.parseXml(xml.getInputStream(), XMLParser.Options.TRIM_VALUE);
	    	
	    	ChangeSetInfo changeSetInfo= ChangeSetInfo.builder()
	    		.type(type)
	    		.fileName(xml.getFileName())
	    		.version(version)
	    		.resource(xml)
	    		.applySqls(getApplyList(node))
	    		.revertSqls(getRevertList(node))
	    	.build();
	    	
	    	changeSets[i] = changeSetInfo;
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
			
			String changeSetInfo = xml.getFileName()+", type " +xml.getType() +", version "+xml.getVersion();
			
			for(ChangeSql item : xml.getApplySqls()) {
				String executeSql = item.getSql(); 
				
				logger.info("execute sql info : ["+changeSetInfo+"] delimeter : [" +item.getDelimiter()+"] desc : [" +item.getDescription()+"]" );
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
						logger.error("error info :["+changeSetInfo+"] sql : " + sql, e);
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
						logger.error("error info :["+changeSetInfo+"] sql : " + sql, e.getMessage());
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
