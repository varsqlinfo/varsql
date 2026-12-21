package com.varsql.web.app.user.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.varsql.web.common.service.AbstractService;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.spec.UserSpec;
import com.varsql.web.repository.user.UserInfoRepository;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class UserMainServiceImpl extends AbstractService{
	private final Logger logger = LoggerFactory.getLogger(UserMainServiceImpl.class);

	private final UserInfoRepository userInfoRepository;

	/**
	 *
	 * @Method Name  : selectSearchUserList
	 * @Method 설명 : 사용자 검색.
	 * @작성자   : ytkim
	 * @작성일   : 2017. 11. 29.
	 * @변경이력  :
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectSearchUserList(SearchParameter searchParameter) {
		String keyword = searchParameter.getKeyword();

		// 쪽지 받는 사람 검색: 검색어가 있어야 하고, 고르는 데 필요한 값만 내려준다
		// (이전에는 이메일 / 전화번호 / 권한 등 사용자 정보 전체를 내려줬다)
		List<Map<String, Object>> list = new ArrayList<>();
		if(keyword == null || keyword.isBlank()) {
			return ResponseResult.list(list);
		}

		List<UserEntity> result = userInfoRepository.findAll(
			UserSpec.findUser(keyword)
		);

		for (UserEntity user : result) {
			Map<String, Object> item = new LinkedHashMap<>();
			item.put("viewid", user.getViewid());
			item.put("uid", user.getUid());
			item.put("uname", user.getUname());
			item.put("orgNm", user.getOrgNm());
			item.put("deptNm", user.getDeptNm());
			list.add(item);
		}
		return ResponseResult.list(list);
	}

}