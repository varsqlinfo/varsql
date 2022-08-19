<%@ page contentType="text/html; charset=UTF-8" pageEncoding="UTF-8"%>
<%@ include file="/WEB-INF/include/tagLib.jspf"%>

<!-- Page Heading -->
<div class="row">
    <div class="col-lg-12">
        <h1 class="page-header"><spring:message code="manager.menu.databackgmgmt"/></h1>
    </div>
    <!-- /.col-lg-12 -->
</div>
<div class="row display-off" id="varsqlVueArea">
	<div class="col-lg-6">
		<div class="panel panel-default">
			<!-- /.panel-heading -->
			<div class="panel-body">
				<div class="pull-right search-area">
					<div class="dataTables_filter">
						<div class="input-group floatright">
							<input type="text" v-model="searchVal" class="form-control " @keyup.enter="search()" autofocus="autofocus" placeholder="Search...">
							<span class="input-group-btn">
								<button class="btn btn-default" @click="search()" type="button">
									<span class="glyphicon glyphicon-search"></span>
								</button>
							</span>
						</div>
					</div>
				</div>
				<div class="table-responsive">
					<div id="dataTables-example_wrapper"
						class="dataTables_wrapper form-inline" role="grid">
						<table
							class="table table-striped table-bordered table-hover dataTable no-footer"
							id="dataTables-example" style="table-layout:fixed;">
							<colgroup>
								<col style="width:100px">
								<col style="width:*;">
								<col style="width:120px;">
								<col style="width:145px;">
								<col style="width:75px;">
							</colgroup>
							<thead>
								<tr role="row">
									<th class="text-center"><spring:message	code="manager.databackupmgmt.connection" text="Connection"/></th>
									<th class="text-center"><spring:message	code="manager.databackupmgmt.jobname" text="Job Name" /></th>
									<th class="text-center"><spring:message	code="manager.databackupmgmt.expression" text="Expression" /></th>
									<th class="text-center"><spring:message	code="operation" text="Operation" /></th>
									<th class="text-center"></th>
								</tr>
							</thead>

							<tbody class="dataTableContent">
								<tr v-for="(item,index) in gridData" class="gradeA cursor-pointer" :class="(index%2==0?'add':'even')">
									<td :title="item.vname"><div class="text-ellipsis ellipsis0">{{item.vname}}</div></td>
									<td :title="item.jobName">
										<div class="text-ellipsis ellipsis0"><a @click="itemView(item)">{{item.jobName}}</a></div><br/>
										<div class="text-ellipsis ellipsis0">{{item.jobDescription}}</div>
									</td>
									<td :title="item.cronExpression"><div class="text-ellipsis ellipsis0">{{item.cronExpression}}</div></td>
									<td>
										<div><button class="btn btn-sm btn-default" @click="jobCtrl(item, 'RUN')">Run</button></div>
										<div>
											<button class="btn btn-sm btn-default" @click="jobCtrl(item, 'PAUSE')">Pause</button>
											<button class="btn btn-sm btn-default" @click="jobCtrl(item, 'RESUME')">Resume</button>
										</div>
									</td>
									<td>
										<button class="btn btn-sm btn-default">History</button>
									</td>
								</tr>
								<tr v-if="gridData.length === 0">
									<td colspan="5"><div class="text-center"><spring:message code="msg.nodata"/></div></td>
								</tr>
							</tbody>
						</table>

						<page-navigation :page-info="pageInfo" callback="search"></page-navigation>
					</div>
				</div>
			</div>
			<!-- /.panel-body -->
		</div>
		<!-- /.panel -->
	</div>
	<!-- /.col-lg-4 -->
	<div class="col-lg-6" >
		<div class="panel panel-default detail_area_wrapper" >
			<div class="panel-heading"><spring:message code="manager.databackupmgmt.form.header" text="Job 관리"/><span style="margin-left:10px;font-weight:bold;">{{detailItem.jobName}}</span></div>
			
			<!-- /.panel-heading -->
			<div class="panel-body">
				<div class="form-group" style="height: 34px;margin-bottom:10px;">
					<div class="col-sm-12">
						<div class="pull-right">
							<button type="button" class="btn btn-default" @click="setDetailItem()"><spring:message code="btn.add"/></button>
							<button type="button" class="btn btn-default" @click="save()"><spring:message code="btn.save"/></button>

							<template v-if="detailFlag===true">
								<button type="button" class="btn btn-danger"  @click="deleteInfo()"><spring:message code="btn.delete"/></button>
							</template>
						</div>
					</div>
				</div>

				<form id="addForm" name="addForm" class="form-horizontal" onsubmit="return false;">
					<div class="view-area" data-view-mode="view" :class="viewMode=='view'?'on':''">
						<div class="form-group" :class="errors.has('NAME') ? 'has-error' :''">
							<label class="col-sm-3 control-label"><spring:message code="manager.databackupmgmt.jobname"  /></label>
							<div class="col-sm-9">
								<input type="text" v-model="detailItem.jobName" v-validate="'required'" name="NAME" class="form-control" />
								<div v-if="errors.has('NAME')" class="help-block">{{ errors.first('NAME') }}</div>
							</div>
						</div>
						
						<div class="form-group" :class="errors.has('EXPRESSION') ? 'has-error' :''">
							<label class="col-sm-3 control-label"><spring:message code="manager.databackupmgmt.expression"  /></label>
							<div class="col-sm-9">
								<input type="text" v-model="detailItem.cronExpression" v-validate="'required'" name="EXPRESSION" placeholder="0 0 3 * * ? " class="form-control" />
								<div>
									<span>ex :0 0 3 * * ? </span> <br/>
									<span>Seconds Minutes Hours Day Month Week Year</span>
								</div>
								<div v-if="errors.has('EXPRESSION')" class="help-block">{{ errors.first('EXPRESSION') }}</div>
							</div>
						</div>
						
						<div class="form-group" :class="errors.has('NAME') ? 'has-error' :''">
							<label class="col-sm-3 control-label"><spring:message code="manager.databackupmgmt.connection"  /></label>
							<div class="col-sm-9">
								<select class="form-control" v-model="detailItem.vconnid" @change="getObjectInfo(detailItem.vconnid)">
									<option value=""><spring:message code="select" text="선택"/></option>
									<option v-for="(item,index) in dbList" :value="item.vconnid">{{item.vname}}</option>
								</select>
								
								<div id="backupList" style="height: 200px;padding:10px 0px;"></div>
							</div>
						</div>
						
						<div class="form-group">
							<label class="col-sm-3 control-label"><spring:message code="desc" /></label>
							<div class="col-sm-9">
								<textarea v-model="detailItem.jobDescription" rows="3" class="form-control" /></textarea>
							</div>
						</div>
						
						<template v-show="detailFlag===true">
						
							<div class="row">
								<label class=" control-label"><spring:message code="trigger.info" text="Trigger Info" /></label> 
								<div id="triggerList"></div>
							</div>
						</template>
					</div>
				</form>
			</div>
			<!-- /.panel-body -->
		</div>
		<!-- /.panel -->
	</div>
	<!-- /.col-lg-8 -->

