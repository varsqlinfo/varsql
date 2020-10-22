<%@ page language="java" pageEncoding="UTF-8" %>
<%@ include file="/WEB-INF/include/tagLib.jspf"%>

<div id="userTopArea" class="display-off">
	<div class="user-connection-list-area">
		<label @click="getConnectionInfo()" class="main-logo-area">
		    <img src="${pageContextPath}/webstatic/vt/vt32.png" class="user-main-logo">
		    <span>Connect : </span>
		</label>
	
		<select id="user_connection_info">
			<option value="">----connection info---</option>
			<c:forEach items="${dblist}" var="tmpInfo" varStatus="status">
				<option value="${tmpInfo.connUUID}" dbtype="${tmpInfo.type}" vname="${tmpInfo.name}">${tmpInfo.name}</option>
			</c:forEach>
		</select>
	</div>
	
	<div class="connection-tab-area">
		<div id="connection_tab">
		</div>
	</div>
	
	<div class="user-right-menu-area">
		<!-- Top Menu Items -->
		<ul class="user-right-menu">
			<li class="dropdown">
		        <a href="javascript:;" @click="ui-note-btn" class="dropdown-toggle ui-note-btn" @click="messageLoad()">
		            <i class="fa fa-bell-o fa-fw"></i>
		            <span class="label label-warning alram-count" :class="noteItems.length > 0?'on' :''">on</span>
		        </a>
		    </li>
			<li class="dropdown">
				<a href="#" class="dropdown-toggle user-profile text-ellipsis"	data-toggle="dropdown">
					<sec:authentication	property="principal.fullname" /> <b class="caret"></b>
				</a>
				<ul class="dropdown-menu">
	
			        <jsp:include page="/WEB-INF/include/screen.jsp" flush="false">
						<jsp:param name="popup_yn" value="y" />
					</jsp:include>
	
					<li>
						<a href="<c:url value="/user/preferences" />" target="_blank" class="preferences"><i class="fa fa-fw fa-user"></i> <spring:message code="label.user.preferences"/></a>
					</li>
					<li class="divider"></li>
					<li>
						<a href="<c:url value="/logout" />"><i class="fa fa-fw fa-power-off"></i> <spring:message code="btn.logout"/></a>
					</li>
				</ul>
			</li>
		</ul>
	</div>
	
	<div id="noteTemplate_view_dialog" style="display:none;">
		<div class="note-view-area">
		    <div class="col-xs-5 note-list h100">
		    	<ul id="userNoteDataList">
		    		<li v-for="(item,index) in noteItems">
						<a href="javascript:;" @click="noteDetail(item)" class="note-item" :title="item.noteTitle"><span class="note-text text-ellipsis"><i class="fa fa-envelope fa-fw"></i>{{item.noteTitle}}</span>
						<span class="note-date">{{item.regDt}}</span></a>
					</li>
					<li v-if="noteItems.length === 0">
						<div class="text-center"><spring:message code="msg.nodata"/></div>
					</li>
		    	</ul>
		    </div>
		    <div class="col-xs-7 h100">
		        <div style="height: 50%;">
		        	<div style="padding: 0px 0px 5px;">
			        	<div style="width: calc(50% - 5px);display: inline-block;">보낸사람 : {{detailItem.regInfo.uname}} </div>
			        </div>	
		        	<textarea style="height: calc(100% - 21px);" :value="detailItem.noteCont" disabled="disabled"></textarea>
		        </div>
		        <div style="height:50%;">
		        	<div style="padding: 5px 0px;">
			        	<div style="width: calc(50% - 5px);display: inline-block;">답장  : </div>
			        	<span style="width: 50%;text-align: right;display: inline-block;"><button type="button" @click="sendMsg()">보내기</button></span>
			        </div>	
		        	<textarea style="height: calc(100% - 34px);"></textarea>
		        </div>	
		    </div>
		</div>
	</div>
</div>
<script>

VarsqlAPP.vueServiceBean( {
	el: '#userTopArea'
	,data: {
		noteDialog : false
		,noteItems :[]
		,detailItem : {regInfo:{}}
	}
	,methods:{
		init : function() {
			this.messageLoad();
		}
		,messageLoad : function() {
			var _self = this;
			this.$ajax({
				url : {type : VARSQL.uri.user, url : '/message'},
				data : {},
				success : function(res) {
					var items = res.items;
					var strHtm = [], len = items.length;
					
					_self.noteItems = items;
					
					if (len > 0) {
						_self.noteOpen();
					} else {
						$('#note_alert_area').show();
					}
				},
				error : function(data, status, err) {
					VARSQL.log.error(data, status, err);
				}
			});
		}
		,getConnectionInfo : function (){

			if(!confirm('커넥션 정보를 새로고침 하시겠습니까?')){
				return ;
			}
			VARSQL.req.ajax({
				url : {type : VARSQL.uri.user, url : '/connectionInfo'},
				data : {},
				success : function(res) {
					var strHtm = [];

					var items = res.items;

					strHtm.push('<option value="">----connection info---</option>');
					for(var i =0, len = items.length;i <len; i++){
						var item = items[i];
						strHtm.push('<option value="'+item.uuid+'" dbtype="'+item.type+'" vname="'+item.name+'">'+item.name+'</option>');
					}

					$('#user_connection_info').empty().html(strHtm.join(''));
				},
				error : function(data, status, err) {
					VARSQL.log.error(data, status, err);
				}
			});
		}
		,noteDetail : function(item) {
			var _self = this;
			
			_self.detailItem = item; 
			
			return ; 

			if (item.updDt == null) {
				item.updDt = new Date();
				VARSQL.req.ajax({
					url : {type : VARSQL.uri.user,url : '/updMsgViewDt'},
					data : {noteId : item.noteId},
					success : function(res) {

					},
					error : function(data, status, err) {
						VARSQL.log.error(data, status, err);
					}
				});
			}
		}
		// dialog open
		,noteOpen : function (){
			var _self = this;
			
			if (_self.noteDialog === false) {
				_self.noteDialog = $('#noteTemplate_view_dialog').dialog({
					height : 450
					,width : 700
					,modal: true
					,close : function() {
						_self.noteDialog.dialog("close");
					}
				});
			}

			_self.noteDialog.dialog("option", "title", "Note");
			_self.noteDialog.dialog("open");
		}
		,sendMsg : function(){
			
		}
	}
});
</script>
