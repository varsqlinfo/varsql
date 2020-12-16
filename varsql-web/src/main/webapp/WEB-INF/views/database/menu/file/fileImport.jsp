<%@ page contentType="text/html; charset=utf-8" pageEncoding="utf-8"%>
<%@ include file="/WEB-INF/include/tagLib.jspf"%>

<div id="<varsql:namespace/>" class="menu-popup-layer wh100">
	
	<div class="process-body wh100" style="position:relative;">
		<div class="process-step" :class="step==1?'active':''">
			<div class="col-xs-12">
				<div class="field-group">
					<h2 class="process-header">가져오기 유형 선택</h2>
					<div class="process-header-desc">가져오기할 작업의 유형을 아래에서 선택해주세요.</div>
					<ul class="process-type-select">
						<li>
							<label class="checkbox-container">SQL
							  <input type="radio" v-model="importType" value="1" checked="checked">
							  <span class="radiomark"></span>
							</label>
							<div class="checkbox-container-desc"> SQL 파일을 실행해서 입력합니다</div>
						</li>
						<li>
							<label class="checkbox-container">XML,JSON
							  <input type="radio" v-model="importType" value="2">
							  <span class="radiomark"></span>
							</label>
							<div class="checkbox-container-desc"> XML , JSON 파일을 이용하여 데이터를  입력합니다</div>
						</li>
						<li>
							<label class="checkbox-container">CSV,XLS
							  <input type="radio" v-model="importType" value="3">
							  <span class="radiomark"></span>
							</label>
							<div class="checkbox-container-desc"> XML , JSON 파일을 이용하여 데이터를  입력합니다</div>
						</li>
					</ul>
				</div>
			</div>
		</div>
		
		<div class="process-step" :class="step==2?'active':''">
			<div class="col-xs-12">
				<file-upload id="fileUploadCp" :options="fileUploadOpt" :file-list.sync="fileList" :accept.sync="fileExtensions" :callback="callback"></file-upload>
			</div>
		</div>
		
		<div class="process-step" :class="step==3?'active':''">
			<div class="col-xs-12">
				Import Result
				<template v-if="importType=='1'">
					<template v-for="(item,index) in importResult">
						<div class="list-group-item row">
							<span>{{item.resultCode == 200 ? 'success' :'fail'}}</span> <span> {{item.fileName}}</span> <span> import count : {{item.resultCount}}</span>
		    			</div>
		    			<div v-if="item.resultCode == 500" class="error">{{item.message}}</div>
	    			</template>
	    			<div class="text-center" v-if="importResult.length === 0"><spring:message code="msg.nodata"/></div>
				</template>
				<template v-else-if="importType=='2'">
					222
				</template>
				<template v-else-if="importType=='3'">
					2333
				</template>
			</div>
		</div>
		
		<step-button :step.sync="step" :end-step.sync="endStep" :buttons.sync="buttons" ref="stepButton"></step-button>
	</div>
</div>

<script>
VARSQL.loadResource(['fileupload']);
VarsqlAPP.vueServiceBean({
	el: '#<varsql:namespace/>'
	,data: {
		step : 1
		,importType : '1'
		,fileExtensions : 'sql'
		,endStep : 3
		,conuid : '${conuid}'
		,fileUploadOpt :{
			url :VARSQL.url(VARSQL.uri.database, '/file/upload')
			,params :  {
				div :'import'
				,fileExtensions : 'sql'
				,conuid : '${conuid}'
			}
			,enableCheckbox :true
		}
		,buttons:{
			2:'Import'
		}
		,fileList : []
		,callback : {}
		,importResult :[]
	}
	,mounted : function (){
		this.fileUploadOpt.params['conuid'] =this.conuid;
		this.callback = {
			success : function (file, resp){
				//console.log(file, resp);
			}
			,successmultiple : function (file, resp){
				//console.log(file, resp);
			}
		}
	}
	,watch :{
		importType : function (newVal){
			if(newVal=='1'){
				this.fileExtensions ='sql';
				
				this.buttons={
					2:'Import'
				};
			}else if(newVal=='2'){
				this.fileExtensions ='xml,json';
				
				this.buttons = {
					2:'Import'
				};
			}else if(newVal=='3'){
				this.fileExtensions ='csv,xls';
			}
			this.fileUploadOpt.params['fileExtensions'] =this.fileExtensions;
		}
	}
	,methods:{
		// menu 선택
		moveStep : function (step){
			var _self = this; 
			
			if(this.step == 2){
				var importFileIds=[];
				for(var i = 0;i < this.fileList.length; i++){
					var fileInfo = this.fileList[i];
					if(fileInfo.isCheck===true){
						importFileIds.push(fileInfo.fileId);
					}
				}
				if(importFileIds.length < 1){
					VARSQLUI.toast.open(VARSQL.messageFormat('varsql.0029'));
					return false;
				}
				
				this.sqlFileImport(importFileIds);
			}
		}
		,sqlFileImport : function (importFileIds){
			var param = {
				importType : this.importType,
				conuid : this.conuid,
				fileIds : importFileIds.join(',')
			}
			var _this =this; 
			
			this.$ajax({
				url : {type:VARSQL.uri.database, url:'/file/import'}
				,data : param
				,success: function(resData) {
					_this.importResult = resData.items; //console.log(resData);
				}
			})
		}
		,complete : function (){
			
		}
	}
});

</script>