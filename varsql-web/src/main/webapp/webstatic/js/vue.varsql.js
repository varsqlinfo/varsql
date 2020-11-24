/**
 * vue.varsql.js v0.0.1
 * ========================================================================
 */
if (typeof window != "undefined") {
    if (typeof window.VarsqlAPP == "undefined") {
        window.VarsqlAPP = {};
    }
}else{
	if(!VarsqlAPP){
		VarsqlAPP = {};
	}
}

var  portalDefaultTemplate = {
	'pageNavTemplate' : '<div class="text-center"><ul class="pagination">'
		+'<li :class="((pageInfo.preP_is !== true && pageInfo.currPage <=1)? \'disabled\' :\'\')">'
		+'	<a @click="goPage(pageInfo.currPage - 1)">«</a>'
		+'</li>'
		+'<li v-for="no in range(pageInfo.currStartPage , pageInfo.currEndPage)" :class="no ==pageInfo.currPage?\'active\':\'\'">'
		+'	<a v-if="no ==pageInfo.currPage">{{no}}</a>'
		+'	<a v-if="no != pageInfo.currPage" @click="goPage(no)">{{no}}</a>'
		+'</li>'
		+'<li :class="((pageInfo.nextPage_is !== true && pageInfo.currPage ==pageInfo.currEndPage)?\'disabled\':\'\')">'
		+'	<a @click="goPage(pageInfo.currPage + 1)">»</a>'
		+'</li>'
		+'</ul></div>'

	,'grid1Template' : '<div class="text-center"><ul class="pagination">'
		+'<li :class="((pageInfo.preP_is !== true && pageInfo.currPage <=1)? \'disabled\' :\'\')">'
		+'	<a @click="goPage(pageInfo.currPage - 1)">«</a>'
		+'</li>'
		+'<li v-for="no in range(pageInfo.currStartPage , pageInfo.currEndPage)">'
		+'	<a v-if="no ==pageInfo.currPage">{{no}}</a>'
		+'	<a v-if="no != pageInfo.currPage" @click="goPage(no)">{{no}}</a>'
		+'</li>'
		+'<li :class="((pageInfo.nextPage_is !== true && pageInfo.currPage ==pageInfo.currEndPage)?\'disabled\':\'\')">'
		+'	<a @click="goPage(pageInfo.currPage + 1)">»</a>'
		+'</li>'
	+'</ul></div>'

	,stepTemplate : '<div class="process-step-area"><div class="process-step-btn-area">'
	+ '<button type="button" class="" :class="[cssClass, (step == 1 ? \'disabled\' :\'\') ]" @click="moveHandle(\'prev\')">{{buttons.prev}}</button>'
	+ '<button type="button" :class="cssClass" v-show="(step != endStep)" @click="moveHandle(\'next\')">{{buttons.next}}</button>'
	+ '<button type="button" :class="cssClass" v-show="(step == endStep)" @click="moveHandle(\'complete\')">{{buttons.complete}}</button>'
	+ '</div></div>'
};

