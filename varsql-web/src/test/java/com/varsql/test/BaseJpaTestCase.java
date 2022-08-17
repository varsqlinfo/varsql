package com.varsql.test;

import javax.transaction.Transactional;

import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.web.config.EnableSpringDataWebSupport;
import org.springframework.test.context.ContextConfiguration;
import org.springframework.test.context.junit.jupiter.SpringExtension;

import com.varsql.web.VarsqlApplication;

@ContextConfiguration
@ExtendWith(SpringExtension.class)
@Transactional
@SpringBootTest(
	classes = VarsqlApplication.class
	,webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT
)
@AutoConfigureMockMvc
@EnableSpringDataWebSupport
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)	// 메모리 db 비활성화
public abstract class BaseJpaTestCase extends BaseTestCase{
	
}

