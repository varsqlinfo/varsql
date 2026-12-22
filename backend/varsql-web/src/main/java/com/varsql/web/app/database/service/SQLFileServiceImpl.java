package com.varsql.web.app.database.service;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.sql.SqlFileRequestDTO;
import com.varsql.web.dto.sql.SqlFileResponseDTO;
import com.varsql.web.model.entity.sql.SqlFileEntity;
import com.varsql.web.model.entity.sql.SqlFileTabEntity;
import com.varsql.web.repository.spec.SqlFileSpec;
import com.varsql.web.repository.sql.SqlFileEntityRepository;
import com.varsql.web.repository.sql.SqlFileTabEntityRepository;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.DataMap;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.DaraclUtils;

import lombok.RequiredArgsConstructor;

/**
 *
 * @FileName  : SQLFileServiceImpl.java
 * @Date      : 2014. 8. 18.
 * @작성자      : ytkim
 * @변경이력 :
 * @프로그램 설명 :
 */
@Service
@RequiredArgsConstructor
public class SQLFileServiceImpl{
	private final Logger logger = LoggerFactory.getLogger(SQLFileServiceImpl.class);

	private final SqlFileEntityRepository sqlFileEntityRepository;

	private final SqlFileTabEntityRepository sqlFileTabEntityRepository;
	
	private int MAX_SQL_PARAM_TOTAL_SIZE = 20000;
	private int MAX_SQL_PARAM_UNIT_SIZE = 2000;

