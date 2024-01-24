package com.varsql.core.sql.builder;

import java.util.HashMap;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.alibaba.druid.sql.SQLUtils;
import com.alibaba.druid.sql.ast.SQLStatement;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.sql.util.SQLParserUtils;
import com.varsql.core.test.BaseTest;

class SqlSourceBuilderTest extends BaseTest {

	//@Test
	void testOracle() {
		String sql;
		
		DBVenderType dbType = DBVenderType.ORACLE;
		
		try {
			sql = getResourceContent("/query/query.txt");
			
			HashMap param = new HashMap();
			
			List<SqlSource> statements = SqlSourceBuilder.parse(sql,param, dbType);
			
			for(SqlSource statement : statements){
				
				System.out.println("main sysout " + statement.getQuery());
			}
		}catch(Exception e){
			e.printStackTrace();
		}
	}
	
	//@Test
	void testDruid() {
		String sql;
		
		DBVenderType dbType = DBVenderType.ORACLE;
		
		try {
			sql = getResourceContent("/query/query.txt");
			
			HashMap param = new HashMap();
			
			List<SQLStatement> statements = SQLUtils.toStatementList(sql, SQLParserUtils.getDbParser(dbType));
			
			for(SQLStatement statement : statements){
				
				System.out.println("main sysout " + SQLUtils.toSQLString(statement, SQLParserUtils.getDbParser(dbType) , null));
			}
		}catch(Exception e){
			e.printStackTrace();
		}
	}
	
	@Test
	void testSqlserver() {
		String sql;
		
		DBVenderType dbType = DBVenderType.SQLSERVER;
		
		try {
			sql = getResourceContent("/query/querySqlServer.txt");
			
			HashMap param = new HashMap();
			
			
			List<SqlSource> statements = SqlSourceBuilder.parse(sql,param, dbType);
			
			for(SqlSource statement : statements){
				
				System.out.println("main sysout " +statement.getCommand() +";; "+statement.getQuery());
			}
		}catch(Exception e){
			e.printStackTrace();
		}
	}

}
