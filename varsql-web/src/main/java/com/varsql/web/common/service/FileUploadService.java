package com.varsql.web.common.service;

import java.io.File;
import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Path;
import java.nio.file.Paths;

import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import com.varsql.core.configuration.Configuration;
import com.varsql.web.dto.file.FileInfo;
import com.varsql.web.exception.FileNotFoundException;
import com.varsql.web.exception.FileUploadException;
import com.vartech.common.utils.FileUtils;

/**
*-----------------------------------------------------------------------------
* @PROJECT	: varsql
* @NAME		: FileUploadService.java
* @DESC		: file upload service
* @AUTHOR	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2018. 7. 24. 			ytkim			최초작성

*-----------------------------------------------------------------------------
 */
@Service
public class FileUploadService {
	private final String uploadRootPath = Configuration.getInstance().getFileUploadPath();
	private final Path fileUploadPath = Paths.get(uploadRootPath).toAbsolutePath()
			.normalize();;

	/**
	 *
	 * @Method Name  : saveFile
	 * @Method 설명 : 파일 저장.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 10. 31.
	 * @변경이력  :
	 * @param url
	 * @return
	 */
	public FileInfo saveFile(String div, String fileContId, MultipartFile mfileInfo, String filePath) throws IllegalStateException, IOException {
		// 파일 원본명
		String fileName = StringUtils.cleanPath(mfileInfo.getOriginalFilename());
		// 파일 존재 확인
		if (mfileInfo.isEmpty()) {
			throw new FileUploadException("File empty" + fileName);
		}

		// 파일 확장자 구하기
		String extension = FileUtils.extension(fileName);

		// 파일명을 UUID 로 생성
		String saveFileName = FileUtils.getSaveFileName(fileName, extension);

		filePath = FileUtils.pathConcat(filePath, saveFileName);

		mfileInfo.transferTo(new File(FileUtils.pathConcat(getRootPath(),filePath)));

		return FileInfo.builder()
				.fileDiv(div)
				.fileContId(fileContId)
				.fileName(saveFileName)
				.orginFileName(fileName)
				.fileSize(mfileInfo.getSize())
				.fileExt(extension)
				.filePath(filePath).build();

	}

	/**
	 *
	 * @Method Name  : loadFileAsResource
	 * @Method 설명 : 파일 resource
	 * @작성자   : ytkim
	 * @작성일   : 2019. 10. 31.
	 * @변경이력  :
	 * @param url
	 * @return
	 */
	public Resource loadFileAsResource(String fileName) throws MalformedURLException {
		Path filePath = this.fileUploadPath.resolve(fileName).normalize();
		Resource resource = new UrlResource(filePath.toUri());
		if (resource.exists()) {
			return resource;
		} else {
			throw new FileNotFoundException("File not found " + fileName);
		}
	}

	/**
	 *
	 * @Method Name  : getUploadFile
	 * @Method 설명 : upload file 얻기
	 * @작성자   : ytkim
	 * @작성일   : 2019. 10. 31.
	 * @변경이력  :
	 * @param url
	 * @return
	 */
	public File getUploadFile(FileInfo fileinfo) throws MalformedURLException {
		Path filePath = this.fileUploadPath.resolve(fileinfo.getFilePath()).normalize();
		return filePath.toFile();
	}

	/**
	 *
	 * @Method Name  : getRootPath
	 * @Method 설명 : get root path 얻기
	 * @작성자   : ytkim
	 * @작성일   : 2019. 10. 31.
	 * @변경이력  :
	 * @param url
	 * @return
	 */
	public String getRootPath () {
		return uploadRootPath;
	}
}