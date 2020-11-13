package com.varsql.web.common.service;

import java.io.File;
import java.io.IOException;
import java.net.MalformedURLException;
import java.nio.file.Path;
import java.nio.file.Paths;

import org.apache.commons.io.FilenameUtils;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import com.varsql.core.configuration.Configuration;
import com.varsql.web.dto.file.FileInfo;
import com.varsql.web.exception.FileNotFoundException;
import com.varsql.web.exception.FileUploadException;
import com.varsql.web.util.VarsqlUtils;

@Service
public class FileUploadService {
	private final String uploadRootPath = Configuration.getInstance().getFileUploadPath(); 
	private final Path fileUploadPath = Paths.get(uploadRootPath).toAbsolutePath()
			.normalize();;

	/**
	 * 파일 저장
	 * 
	 * @param fileContId
	 * @param div
	 * @param file       file
	 * @param filePath   filePath
	 * @return String
	 * @throws IOException 
	 * @throws IllegalStateException 
	 */
	public FileInfo saveFile(String div, String fileContId, MultipartFile mfileInfo, String filePath) throws IllegalStateException, IOException {
		// 파일 원본명
		String fileName = StringUtils.cleanPath(mfileInfo.getOriginalFilename());
		// 파일 존재 확인
		if (mfileInfo.isEmpty()) {
			throw new FileUploadException("File empty" + fileName);
		}

		// 파일 확장자 구하기
		String extension = FilenameUtils.getExtension(fileName);

		// 파일명을 UUID 로 생성
		String saveFileName = VarsqlUtils.generateUUID() + "." + extension;
		String uploadDir = uploadRootPath+filePath; 

		mfileInfo.transferTo(new File(uploadDir, saveFileName));

		return FileInfo.builder()
				.fileDiv(div)
				.fileContId(fileContId)
				.fileName(saveFileName)
				.orginFileName(fileName)
				.fileSize(mfileInfo.getSize())
				.fileExt(extension)
				.filePath(uploadDir).build();

	}

	/**
	 * 파일 조회
	 * 
	 * @param fileName fileName
	 * @return Resource
	 * @throws MalformedURLException 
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
}