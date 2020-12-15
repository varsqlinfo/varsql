package com.varsql.web.model.entity.app;
import javax.persistence.Column;
import javax.persistence.Entity;
import javax.persistence.GeneratedValue;
import javax.persistence.Id;
import javax.persistence.Table;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.GenericGenerator;
import org.hibernate.annotations.Parameter;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.varsql.web.model.id.generator.AppUUIDGenerator;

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
public class FileInfoEntity{
	public final static String _TB_NAME="VTFILE";

	@Id
	@GenericGenerator(name = "fileIdGenerator"
		, strategy = "com.varsql.web.model.id.generator.AppUUIDGenerator"
		, parameters = @Parameter(
            name = AppUUIDGenerator.PREFIX_PARAMETER,
            value = ""
		)
	)
    @GeneratedValue(generator = "fileIdGenerator")
	@Column(name ="FILE_ID")
	private String fileId; 

	@Column(name ="FILE_DIV")
	private String fileDiv; 

	@Column(name ="FILE_CONT_ID")
	private String fileContId; 

	@Column(name ="FILE_FIELD_NAME")
	private String fileFieldName; 

	@Column(name ="FILE_NAME")
	private String fileName; 

	@Column(name ="FILE_PATH")
	private String filePath; 

	@Column(name ="FILE_EXT")
	private String fileExt; 
	
	@JsonIgnore
	@Column(name ="REG_ID")
	private String regId; 
	
	@JsonIgnore
	@Column(name ="REG_DT")
	private String regDt; 

	@Column(name ="FILE_SIZE")
	private long fileSize;

	@Builder
	public FileInfoEntity (String fileId ,String fileDiv ,String fileContId ,String fileFieldName ,String fileName ,String filePath ,String fileExt ,String regId ,String regDt ,long fileSize) {
		this.fileId = fileId;
		this.fileDiv = fileDiv;
		this.fileContId = fileContId;
		this.fileFieldName = fileFieldName;
		this.fileName = fileName;
		this.filePath = filePath;
		this.fileExt = fileExt;
		this.regId = regId;
		this.regDt = regDt;
		this.fileSize = fileSize;
	}

	public final static String FILE_ID="fileId";
	public final static String FILE_DIV="fileDiv";
	public final static String FILE_CONT_ID="fileContId";
	public final static String FILE_FIELD_NAME="fileFieldName";
	public final static String FILE_NAME="fileName";
	public final static String FILE_PATH="filePath";
	public final static String FILE_EXT="fileExt";
	public final static String REG_ID="regId";
	public final static String REG_DT="regDt";
	public final static String FILE_SIZE="fileSize";
}