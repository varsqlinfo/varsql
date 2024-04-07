package com.varsql.web.repository.user;

import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import com.varsql.test.BaseJpaTestCase;
import com.varsql.web.dto.user.UserPermissionInfoDTO;
import com.varsql.web.model.entity.db.DBBlockingUserEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.db.DBBlockingUserEntityRepository;

class UserInfoRepositoryTest extends BaseJpaTestCase{
	
	@Autowired
	DBBlockingUserEntityRepository  dbBlockingUserEntityRepository;
	
	@Autowired
	UserInfoRepository userInfoRepository;
	
	final String uid = "000001"; 
	final String uid2 = "000002"; 
	
	
	UserEntity saveEntity1;
	UserEntity saveEntity2;
	
	@BeforeEach
	public void initBefore() {
		
		DBBlockingUserEntity dbBlockingUserEntity = DBBlockingUserEntity.builder()
		.viewid(uid)
		.vconnid("00001")
		.build();
		
		setRegId(dbBlockingUserEntity);
		
		dbBlockingUserEntityRepository.save(dbBlockingUserEntity);
		
		UserEntity userEntity= UserEntity.builder()
		.uid(uid)
		.uname("uanme")
		.upw("upw")
		.acceptYn(true)
		.blockYn(false)
		.deptNm("deptNm")
		.description("description")
		.build();
		
		List<UserEntity> users = new ArrayList<>();
		
		setRegUpdId(userEntity);
		
		saveEntity1=userInfoRepository.save(userEntity);
		
		UserEntity userEntity2= UserEntity.builder()
				.uid(uid2)
				.uname("uanme2")
				.upw("upw2")
				.acceptYn(true)
				.blockYn(false)
				.deptNm("deptNm2")
				.description("description2")
				.build();
		
		setRegUpdId(userEntity2);
		saveEntity2= userInfoRepository.save(userEntity2);
		
	}

	
	@Test
	@DisplayName("permission join test")
	void test() {
		List<UserPermissionInfoDTO> permissionList = userInfoRepository.findPermissionInfo(saveEntity1.getViewid());
		
		assertTrue(permissionList.size() > 0, "size : "+ permissionList.size() );
	}
	
	@Test
	@DisplayName("permission left outer join test")
	void test2() {
		List<UserPermissionInfoDTO> permissionList = userInfoRepository.findPermissionInfo(saveEntity2.getViewid());
		
		permissionList.forEach(item->{
			assertNull(item.getVconnid());
		});
	}

}