(function( Vue ,portalDefaultTemplate, $) {

Vue.config.devtools = true;
Vue.prototype.$ajax = VARSQL.req.ajax;

VarsqlAPP.message ={
	empty : '데이타가 없습니다.'
}

// list component add
Vue.component('list-cont', {
	created :function() {
		var templateName = this.listType+'Template';
		var templateCont = portalDefaultTemplate[templateName];

		if(typeof templateCont ==='undefined'){
			templateCont  = portalDefaultTemplate['type1Template'];
		}

		this.$options.template = templateCont;
	}
	,props: {
		list : Array,
		listType : String,
		columnKey : Object
	}
	,data:function(){
		var sortOrders = {};

		var keyInfo = Vue.util.extend({
			'TITLE' : 'TITLE'
			,'AUTHOR' : 'AUTHOR'
			,'DATE' : 'VIEW_DT'
			,price : 'price'
			,active : 'active'
			,imgSrc : 'imgSrc'
		},this.columnKey);

		return {
			keyInfo : keyInfo
		}
	}
	,methods: {
		titleClick:function(item) {
			this.$parent.detailItem = item;
			//console.log(JSON.stringify(key))
		}
	}
})

// page navigation component add
Vue.component('page-navigation', {
	template: portalDefaultTemplate.pageNavTemplate,
	props: {
		pageInfo : Object
		,callback : String
	}
	,methods: {
		range : function (start, end) {

			if(typeof start ==='undefined') return [];

			var reArr = [];

			for(start ; start <= end;start++){
				reArr.push(start);
			}

			return reArr;
		}
		,goPage : function (pageNo) {

			if(pageNo < 1){
				pageNo =1;
				return ;
			}

			if(pageNo > this.pageInfo.totalPage){
				pageNo= this.pageInfo.totalPage;
				return ;
			}

			if(this.pageInfo.currPage == pageNo){
				return ;
			}
			this.pageInfo.currPage = pageNo;


			var callback = this.$parent[this.callback];

			if(typeof callback === 'undefined'){
				callback = this.$parent['search'];
			}

			callback.call(null,pageNo);
		}
	}
})

// step button component add
Vue.component('step-button', {
	
	template : '<div class="process-step-area"><div class="process-step-btn-area">'
	+ '<button type="button" class="" :class="[cssClass, (step == 1 ? \'disabled\' :\'\') ]" @click="moveHandle(\'prev\')">{{buttons.prev}}</button>'
	+ '<button type="button" :class="cssClass" v-show="(step != endStep)" @click="moveHandle(\'next\')">{{buttons.next}}</button>'
	+ '<button type="button" :class="cssClass" v-show="(step == endStep)" @click="moveHandle(\'complete\')">{{buttons.complete}}</button>'
	+ '</div></div>'
	
	//template: portalDefaultTemplate.stepTemplate
	, props: {
		step : {type: Number, default: 1 }
		,endStep : Number
		,buttons : {type: Object,	default: {
			prev : VARSQL.messageFormat('step.prev')
			,next : VARSQL.messageFormat('step.next')
			,complete :VARSQL.messageFormat('step.complete')
		}}
		,cssClass : {type: String,	default: 'btn-md' }
		,moveStep : {type: String,	default: 'moveStep' } 
		,complete :  {type: String,	default: 'complete' } 
	}
	
	,methods: {
		moveHandle : function (mode){
			var step = -9999;

			if(mode=='complete'){
				var callback = this.$parent[this.complete];

				if(typeof callback === 'undefined'){
					throw 'complete function empty  setting function name : [' + this.complete +']'
				}
				callback.call(this.$parent);
				return ; 
			}

			if(mode == 'prev'){
				if(this.step > 1){
					step = this.step-1;
				}
			}else if(mode == 'next'){
				if(this.step < this.endStep){
					step = this.step+1;
				}
			}

			if(step == -9999){
				return ; 
			}else{
				if(step < 1){
					step = 1; 	
				}else if(step >= this.endStep){
					step = this.endStep;
				}
			}

			if(this.step == step) return ; 

			this.move(step);
		}
		,move : function(step){
			var callback = this.$parent[this.moveStep];

			if(typeof callback === 'undefined'){
				throw 'moveStep function empty  setting function name : [' + this.moveStep +']'
			}
			
			var result = callback.call(this.$parent,step); 
			
			if(result===false){
				return ; 
			};
			
			this.step = step; 
			
			this.$emit('update:step', step);
		}
	}
})

/**
 * @method VarsqlAPP.addTemplate
 * @description 템플릿 add
 */
VarsqlAPP.addTemplate  = function (template){
	if($.isPlainObject(template)){
		for(var key in template){
			if(typeof portalDefaultTemplate[key] ==='undefined'){
				portalDefaultTemplate[key]= template[key];
			}
		}
	}
}

/**
 * @method VarsqlAPP.addMessage
 * @description 메시지 add
 */
VarsqlAPP.addMessage = function (msg){
	for(var key in msg){
		VarsqlAPP.message[key]= msg[key];
	}
}


var defaultOpt = {
	el: '#varsqlViewArea'
	,data: {
		detailItem :{}
	}
	,mounted  : function() {

		$(this.$el).removeClass('display-off')

		this.init();
		this.search(1);
    }
	,methods:{
		init: function (){}
		,search: function (no){}
	}
}
/**
 * @method addMethod
 * @description vue method 추가.
 * @param prefix
 * @param opts
 * @param methodObj
 * @returns
 */
function addMethod(prefix , opts){
	var methodObj = opts[prefix];

	if(typeof methodObj !=='undefined'){
		for(var key in methodObj){
			opts.methods[prefix+'_'+key] = methodObj[key];
		}
		delete opts[prefix];
	}
	return opts;
}

VarsqlAPP.vueServiceBean = function (opts){
	var _evts = {}
		,_srvs = {};

	var initOpt = {};
	var initMethodName = '';

	if(!VARSQL.isUndefined(opts['mounted'])){
		initOpt = {methods :{}};
		initMethodName = 'fn'+VARSQL.generateUUID().replace(/-/g,'');
		initOpt.methods[initMethodName] = defaultOpt.mounted;
	}

	opts = VARSQL.util.objectMerge(initOpt,defaultOpt,opts);

	if(opts.validateCheck ===true){
		Vue.use(VeeValidate)
	}

	var vueObj = new Vue(opts);

	if(initMethodName !=''){
		vueObj[initMethodName].call(vueObj);
	}

	return vueObj;
}
})(Vue , portalDefaultTemplate, jQuery);