</div>
<!-- /.row -->

<script>

VarsqlAPP.vueServiceBean( {
	el: '#varsqlVueArea'
	,validateCheck : true
	,data: {
		dbList : ${varsqlfn:objectToJson(dbList)}
		,detailFlag :false
		,searchVal : ''
		,pageInfo : {}
		,gridData :  []
		,detailItem :{}
		,viewMode : 'view'
		,typeList : [{name :'Cron', type:'cron'}, {name :'Simple', type:'simple'}]
		,selectObj : {}
	}
	,methods:{
		init : function(){
			var _self = this; 
			
			this.selectObj= $.pubMultiselect('#backupList', {
				duplicateCheck : true
				,message :{
					duplicate: VARSQL.messageFormat('varsql.0018')
				}
				,valueKey : 'name'	
				,labelKey : 'name'
				,source : {
					items : []
				}
				,target : {
					items : []
				}
			});
			
			$.pubGrid('#triggerList',{
				tColItem : [
					{key :'triggerName', label:'triggerName', width:70}
					,{key :'triggerState', label:'State',align:'center', width:50}
					,{key :'triggerType', label:'Type', width:50}
					,{key :'startTime', label:'Start Time', width:70, formatter : function (cellInfo){
						var val = cellInfo.item[cellInfo.colInfo.key]; 
						if(val > 0){
							return VARSQL.util.dateFormat(val, $varsqlConfig.dateFormat.yyyyMMddHHmmSS)
						}
						return val; 
					}}
					,{key :'endTime', label:'End Time', width:70, formatter : function (cellInfo){
						var val = cellInfo.item[cellInfo.colInfo.key]; 
						if(val > 0){
							return VARSQL.util.dateFormat(val, $varsqlConfig.dateFormat.yyyyMMddHHmmSS)
						}
						return val; 
					}}
					,{key :'priority', label:'Priority', width:70}
					,{key :'prevFireTime', label:'prevFireTime', width:70, formatter : function (cellInfo){
						var val = cellInfo.item[cellInfo.colInfo.key]; 
						if(val > 0){
							return VARSQL.util.dateFormat(val, $varsqlConfig.dateFormat.yyyyMMddHHmmSS)
						}
						return val; 
					}}
					,{key :'nextFireTime', label:'nextFireTime', width:70, formatter : function (cellInfo){
						var val = cellInfo.item[cellInfo.colInfo.key]; 
						if(val > 0){
							return VARSQL.util.dateFormat(val, $varsqlConfig.dateFormat.yyyyMMddHHmmSS)
						}
						return val; 
					}}
					,{key :'description', label:'설명', width:70}
					
				]
				,height : 150
			})
			
			this.setDetailItem('init');
		}
		,search : function(no){
			var _this = this;

			var param = {
				pageNo: (no?no:1)
				,rows: _this.list_count
				,'searchVal':_this.searchVal
			};

			this.$ajax({
				url : {type:VARSQL.uri.manager, url:'/dataBackup/list'}
				,data : param
				,success: function(resData) {
					_this.gridData = resData.items;
					_this.pageInfo = resData.page;
				}
			})
		}
		// 상세보기
		,itemView : function(item){
			var _this = this;
			
			if(_this.detailItem.jobUid == item.jobUid){
				return ;
			}

			var param = {
				jobUid : item.jobUid
			}

			_this.errors.clear();

			this.$ajax({
				url : {type:VARSQL.uri.manager, url:'/dataBackup/detail'}
				,data : param
				,loadSelector : '.detail_area_wrapper'
				,success: function(resData) {
					var resItem  = resData.item;
					
					_this.setDetailItem(resItem);
					
					$.pubGrid('#triggerList').setData(resItem.triggerList);
				}
			})
		}
		,setDetailItem : function (item){

			if(item =='init' || VARSQL.isUndefined(item)){
				this.$validator.reset()
				this.detailFlag = false;
				this.detailItem ={
					jobUid : ''
					,jobName : ''
                    ,cronExpression : ''
                    ,vconnid :''
                    ,jobDescription : ''
                    ,jobData :[]
				}
				this.getObjectInfo('');
			}else{
				this.detailFlag = true;
				this.detailItem = item;
				
				var targetItems = [];
				try{
					targetItems = VARSQL.parseJSON(item.jobData);
				}catch(e){
					console.log(e);
				}
				
				this.getObjectInfo(item.vconnid);

                this.selectObj.setTargetItem(targetItems.map(function (item){
					return {name : item};
				}));
			}
		}
		// save
		,save : function (mode){
			var _this = this;

			this.$validator.validateAll().then(function (result){
				if(result){
					var item = _this.getParamVal();
					
					if(VARSQL.isBlank(item.vconnid)){
						VARSQLUI.toast.open(VARSQL.messageFormat('item.select.message', '<spring:message code="manager.databackupmgmt.connection"  />'));
						return ;
					}
					
					var backupItems = _this.selectObj.getTargetItem(); 
					
					if(backupItems.length < 1){
						VARSQLUI.toast.open(VARSQL.messageFormat('varsql.0034', 'Data Backup'));
						return ;
					}
					
					item.jobData = JSON.stringify(backupItems.map(item=>{
						return item.name 
					}));
					
					if(!confirm(VARSQL.messageFormat('varsql.0019'))){
						return ;
					}

					_this.$ajax({
						url : {type:VARSQL.uri.manager, url:'/dataBackup/save'}
						,data: item
						,success:function (resData){
							_this.setDetailItem();
							
							_this.search();
						}
					});
				}
			});
		}
		,getParamVal : function (item){
			return VARSQL.util.objectMerge({}, this.detailItem);
		}
		// 정보 삭제 .
		,deleteInfo : function (){
			var _this = this;

			if(typeof this.detailItem.jobUid ==='undefined'){
				VARSQLUI.toast.open(VARSQL.messageFormat('varsql.0004'));
				return ;
			}

			if(!confirm(VARSQL.messageFormat('varsql.0016'))){
				return ;
			}

			this.$ajax({
				url : {type:VARSQL.uri.manager, url:'/dataBackup/delete'}
				,data: {
					jobUid : _this.detailItem.jobUid
				}
				,success:function (resData){
					_this.setDetailItem();
					_this.search();
				}
			});
		}
		// edit element, options 처리.
		,viewArea :function (mode){
			this.viewMode = mode;
		}
		
		// get backup object info
		,getObjectInfo : function (id){
			var _self = this;
			var param = {
				vconnid : id
			};
			
			if(VARSQL.isBlank(id)){
				_self.selectObj.setSourceItem([]);
				_self.selectObj.setTargetItem([]);
				return ;
			}

			this.$ajax({
				url : {type:VARSQL.uri.manager, url:'/dataBackup/dataObjectList'}
				,data : param
				,success:function (resData){
		    		_self.selectObj.setSourceItem(resData.items);
				}
			});
		}
		// job control
		,jobCtrl : function (item, mode){
			var _this = this;
			var param = {
				jobUid : item.jobUid
				,mode : mode
			};
			
			if(VARSQL.isBlank(param.jobUid)){
				VARSQLUI.toast.open(mode + ' '+VARSQL.messageFormat('varsql.0006'));
				return ;
			}
			
			if(!confirm(VARSQL.messageFormat('varsql.0035', mode))){
				return ; 
			}

			this.$ajax({
				url : {type:VARSQL.uri.manager, url:'/dataBackup/jobCtrl'}
				,data : param
				,success:function (resData){
					if(_this.detailItem.jobUid == item.jobUid){
						$.pubGrid('#triggerList').setData(resData.item.triggerList);
					}
				}
			});
		}
	}
});
</script>
