package com.varsql.web.security.repository;


import static org.junit.jupiter.api.Assertions.assertEquals;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.varsql.test.BaseJpaTestCase;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.user.UserRepository;
import com.vartech.common.crypto.EncryptDecryptException;
import com.vartech.common.utils.VartechReflectionUtils;


class UserRepositoryTest extends BaseJpaTestCase{

	@Autowired
    private UserRepository userRepository;

	private UserEntity saveData;
	
	private UserEntity saveEntity;

	@Autowired
	@Qualifier(ResourceConfigConstants.APP_PASSWORD_ENCODER)
	private PasswordEncoder passwordEncoder;
	
	
	@BeforeEach
    public void setUp() {
       // initMocks(this);

		saveData = UserEntity.builder()
                .uname("ytkim")
                .uemail("testtest1@test.com")
                .upw("manager")
                .uid("testtest1")
                .userRole("admin")
                .build();
		
		setRegUpdId(saveData);

		saveEntity = userRepository.save(saveData);
		
        // 이메일
		//Mockito.when(userRepository.findByUemail(email)).thenReturn(userModel);
		// id
		//Mockito.when(userRepository.findByUid(id)).thenReturn(userModel);
    }
	
	@AfterEach
	public void clean () {
		userRepository.delete(saveEntity);
	}

	@Test
	@DisplayName("findByUemail")
	void testFindByUemail() {
        // Run the test
        final UserEntity result = userRepository.findByUemail(saveData.getUemail());
        
        System.out.println(result.getUpw());

        // Verify the results
        assertEquals(saveData.getUemail(), result.getUemail());
	}

	@Test
	void testFindByUid() {
		// Run the test
		final UserEntity result = userRepository.findByUid(saveData.getUid());

		// Verify the results
		assertEquals(saveData.getUid(), result.getUid());
	}

	//@Test
	void testPasswordTest() throws EncryptDecryptException {
		
		// Run the test
		final UserEntity result = userRepository.findByUid(saveData.getUid());
			
		System.out.println(VartechReflectionUtils.reflectionToString(result));
		
		assertEquals(String.format("password match upw : %s; dbSavePw : %s", saveData.getUpw(), result.getUpw()), passwordEncoder.matches(saveData.getUpw(), result.getUpw()));

	}

}