	/**
	 * 쿼리 저장.
	 * @param sqlFileRequestDTO
	 * @param dataMap 
	 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER,rollbackFor=Throwable.class)
	public ResponseResult saveSql(SqlFileRequestDTO sqlFileRequestDTO, DataMap dataMap) {
		String resultMessage = null;
		
		String viewId = SecurityUtil.userViewId();

		String mode = dataMap.getString("mode");

		SqlFileEntity sqlFileInfo = sqlFileRequestDTO.toEntity();

		if("newfile".equals(mode)){

			if(StringUtils.isBlank(sqlFileRequestDTO.getSqlTitle())) {
				return VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "sqlTitle is required", com.daracl.common.app.beans.api.ItemResponse.of("sqlTitle"));
			}

			sqlFileTabEntityRepository.updateSqlFileTabDisable(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());

			// 새 파일은 항상 새 id 로 저장한다(요청의 sqlId 를 쓰면 다른 사용자 파일을 덮어쓸 수 있었다)
			sqlFileInfo.setSqlId(null);
			sqlFileInfo = sqlFileEntityRepository.save(sqlFileInfo);
		}else if("moveTab".equals(mode)){

			SqlFileTabEntity moveFileTabInfo= sqlFileTabEntityRepository.findByVconnidAndViewidAndSqlId(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());

			// 이동전 앞에 sqlid 파일 업데이트.
			sqlFileTabEntityRepository.updatePrevIdByPrevId(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId(), moveFileTabInfo.getPrevSqlId());

			if(StringUtils.isBlank(sqlFileRequestDTO.getPrevSqlId())) {
				sqlFileTabEntityRepository.updatePrevIdBySqlId(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getFirstSqlId(), sqlFileRequestDTO.getSqlId());
				moveFileTabInfo.setPrevSqlId(null);
			}else {
				// 이동 할 위치 이전  sqlid 업데이트
				sqlFileTabEntityRepository.updatePrevIdByPrevId(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getPrevSqlId(), sqlFileRequestDTO.getSqlId());
				moveFileTabInfo.setPrevSqlId(sqlFileRequestDTO.getPrevSqlId());
			}

			moveFileTabInfo.setViewYn(true);
			sqlFileTabEntityRepository.save(moveFileTabInfo);
		}else{

			if("addTab".equals(mode)){
				// 본인 파일만 탭으로 연다(탭 목록이 파일 내용을 함께 내려준다)
				if(sqlFileEntityRepository.findOne(SqlFileSpec.detailSqlFile(sqlFileRequestDTO.getVconnid(), sqlFileRequestDTO.getSqlId())).isEmpty()) {
					return VarsqlUtils.notFoundResult("msg.data.notfound");
				}
				sqlFileTabEntityRepository.updateSqlFileTabDisable(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());
				SqlFileTabEntity sqlFileTabEntity= SqlFileTabEntity.builder().vconnid(sqlFileRequestDTO.getVconnid()).viewid(viewId).sqlId(sqlFileRequestDTO.getSqlId())
					.prevSqlId(sqlFileRequestDTO.getPrevSqlId()).viewYn(true).build();

				sqlFileTabEntity = sqlFileTabEntityRepository.save(sqlFileTabEntity);

			}else if(mode.startsWith("delTab")){
				deleteSqlFileTabInfo(sqlFileRequestDTO, mode, dataMap);
			}else if("viewTab".equals(mode)){
				sqlFileTabEntityRepository.updateSqlFileTabDisable(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());
				sqlFileTabEntityRepository.updateSqlFileTabEnable(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());
			}else{

				sqlFileInfo = sqlFileEntityRepository.findOne(SqlFileSpec.detailSqlFile(sqlFileRequestDTO.getVconnid(), sqlFileRequestDTO.getSqlId())).orElse(null);
				if(sqlFileInfo != null) {
					resultMessage = setSqlParam(sqlFileRequestDTO.getSqlParam(), sqlFileInfo);
					if(sqlFileRequestDTO.getSqlCont() !=null) sqlFileInfo.setSqlCont(sqlFileRequestDTO.getSqlCont());
					if(sqlFileRequestDTO.getSqlTitle() !=null) sqlFileInfo.setSqlTitle(sqlFileRequestDTO.getSqlTitle());
					if(sqlFileRequestDTO.getEditorCursor() !=null) sqlFileInfo.setEditorCursor(sqlFileRequestDTO.getEditorCursor());
					
					try {
						sqlFileInfo = sqlFileEntityRepository.save(sqlFileInfo);
					}catch(RuntimeException e) {
						logger.error("message : {}, param : {}", e.getMessage(), sqlFileRequestDTO.getSqlParam());
						sqlFileInfo.setSqlParam("{}");
						sqlFileInfo = sqlFileEntityRepository.save(sqlFileInfo);
					}
				}

				if("query_del".equals(mode)){
					deleteSqlFileTabInfo(sqlFileRequestDTO, dataMap);
				}
			}
		}

		if(sqlFileInfo != null) sqlFileRequestDTO.setSqlId(sqlFileInfo.getSqlId());

		// 파라미터가 잘린 경우 header.resultMessage 로 알린다
		return ResponseResult.of(ResponseHeader.builder().resultMessage(resultMessage).build(), ItemResponse.of(sqlFileRequestDTO));
	}
	
	/**
	 * sql param size 체크. 
	 * 파라미터 value 의 400으로 한정함 사이즈를 체크해서 추가함.  
	 * 
	 * @param sqlParamString
	 * @param sqlFileInfo
	 * @param result 
	 */
	private String setSqlParam(String sqlParamString, SqlFileEntity sqlFileInfo) {
		String resultMessage = null;
		if(sqlParamString ==null) {
			return null; 
		}
		
		if(sqlParamString.length() > MAX_SQL_PARAM_TOTAL_SIZE) {
			
			HashMap sqlParam = DaraclUtils.jsonStringToObject(sqlParamString, HashMap.class);
			int sqlParamSize = 0;
			
			HashMap newSqlParam = new HashMap();
			for(Object key : sqlParam.keySet()) {
				Object value = sqlParam.get(key);
				
				if(value !=null) {
					String paramValue = value.toString(); 
					int len = paramValue.length();
					
					if(len > MAX_SQL_PARAM_UNIT_SIZE) {
						paramValue = paramValue.substring(0, MAX_SQL_PARAM_UNIT_SIZE);
						len = paramValue.length();
					}
					
					sqlParamSize +=len + String.valueOf(key).length();
					
					if(sqlParamSize > MAX_SQL_PARAM_TOTAL_SIZE) {
						resultMessage = "The maximum size of the parameter is ["+MAX_SQL_PARAM_UNIT_SIZE+"]";
						break; 
					}
					
					newSqlParam.put(key, paramValue);
				}
			}
			sqlFileInfo.setSqlParam(DaraclUtils.objectToJsonString(newSqlParam));
		}else {
			sqlFileInfo.setSqlParam(sqlParamString);
		}
		return resultMessage;
	}

