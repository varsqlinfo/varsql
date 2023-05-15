package com.varsql.web.app.database.service;
import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.Charset;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedList;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import javax.servlet.http.HttpSession;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.ui.ModelMap;

import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.code.VarsqlFileType;
import com.varsql.core.common.constants.BlankConstants;
import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.common.util.SecurityUtil;
import com.varsql.core.data.writer.SQLWriter;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.report.VarsqlReportConfig;
import com.varsql.core.db.servicemenu.ObjectType;
import com.varsql.core.db.valueobject.BaseObjectInfo;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.db.valueobject.ddl.DDLCreateOption;
import com.varsql.core.db.valueobject.ddl.DDLInfo;
import com.varsql.core.sql.beans.ExportColumnInfo;
import com.varsql.core.sql.beans.SqlExecuteDTO;
import com.varsql.core.sql.executor.SQLExecuteResult;
import com.varsql.core.sql.executor.SelectExecutor;
import com.varsql.core.sql.executor.handler.SelectExecutorHandler;
import com.varsql.core.sql.executor.handler.SelectInfo;
import com.varsql.core.sql.util.SQLUtils;
import com.varsql.web.constants.HttpSessionConstants;
import com.varsql.web.constants.PreferencesConstants;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.dto.DDLExportItemVO;
import com.varsql.web.dto.DDLExportVO;
import com.varsql.web.dto.DataExportItemVO;
import com.varsql.web.dto.DataExportVO;
import com.varsql.web.dto.db.DBMetadataRequestDTO;
import com.varsql.web.dto.user.PreferencesRequestDTO;
import com.varsql.web.exception.DataDownloadException;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.varsql.web.repository.app.FileInfoEntityRepository;
import com.varsql.web.util.FileServiceUtils;
import com.varsql.web.util.ValidateUtils;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.DataMap;
import com.vartech.common.app.beans.EnumMapperValue;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.excel.ExcelReport;
import com.vartech.common.io.writer.AbstractWriter;
import com.vartech.common.io.writer.CSVWriter;
import com.vartech.common.io.writer.ExcelWriter;
import com.vartech.common.io.writer.JSONWriter;
import com.vartech.common.io.writer.WriteMetadataInfo;
import com.vartech.common.io.writer.XMLWriter;
import com.vartech.common.utils.FileUtils;
import com.vartech.common.utils.HttpUtils;
import com.vartech.common.utils.IOUtils;
import com.vartech.common.utils.StringUtils;
import com.vartech.common.utils.VartechUtils;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: DatabaseSourceGenImpl.java
* @DESC		: database source generate service
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2018. 8. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
public class DatabaseSourceGenImpl{
	private final Logger logger = LoggerFactory.getLogger(DatabaseSourceGenImpl.class);

	@Autowired
	private PreferencesServiceImpl preferencesServiceImpl;
	
	/**
	 *
	 * @Method Name  : selectExportTableInfo
	 * @Method 설명 : table export list
	 * @작성자   : ytkim
	 * @작성일   : 2019. 4. 29.
	 * @변경이력  :
	 * @param dbMetadataRequestDTO
	 * @return
	 * @throws Exception
	 */
	public ResponseResult selectExportTableInfo(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		
		DatabaseParamInfo dpi = new DatabaseParamInfo(SecurityUtil.userDBInfo(dbMetadataRequestDTO.getConuid()));
		
		MetaControlBean dbMetaEnum= MetaControlFactory.getDbInstanceFactory(dpi.getDbType());

		ResponseResult result =new ResponseResult();
		
		dbMetadataRequestDTO.setObjectType(ObjectType.TABLE.getObjectTypeId());

		result.setList(dbMetaEnum.getDBObjectList(ObjectType.TABLE.getObjectTypeId(), dbMetadataRequestDTO));

		return result ;

	}

	public List<DDLInfo> tableSpecExport(PreferencesRequestDTO preferencesInfo, String schema, String databaseName,
			String convertDb) {
		DatabaseParamInfo dpi = new DatabaseParamInfo(SecurityUtil.userDBInfo(preferencesInfo.getConuid()));
		dpi.setSchema(schema);
		dpi.setDatabaseName(databaseName);
		
		String jsonString = preferencesInfo.getPrefVal();
		DataMap settingInfo = VartechUtils.jsonStringToObject(jsonString, DataMap.class);

		List<Map> tables = (List<Map>)settingInfo.get("tables");

		String[] tableNmArr =  Arrays.stream(tables.toArray(new HashMap[tables.size()])).map(tmp -> tmp.get("name")).toArray(String[]::new);
		DDLCreateOption ddlOption = new DDLCreateOption();
		
		return MetaControlFactory.getDbInstanceFactory(dpi.getDbType()).tableDdlConvertDB(dpi, ddlOption, DBVenderType.getDBType(convertDb), tableNmArr);
	}
}