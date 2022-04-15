package com.varsql.web.common.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.user.UserInfoRepository;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.constants.RequestResultCode;
import com.vartech.common.crypto.password.PasswordUtil;

@Service
public class UserCommonService {
	private final Logger logger = LoggerFactory.getLogger(UserCommonService.class);
	
	private UserInfoRepository userInfoRepository; 

	public ResponseResult resetPassword(String uid, String uemail) {
		
		logger.debug("resetPassword uid :{}, uemail:{} ", uid, uemail);
		
		UserEntity userInfo= userInfoRepository.findByUid(uid);
		
		if(!userInfo.getUemail().equals(uemail)) {
			return VarsqlUtils.getResponseResultItemOne(RequestResultCode.NOT_FOUND);
		}

		String hashStr = PasswordUtil.generateHash(userInfo.getViewid());
		
		
		
		return VarsqlUtils.getResponseResultItemOne(1);
	}

	
}
