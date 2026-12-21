package com.varsql.web.model.entity.app;

import java.util.HashMap;
import java.util.Map;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Transient;

import org.hibernate.annotations.DynamicUpdate;

import com.varsql.web.model.entity.FileBaseEntity;

import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@DynamicUpdate
@NoArgsConstructor
@Entity
@Table(name = FileInfoEntity._TB_NAME)
public class FileInfoEntity extends FileBaseEntity {
	private static final long serialVersionUID = 1L;

	public static final String _TB_NAME = "VTFILE";

	@Id
	@Column(name = "FILE_ID")
	private String fileId;

	@Column(name = "FILE_DIV")
	private String fileDiv;

	@Column(name = "FILE_CONT_ID")
	private String fileContId;
	
	@Column(name ="FILE_FIELD_NAME")
	private String fileFieldName; 

	@Column(name = "CONT_GROUP_ID")
	private String contGroupId;
	
	@Transient
	private Map customInfo;

	@Builder
	public FileInfoEntity(String fileId, String fileDiv, String fileContId, String fileFieldName, String fileName,
			String filePath, String fileExt, long fileSize, String contGroupId, Map customInfo) {
		setFileId(fileId);
		setFileDiv(fileDiv);
		setFileContId(fileContId);
		setFileFieldName(fileFieldName);
		setFileName(fileName);
		setFilePath(filePath);
		setFileExt(fileExt);
		setFileSize(fileSize);
		setContGroupId(contGroupId);
		setCustomInfo(customInfo);
	}

	public static final String FILE_ID = "fileId";

	public static final String FILE_DIV = "fileDiv";

	public static final String FILE_CONT_ID = "fileContId";
	
	public static final String CONT_GROUP_ID = "contGroupId";

	public static final String FILE_SIZE = "fileSize";
	
	public final static String FILE_FIELD_NAME="fileFieldName";
	
	public void addCustomInfo(String key, Object val) {
		if(customInfo == null) {
			customInfo = new HashMap();
		}
		
		customInfo.put(key, val);
	}
}
