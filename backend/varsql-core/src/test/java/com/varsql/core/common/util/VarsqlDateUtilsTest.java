package com.varsql.core.common.util;


import java.io.IOException;
import java.util.Date;

import org.junit.jupiter.api.Test;

import com.varsql.core.common.constants.VarsqlConstants;

class VarsqlDateUtilsTest {

	@Test
	void test() {
		
		int diffInfo = VarsqlDateUtils.dateDiff(new Date(), VarsqlDateUtils.calcDate(25, VarsqlDateUtils.DateCheckType.HOUR), VarsqlDateUtils.DateCheckType.DAY);
		
		System.out.println("diffInfo : "+ diffInfo);
		
	}
	
	@Test
	void test2() {
		
		String date = VarsqlDateUtils.calcDateFormat(-7, VarsqlDateUtils.DateCheckType.DAY, VarsqlConstants.DATE_FORMAT);
		
		System.out.println("diffInfo : "+ date);
		
	}

}
