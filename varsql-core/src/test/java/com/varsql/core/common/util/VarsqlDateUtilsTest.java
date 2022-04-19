package com.varsql.core.common.util;


import java.io.IOException;
import java.util.Date;

import org.junit.jupiter.api.Test;

class VarsqlDateUtilsTest {

	@Test
	void test() {
		
		int diffInfo = VarsqlDateUtils.dateDiff(new Date(), VarsqlDateUtils.calcDate(25, VarsqlDateUtils.DateCheckType.HOUR), VarsqlDateUtils.DateCheckType.DAY);
		
		System.out.println("diffInfo : "+ diffInfo);
		
	}

}
