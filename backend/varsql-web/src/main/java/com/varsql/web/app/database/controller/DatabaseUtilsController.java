package com.varsql.web.app.database.controller;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Map.Entry;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ResponseHeader;
import com.varsql.core.common.template.UserTemplateFactory;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.core.connection.ConnectionInfoManager;
import com.varsql.core.db.DBVenderType;
import com.varsql.core.db.MetaControlBean;
import com.varsql.core.db.MetaControlFactory;
import com.varsql.core.db.meta.ForeignKeyMeta;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.core.db.valueobject.DatabaseParamInfo;
import com.varsql.core.sql.DDLTemplateCode;
import com.varsql.core.sql.template.DDLTemplateFactory;
import com.varsql.web.app.database.service.PreferencesServiceImpl;
import com.varsql.web.common.i18n.ServerMessages;
import com.varsql.web.common.service.UserCommonService;
import com.varsql.web.constants.PreferencesConstants;
import com.varsql.web.dto.db.DBMetadataRequestDTO;
import com.varsql.web.dto.user.PreferencesRequestDTO;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * DB 유틸(테이블 생성, 여러 DB sql 실행, DDL 변환, 컬럼 검색) REST API.
 *
 * 2026. 12. 19. varsql REST 전환(/api/databases/{conuid}/utils).
 * genTable, diff 는 데이터 없이 화면만 그리던 JSP 라 React 화면으로 대체한다.
 */
@RestController
@RequestMapping("/api/databases/{conuid}/utils")
@RequiredArgsConstructor
public class DatabaseUtilsController {

	private final UserCommonService userCommonService;

	private final PreferencesServiceImpl preferencesServiceImpl;

	/** 테이블 생성 sql 템플릿. 파라미터: dbType, templateType */
	@GetMapping("/sql-template")
	public ResponseResult<?> sqlTemplate(@RequestParam(value = "dbType", required = true) String dbType
			, @RequestParam(value = "templateType", required = true) String templateType) throws Exception {
		return VarsqlUtils.getResponseResultItemOne(DDLTemplateFactory.getInstance().getTemplate(DBVenderType.getDBType(dbType), DDLTemplateCode.TABLE.create));
	}

	/**
	 * 여러 DB sql 실행 화면 정보.
	 * body.item: dblist(conuid, type, name), settingInfo(저장 설정, 없으면 "{}")
	 */
	@GetMapping("/multi-db-sql-execute")
	public ResponseResult<?> multiDbSqlExecute(PreferencesRequestDTO preferencesInfo) throws Exception {
		List<Map<String, Object>> dblist = new ArrayList<>();
		for (Entry<String, DatabaseInfo> entry : userCommonService.reloadDatabaseList().entrySet()) {
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("conuid", entry.getKey());
			item.put("type", entry.getValue().getType());
			item.put("name", entry.getValue().getName());
			dblist.add(item);
		}

		preferencesInfo.setPrefKey(PreferencesConstants.PREFKEY.MULTIPLE_DATABASE_SQLEXECUTE.key());

		Map<String, Object> result = new LinkedHashMap<>();
		result.put("dblist", dblist);
		result.put("settingInfo", preferencesServiceImpl.selectPreferencesInfo(preferencesInfo, true));
		return ResponseResult.item(result);
	}

	/** DDL 변환 화면 정보. body.item: currentSchemaName, schemaList, dbTypeList */
	@GetMapping("/table-ddl-convert")
	public ResponseResult<?> tableDDLConvert(@PathVariable("conuid") String conuid) throws Exception {
		Map<String, Object> result = schemaInfo(conuid);
		result.put("dbTypeList", DBVenderType.values());
		return ResponseResult.item(result);
	}

	/** 컬럼 검색 화면 정보. body.item: currentSchemaName, schemaList */
	@GetMapping("/table-column-search")
	public ResponseResult<?> tableColumnSearch(@PathVariable("conuid") String conuid) throws Exception {
		return ResponseResult.item(schemaInfo(conuid));
	}

	/** ERD 보기 화면 정보. body.item: currentSchemaName, schemaList */
	@GetMapping("/erd")
	public ResponseResult<?> erd(@PathVariable("conuid") String conuid) throws Exception {
		return ResponseResult.item(schemaInfo(conuid));
	}

	/**
	 * ERD 관계(FK). 파라미터: schema(없으면 기본 스키마).
	 * body.list: fkName, fkTable, fkColumn, pkSchema, pkTable, pkColumn, keySeq (컬럼 하나가 한 줄)
	 */
	@GetMapping("/erd/relations")
	public ResponseResult<?> erdRelations(DBMetadataRequestDTO dbMetadataRequestDTO) throws Exception {
		return VarsqlUtils.getResponseResultItemList(ForeignKeyMeta.getForeignKeys(dbMetadataRequestDTO));
	}

	/** 현재 스키마와 스키마(또는 database) 목록. 기존 화면과 같이 스키마 보기 권한이 없으면 schemaInfo 만 빈 값으로 둔다 */
	private Map<String, Object> schemaInfo(String conuid) throws Exception {
		Map<String, Object> result = new LinkedHashMap<>();

		DatabaseParamInfo dpi = new DatabaseParamInfo(SecurityUtil.userDBInfo(conuid));

		result.put("currentSchemaName", ConnectionInfoManager.getInstance().getConnectionInfo(dpi.getVconnid()).getSchema());

		if(SecurityUtil.isSchemaView(dpi)) {
			MetaControlBean dbMetaEnum= MetaControlFactory.getDbInstanceFactory(dpi.getDbType());

			DBVenderType venderType = DBVenderType.getDBType(dpi.getType());

			if(venderType.isUseDatabaseName()) {
				result.put("schemaList", dbMetaEnum.getDatabases(dpi));
			}else {
				result.put("schemaList", dbMetaEnum.getSchemas(dpi));
			}
		}else {
			result.put("schemaInfo", "");
		}
		return result;
	}

	/**
	 * 사용자 템플릿(JEXL) 실행 : 객체 메뉴 코드 생성, 텍스트 변환, 설정 화면 미리보기.
	 * body(JSON) : template(템플릿), data(템플릿 변수. table / columns, datas / items …), trim(앞뒤 공백 제거, 기본 false)
	 * 성공 : body.item = 결과. 템플릿 오류 : header.resultCode = EC_TEMPLATE_CONFIGURATION, resultMessage = 오류 위치와 내용
	 */
	@PostMapping("/template-render")
	public ResponseResult<?> templateRender(@RequestBody Map<String, Object> body) {
		Object template = body.get("template");
		Object data = body.get("data");
		@SuppressWarnings("unchecked")
		Map<String, Object> vars = data instanceof Map<?, ?> ? (Map<String, Object>) data : Map.of();
		try {
			String result = UserTemplateFactory.getInstance().render(template == null ? "" : String.valueOf(template), vars);
			return ResponseResult.item(Boolean.TRUE.equals(body.get("trim")) ? result.strip() : result);
		} catch (VarsqlRuntimeException e) {
			// 사용자가 쓴 템플릿 오류라 오류 로그(DB)에 남기지 않고 메시지만 돌려준다
			// 문구는 요청 언어(nl/messages 의 template.error.*), 키가 없으면 한국어 기본 문구
			return ResponseResult.of(ResponseHeader.builder().resultCode(e.getErrorCode()).messageCode(e.getMessageKey())
					.resultMessage(ServerMessages.getOrDefault(e.getMessageKey(), e.getErrorMessage(), e.getMessageArgs())).build(), null);
		}
	}
}
