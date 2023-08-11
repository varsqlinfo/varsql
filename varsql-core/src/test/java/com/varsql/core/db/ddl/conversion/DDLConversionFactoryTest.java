package com.varsql.core.db.ddl.conversion;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

import com.varsql.core.db.DBVenderType;

class DDLConversionFactoryTest {

	@Test
	void test() {
		assertNotNull(DDLConversionFactory.getInstance().getConversionType(DBVenderType.SQLSERVER, DBVenderType.MYSQL, "bigint"));
	}

}
