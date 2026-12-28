package com.varsql.web.app.admin.service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.dto.template.ContentTemplateRequestDTO;
import com.varsql.web.model.entity.template.ContentTemplateEntity;
import com.varsql.web.repository.template.ContentTemplateRepository;
import com.varsql.web.security.LoginOtpService;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 내용 템플릿(VTCONTENT_TEMPLATE) 관리. 메일 등으로 보내는 제목 · 본문을 관리자가 고친다.
 * 지금 쓰는 템플릿 : otpEmailSend(로그인 OTP 메일. 변수 otpCode, expiresMinutes)
 */
@Service
@RequiredArgsConstructor
public class ContentTemplateServiceImpl {

	private static final Set<String> TEMPLATE_TYPES = Set.of("TEXT", "HTML");

	/** 미리보기에 넣는 예시 값 */
	private static final Map<String, Object> SAMPLE_VARIABLES = Map.of("otpCode", "123456", "expiresMinutes", 5);

	private final ContentTemplateRepository contentTemplateRepository;

	public ResponseResult<?> list() {
		List<Map<String, Object>> list = contentTemplateRepository.findAllByOrderByTemplateIdAsc().stream().map(ContentTemplateServiceImpl::toItem).toList();
		return VarsqlUtils.getResponseResultItemList(list);
	}

	public ResponseResult<?> detail(String templateId) {
		return contentTemplateRepository.findById(templateId)
				.<ResponseResult<?>>map(entity -> ResponseResult.item(toItem(entity)))
				.orElseGet(() -> VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "content template not found : " + templateId));
	}

	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> create(ContentTemplateRequestDTO dto) {
		// 등록할 때만 ID 형식을 본다
		if (!dto.getTemplateId().matches(ContentTemplateRequestDTO.TEMPLATE_ID_PATTERN)) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid template id : " + dto.getTemplateId());
		}
		ResponseResult<?> invalid = validate(dto);
		if (invalid != null) return invalid;
		if (contentTemplateRepository.existsById(dto.getTemplateId())) {
			return VarsqlUtils.failResult(ResultStatusCode.DUPLICATES, null, "content template id already exists : " + dto.getTemplateId());
		}
		ContentTemplateEntity entity = new ContentTemplateEntity();
		entity.setTemplateId(dto.getTemplateId());
		apply(dto, entity);
		return ResponseResult.item(toItem(contentTemplateRepository.save(entity)));
	}

	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> update(String templateId, ContentTemplateRequestDTO dto) {
		ResponseResult<?> invalid = validate(dto);
		if (invalid != null) return invalid;
		ContentTemplateEntity entity = contentTemplateRepository.findById(templateId).orElse(null);
		if (entity == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "content template not found : " + templateId);
		}
		apply(dto, entity);
		return ResponseResult.item(toItem(contentTemplateRepository.save(entity)));
	}

	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> delete(String templateId) {
		if (!contentTemplateRepository.existsById(templateId)) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "content template not found : " + templateId);
		}
		contentTemplateRepository.deleteById(templateId);
		return ResponseResult.item(1);
	}

	/** 저장하지 않은 제목 · 본문에 예시 값을 넣어 본다 */
	public ResponseResult<?> preview(String subject, String content) {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("subject", LoginOtpService.render(subject == null ? "" : subject, SAMPLE_VARIABLES));
		item.put("content", LoginOtpService.render(content == null ? "" : content, SAMPLE_VARIABLES));
		item.put("variables", SAMPLE_VARIABLES);
		return ResponseResult.item(item);
	}

	private static ResponseResult<?> validate(ContentTemplateRequestDTO dto) {
		if (!TEMPLATE_TYPES.contains(dto.getTemplateType())) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "invalid template type : " + dto.getTemplateType());
		}
		return null;
	}

	private static void apply(ContentTemplateRequestDTO dto, ContentTemplateEntity entity) {
		entity.setTemplateName(dto.getTemplateName().trim());
		entity.setTemplateType(dto.getTemplateType());
		entity.setTemplateCont(dto.getTemplateCont());
		entity.setTemplateDesc(dto.getTemplateDesc());
		entity.setSendUser(dto.getSendUser());
		entity.setSendSubject(dto.getSendSubject());
		entity.setUseYn(!"N".equals(dto.getUseYn()));
	}

	private static Map<String, Object> toItem(ContentTemplateEntity entity) {
		Map<String, Object> item = new LinkedHashMap<>();
		item.put("templateId", entity.getTemplateId());
		item.put("templateName", entity.getTemplateName());
		item.put("templateType", entity.getTemplateType());
		item.put("templateCont", entity.getTemplateCont());
		item.put("templateDesc", entity.getTemplateDesc());
		item.put("sendUser", entity.getSendUser());
		item.put("sendSubject", entity.getSendSubject());
		item.put("useYn", entity.isUseYn() ? "Y" : "N");
		item.put("updDt", entity.getUpdDt());
		return item;
	}
}
