package com.varsql.web.app.user.service;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Set;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.core.common.util.VarsqlDateUtils;
import com.varsql.web.app.websocket.service.WebSocketServiceImpl;
import com.varsql.web.common.service.AbstractService;
import com.varsql.web.constants.MessageType;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.constants.SecurityConstants;
import com.varsql.web.dto.user.NoteRequestDTO;
import com.varsql.web.dto.user.NoteResponseDTO;
import com.varsql.web.dto.websocket.MessageDTO;
import com.varsql.web.model.entity.app.NoteEntity;
import com.varsql.web.model.entity.app.NoteMappingUserEntity;
import com.varsql.web.model.entity.user.RegInfoEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.model.mapper.app.NoteMapper;
import com.varsql.web.repository.app.NoteEntityRepository;
import com.varsql.web.repository.app.NoteMappingUserEntityRepository;
import com.varsql.web.repository.spec.NoteSpec;
import com.varsql.web.repository.user.UserInfoRepository;
import com.varsql.web.util.DefaultValueUtils;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;
import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.app.beans.api.ItemResponse;
import com.daracl.common.app.beans.SearchParameter;
import com.daracl.common.constants.ResultStatusCode;
import com.daracl.common.utils.StringUtils;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class UserNoteServiceImpl extends AbstractService{
	private final Logger logger = LoggerFactory.getLogger(UserNoteServiceImpl.class);

	private final NoteEntityRepository noteEntityRepository;

	private final NoteMappingUserEntityRepository noteMappingUserEntityRepository;

	private final UserInfoRepository userInfoRepository;

    private final WebSocketServiceImpl webSocketServiceImpl;
    
	
	/**
	 *
	 * @Method Name  : insertSendNoteInfo
	 * @Method 설명 : 쪽지 정보 저장
	 * @작성자   : ytkim
	 * @작성일   : 2017. 11. 29.
	 * @변경이력  :
	 * @param noteInfo
	 * @param resendFlag
	 * @return
	 */
	public ResponseResult insertSendNoteInfo(NoteRequestDTO noteInfo, boolean resendFlag) {
		if(resendFlag) {
			return this.insertSendNoteInfo(noteInfo, new String[0], true);
		}
		// 받는 사람(viewid, ';;' 구분): 빈 값 / 중복을 빼고 있는 사용자만
		String[] recvIds = Arrays.stream(noteInfo.getRecvId().split(";;"))
			.map(String::trim)
			.filter(id -> !id.isEmpty())
			.distinct()
			.toArray(String[]::new);

		if(recvIds.length == 0 || recvIds.length > MAX_RECV_USER) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, "msg.valid.recvid", null, ItemResponse.of("recvId"));
		}
		for (String recvId : recvIds) {
			if(userInfoRepository.findByViewid(recvId) == null) {
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, "msg.valid.recvid", null, ItemResponse.of("recvId"));
			}
		}
		return this.insertSendNoteInfo(noteInfo, recvIds, false);
	}

	/** 한 번에 보낼 수 있는 받는 사람 수 */
	private static final int MAX_RECV_USER = 100;
	
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public ResponseResult insertSendNoteInfo(NoteRequestDTO noteInfo, String[] recvIds,boolean resendFlag) {

		logger.debug("insertSendNoteInfo resendFlag : {} , noteInfo : {} ", resendFlag, noteInfo );

		if(resendFlag) {
			NoteEntity orginNoteInfo= noteEntityRepository.findByNoteId(noteInfo.getNoteId());
			
			if(orginNoteInfo == null) {
				return VarsqlUtils.notFoundResult("msg.data.notfound");
			}
			
			if(MessageType.BATCH.equals(orginNoteInfo.getNoteType())){
				return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "Invalid message");
			}
			
			// 받은 쪽지에만 답장한다
			if(noteMappingUserEntityRepository.findByNoteIdAndRecvId(orginNoteInfo.getNoteId(), SecurityUtil.userViewId()) == null) {
				return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN);
			}
			
			noteInfo.setNoteCont(noteInfo.getReNoteCont());
			noteInfo.setNoteTitle("[re]" + orginNoteInfo.getNoteTitle());
			noteInfo.setParentNoteId(orginNoteInfo.getNoteId());
			noteInfo.setRecvId(orginNoteInfo.getRegId());
			// 답장은 원래 보낸 사람에게 간다(이전에는 받는 사람이 요청 값 'resend' 로 저장됐다)
			recvIds = new String[] {orginNoteInfo.getRegId()};
		}

		NoteEntity saveInfo = noteInfo.toEntity();
		saveInfo.setNoteId(resendFlag ? null : saveInfo.getNoteId());
		saveInfo = noteEntityRepository.save(saveInfo);

		List<NoteMappingUserEntity>  recvList = new ArrayList<>();
		
		String sendId;
		if(MessageType.NOTE.equals(noteInfo.getNoteType())) {
			sendId = SecurityUtil.userViewId();
		}else {
			sendId = SecurityConstants.SYSTEM_ID;
		}

		for (int i = 0; i < recvIds.length; i++) {
			recvList.add(NoteMappingUserEntity.builder()
					.noteId(saveInfo.getNoteId())
					.sendId(sendId)
					.recvId(recvIds[i])
					.build());
		}

		noteMappingUserEntityRepository.saveAll(recvList);

		webSocketServiceImpl.sendUserMessage(MessageDTO.builder()
				.type(noteInfo.getNoteType()).message("recv").recvIds(recvIds).build());

		return VarsqlUtils.getResponseResultItemOne(1);
	}

	/**
	 *
	 * @Method Name  : selectMessageInfo
	 * @Method 설명 : 쪽지 목록.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 16.
	 * @변경이력  :
	 * @param viewMode
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectMessageInfo(String viewMode, SearchParameter searchParameter) {
		List<NoteEntity> result =null;
		long totalCount = 0;
		
		
		if("recv".equals(viewMode)) {
			Page<NoteEntity> pageData = noteEntityRepository.findAll(NoteSpec.recvMsg(SecurityUtil.userViewId(), ""), VarsqlUtils.convertSearchInfoToPage(searchParameter, Sort.by(NoteEntity.REG_DT).descending()));
			totalCount = pageData.getTotalElements();
			result = pageData.getContent();
		}else {
			result = noteEntityRepository.findAll(NoteSpec.userNoteList(SecurityUtil.userViewId()), Sort.by(NoteEntity.REG_DT).descending());
			totalCount = result.size();
		}
		
		List<NoteResponseDTO> noteList = new ArrayList<>();
		result.forEach(item ->{
			NoteResponseDTO noteResDto = NoteMapper.INSTANCE.toDto(item);
			noteList.add(noteResDto);
		});

		return VarsqlUtils.getResponseResult(noteList, totalCount, searchParameter);
	}

	/**
	 *
	 * @Method Name  : updateNoteViewDate
	 * @Method 설명 : 쪽지 확인일  업데이트.
	 * @작성자   : ytkim
	 * @작성일   : 2017. 11. 29.
	 * @변경이력  :
	 * @param noteId
	 * @return
	 */
	public ResponseResult updateNoteViewDate(String noteId) {

		NoteMappingUserEntity noteMappingInfo = noteMappingUserEntityRepository.findByNoteIdAndRecvId(noteId, SecurityUtil.userViewId());

		if(noteMappingInfo != null) {
			noteMappingInfo.setViewDt(DefaultValueUtils.currentTimestamp());
			noteMappingInfo = noteMappingUserEntityRepository.save(noteMappingInfo);
		}

		return VarsqlUtils.getResponseResultItemOne(1);
	}
	/**
	 *
	 * @param viewMode
	 * @Method Name  : selectUserMsg
	 * @Method 설명 : 사용자 메시지 목록 [환경 설정]
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 16.
	 * @변경이력  :
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectUserMsg(String viewMode, SearchParameter searchParameter) {

		boolean isSend = "send".equals(viewMode); 
		Page<NoteEntity> result =null;
		if (isSend) {
			result = noteEntityRepository.findAll(NoteSpec.sendMsg(SecurityUtil.userViewId() ,searchParameter.getKeyword()) , VarsqlUtils.convertSearchInfoToPage(searchParameter));
		}else {
			result = noteEntityRepository.findAll(NoteSpec.recvMsg(SecurityUtil.userViewId() ,searchParameter.getKeyword()) , VarsqlUtils.convertSearchInfoToPage(searchParameter));
		}

		List<NoteResponseDTO> noteList = new ArrayList<>();
		result.getContent().forEach(item ->{

			NoteResponseDTO noteResDto = NoteMapper.INSTANCE.toDto(item);
			
			Set<NoteMappingUserEntity> recvList = item.getRecvList();
			
			if(recvList!=null && !recvList.isEmpty()) {
				if(isSend) {
					List<String> recvUsers = new ArrayList<>();
					recvList.stream().forEach(recvItem->{
						RegInfoEntity recvInfo = recvItem.getRecvInfo();
						if(recvInfo != null) {
							recvUsers.add(recvInfo.getUname()+"("+recvInfo.getUid()+")");
						}
					});
					noteResDto.setRecvUsers(recvUsers);
				}else {
					// 로그인 사용자의 읽은 날짜. 읽지 않았으면 비운다
					// (이전에는 첫 번째 받는 사람의 값을 썼고, null 이면 timestampFormat 이 현재 시간을 돌려줬다)
					String viewid = SecurityUtil.userViewId();
					recvList.stream()
						.filter(recvItem -> viewid.equals(recvItem.getRecvId()) && recvItem.getViewDt() != null)
						.findFirst()
						.ifPresent(recvItem -> noteResDto.setViewDt(VarsqlDateUtils.timestampFormat(recvItem.getViewDt())));
				}
			}

			noteList.add(noteResDto);
		});

		return VarsqlUtils.getResponseResult(noteList, result.getTotalElements() , searchParameter);
	}

	/**
	 *
	 * @Method Name  : selectUserMsgReply
	 * @Method 설명 : 답변 목록 구하기.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 5. 2.
	 * @변경이력  :
	 * @param searchParameter
	 * @return
	 */
	public ResponseResult selectUserMsgReply(NoteRequestDTO noteInfo) {
		// 쪽지를 보낸 사람이나 받은 사람만 답장 목록을 본다(이전에는 쪽지 id 만 알면 볼 수 있었다)
		NoteEntity parent = noteEntityRepository.findByNoteId(noteInfo.getNoteId());
		if(parent == null) {
			return VarsqlUtils.notFoundResult("msg.data.notfound");
		}
		String viewid = SecurityUtil.userViewId();
		if(!viewid.equals(parent.getRegId()) && noteMappingUserEntityRepository.findByNoteIdAndRecvId(parent.getNoteId(), viewid) == null) {
			return VarsqlUtils.failResult(ResultStatusCode.FORBIDDEN);
		}
		return VarsqlUtils.getResponseResultItemList(noteEntityRepository.findAll(NoteSpec.findUserReply(noteInfo.getNoteId())));
	}

	/**
	 *
	 * @Method Name  : deleteUserMsg
	 * @Method 설명 : 메시지 삭제.
	 * @작성자   : ytkim
	 * @작성일   : 2019. 8. 16.
	 * @변경이력  :
	 * @param messageType
	 * @param selectItem
	 * @return
	 */
	@Transactional(value=ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor=Exception.class)
	public ResponseResult deleteUserMsg(String messageType, String selectItem) {

		String[] noteIdArr = StringUtils.split(selectItem,",");

    	if("send".equals(messageType)){ // 보낸 메시지 삭제시 만 처리.
    		noteEntityRepository.saveAllMsgDelYn(noteIdArr, SecurityUtil.userViewId());
    		noteMappingUserEntityRepository.deleteSendMsgInfo(noteIdArr , SecurityUtil.userViewId());
    	}else {
    		noteMappingUserEntityRepository.deleteRecvMsgInfo(noteIdArr , SecurityUtil.userViewId());
    	}

		return VarsqlUtils.getResponseResultItemOne(1);
	}
}