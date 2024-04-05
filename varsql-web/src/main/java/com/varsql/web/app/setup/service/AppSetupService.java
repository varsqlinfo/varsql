package com.varsql.web.app.setup.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import com.varsql.web.dto.setup.SetupConfigDTO;
import com.vartech.common.app.beans.ResponseResult;

@Service
public class AppSetupService{
	private final static Logger logger = LoggerFactory.getLogger(AppSetupService.class);


	public ResponseResult install(SetupConfigDTO setupConfigDTO) {
		System.out.println("setupConfigDTO : "+ setupConfigDTO);
		return null;
	}

}
