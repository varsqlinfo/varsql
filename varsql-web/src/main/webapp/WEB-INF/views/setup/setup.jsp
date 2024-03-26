<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8"%>
<%@ include file="/WEB-INF/include/tagLib.jspf"%>
<div id="setupContainer" class="container bg-faded">
    <h1 class="text-center">Varsql</h1>
    <div class="process-step" :class="step==1?'active':''">
	    <div class="row">
	        <div class="col-xs-12 text-center"><spring:message code="admim.account.settings" /></div>
	    </div>
	    <hr>
	    <div class="row">
	        <form name="joinForm" class="form-horizontal well" role="form">
	
		        <div class="form-group">
		            <label for="inputEmail3" class="col-sm-3 control-label"><spring:message code="join.form.uid"/></label>
		
		            <div class="col-sm-6 col-md-6">
		                <input type="text" class="form-control required" v-model="userInfo.id" placeholder="<spring:message code="join.form.uid" />" />
		            </div>
		        </div>
		         <div class="form-group">
		            <label class="col-sm-3 control-label"><spring:message code="join.form.name"/></label>
		
		            <div class="col-sm-6 col-md-6">
		                <input type="text" class="form-control" v-model="userInfo.name" placeholder="<spring:message code="join.form.name"/>"/>
		            </div>
		        </div>
		        <div class="form-group">
		            <label class="col-sm-3 control-label"><spring:message code="join.form.email"/></label>
		
		            <div class="col-sm-6 col-md-6">
		                <input type="email" class="form-control"  v-model="userInfo.email" placeholder="<spring:message code="join.form.email" />"/>
		            </div>
		        </div>
		        <div class="form-group">
		            <label class="col-sm-3 control-label"><spring:message code="join.form.password"/></label>
		
		            <div class="col-sm-6 col-md-6">
		                <input type="password" class="form-control" v-model="userInfo.pw" placeholder="<spring:message code="join.form.password"/>" />
		            </div>
		        </div>
		        <div class="form-group">
		            <label class="col-sm-3 control-label"><spring:message code="join.form.password.confirm"/></label>
		
		            <div class="col-sm-6 col-md-6">
		                <input type="password" class="form-control" v-model="userInfo.confirmPw" placeholder="<spring:message code="join.form.password.confirm" />" />
		            </div>
		        </div>
		    </form>
	    </div>
	    
   </div>
   
   
   <div class="process-step" :class="step==2?'active':''">
		<div class="row">
	        <div class="col-xs-12 text-center"><spring:message code="app.settings" /></div>
	    </div>
	    <hr>
	    <div class="row">
	        <form  class="form-horizontal well" role="form">
	
		        <div class="form-group">
		            <label for="inputEmail3" class="col-sm-3 control-label"><spring:message code="charset"/></label>
		
		            <div class="col-sm-6 col-md-6">
		            	<select v-model="app.charset" class="form-control">
		            		<option>UTF-8</option>
		            	</select>
		            </div>
		        </div>
		         <div class="form-group">
		            <label class="col-sm-3 control-label"><spring:message code="file.backup.period"/></label>
		
		            <div class="col-sm-6 col-md-6">
		                <input type="text" class="form-control" v-model="userInfo.name" placeholder="<spring:message code="join.form.name"/>"/>
		            </div>
		        </div>
		    </form>
	    </div>
   </div>
   
   <hr>
	    
    <div class="row">
    	 <div class="col-xs-12 text-center">
    	 	<button v-if="currentStep > step" class="btn btn-default" @click="moveStep(-1)"><spring:message code="step.prev"/></button>
    	 	<button v-if="endStep > currentStep" class="btn btn-default" @click="moveStep(1)"><spring:message code="step.next"/></button>
    	 	<button v-if="endStep == currentStep" class="btn btn-default" @click="complete()"><spring:message code="step.complete"/></button>
    	 </div>
    </div>
</div>

<script>

VarsqlAPP.vueServiceBean({
	el: '#setupContainer'
	,data: {
		 step : 1
		, currentStep: 1
		, endStep : 3
		, userInfo : {
			id : 'admin'
			,pw : ''
			,confirmUpw :''
			,name : '<spring:message code="admim.default.name"/>'
			,email : ''
		}
		,appInfo : {
			charset: 'utf-8'
			,fileBackupPeriod : 30
		}
	}
	,mounted : function (){
		
	}
	,methods:{
		//step 선택
		moveStep : function (step){
			
			var currentStep = this.currentStep;
			
			currentStep += step;
			
			if(currentStep < this.step || this.endStep < currentStep){
				return ; 
			}
			
			this.currentStep = currentStep ;
		}
		// 완료
		,complete : function (){
			var _self = this;

			var param = {
				userInfo : this.userInfo
			};
			
			console.log(param)
			
			return; 

			VARSQL.req.ajax({
				url : 'setup'
				,data: param
				,loadSelector : '.table-select-area'
				,success:function (resData){
					var list = resData.list;

					
				}
			});
		}
	}
});

</script>