package com.varsql.core.configuration;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class PreferencesDataFactoryTest {

	@Test
	void test() {
		assertNotNull(PreferencesDataFactory.getInstance().getDefaultValue("main.contextmenu.serviceobject"));
	}

}
