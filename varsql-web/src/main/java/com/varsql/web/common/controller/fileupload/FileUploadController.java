package com.varsql.web.common.controller.fileupload;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestMethod;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseBody;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.configuration.Configuration;
import com.varsql.web.common.controller.AbstractController;
import com.varsql.web.common.service.FileUploadService;
import com.varsql.web.dto.file.FileInfo;
import com.varsql.web.util.VarsqlUtils;
import com.vartech.common.app.beans.ResponseResult;
import com.vartech.common.utils.DateUtils;



/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: FileUploadController.java
* @DESC		: file upload controller
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 7. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Controller
@RequestMapping("/file")
public class FileUploadController extends AbstractController {

	/** The Constant logger. */
	private final Logger logger = LoggerFactory.getLogger(FileUploadController.class);

	String fileUploadPath = Configuration.getInstance().getFileUploadPath();
	
	@Autowired
	private FileUploadService fileUploadService; 

	/**
	 *
	 * @Method Name  : fileUpload
	 * @Method 설명 : unit file upload
	 * @작성자   : ytkim
	 * @작성일   : 2019. 11. 29.
	 * @변경이력  :
	 * @param uploadfile
	 * @return
	 * @throws IOException
	 */
	@RequestMapping(value="/upload", method=RequestMethod.POST)
	public @ResponseBody ResponseResult fileUpload(
			@RequestParam(name = "div", required = true) String div
    		, @RequestParam(name="fileContId" , defaultValue = "") String paramFileContId 
    		, MultipartHttpServletRequest mtfRequest
			) throws IOException {
		logger.debug("file upload!");

		ResponseResult result = new ResponseResult();
		
		String fileContId;
		if(paramFileContId != null && !"".equals(paramFileContId)) {
			fileContId = paramFileContId;
			result.setItemOne(fileContId);
		}else {
			fileContId = VarsqlUtils.generateUUID();
		}
		
		Iterator<String> fileNameIter = mtfRequest.getFileNames(); 
		
		List<FileInfo> uploadFiles = new ArrayList<FileInfo>();
		
		
		  // 파일 날짜별(yyyyMMdd) 로 생성 하기
        // 업무 구분 + 날짜별 디렉토리 위치
        String filePath = File.separator + div + File.separator + DateUtils.getCurrentDate("yyyyMMdd");

		while(fileNameIter.hasNext()) {
    		String fileFieldName  = fileNameIter.next();
    		
    		List<MultipartFile> files = mtfRequest.getFiles(fileFieldName);
    		
    		if(files.size() > 0) {
    			files.forEach(file ->{
    				if(!file.isEmpty()) {
    					try {
							uploadFiles.add(uploadFile(file, div, fileContId, filePath));
						} catch (IllegalStateException | IOException e) {
							// TODO Auto-generated catch block
							e.printStackTrace();
						}
    				}
    			});
    		}
    	}
    	
        if(uploadFiles.size() > 0) {
        	result.setItemList(uploadFiles);
    	}else {
    		result.setResultCode(VarsqlAppCode.COMM_FILE_EMPTY.code());
    		result.setMessage("select file");
    	}

        return result;
	}

	private FileInfo uploadFile(MultipartFile file, String div, String fileContId, String filePath) throws IllegalStateException, IOException {
        return  fileUploadService.saveFile(div, fileContId, file, filePath);
	}
}
