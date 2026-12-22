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
		,TABLE_DATA_EXPORT("tool.table_data.export")
		,MULTIPLE_DATABASE_SQLEXECUTE("multiple.database.sqlexecute")
		// SQL 편집기 설정(글꼴, 탭, 화면 표시). 설정 > Editor 설정
		,SQL_EDITOR_SETTING("main.sqleditor.setting");
		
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
