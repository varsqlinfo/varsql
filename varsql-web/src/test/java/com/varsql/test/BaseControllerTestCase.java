package com.varsql.test;

import java.io.OutputStream;
import java.io.Writer;
import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.TestInstance;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.CsrfRequestPostProcessor;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.UserRequestPostProcessor;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.ResultHandler;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.result.StatusResultMatchers;

import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.web.security.Authority;
import com.varsql.web.security.User;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
public abstract class BaseControllerTestCase {
	
	protected User user;
	
	@BeforeAll
    void setup() {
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


}
