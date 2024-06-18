package com.varsql.core.changeset;

import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import com.varsql.core.configuration.Configuration;

class DatabaseChangeExecutorTest {

	@Test
	void changeApplyTest() {
		
		boolean success = false; 
		
		try {
			String configPath = "c:/zzz/aavarsql11";
			System.setProperty("com.varsql.resource.root", configPath);
			DatabaseChangeExecutor dce = new DatabaseChangeExecutor(Configuration.getInstance().getVarsqlDB(), false);
			
			dce.changeApply();
			
			success = true; 
		} catch (Exception e) {
			success = false; 
			e.printStackTrace();
		}
		
		assertTrue(success,"change set apply fail");
	}

}