	/**
	 *
	 * @Method Name  : saveAllQuery
	 * @Method 설명 : sql 파일 모두저장.
	 * @작성자   : ytkim
	 * @작성일   : 2018. 11. 26.
	 * @변경이력  :
	 * @param sqlParamInfo
	 * @return
	 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER,rollbackFor=Throwable.class)
	public ResponseResult saveAllSql(SqlFileRequestDTO sqlParamInfo, DataMap customParam) {
		String sqlIdStr = customParam.getString("sqlIdArr");

		String[] sqlIdArr= sqlIdStr.split(";");

		SqlFileEntity sfe;
		List<SqlFileEntity> sqlFileInfos = new ArrayList<>();
		for (int i = 0; i < sqlIdArr.length; i++) {
			String sqlId = sqlIdArr[i];

			sfe = sqlFileEntityRepository.findOne(SqlFileSpec.detailSqlFile(sqlParamInfo.getVconnid(), sqlId)).orElse(null);

			if(sfe == null) continue;

			sfe.setSqlId(sqlId);
			
			setSqlParam(String.valueOf(customParam.get(sqlId+"_param")), sfe);
			sfe.setSqlCont(String.valueOf(customParam.get(sqlId)));
			sfe.setEditorCursor(String.valueOf(customParam.get(sqlId+"_cursor")));

			sqlFileInfos.add(sfe);
		}

		sqlFileEntityRepository.saveAll(sqlFileInfos);

		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 * 사용자 sql 목록 보기.
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult selectSqlFileList(SqlFileRequestDTO sqlParamInfo, DataMap customParam) {

		List<SqlFileResponseDTO> files = new ArrayList<>();

		sqlFileEntityRepository.findAll(SqlFileSpec.findVconnSqlFileName(sqlParamInfo.getVconnid(), (customParam.containsKey("searchValue") ? customParam.getString("searchValue") : customParam.getString("searchVal")))).forEach(item ->{
			files.add(SqlFileResponseDTO.builder()
				.sqlId(item.getSqlId())
				.sqlTitle(item.getSqlTitle())
				.build()
			);
		});

		return VarsqlUtils.getResponseResultItemList(files);
	}

	/**
	 * sql 저장 정보 삭제 .
	 * @param sqlParamInfo
	 * @return
	 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER,rollbackFor=Throwable.class)
	public ResponseResult deleteSqlSaveInfo(SqlFileRequestDTO sqlFileRequestDTO, DataMap customParam) {
		// 본인 파일만 지운다(이전에는 같은 DB 의 다른 사용자 파일도 지울 수 있었다)
		sqlFileEntityRepository.deleteSqlFileInfo(sqlFileRequestDTO.getVconnid(), SecurityUtil.userViewId(), sqlFileRequestDTO.getSqlId());
		deleteSqlFileTabInfo(sqlFileRequestDTO, customParam);

		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 *
	 * @Method Name  : selectSqlFileTabList
	 * @Method 설명 : sql file tab list
	 * @작성자   : ytkim
	 * @작성일   : 2018. 11. 7.
	 * @변경이력  :
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult selectSqlFileTabList(SqlFileRequestDTO sqlParamInfo) {
		return VarsqlUtils.getResponseResultItemList(sqlFileTabEntityRepository.findSqlFileTab(sqlParamInfo.getVconnid(), SecurityUtil.userViewId()));
	}

	/**
	 *
	 * @Method Name  : sqlFileDetailInfo
	 * @Method 설명 : sql file 상세보기.
	 * @작성자   : ytkim
	 * @작성일   : 2018. 11. 26.
	 * @변경이력  :
	 * @param sqlParamInfo
	 * @return
	 */
	public ResponseResult sqlFileDetailInfo(SqlFileRequestDTO sqlParamInfo) {
		return VarsqlUtils.getResponseResultItemOne(sqlFileEntityRepository.findOne(SqlFileSpec.detailSqlFile(sqlParamInfo.getVconnid(), sqlParamInfo.getSqlId())).orElse(null));
	}

	private void deleteSqlFileTabInfo(SqlFileRequestDTO sqlFileRequestDTO, DataMap customParam) {
		deleteSqlFileTabInfo(sqlFileRequestDTO, "delTab", customParam);
	}

	private void deleteSqlFileTabInfo(SqlFileRequestDTO sqlFileRequestDTO, String mode, DataMap customParam) {
		try{
			int tabLen = customParam.getInt("len");
			
			String viewId = SecurityUtil.userViewId();

			if("delTab-all".equals(mode) || tabLen ==0) {
				sqlFileTabEntityRepository.deleteAllSqlFileTabInfo(sqlFileRequestDTO.getVconnid(), viewId);
			}else {
				SqlFileTabEntity sfte = sqlFileTabEntityRepository.findByVconnidAndViewidAndSqlId(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());

				if("delTab-other".equals(mode)) {
					if(sfte != null) {
						sfte.setPrevSqlId(null);
					}
					sqlFileTabEntityRepository.deleteOtherFileTab(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());
				}else {
					sqlFileTabEntityRepository.deleteTabInfo(sqlFileRequestDTO.getVconnid(), viewId, sqlFileRequestDTO.getSqlId());
				}

				if(sfte != null) {
					sqlFileTabEntityRepository.updatePrevIdByPrevId(sfte.getVconnid(), sfte.getViewid(), sfte.getSqlId(), sfte.getPrevSqlId());
				}
			}

		}catch(Exception e){
			logger.error("deleteSqlFileTabInfo" ,e);
			throw e;
		}
	}
}