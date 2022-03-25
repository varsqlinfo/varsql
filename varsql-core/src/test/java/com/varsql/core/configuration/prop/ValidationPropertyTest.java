package com.varsql.core.configuration.prop;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;

class ValidationPropertyTest {

	@Test
	void test() {
		assertEquals(ValidationProperty.getInstance().validationQuery(DBVenderType.MYSQL.name()), "select 1");
	}

}
