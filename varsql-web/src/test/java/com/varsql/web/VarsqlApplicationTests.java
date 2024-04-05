package com.varsql.web;

import javax.transaction.Transactional;

import org.junit.Test;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
@SpringBootTest(
	classes = VarsqlApplication.class
)

@Transactional
@AutoConfigureMockMvc
public class VarsqlApplicationTests {
	@Test
	public void contextLoads() {
	}
}
