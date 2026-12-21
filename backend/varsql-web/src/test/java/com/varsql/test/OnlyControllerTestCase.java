package com.varsql.test;

import java.io.OutputStream;
import java.io.Writer;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.OverrideAutoConfiguration;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.CsrfRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.ResultHandler;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.result.StatusResultMatchers;

import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.test.configuration.JPATestConfigurer;
import com.varsql.test.configuration.VarsqlWebMvcTestConfigurer;
import com.varsql.web.configuration.ApplicationContextProvider;
import com.varsql.web.configuration.scheduler.SchedulerCondition;
import com.varsql.web.security.Authority;
import com.varsql.web.security.User;

@ActiveProfiles("test")
@SpringBootTest(properties = "classpath:application-test.properties", classes= {
	VarsqlWebMvcTestConfigurer.class, JPATestConfigurer.class // Spring Data 3: LAZY 부트스트랩에서도 커스텀 구현 fragment 에 EntityManager 필요
})
@AutoConfigureMockMvc
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
/*
@OverrideAutoConfiguration과 @ImportAutoConfiguration 어노테이션의 조합으로 현재 내 프로젝트의 모든 빈들을 
auto-configuration 하는 게 아니라, 특정 빈만 auto-configuration이 가능하도록 해준다.
*/
@OverrideAutoConfiguration(enabled = false) 
public abstract class OnlyControllerTestCase extends BaseTestCase {
	
	static {
		System.setProperty("jakarta.persistence.validation.mode", "none");
	}
	
	@Autowired
	public ApplicationContext applicationContext;
	
	protected User user;
	
	@BeforeAll
    void setup() {
		new ApplicationContextProvider().setApplicationContext(applicationContext);
		
        user = new User();
        
        user.setViewid("0001");
        user.setUsername("tester");
        user.setPassword("111");
        
        List<Authority> userAuth = new ArrayList();
        Authority auth = new Authority();
        auth.setName(AuthorityTypeImpl.ADMIN.name());
        auth.setPriority(AuthorityTypeImpl.ADMIN.getPriority());
        userAuth.add(auth);
        user.setAuthorities(userAuth);
				//해결책 2. 단계
    }
	
	public MockHttpServletRequestBuilder get(String url) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(url);
	}
	
	public MockHttpServletRequestBuilder get(String url, Object ...uriVars) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get(url, uriVars);
	}
	
	public MockHttpServletRequestBuilder post(String url) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url);
	}
	
	public MockHttpServletRequestBuilder post(String url, Object ...uriVars) {
		return org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(url, uriVars);
	}
	
	public ResultHandler print() {
		return org.springframework.test.web.servlet.result.MockMvcResultHandlers.print();
	}
	
	public ResultHandler print(OutputStream stream) {
		return org.springframework.test.web.servlet.result.MockMvcResultHandlers.print(stream);
	}
	
	public ResultHandler print(Writer writer) {
		return org.springframework.test.web.servlet.result.MockMvcResultHandlers.print(writer);
	}
	
	public StatusResultMatchers status() {
		return org.springframework.test.web.servlet.result.MockMvcResultMatchers.status();
	}
	public CsrfRequestPostProcessor csrf() {
		return SecurityMockMvcRequestPostProcessors.csrf();
	}
	
	public RequestPostProcessor user(User user) {
		return org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user(user);
	}

	public MockHttpServletRequestBuilder getCsrfAuth(String url, Object ...uriVars) {
		return get(url,uriVars).with(csrf()).with(user(user));		
	}
	
	public MockHttpServletRequestBuilder postCsrfAuth(String url, Object ...uriVars) {
		return post(url,uriVars).with(csrf()).with(user(user));		
	}
	

}
