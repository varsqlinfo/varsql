package com.varsql.core.db.meta;

import java.util.Map;

import com.daracl.common.utils.StringUtils;
import com.fasterxml.jackson.annotation.JsonIgnore;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.ToString;

@Getter
@AllArgsConstructor
@Builder
@ToString
public class DBVersionInfo {
	private String version;
	private boolean defultFlag;
	
	private int major;
	private int minor;
	private int patch;

	/**
	 * 이 DB(버전)에 접속할 때 항상 주는 드라이버 속성. 커넥션 풀 · 메타 조회 · 연결 확인에 모두 들어간다.
	 * 접속 정보의 커넥션 옵션에 같은 키가 있으면 그 값이 우선한다. DB 별 값은 각 DB 의 DBMeta(db/ext) 에서 정한다
	 */
	@JsonIgnore
	private Map<String, String> defaultConnectionOptions;

	/** 메타 조회용 커넥션에만 주는 드라이버 속성(SQL 실행용 커넥션에는 주지 않는다) */
	@JsonIgnore
	private Map<String, String> metaConnectionOptions;
	
	public static DBVersionInfoBuilder builder(int major, int minor, int patch) {
        return new CustomDBVersionInfoBuilder().major(major).minor(minor).patch(patch);
    }
		
	private static class CustomDBVersionInfoBuilder extends DBVersionInfoBuilder {

		@Override
        public DBVersionInfo build() {
        	
        	if(StringUtils.isBlank(super.version)) {
        		version(String.format("%d.%d.%d", super.major, super.minor, super.patch));
        	}
           
            return super.build();
        }
    }
	
}