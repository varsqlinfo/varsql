package com.varsql.web.constants;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: PreferencesConstants.java
* @DESC		: 환결설정 정보  key interface
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
* 2017. 8. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
public interface PreferencesConstants {
	enum PREFKEY{
		MAIN_SETTING("main.database.setting")
		,TABLE_EXPORT("tool.table.export")
		,CONVERT_TEXT("main.converttext.sqleditor")
		,CONTEXTMENU_SERVICEOBJECT("main.contextmenu.serviceobject")
		// 개인 코드 생성 템플릿을 VTCODE_TEMPLATE 에 저장했다는 표시(Y). 있으면 예전 값(main.contextmenu.serviceobject)을 읽지 않는다
		,CONTEXTMENU_MIGRATED("main.contextmenu.migrated")
		,TABLE_DATA_EXPORT("tool.table_data.export")
		,MULTIPLE_DATABASE_SQLEXECUTE("multiple.database.sqlexecute")
		// SQL 편집기 설정(글꼴, 탭, 화면 표시). 설정 > Editor 설정
		,SQL_EDITOR_SETTING("main.sqleditor.setting")
		// SQL 포맷 설정(키워드 대소문자, 들여쓰기, 쉼표 위치 등). 설정 > SQL 포맷 설정
		,SQL_FORMAT_SETTING("main.sqlformat.setting")
		// SQL 편집기 단축키(실행, 포맷, 저장 등). 설정 > 단축키 설정
		,SQL_EDITOR_SHORTCUT("main.sqleditor.shortcut");
		
		String prefKey; 
		
		PREFKEY(String key){
			this.prefKey = key;
		}
		
		public String key(){
			return prefKey; 
		}
		@Override
		public String toString() {
			return this.prefKey+"";
		}
	}
}
