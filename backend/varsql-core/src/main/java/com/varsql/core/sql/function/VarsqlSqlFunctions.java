package com.varsql.core.sql.function;

import com.daracl.common.utils.DaraclUtils;
import com.daracl.sql.dynamic.function.DynamicSqlFunction;
import com.varsql.core.common.util.VarsqlDateUtils;

/**
 * 동적 SQL 에서 {{@fn:이름(인수)}} 로 호출하는 함수(varhub AppSqlFunctions 와 같은 방식).
 * 예전 #{fn=uuid} / #{fn=currentDate} / #{fn=currentDateTime} 을 대신한다.
 * public 메서드는 모두 함수로 등록되므로(이름은 메서드 이름) 무상태이고 SQL 에서 호출해도 안전한 것만 둔다.
 *
 * <pre>insert into t (id, reg_dt) values ({{@fn:uuid()}}, {{@fn:currentDateTime()}})</pre>
 */
@DynamicSqlFunction
public class VarsqlSqlFunctions {

	/** 새 UUID */
	public String uuid() {
		return DaraclUtils.generateUUID();
	}

	/** 현재 날짜 */
	public String currentDate() {
		return VarsqlDateUtils.currentDateFormat();
	}

	/** 현재 일시 */
	public String currentDateTime() {
		return VarsqlDateUtils.currentDateTimeFormat();
	}
}
