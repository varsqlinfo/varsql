package com.varsql.web.app.manager.service;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.daracl.common.app.beans.ResponseResult;
import com.daracl.common.constants.ResultStatusCode;
import com.varsql.core.configuration.Configuration;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.otp.OtpLimitEntity;
import com.varsql.web.model.entity.otp.OtpPolicyEntity;
import com.varsql.web.model.entity.otp.TotpEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.user.LoginChallengeRepository;
import com.varsql.web.repository.user.LoginEmailOtpRepository;
import com.varsql.web.repository.user.OtpLimitRepository;
import com.varsql.web.repository.user.OtpPolicyRepository;
import com.varsql.web.repository.user.TotpRecoveryRepository;
import com.varsql.web.repository.user.TotpRepository;
import com.varsql.web.repository.user.UserRepository;
import com.varsql.web.util.SecurityUtil;
import com.varsql.web.util.VarsqlUtils;

import lombok.RequiredArgsConstructor;

/**
 * 사용자별 로그인 추가 인증(OTP) 관리 : 필수 여부 · 허용 수단을 정하고, 등록한 인증 앱과 복구 코드를 초기화한다.
 * 전역 설정(varsql.login.otp.enabled)이 꺼져 있으면 정책을 저장해도 로그인에는 쓰이지 않는다.
 */
@Service
@RequiredArgsConstructor
public class UserOtpMgmtServiceImpl {

	private final UserRepository userRepository;
	private final OtpPolicyRepository otpPolicyRepository;
	private final TotpRepository totpRepository;
	private final TotpRecoveryRepository totpRecoveryRepository;
	private final OtpLimitRepository otpLimitRepository;
	private final LoginChallengeRepository loginChallengeRepository;
	private final LoginEmailOtpRepository loginEmailOtpRepository;

	/** 사용자의 OTP 상태. 비밀키 · 코드는 내려주지 않는다 */
	public ResponseResult<?> detail(String viewid) {
		UserEntity user = userRepository.findByViewid(viewid);
		if (user == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "user not found : " + viewid);
		}
		return ResponseResult.item(toItem(user));
	}

	/** 필수 여부와 허용 수단을 바꾼다 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> savePolicy(String viewid, boolean required, boolean totpAllowed, boolean emailAllowed) {
		UserEntity user = userRepository.findForUpdateByViewid(viewid);
		if (user == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "user not found : " + viewid);
		}
		// 필수인데 쓸 수 있는 수단이 하나도 없으면 로그인할 수 없다
		if (required && !totpAllowed && !emailAllowed) {
			return VarsqlUtils.failResult(ResultStatusCode.DATA_NOT_VALID, null, "at least one otp method is required");
		}
		String actor = SecurityUtil.userViewId();
		OtpPolicyEntity policy = otpPolicyRepository.findById(viewid).orElseGet(() -> new OtpPolicyEntity(viewid, actor));
		policy.change(required, totpAllowed, emailAllowed, actor);
		otpPolicyRepository.save(policy);
		return ResponseResult.item(toItem(user));
	}

	/**
	 * 등록한 인증 앱 · 복구 코드 · 실패 제한 · 대기 중인 로그인 요청을 지운다(휴대폰을 잃어버렸을 때).
	 * 필수 여부와 허용 수단은 그대로 둔다. 다음 로그인에서 인증 앱을 다시 등록한다.
	 */
	@Transactional(value = ResourceConfigConstants.APP_TRANSMANAGER, rollbackFor = Exception.class)
	public ResponseResult<?> reset(String viewid) {
		UserEntity user = userRepository.findForUpdateByViewid(viewid);
		if (user == null) {
			return VarsqlUtils.failResult(ResultStatusCode.NOT_FOUND, null, "user not found : " + viewid);
		}
		totpRecoveryRepository.deleteByUserId(viewid);
		if (totpRepository.existsById(viewid)) totpRepository.deleteById(viewid);
		if (otpLimitRepository.existsById(viewid)) otpLimitRepository.deleteById(viewid);
		loginEmailOtpRepository.deleteByUserId(viewid);
		loginChallengeRepository.deleteByUserId(viewid);
		otpPolicyRepository.findById(viewid).ifPresent(policy -> policy.clearEmailVerification(SecurityUtil.userViewId()));
		totpRepository.flush();
		return ResponseResult.item(toItem(user));
	}

	private Map<String, Object> toItem(UserEntity user) {
		String viewid = user.getViewid();
		OtpPolicyEntity policy = otpPolicyRepository.findById(viewid).orElse(null);
		TotpEntity totp = totpRepository.findById(viewid).orElse(null);
		OtpLimitEntity limit = otpLimitRepository.findById(viewid).orElse(null);
		Timestamp now = Timestamp.from(Instant.now());

		Map<String, Object> item = new LinkedHashMap<>();
		// 전역 설정. 꺼져 있으면 아래 정책은 로그인에 쓰이지 않는다
		item.put("enabled", Configuration.getInstance().isLoginOtpEnabled());
		// 정책 행이 없으면 기본값 : 필수, 인증 앱만
		item.put("required", policy == null || policy.isOtpRequired());
		item.put("totpAllowed", policy == null || policy.isTotpAllowed());
		item.put("emailAllowed", policy != null && policy.isEmailAllowed());
		item.put("appRegistered", totp != null && totp.getActiveSecret() != null);
		item.put("activatedDt", totp == null ? null : totp.getActivatedDt());
		item.put("recoveryRemain", totpRecoveryRepository.countByUserIdAndUsedDtIsNull(viewid));
		item.put("email", user.getUemail());
		item.put("verifiedEmail", policy == null ? null : policy.getVerifiedEmail());
		item.put("locked", limit != null && limit.getLockedUntil() != null && limit.getLockedUntil().after(now));
		return item;
	}
}
