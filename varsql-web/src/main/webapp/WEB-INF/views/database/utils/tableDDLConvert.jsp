<%@ page contentType="text/html; charset=utf-8" pageEncoding="utf-8"%>
<%@ include file="/WEB-INF/include/tagLib.jspf"%>

<div id="specMain" class="wh100">
	<div class="menu-tools-body col-xs-12 scroll-y">
		<div>
			<div class="col-xs-12">
				<div class="process-title"><spring:message code="msg.export.spec.step2" /></div>

				<c:if test="${schemaInfo ne ''}">
					<div style="padding: 5px 0px 0px;">
						<label class="control-label" style="font-weight: bold;margin-right:5px;"><spring:message code="label.schema" /> : </label>
						<select v-model="selectSchema" @change="getTableList()" style="width: calc(100% - 80px);">
							<c:forEach var="item" items="${schemaList}" begin="0" varStatus="status">
								<option value="${item}">${item}</option>
							</c:forEach>
						</select>
					</div>
				</c:if>
				<div class="process-desc" style="padding: 5px 0px 5px;"><spring:message code="msg.table.dbclick.move" /></div>
			</div>
			<div class="wh100-relative table-select-area" style="float: left;">
				<div class="col-xs-12">
					<div class="top-select mbottom-10 fb tl mRight-20"><spring:message code="label.table" /></div>
					<div id="source" style="height: 200px;width: 100%;"></div>
				</div>
				
			</div>
		</div>

		<div class="process-step-area">
			<div class="process-step-btn-area">
				<button type="button" class="btn-md" @click="convert()"><spring:message code="convert" /></button>
			</div>
		</div>
	</div>
</div>

<script>
VarsqlAPP.vueServiceBean({
	el: '#specMain'
	,data: {
		step : 1
		,endStep : 3
		,selectSchema : ''
		,selectTableObj : {}
		,selectColumnObj : {}
		,detailItem :{}
	}
	,methods:{
		init : function (){
			this.selectSchema = '${currentSchemaName}';
			this.setUserConfigInfo();
		}
		
		// 완료
		,convert : function (){
			var _self = this;
			if(_self.selectTableObj.getTargetItem().length < 1){
				this.step=2;
    			alert('<spring:message code="msg.table.select" />');
    			return ;
    		}

			_self.exportInfo();
		}
		,exportInfo : function (){
			var _self = this;

			var info = $("#firstConfigForm").serializeJSON();
			
			var tableList =[];
			_self.selectTableObj.getTargetItem().forEach(item=>{
				tableList.push({name : item.name});
			}) 
			
			var prefVal = {
				schema : _self.selectSchema
				,tables : tableList
			};

			var param = {
				prefVal : JSON.stringify(prefVal)
				,schema : _self.selectSchema
				,conuid : '${param.conuid}'
				,databaseName : this.selectSchema
			};
			
			console.log(param);
			
			return ;

			VARSQL.req.download({
				type: 'post'
				,url: {type:VARSQL.uri.database, url:'/tools/export/spec/tableExport'}
				,params : param
			});
		}
		,setUserConfigInfo : function (){
			var _self = this;

			_self.setTableSelect();
			_self.getTableList();

		}
		,getTableList : function(){
			var _self = this;

			var param = {
				conuid : '${param.conuid}'
				,schema : this.selectSchema
				,databaseName : this.selectSchema
			}

			VARSQL.req.ajax({
				url : {type:VARSQL.uri.database, url:'/tools/export/specMain/tableList'}
				,data: param
				,loadSelector : '.table-select-area'
				,success:function (resData){
					var list = resData.list;

					_self.selectTableObj.setSourceItem(list);
					_self.selectTableObj.setTargetItem([]);
				}
			});
		}
		// table select info
		,setTableSelect: function (){
			var _self = this;

			var tmpSourceItem = [] , paramSourceItem=[];

			_self.selectTableObj= $.pubMultiselect('#source', {
				duplicateCheck : true
				,header : {
					enableSourceLabel : true 	// source header label 보일지 여부
					,enableTargetLabel : false 	// target header label 보일지 여부
				}
				,valueKey : 'name'	
				,labelKey : 'name'
				,source : {
					emptyMessage : '<spring:message code="msg.export.spec.schema.select" />'
					,items : paramSourceItem
					,search :{
						enable : true
					}
				}
				,target : {
					items : []
				}
				,footer : {
					enable : true
				}
			});
		}
	}
});
</script>



