package com.varsql.web.app.admin.service;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.stereotype.Service;

import com.varsql.web.common.service.AbstractService;
import com.varsql.web.model.entity.app.ExceptionLogEntity;
import com.varsql.web.repository.spec.ExceptionLogSpec;
import com.varsql.web.repository.sql.SqlExceptionLogEntityRepository;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.SearchParameter;

import lombok.RequiredArgsConstructor;

/**
 * -----------------------------------------------------------------------------
* @fileName		: ErrorLogServiceImpl.java
* @desc		: error log service
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
@RequiredArgsConstructor
public class ErrorLogServiceImpl  extends AbstractService{
	private final Logger logger = LoggerFactory.getLogger(ErrorLogServiceImpl.class);

	private final SqlExceptionLogEntityRepository sqlExceptionLogEntityRepository;

	/**
	 * @method  : selectErrorList
	 * @desc : error list
	 * @author   : ytkim
	 * @date   : 2020. 4. 24.
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectErrorList(SearchParameter searchParameter) {
		Page<ExceptionLogEntity> result = sqlExceptionLogEntityRepository.findAll(
			ExceptionLogSpec.searchField(searchParameter)
			, VarsqlUtils.convertSearchInfoToPage(searchParameter)
		);

		return VarsqlUtils.getResponseResult(result, searchParameter);
	}
}