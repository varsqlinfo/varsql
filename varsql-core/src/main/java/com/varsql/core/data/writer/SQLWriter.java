package com.varsql.core.data.writer;

import java.io.BufferedWriter;
import java.io.IOException;
import java.io.OutputStream;
import java.io.OutputStreamWriter;
import java.io.Writer;
import java.util.List;
import java.util.Map;

import org.apache.commons.csv.CSVFormat;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.db.DBType;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.vartech.common.constants.VartechConstants;
import com.vartech.common.exception.VartechIORuntimeException;
import com.vartech.common.io.writer.AbstractWriter;

/**
 * 
 * @FileName  : SQLWriter.java
 * @프로그램 설명 : sql writer
 * @Date      : 2020. 12. 2. 
 * @작성자      : ytkim
 * @변경이력 :
 */
public class SQLWriter extends AbstractWriter{
	private BufferedWriter writer;
	private String tableName;
	private DBType dbytpe;
	private List<GridColumnInfo> columnInfos;
	
	public SQLWriter(OutputStream output, DBType dbytpe ,String tableName) throws IOException {
		this(output, dbytpe, tableName , null);
	}
	
	public SQLWriter(OutputStream output, DBType dbytpe, String tableName ,List<GridColumnInfo> columnInfos) throws IOException {
		this.dbytpe = dbytpe; 
		this.tableName = tableName; 
		this.columnInfos = columnInfos; 
		this.writer = new BufferedWriter(new OutputStreamWriter(output,VarsqlConstants.CHAR_SET));
	}
	
	private boolean firstFlag = true;  
	private String insertQueryPrefix; 
	@SuppressWarnings({ "unchecked", "rawtypes" })
	@Override
	public <E> void addRow(Object addRow) throws IOException {
		if(firstFlag) {
			
			StringBuilder columnSb = new StringBuilder();
			if(columnInfos != null) {
				
				for (int i = 0; i < columnInfos.size(); i++) {
					GridColumnInfo columnInfo = columnInfos.get(i);
					columnSb.append(i==0? "" : ", ").append(columnInfo.getLabel());
				}
			}else {
				Map recordMap = (Map)addRow;
				
				Object[] keyArr = recordMap.keySet().toArray();
				int keyLen = keyArr.length;
				for (int i= 0; i <keyLen; i++) {
					columnSb.append(i== 0?"":",").append(keyArr[i]);
				}
			}
			insertQueryPrefix = String.format("insert into %s(%s) values (", tableName ,columnSb.toString());
			firstFlag = false; 
		}
		writer.write(insertQueryPrefix);
		
		
		/*
		 * 
		 * column 정보 추가 할것. 
		 * 
		 * */
		
		
		
		
		writer.write(insertQueryPrefix);
		writer.write(");");
		writer.newLine();
	}
	
	@Override
	public void write() throws IOException {
		writer.flush(); 
		writer.close();
	}
	
	@Override
	public void close() throws IOException {
		writer.close();
	}
}
