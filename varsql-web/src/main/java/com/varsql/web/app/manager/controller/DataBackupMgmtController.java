package com.varsql.web.app.manager.controller;

import javax.servlet.http.HttpServletRequest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;

import com.varsql.web.app.manager.service.DataBackupMgmtServiceImpl;
import com.varsql.web.common.controller.AbstractController;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.app.beans.SearchParameter;
import com.vartech.common.utils.HttpUtils;



/**
 * data backup 
* 
* @fileName	: DataBackupMgmtController.java
* @author	: ytkim
 */
@Controller
@RequestMapping("/manager/dataBackup")
public class DataBackupMgmtController extends AbstractController {

	private final Logger logger = LoggerFactory.getLogger(DataBackupMgmtController.class);

	@Autowired
	private DataBackupMgmtServiceImpl dataBackupMgmtServiceImpl;
	
	/**
	 * backup list
	 *
	 * @method : userList
	 * @param req
	 * @return
	 * @throws Exception
	 */
	@PostMapping("/list")
	public @ResponseBody ResponseResult userList(HttpServletRequest req) throws Exception {
		SearchParameter searchParameter = HttpUtils.getSearchParameter(req);

		return dataBackupMgmtServiceImpl.findDataBackupJobList(searchParameter);
	}
	
	@PostMapping("/dataObjectList")
	public @ResponseBody ResponseResult dataObjectList(@RequestParam(value = "vconnid", required = true) String vconnid, HttpServletRequest req) throws Exception {
		return dataBackupMgmtServiceImpl.dataObjectList(vconnid);
	}

	/**
	 * job 상세보기.
	 *
	 * @method : detail
	 * @param viewid
	 * @return
	 * @throws Exception
	 */
	@PostMapping("/detail")
	public @ResponseBody ResponseResult detail(@RequestParam(value = "name", required = true )  String jobName
			,@RequestParam(value = "group", required = true )  String jobGroup
			,@RequestParam(value = "type", required = true )  String type) throws Exception {
		return dataBackupMgmtServiceImpl.findDetailInfo(jobName, jobGroup, type);
	}
	
}
