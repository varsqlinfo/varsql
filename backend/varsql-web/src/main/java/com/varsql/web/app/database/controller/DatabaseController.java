package com.varsql.web.app.database.controller;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.cache.Cache;
import org.springframework.cache.Cache.ValueWrapper;
import org.springframework.cache.CacheManager;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ListResponse;
import com.daracl.common.utils.HttpUtils;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.varsql.core.db.valueobject.BaseObjectInfo;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.sql.SqlExecuteManager;
import com.varsql.web.app.database.service.DatabaseServiceImpl;
import com.varsql.web.app.database.service.PreferencesServiceImpl;
import com.varsql.web.common.cache.CacheInfo;
import com.varsql.web.common.cache.CacheUtils;
import com.varsql.web.constants.HttpParamConstants;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.db.DBConnTabRequestDTO;
import com.varsql.web.dto.db.DBMetadataRequestDTO;
import com.varsql.web.dto.user.PreferencesRequestDTO;
import com.varsql.web.dto.user.UserPermissionInfoDTO;
import com.varsql.web.exception.BlockingUserException;
import com.varsql.web.exception.DatabaseBlockingException;
import com.varsql.web.exception.VarsqlAccessDeniedException;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: DatabaseController.java
* @DESC		: database(SQL 작업 공간) REST API
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 7. 24. 			ytkim			최초작성
*2026. 12. 19.			varsql			REST 전환(/api/databases/{conuid}). 메인 화면(JSP) 데이터는 workspace API 로 제공

*-----------------------------------------------------------------------------
 */
