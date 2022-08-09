package com.varsql.web.app.scheduler.tasks;
import org.springframework.batch.core.StepContribution;
import org.springframework.batch.core.scope.context.ChunkContext;
import org.springframework.batch.core.step.tasklet.Tasklet;
import org.springframework.batch.repeat.RepeatStatus;
import org.springframework.stereotype.Component;

@Component
public class DataBackupTask implements Tasklet {
 
	public RepeatStatus execute(StepContribution contribution, ChunkContext chunkContext) throws Exception {
		
//		ResponseResult result = dataMigService.insertAllMenuData("N", DateUtil.getCalcDate(-1 ,"yyyyMMdd"), DateUtil.getCalcDate(-1 ,"yyyyMMdd"));
//		DataEntity resultItem = result.getItem();
		
		System.out.println(chunkContext.getStepContext().getJobParameters());
		
		// 실행 결과값 셋팅.
		//chunkContext.getStepContext().getStepExecution().getJobExecution().getExecutionContext().put("resultInfo", resultItem);
		
		return RepeatStatus.FINISHED;
	} 
}