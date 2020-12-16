package com.varsql.web.app.database.service;
import java.io.IOException;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import com.varsql.core.common.util.CommUtils;
import com.varsql.core.db.valueobject.SqlStatementInfo;
import com.varsql.core.sql.beans.GridColumnInfo;
import com.varsql.core.sql.executor.BaseExecutor;
import com.varsql.core.sql.executor.BaseExecutorHandler;
import com.varsql.core.sql.executor.SQLExecuteResult;
import com.varsql.web.common.service.FileUploadService;
import com.varsql.web.dto.file.FileImportResult;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.varsql.web.repository.user.FileInfoEntityRepository;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.constants.ResultConst;
import com.vartech.common.utils.FileUtils;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: ExportServiceImpl.java
* @DESC		: export service
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2018. 8. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
public class FileImportExportServiceImpl{
	private final Logger logger = LoggerFactory.getLogger(FileImportExportServiceImpl.class);

	@Autowired
	private FileInfoEntityRepository fileInfoEntityRepository;
	
	@Autowired
	private FileUploadService fileUploadService; 
	/**
	 *
	 * @Method Name  : importFile
	 * @Method 설명 : import file
	 * @작성자   : ytkim
	 * @작성일   : 2020. 11. 22.
	 * @변경이력  :
	 */
	public ResponseResult importFile(String conuid, String importType, String fileIds) {
		
		List<FileInfoEntity> importFileList = fileInfoEntityRepository.findAllById(Arrays.asList(CommUtils.getFileIds(fileIds)));
		
		ResponseResult result = new ResponseResult();
		List<FileImportResult> resultInfo = new ArrayList<>();
		
		importFileList.forEach(fileInfo ->{
			FileImportResult fileImportResult = new FileImportResult();
			try {
				fileImportResult.setFileName(fileInfo.getFileName());
				SQLExecuteResult ser =null; 
				if("1".equals(importType)) {
					ser = sqlImport(fileInfo, conuid);
				}else if("2".equals(importType)) {
					ser = jsonXmlImport(fileInfo, conuid);
				}else if("3".equals(importType)) {
					ser = csvXlsImport(fileInfo, conuid);
				}
				fileImportResult.setResultCount(ser.getResult());
				fileImportResult.setResultCode(ResultConst.CODE.SUCCESS.toInt());
			} catch (IOException | SQLException e) {
				fileImportResult.setResultCode(ResultConst.CODE.ERROR.toInt());
				fileImportResult.setMessage(e.getMessage());
				logger.error("file import error importType : {} , conuid : {} , fileInfo :{} " ,importType, fileInfo);
				logger.error("error message : {}" ,e.getMessage(), e);
			}
			
			resultInfo.add(fileImportResult);
		});
		
		result.setItemList(resultInfo);
		
		return result;
	}

	
	private SQLExecuteResult sqlImport(FileInfoEntity fileInfo, String conuid) throws IOException, SQLException {
		SqlStatementInfo ssi = new SqlStatementInfo();
		ssi.setConuid(conuid);
		
		BaseExecutor baseExecutor = new BaseExecutor();
		
		ssi.setSqlParam("{}");
		
		String insertQuery = FileUtils.readFileToString(fileUploadService.getUploadFile(fileInfo));
		ssi.setSql(insertQuery);
		
		SQLExecuteResult ser =baseExecutor.update(ssi, new BaseExecutorHandler() {
			@Override
			public boolean updateHandle(String sql, Map parameter) {
				System.out.println(sql);
				return true;
			}
			
			@Override
			public void selectHandle(Map rowObject, List<GridColumnInfo> columnInfoList) {
				// TODO Auto-generated method stub
			}
		});
		
		return ser; 
	}
	

	private SQLExecuteResult csvXlsImport(FileInfoEntity fileInfo, String conuid) {
		// TODO Auto-generated method stub
		return null; 
	}


	private SQLExecuteResult jsonXmlImport(FileInfoEntity fileInfo, String conuid) {
		// TODO Auto-generated method stub
		return null; 
	}


	

	
}