package com.varsql.core.db.report.table;

import java.io.IOException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.apache.poi.hssf.util.HSSFColor;
import org.junit.jupiter.api.Test;

import com.varsql.core.db.report.VarsqlReportConfig;
import com.varsql.core.test.BaseTest;
import com.vartech.common.excel.ExcelCellStyle;
import com.vartech.common.excel.ExcelHeaderVO;
import com.vartech.common.excel.ExcelReport;
import com.vartech.common.excel.ExcelReportVO;
import com.vartech.common.report.ExcelConstants;

class TableInfoReportTest extends BaseTest{
	
	@Test
	public void testExport() throws Exception{
		
		ExcelReportVO[] columnArr1 = new ExcelReportVO[VarsqlReportConfig.TABLE_COLUMN.values().length];
		
		int idx = 0;
		for(VarsqlReportConfig.TABLE_COLUMN tableInfo : VarsqlReportConfig.TABLE_COLUMN.values()){
			columnArr1[idx] = ExcelReportVO.builder().key(tableInfo.colName()).name(tableInfo.name()).width(tableInfo.colWidth()).cellStyle(ExcelCellStyle.builder().align(tableInfo.getAlign()).bold(true).build())
					.headerCellStyle(ExcelCellStyle.builder().align(ExcelConstants.ALIGN.CENTER).bgColor(ExcelConstants.DEFAULT_LABEL_BG_COLOR).bold(true).build()).build(); 
			
			idx++;
		}
		
		List<Map> dataList =new ArrayList<Map>();
		
		Map tmp;
		for( int i =0 ;i <100; i++){
			tmp = new HashMap();
			
			tmp.put("NO",i);
			tmp.put("NAME", "한글1 "+i);
			tmp.put("DATATYPE", "한글2 "+i);
			tmp.put("TYPENAME", "한글3 "+i);
			tmp.put("LENGTH", "aawefe"+i);
			tmp.put("NULLABLE", "aawefe"+i);
			tmp.put("COMMENT", "aawefe"+i);
			tmp.put("PRIMAYKEY", "aawefe"+i);
			tmp.put("AUTOINCREMENT", "aawefe"+i);
			tmp.put("DEFAULTVAL", "aawefe"+i);
			
			dataList.add(tmp);
		}
		
		List<List<ExcelHeaderVO>> haderInfoList = new ArrayList<List<ExcelHeaderVO>>();
		ExcelCellStyle cellStyle = ExcelCellStyle.builder().bgColor(ExcelConstants.DEFAULT_LABEL_BG_COLOR).bold(true).build(); 
		
		haderInfoList.add(ExcelHeaderVO.builder()
				.addHeaderVO("Database", 0, 1, cellStyle).addHeaderVO("{databaseName}", 2,2)
				.addHeaderVO("Table Name", 3, 4, cellStyle).addHeaderVO("{tableName}", 5, 6).build());
			
			haderInfoList.add(ExcelHeaderVO.builder()
					.addHeaderVO("Table Space", 0, 1, cellStyle).addHeaderVO("{tableSpace}", 2,2)
					.addHeaderVO("Entity", 3, 4, cellStyle).addHeaderVO("{entity}",5, 6).build());
			
			haderInfoList.add(ExcelHeaderVO.builder()
					.addHeaderVO("Desc", 0, 1, cellStyle).addHeaderVO("{comment}", 2, 6).build());
		
		
		ExcelReport report = new ExcelReport();
		
		report.setColumnArr(columnArr1);
		report.setHaderInfoList(haderInfoList);
		
		report.createSheet("asdfasdf");
		
		report.addHeaderInfo(true);
		
		report.addListRow(dataList);
		
		report.write("c:/zzz/excelTableReportTest.xlsx");
		
		//System.out.println("1111111111111111111 : end");
	}
	
	

}
	
