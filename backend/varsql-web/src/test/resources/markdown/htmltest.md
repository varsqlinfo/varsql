# testaaa

```
<!doctype html>
<html>
<head>
<title>- 사용자 -</title>
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta charset="utf-8">
<meta name="_csrf_parameter" content="varsql_ct" /><meta name="_csrf_header" content="varsql_ct" /><meta name="_csrf" content="1a458feb-acb4-4df4-9afc-d93fa40ad72b" /><meta name="description" content="varsql-ytechinfo">
<meta name="author" content="varsql-ytechinfo">

<link rel="shortcut icon" href="/varsql/webstatic/vt/favicon.ico" type="image/png">
<link rel="icon" href="/varsql/webstatic/vt/favicon.ico" type="image/png">
<script>
var global_page_context_path ="/varsql";

var $varsqlConfig ={
	viewId : '0000001'
	,logoutUrl :'/varsql/logout'
	,file :{
		maxUploadSize : 1048576000
		,sizePerFile : 1048576000
	}
	,dateFormat:{
		yyyyMMddHHmmSS:'yyyy-mm-dd HH:MM:ss'
		,yyyyMMdd:'yyyy-mm-dd'
		,HHmmSS:'yyyy-mm-dd'
	}
}
</script><!-- Bootstrap Core CSS -->
<link href="/varsql/webstatic/css/bootstrap.min.css" rel="stylesheet">

<!-- Custom Fonts -->
<link href="/varsql/webstatic/font-awesome/css/font-awesome.min.css" rel="stylesheet" type="text/css">

<link href="/varsql/webstatic/css/jquery-ui.min.css" rel="stylesheet">
<link href="/varsql/webstatic/css/pub.all.min.css" rel="stylesheet">
<link href="/varsql/webstatic/css/jquery.toast.min.css" rel="stylesheet">
<link href="/varsql/webstatic/css/varsql.app.min.css?v=6637" rel="stylesheet">
<link href="/varsql/webstatic/js/plugins/dara/dara.form.min.css" rel="stylesheet">

<script src="/varsql/webstatic/js/plugins/filesaver/FileSaver.min.js"></script>

<script src="/varsql/webstatic/js/jquery-3.7.1.min.js"></script>
<script src="/varsql/webstatic/js/jquery-ui.min.js"></script>
<script src="/varsql/webstatic/js/plugins/sortable/Sortable.min.js"></script>
<script src="/varsql/webstatic/js/plugins/toast/jquery.toast.min.js"></script>

<script src="/varsql/i18nMessage?lang=ko&v=1762137667724" type="text/javascript"></script>

<script src="/varsql/webstatic/js/vue.min.js"></script>
<script src="/varsql/webstatic/js/plugins/dara/dara.form.min.js"></script>

<script src="/varsql/webstatic/js/varsql.web.js?v=9379"></script>
<script src="/varsql/webstatic/js/varsql.web.ui.js?v=1677"></script>

<script src="/varsql/webstatic/js/plugins/handlebars/handlebars-v4.7.6.js"></script>
<script src="/varsql/webstatic/js/plugins/handlebars/handlebars.varsql.js?v=7232"></script>

<script src="/varsql/webstatic/js/vue.varsql.js?v=2578"></script>
</head>

<body style="padding:10px 10px;">
	<div id="wrapper" class="wh100">
		<!--Start Content-->
		<div id="main-content" class="wh100">
			










<div class="display-off" id="vueArea">
	<h1>
		글쓰기
	</h1>
	<div class="pull-right">
		<a @click="save()" class="btn btn-success">저장</a>
		<a v-if="!VARSQL.isBlank(articleInfo.articleId)" @click="cancel()" class="btn btn-default">취소</a>
	</div>
	<div style="clear:both;padding-top: 15px;">

		<form id="writeForm" name="writeForm" role="form" class="bv-form">
			<div class="form-group">
				<input v-model="articleInfo.title" ref="titleInput" placeholder="제목" class="form-control">
			</div>
			<div class="form-group">
				<label for="noticeId"><input type="checkbox" id="noticeId" v-model="articleInfo.noticeYn" true-value="Y" false-value="N">
					공지사항
				</label>
			</div>
			<div id="articleWrapper">
				<div id="fileUploadPreview" class="file-upload-area"></div>
				
				<div class="form-group">
					<div id="articleContent" style="width:100%;margin-top:10px;"></div>
				</div>
			</div>
		</form>
	</div>

</div>

<script>
VARSQL.loadResource(['fileupload',"toast.editor","purify"]);
VarsqlAPP.vueServiceBean({
	el: '#vueArea'
	,data: {
		boardCode : '00004'
		,param :{
			boardCode : '00004'
			,articleId : ''
		}
		,articleInfo : VARSQL.util.objectMerge({
			title : ''
			,contents : ''
			,noticeYn : 'N'
			,removeFiles:[]
			,fileList : []
		})
		,fileUploadObj : {}
		,editor : false
	}
	,methods:{
		init : function (){
			var _this =this;

			var files = [];
			this.articleInfo.fileList.forEach(function (item){
				files.push({
					name : item.fileName
					,size : item.fileSize
					,fileId : item.fileId
				})
			})
			
			this.$nextTick(() => {
				this.$refs.titleInput.focus();
			});
			
			setTimeout(()=>{
				this.editor = new toastui.Editor({
		            el: document.querySelector('#articleContent'),
		            height: '500px',                        
		            initialEditType: 'markdown',
		            autofocus:false,
		            initialValue: '',
		            linkAttributes:{target:"_blank"},
		            //previewStyle: 'vertical'
		            plugins: [
	                    [toastui.Editor.plugin.chart],
	                    toastui.Editor.plugin.tableMergedCell,
	                    toastui.Editor.plugin.colorSyntax,
	                    [
	                        toastui.Editor.plugin.uml,
	                        { rendererURL: "http://www.plantuml.com/plantuml/svg/" }
	                    ]
	                ],
		            hooks: {
		                async addImageBlobHook(blob, callback) { // 이미지 업로드 로직 커스텀
		                    try {
		                        const formData = new FormData();
		                        formData.append('image', blob);

		                        const response = await fetch(VARSQL.url('/file/imageUpload'), {
		                            method : 'POST',
		                            body : formData,
		                        });

		                        const responseJson = await response.json();
		                        const fileInfo = responseJson.item;
		                        const fileContId = fileInfo.fileContId;
		                        
		                        // 4. addImageBlobHook의 callback 함수를 통해, 디스크에 저장된 이미지를 에디터에 추가
		                        const imageUrl = VARSQL.url( '/imageView/'+fileContId);
		                        callback(imageUrl, fileInfo.fileName || 'image');

		                    } catch (error) {
		                        console.error('upload fail : ', error);
		                    }
		                }
		            }
		            ,widgetRules: [
		                {
		                  rule: /```html\n([\s\S]*?)\n```/g,
		                  toDOM(text) {
		                    const wrapper = document.createElement('pre');
		                    wrapper.className = 'custom-html-block';
		                    wrapper.textContent = text;
		                    return wrapper;
		                  }
		                }
		              ]
		        });
				
				if(!VARSQL.isBlank(this.param.articleId)){
					
					this.$ajax({
						url: {type:VARSQL.uri.manager, url:'/boardMgmt/contents'}
						,data: {
							'articleId' : this.param.articleId
							,boardCode : this.param.boardCode
						}
						,success: (resData) => {
							this.articleInfo =  VARSQL.util.objectMerge(this.articleInfo, resData.item);
							this.editor.setMarkdown(resData.item.contents)
						}
					})
				}
				
			},100); 

			this.fileUploadObj = VARSQLUI.file.create('#articleWrapper',{
				files: files
				,btn :'top'
				,options : {
					url : VARSQL.url(VARSQL.uri.manager,'/boardMgmt/save')
					,params : {
						div : 'board'
						, fileExtensions : ''
						, contGroupId : _this.boardCode
						, boardCode : _this.boardCode
					}
					,previewsContainer :'#fileUploadPreview'
				}
				,callback : {
					complete : function (file, resp){
						VARSQL.toastMessage('msg.save.success');
						
						setTimeout(()=>{
							if(parent && parent.boardMainSearch){
								parent.boardMainSearch();
							}
						},1200); 
					}
					,removeFile : function (file){
						_this.articleInfo.removeFiles.push(file.fileId);
					}
				}
			});

		}
		,save : function(){

			var saveInfo = VARSQL.util.objectMerge({}, this.articleInfo);
			
			if(VARSQL.isBlank(saveInfo.title)){
				VARSQL.toastMessage('msg.content.enter.param',VARSQL.message('title'));
				return ;
			}
			
			var contents = this.editor.getMarkdown(); 
			if (contents.length < 1) {
			    VARSQL.toastMessage('msg.content.enter.param',VARSQL.message('content'));
			    return ; 
			}
						
			saveInfo.contents = contents;

			var fileUploadObj = this.fileUploadObj;

			var rejectedFiles = fileUploadObj.getRejectedFiles();

			if(rejectedFiles.length > 0){
				VARSQLUI.toast.open({text : 'rejected files : '+JSON.stringify(rejectedFiles)});
				return ;
			}

			saveInfo.removeFileIds = saveInfo.removeFiles.join(',');

			fileUploadObj.save(saveInfo);
		}
		,cancel :function (){
			location.href = VARSQL.url(VARSQL.uri.manager,'/boardMgmt/view?boardCode=#boardCode#&articleId=#articleId#',this.articleInfo);
		}
	}
});


</script>
</div>
		<!--End Content-->
	</div>
	<div style="clear:both;"></div>
</body>
</html>

<script>
VARSQL.unload('refresh');
</script>
```