/*
 * conuid 는 경로 변수로 받는다. Spring 의 ModelAttribute 바인딩이 경로 변수도 넣어 주므로
 * 기존 DTO 의 setConuid(로그인 사용자의 DB 정보 조회)가 그대로 동작한다.
 * 요청 값은 기존과 같이 query / form 파라미터로 받는다(DTO, 서비스 로직 유지).
 * conuid 권한 검사는 DatabaseAuthInterceptor 가 한다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}")
@RequiredArgsConstructor
public class DatabaseController {

	private final Logger logger = LoggerFactory.getLogger(DatabaseController.class);

	private final DatabaseServiceImpl databaseServiceImpl;

	private final PreferencesServiceImpl preferencesServiceImpl;

	@Qualifier(ResourceConfigConstants.CACHE_MANAGER)
	private final CacheManager cacheManager;

	private final ObjectMapper objectMapper = new ObjectMapper();

	/**
	 * SQL 작업 공간 진입 정보(기존 database 메인 화면).
	 * 접근 승인 / 사용자 차단 / DB 차단 검사와 접속 이력 저장은 기존과 같다.
	 *
	 * body.item: vname, limitSelectRow, maxExportCount, executionPlan(실행계획 지원 여부), screenConfigInfo(스키마 정보), screenSetting(사용자 화면 설정)
	 */
	@GetMapping({ "", "/workspace" })
	public ResponseResult<?> workspace(PreferencesRequestDTO preferencesInfo, HttpServletRequest req) throws Exception {

		DatabaseInfo databaseinfo = SecurityUtil.loginInfo(req).getDatabaseInfo().get(preferencesInfo.getConuid());

		String vname = databaseinfo.getName();

		if(!SecurityUtil.isAdmin()) {
			List<UserPermissionInfoDTO> permissionList	=databaseServiceImpl.findUserPermission();

			if(permissionList != null) {
				UserPermissionInfoDTO dto = permissionList.get(0);

				if(!dto.isAcceptYn()) { // 접근 수락 되지 않은 사용자 체크
					logger.warn("## Access denied user : {}", SecurityUtil.loginName());
					throw new VarsqlAccessDeniedException("access denied");
				}else if(dto.isBlockYn()) { // 차단된 사용자 체크
					logger.warn("## block user : {}", SecurityUtil.loginName());
					throw new BlockingUserException("block user");
				}

				permissionList.stream().filter(item->{
					if(preferencesInfo.getVconnid().equals(item.getVconnid())) {
						logger.warn("## database blocking user : {}, db : {}", SecurityUtil.loginName(), vname);
						throw new DatabaseBlockingException("database blocking");
					}
					return false;
				}).findAny().orElse(null);
			}
		}

		databaseServiceImpl.insertDbConnectionHistory(preferencesInfo); // 접속 로그.

		Map<String, Object> item = new LinkedHashMap<>();
		item.put("conuid", preferencesInfo.getConuid());
		item.put("vname", vname);
		item.put("type", databaseinfo.getType());
		item.put("limitSelectRow", databaseinfo.getMaxSelectCount());
		item.put("maxExportCount", databaseinfo.getMaxExportCount());
		// 실행계획: DB 종류마다 지원 여부가 다르다(supported: 예상 계획, analyze: 실제 실행 계획)
		com.varsql.core.sql.plan.ExecutionPlan executionPlan = com.varsql.core.db.MetaControlFactory.getDbInstanceFactory(com.varsql.core.db.DBVenderType.getDBType(databaseinfo.getType())).getExecutionPlan();
		item.put("executionPlan", Map.of("supported", executionPlan.isSupported(), "analyze", executionPlan.isAnalyzeSupported()));
		item.put("screenConfigInfo", databaseServiceImpl.schemas(preferencesInfo));
		item.put("screenSetting", toJsonValueMap(preferencesServiceImpl.findMainSettingInfo(preferencesInfo)));

		return ResponseResult.item(item);
	}

	/**
	 * 사용자 설정 값은 JSON 문자열로 저장되어 있다. 기존 화면은 문자열을 그대로 페이지에 넣었으므로
	 * API 는 JSON 으로 파싱해서 내려준다. 파싱할 수 없는 값은 문자열 그대로 둔다.
	 */
	private Map<String, Object> toJsonValueMap(Map<String, String> settingInfo) {
		Map<String, Object> result = new LinkedHashMap<>();
		settingInfo.forEach((key, value) -> {
			try {
				result.put(key, value == null ? null : objectMapper.readTree(value));
			} catch (Exception e) {
				logger.warn("screen setting value is not json key : {}", key);
				result.put(key, value);
			}
		});
		return result;
	}

	/** 서비스 메뉴(객체 유형 목록) */
	@GetMapping("/service-menu")
	public ResponseResult<?> serviceMenu(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		return databaseServiceImpl.serviceMenu(dbMetadataRequestDTO);
	}

	/**
	 * 객체 목록(table, view 등). 파라미터: objectType, objectNames, refresh, lazyLoad, schema ...
	 * refresh + objectNames 이면 캐시된 목록에서 해당 객체만 새 정보로 바꾼다(기존 동작).
	 */
	@GetMapping("/objects")
	public ResponseResult<?> dbObjectList(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		if(dbMetadataRequestDTO.getObjectType() == null || com.varsql.core.db.servicemenu.DBObjectType.getDBObjectType(dbMetadataRequestDTO.getObjectType()) == null) { // unknown object type -> 422
			return com.varsql.web.util.VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "invalid objectType : " + dbMetadataRequestDTO.getObjectType(), com.daracl.common.app.beans.api.ItemResponse.of("objectType"));
		}

		if(dbMetadataRequestDTO.isRefresh()) {
			String cacheKey = CacheUtils.getObjectTypeKey(dbMetadataRequestDTO);
			Cache tableMetaCache = cacheManager.getCache(CacheInfo.CacheType.OBJECT_TYPE_METADATA.getCacheName());

			ValueWrapper value = tableMetaCache.get(cacheKey);

			if(value !=null && dbMetadataRequestDTO.getObjectNames() != null && dbMetadataRequestDTO.getObjectNames().length > 0) {

				ResponseResult<?> objValue = (ResponseResult<?>)value.get();

				ResponseResult<?> result = databaseServiceImpl.dbObjectList(dbMetadataRequestDTO);

				@SuppressWarnings("unchecked")
				List<BaseObjectInfo> resultItems = ((ListResponse<BaseObjectInfo>)result.getBody()).getList();

				HashMap<String , BaseObjectInfo> newItemInfos = new HashMap<String,BaseObjectInfo>();
				resultItems.stream().forEach(item ->{
					newItemInfos.put(item.getName(), item);
				});

				@SuppressWarnings("unchecked")
				ListResponse<BaseObjectInfo> cacheBody = (ListResponse<BaseObjectInfo>)objValue.getBody();
				List<BaseObjectInfo> cacheItems = cacheBody.getList();
				cacheItems = cacheItems.stream().map(item ->{
					if(newItemInfos.containsKey(item.getName())) {
						return newItemInfos.get(item.getName());
					}
					return item;
				}).collect(Collectors.toList());

				// ResponseResult 는 불변이므로 갱신된 목록으로 새 응답을 만들어 캐시에 다시 넣는다(header, pagination, metadata 유지)
				objValue = ResponseResult.of(objValue.getHeader(), ListResponse.of(cacheItems, cacheBody.getPagination(), cacheBody.getMetadata()));

				tableMetaCache.put(cacheKey, objValue);

				return objValue;
			}else {
				tableMetaCache.evict(cacheKey);
			}
		}

		return databaseServiceImpl.dbObjectList(dbMetadataRequestDTO) ;
	}

	/** 객체 메타 정보(컬럼 등). 파라미터: objectType, objectName */
	@GetMapping("/objects/metadata")
	public ResponseResult<?> dbObjectMetadataList(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		if(dbMetadataRequestDTO.getObjectType() == null || com.varsql.core.db.servicemenu.DBObjectType.getDBObjectType(dbMetadataRequestDTO.getObjectType()) == null) { // unknown object type -> 422
			return com.varsql.web.util.VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "invalid objectType : " + dbMetadataRequestDTO.getObjectType(), com.daracl.common.app.beans.api.ItemResponse.of("objectType"));
		}
		return databaseServiceImpl.dbObjectMetadataList(dbMetadataRequestDTO);
	}

	/** 객체 생성 스크립트(DDL). 파라미터: objectType, objectName */
	@GetMapping("/objects/ddl")
	public ResponseResult<?> createDDL(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		if(dbMetadataRequestDTO.getObjectType() == null || com.varsql.core.db.servicemenu.DBObjectType.getDBObjectType(dbMetadataRequestDTO.getObjectType()) == null) { // unknown object type -> 422
			return com.varsql.web.util.VarsqlUtils.failResult(com.daracl.common.constants.ResultStatusCode.DATA_NOT_VALID, null, "invalid objectType : " + dbMetadataRequestDTO.getObjectType(), com.daracl.common.app.beans.api.ItemResponse.of("objectType"));
		}
		return databaseServiceImpl.createDDL(dbMetadataRequestDTO);
	}

	/** DB 정보 */
	@GetMapping("/info")
	public ResponseResult<?> dbInfo(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		return databaseServiceImpl.dbInfo(dbMetadataRequestDTO);
	}

	/** DB 탭 상태 저장. 파라미터: mode(add, del, view, moveTab ...), firstConuid, prevConuid */
	@PutMapping("/tab")
	public ResponseResult<?> connTabInfo(DBConnTabRequestDTO dbConnTabRequestDTO, HttpServletRequest req) throws Exception {
		return databaseServiceImpl.connTabInfo(dbConnTabRequestDTO, HttpUtils.getServletRequestParam(req));
	}

	/** 실행 중인 요청 취소. 파라미터: requid$$ (쉼표로 여러 개) */
	@PostMapping("/requests/cancel")
	public ResponseResult<?> connectionCancel(@RequestParam(value = HttpParamConstants.REQ_UID, required = true) String requestUid) throws Exception {
		String [] reqUid = requestUid.split(",");

		for (int i = 0; i < reqUid.length; i++) {
			SqlExecuteManager.getInstance().cancelStatementInfo(reqUid[i]);
		}

		return VarsqlUtils.getResponseResultItemOne("");
	}
}
