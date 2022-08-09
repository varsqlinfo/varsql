package com.varsql.test;

import com.varsql.core.configuration.Constants;

public abstract class BaseTestCase {
	static {
		System.setProperty(Constants.CONFIG_PROPERTY_KEY, "C:/zzz/resources/");
	}
}
