package com.varsql.web.app.user.service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.web.dto.user.UserReqeustDTO;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.user.UserInfoRepository;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.crypto.EncryptDecryptException;
import com.daracl.common.utils.DaraclUtils;

import lombok.RequiredArgsConstructor;

/**
 *
 * @FileName  : AdminServiceImpl.java
 * @Date      : 2014. 8. 18.
 * @작성자      : ytkim
 * @변경이력 :
 * @프로그램 설명 :
 */
@Service
@RequiredArgsConstructor
public class JoinServiceImpl{
	private final Logger logger = LoggerFactory.getLogger(JoinServiceImpl.class);

	private final UserInfoRepository userInfoRepository;

	/**
	 * @method  : saveUser
	 * @desc : 사용자 정보 등록.
	 * @author   : ytkim
	 * @date   : 2020. 4. 27.
	 * @param joinForm
	 * @return
	 * @throws EncryptDecryptException
	 */
	public boolean saveUser(UserReqeustDTO joinForm) throws EncryptDecryptException {
		logger.debug("saveUser {} " , DaraclUtils.reflectionToString(joinForm));
		UserEntity entity = joinForm.toEntity();

		entity.setUserRole(AuthorityTypeImpl.GUEST.name());
		entity.setAcceptYn(false);

		userInfoRepository.save(entity);

		return true;
	}

	/**
	 * @method  : idCheck
	 * @desc : id check
	 * @author   : ytkim
	 * @date   : 2020. 4. 27.
	 * @param uid
	 * @return
	 */
	public ResponseResult<ItemResponse<Long>> idCheck(String uid) {
		return VarsqlUtils.getResponseResultItemOne(userInfoRepository.countByUid(uid));
	}

	/**
	 * @method  : emailCheck
	 * @desc : email check
	 * @author   : ytkim
	 * @date   : 2020. 4. 27.
	 * @param uemail
	 * @return
	 */
	/** 같은 이메일을 쓰는 사용자 수 */
	public long emailCount(String uemail) {
		Number count = userInfoRepository.countByUemail(uemail);
		return count == null ? 0 : count.longValue();
	}

	public ResponseResult emailCheck(String uemail) {
		return VarsqlUtils.getResponseResultItemOne(userInfoRepository.countByUemail(uemail));
	}
}