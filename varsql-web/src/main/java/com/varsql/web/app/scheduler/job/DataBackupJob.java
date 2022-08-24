package com.varsql.web.app.scheduler.job;
import org.quartz.JobExecutionContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

import com.varsql.core.common.beans.ProgressInfo;
import com.varsql.core.common.util.SecurityUtil;
import com.varsql.core.db.valueobject.DatabaseInfo;
import com.varsql.web.app.database.service.ExportServiceImpl;
import com.varsql.web.app.scheduler.bean.VarsqlJobBean;
import com.varsql.web.constants.UploadFileType;
import com.varsql.web.dto.DataExportVO;
import com.varsql.web.dto.JobResultVO;
import com.varsql.web.dto.scheduler.JobScheduleVO;
import com.varsql.web.model.entity.app.FileInfoEntity;
import com.vartech.common.utils.VartechUtils;

@Component
public class DataBackupJob extends VarsqlJobBean {
	private final Logger logger = LoggerFactory.getLogger(DataBackupJob.class);
	
	@Autowired
	private ExportServiceImpl exportServiceImpl; 

	@Override
	public JobResultVO doExecute(JobExecutionContext context, JobScheduleVO jsv) throws Exception {
		DataExportVO dataExportVO = VartechUtils.jsonStringToObject(jsv.getJobData(), DataExportVO.class);
		
		logger.debug("## data backup start : {}", dataExportVO);
		
		
		//dataExportVO.setCharset();
		

//		DatabaseInfo databaseInfo = SecurityUtil.loginInfo().getDatabaseInfo().get(dataExportVO.getConuid());
//		
//		ProgressInfo progressInfo = new ProgressInfo();
//
//		FileInfoEntity fie = exportServiceImpl.exportTableData(dataExportVO, UploadFileType.EXPORT, progressInfo, databaseInfo);
		
		
		
		
		
		logger.debug("## data backup  ## ");
		
		return JobResultVO.builder().build(); 
	}
}