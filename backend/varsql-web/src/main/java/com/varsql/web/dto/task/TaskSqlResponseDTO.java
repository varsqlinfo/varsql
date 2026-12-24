package com.varsql.web.dto.task;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * task 
 * @author ytkim
 *
 */
@Getter
@Setter
@NoArgsConstructor
public class TaskSqlResponseDTO extends TaskResponseDTO{
	private String vconnid; 
	private String vname; 
	// DB 연결의 사용 상태(Y/N). Task 자신의 사용 여부는 부모의 useYn 이다(같은 이름으로 두면 가려진다)
	private String dbUseYn;
	private String sql; 
	private String parameter; 

}