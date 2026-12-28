package com.varsql.web.security;

import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.apache.commons.codec.binary.Base32;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.security.authentication.AccountStatusException;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.web.authentication.WebAuthenticationDetails;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.varsql.core.common.constants.VarsqlConstants;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.crypto.PasswordCryptionFactory;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.model.entity.otp.LoginChallengeEntity;
import com.varsql.web.model.entity.otp.LoginEmailOtpEntity;
import com.varsql.web.model.entity.otp.LoginEmailOtpId;
import com.varsql.web.model.entity.otp.OtpLimitEntity;
import com.varsql.web.model.entity.otp.OtpPolicyEntity;
import com.varsql.web.model.entity.otp.TotpEntity;
import com.varsql.web.model.entity.otp.TotpRecoveryEntity;
import com.varsql.web.model.entity.template.ContentTemplateEntity;
import com.varsql.web.model.entity.user.UserEntity;
import com.varsql.web.repository.template.ContentTemplateRepository;
import com.varsql.web.repository.user.LoginChallengeRepository;
import com.varsql.web.repository.user.LoginEmailOtpRepository;
import com.varsql.web.repository.user.OtpLimitRepository;
import com.varsql.web.repository.user.OtpPolicyRepository;
import com.varsql.web.repository.user.TotpRecoveryRepository;
import com.varsql.web.repository.user.TotpRepository;
import com.varsql.web.repository.user.UserRepository;
import com.varsql.web.util.VarsqlUtils;

import jakarta.mail.internet.MimeMessage;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

/**
 * 로그인 추가 인증(OTP). 비밀번호를 확인한 뒤 인증 앱(TOTP) · 이메일 코드 · 복구 코드 가운데 하나를 확인한다.
 *
 * 흐름(모두 로그인 요청 /login_check 한 곳으로 온다. 아이디 · 비밀번호는 매번 함께 보낸다)
 * 1. 비밀번호만 보낸다 → 로그인 대기 요청(10분)을 만들고 다음에 할 일(Next)을 돌려준다.
 *    인증 앱을 쓸 수 있는데 아직 등록하지 않았으면 등록용 키(setupKey)를 함께 준다.
 * 2. otpAction + otpCode 를 보낸다 → 맞으면 로그인이 끝나고(null), 틀리면 Next 를 다시 준다.
 *    otpAction : app(인증 앱 코드), confirm(등록 확인), send(메일 보내기), email(메일 코드), recovery(복구 코드),
 *    enroll(메일 코드로 본인 확인 뒤 인증 앱을 다시 등록)
 *
 * 5번 연속 틀리면 5분 동안 막는다. 메일은 60초에 한 번, 10분에 3번까지 보낸다.
 * 코드 원문 · 세션 ID · 비밀키 원문은 DB 에 두지 않는다.
 */
@Service
public class LoginOtpService {
	private final Logger logger = LoggerFactory.getLogger(LoginOtpService.class);

	private static final String SESSION_KEY = LoginOtpService.class.getName();
	private static final SecureRandom RANDOM = new SecureRandom();
	/** 등록을 마친 요청에 새 복구 코드를 실어 로그인 성공 응답으로 넘긴다 */
	public static final String RECOVERY_CODES = SESSION_KEY + ".codes";
	/** OTP 메일의 내용 템플릿 ID(VTCONTENT_TEMPLATE). 없으면 기본 문구로 보낸다 */
	public static final String OTP_EMAIL_TEMPLATE_ID = "otpEmailSend";

	private static final String KEY_ID = "installation-v1";
	private static final BCryptPasswordEncoder HASH = new BCryptPasswordEncoder();

	/** 로그인 대기 요청의 기한(초) */
	private static final int CHALLENGE_SECONDS = 600;
	/** 이메일 코드의 기한(초) */
	private static final int EMAIL_CODE_SECONDS = 300;
	private static final int MAX_FAILURES = 5;
	private static final int LOCK_SECONDS = 300;
	private static final int SEND_INTERVAL_SECONDS = 60;
	private static final int SEND_WINDOW_SECONDS = 600;
	private static final int SEND_WINDOW_MAX = 3;
	/** 등록을 마치면 내주는 복구 코드 수 */
	private static final int RECOVERY_CODE_COUNT = 10;

	private static final String DEFAULT_SUBJECT = "[VarSQL] Login verification code";
	private static final String DEFAULT_BODY = "VarSQL 로그인 인증 코드 : ${otpCode}\n이 코드는 ${expiresMinutes}분 동안 유효합니다.\n\n"
			+ "Your VarSQL login verification code is ${otpCode}.\nThis code is valid for ${expiresMinutes} minutes.";

	private final OtpPolicyRepository otpPolicyRepository;
	private final UserRepository userRepository;
	private final LoginChallengeRepository loginChallengeRepository;
	private final LoginEmailOtpRepository loginEmailOtpRepository;
	private final OtpLimitRepository otpLimitRepository;
	private final TotpRepository totpRepository;
	private final ContentTemplateRepository contentTemplateRepository;
	private final TotpRecoveryRepository totpRecoveryRepository;
	private final JavaMailSender mail;

	public LoginOtpService(OtpPolicyRepository otpPolicyRepository, UserRepository userRepository, LoginChallengeRepository loginChallengeRepository,
			LoginEmailOtpRepository loginEmailOtpRepository, OtpLimitRepository otpLimitRepository, TotpRepository totpRepository,
			ContentTemplateRepository contentTemplateRepository, TotpRecoveryRepository totpRecoveryRepository,
			@Qualifier(ResourceConfigConstants.MAIL_SERVICE) JavaMailSender mail) {
		this.otpPolicyRepository = otpPolicyRepository;
		this.userRepository = userRepository;
		this.loginChallengeRepository = loginChallengeRepository;
		this.loginEmailOtpRepository = loginEmailOtpRepository;
		this.otpLimitRepository = otpLimitRepository;
		this.totpRepository = totpRepository;
		this.contentTemplateRepository = contentTemplateRepository;
		this.totpRecoveryRepository = totpRecoveryRepository;
		this.mail = mail;
	}

	/** 로그인 요청을 인증 단계까지 넘기는 상세 정보(세션과 OTP 파라미터를 읽는다) */
	public static class Details extends WebAuthenticationDetails {
		private static final long serialVersionUID = 1L;
		private transient HttpServletRequest request;

		public Details(HttpServletRequest request) {
			super(request);
			this.request = request;
		}

		HttpServletRequest takeRequest() {
			HttpServletRequest current = request;
			request = null;
			return current;
		}
	}

	/**
	 * 비밀번호 다음에 할 일.
	 * otpStatus : REQUIRED(코드 입력), SETUP(인증 앱 등록 — setupKey), UNAVAILABLE(쓸 수 있는 수단 없음), SENT(메일 보냄),
	 * SEND_FAILED(메일 발송 실패), RATE_LIMIT(메일 발송 제한), INVALID(코드 틀림), LOCKED(잠김)
	 */
	public record Next(String otpStatus, boolean emailAvailable, boolean appAvailable, boolean canEnroll, String setupKey) {}

	/** 비밀번호는 맞았고 추가 인증이 남았다. 다른 인증 방법으로 넘어가지 않게 계정 상태 예외로 둔다 */
	public static class Required extends AccountStatusException {
		private static final long serialVersionUID = 1L;
		private final transient Next next;

		Required(Next next) {
			super("OTP verification required");
			this.next = next;
		}

		public Next getNext() {
			return next;
		}
	}

	private static long seconds(Timestamp time) {
		return time == null ? 0 : time.toInstant().getEpochSecond();
	}

	private static Timestamp stamp(long seconds) {
		return Timestamp.from(Instant.ofEpochSecond(seconds));
	}

	/**
	 * 추가 인증을 확인한다.
	 *
	 * @return 로그인을 끝내도 되면 null, 더 할 일이 있으면 그 내용
	 */
	@Transactional(ResourceConfigConstants.APP_TRANSMANAGER)
	public Next verify(User user, HttpServletRequest request) {
		String id = user.getViewid();
		// 같은 사용자의 OTP 상태 변경을 한 번에 하나씩 처리하도록 사용자 행을 잠근다(첫 등록 때도)
		UserEntity lockedUser = userRepository.findForUpdateByViewid(id);
		if (lockedUser == null) throw new BadCredentialsException("User no longer exists");
		OtpPolicyEntity policy = otpPolicyRepository.findById(id).orElse(null);
		if (policy != null && !policy.isOtpRequired()) return null;
		if (request == null || !VarsqlUtils.isAjaxRequest(request)) throw new BadCredentialsException("OTP required");

		Timestamp now = Timestamp.from(Instant.now());
		// 사용자 행을 잠갔으므로 제한 상태는 처음 한 번만 만들어진다
		OtpLimitEntity limit = otpLimitRepository.findById(id).orElseGet(() -> otpLimitRepository.save(new OtpLimitEntity(id, now)));
		TotpEntity totp = totpRepository.findById(id).orElse(null);
		if (totp != null) totp.clearExpiredEnrollment(now);

		String userEmail = lockedUser.getUemail();
		// 주소가 바뀌었으면 소유 확인 기록을 지운다
		if (policy != null && policy.getVerifiedEmail() != null && !policy.getVerifiedEmail().equals(userEmail)) {
			policy.clearEmailVerification(id);
		}
		String emailAddress = policy != null && policy.isEmailAllowed() ? userEmail : null;
		boolean allowApp = policy == null || policy.isTotpAllowed();
		boolean email = emailAddress != null && !emailAddress.isBlank();
		boolean app = allowApp && totp != null && totp.getActiveSecret() != null;
		// 등록된 인증 앱을 바꾸려면 메일 코드로 본인 확인을 거친다
		boolean canEnroll = email && app;

		long lockedUntil = seconds(limit.getLockedUntil());
		if (lockedUntil > seconds(now)) return new Next("LOCKED", email, app, false, null);

		HttpSession session = request.getSession();
		String cid = (String) session.getAttribute(SESSION_KEY + ".id");
		String action = request.getParameter("otpAction");
		String binding = binding(session.getId(), String.valueOf(userEmail), String.valueOf(emailAddress));
		LoginChallengeEntity challenge = action == null || cid == null ? null
				: loginChallengeRepository.findByChallengeIdAndUserIdAndSessionHashAndStatusAndExpiresDtAfter(
						cid, id, binding, LoginChallengeEntity.PENDING, now).orElse(null);
		if (challenge == null) {
			// 비밀번호만 왔거나 앞의 요청이 끝났다 : 새 로그인 대기 요청을 만든다
			loginChallengeRepository.cancelChallenges(id, cid, now);
			request.changeSessionId();
			cid = newId();
			loginChallengeRepository.save(new LoginChallengeEntity(cid, id,
					binding(session.getId(), String.valueOf(userEmail), String.valueOf(emailAddress)), now, stamp(seconds(now) + CHALLENGE_SECONDS)));
			session.setAttribute(SESSION_KEY + ".id", cid);
			session.removeAttribute(SESSION_KEY + ".pending");
			if (allowApp && !app) return beginEnrollment(session, id, cid, seconds(now) + CHALLENGE_SECONDS, email, false);
			return new Next(email || app ? "REQUIRED" : "UNAVAILABLE", email, app, canEnroll, null);
		}
		long expires = seconds(challenge.getExpiresDt());

		if ("send".equals(action) && email) {
			return sendEmailCode(challenge, limit, cid, emailAddress, expires, now, email, app, canEnroll);
		}

		String code = request.getParameter("otpCode");
		String method = null;
		if ("recovery".equals(action) && app && code != null && code.matches("[0-9a-fA-F]{24}")) {
			for (TotpRecoveryEntity candidate : totpRecoveryRepository.findByUserIdAndUsedDtIsNull(id)) {
				if (HASH.matches(code.toLowerCase(Locale.ROOT), candidate.getCodeHash())) {
					// 사용자 행을 잠근 트랜잭션 안에서 사용 시각을 남긴다(한 번만 쓸 수 있다)
					candidate.markUsed(Timestamp.from(Instant.now()));
					method = "RECOVERY";
					break;
				}
			}
		} else if (code != null && code.matches("[0-9]{6}")) {
			if (email && ("email".equals(action) || ("enroll".equals(action) && canEnroll)) && checkEmail(challenge, cid, code, now)) {
				challenge.setActiveMailVersion(null);
				verifiedEmail(policy, emailAddress, now, id);
				if ("enroll".equals(action)) {
					return beginEnrollment(session, id, cid, expires, email, app);
				}
				method = "EMAIL";
			} else if ("app".equals(action) && app) {
				long step = matchedStep(totp.getActiveSecret(), code, seconds(now));
				if (step >= 0 && totp.markStepUsed(step, KEY_ID, now)) method = "TOTP";
			} else if ("confirm".equals(action) && allowApp && totp != null) {
				String pending = totp.findPendingSecret(KEY_ID, now);
				if (pending != null && binding(cid, pending, id).equals(session.getAttribute(SESSION_KEY + ".pending"))) {
					long step = matchedStep(pending, code, seconds(now));
					if (step >= 0) {
						totp.activatePendingEnrollment(step, now);
						if (policy == null) {
							otpPolicyRepository.save(new OtpPolicyEntity(id, id));
						}
						request.setAttribute(RECOVERY_CODES, issueRecoveryCodes(id));
						method = "TOTP";
					}
				}
			}
		}
		if (method == null) {
			int failures = (lockedUntil > 0 ? 0 : limit.getFailCount()) + 1;
			limit.recordFailure(failures, failures >= MAX_FAILURES ? stamp(seconds(now) + LOCK_SECONDS) : null, now);
			return new Next(failures >= MAX_FAILURES ? "LOCKED" : "INVALID", email, app, canEnroll, null);
		}
		if (!challenge.markUsed(method, Timestamp.from(Instant.now()))) {
			throw new BadCredentialsException("Expired verification request");
		}
		session.removeAttribute(SESSION_KEY + ".id");
		session.removeAttribute(SESSION_KEY + ".pending");
		limit.recordFailure(0, null, now);
		return null;
	}

	/** 이메일 코드를 만들어 보낸다. 발급 정보를 먼저 저장하고 발송 결과를 같은 순번에 남긴다 */
	private Next sendEmailCode(LoginChallengeEntity challenge, OtpLimitEntity limit, String cid, String emailAddress, long expires, Timestamp now,
			boolean email, boolean app, boolean canEnroll) {
		boolean sameWindow = seconds(now) < seconds(limit.getSendWindowDt()) + SEND_WINDOW_SECONDS;
		if (seconds(now) < seconds(limit.getLastSendDt()) + SEND_INTERVAL_SECONDS || (sameWindow && limit.getSendCount() >= SEND_WINDOW_MAX)) {
			return new Next("RATE_LIMIT", email, app, canEnroll, null);
		}
		limit.recordSendAttempt(now, sameWindow ? limit.getSendWindowDt() : now, sameWindow ? limit.getSendCount() + 1 : 1);
		String code = String.format(Locale.ROOT, "%06d", RANDOM.nextInt(1000000));
		long expiration = Math.min(expires, seconds(now) + EMAIL_CODE_SECONDS);
		int version = loginEmailOtpRepository.findFirstByIdChallengeIdOrderByIdIssueVersionDesc(cid)
				.map(LoginEmailOtpEntity::getIssueVersion).orElse(0) + 1;
		LoginEmailOtpEntity issuedCode = loginEmailOtpRepository.saveAndFlush(new LoginEmailOtpEntity(cid, version,
				emailMac(cid, version, code), KEY_ID, stamp(expiration)));
		try {
			mail.send(emailMessage(emailAddress, code, (expiration - seconds(now) + 59) / 60));
		} catch (Exception e) {
			// 실패해도 앞에 보낸 코드는 원래 기한까지 쓸 수 있다
			logger.error("otp mail send error : {}", e.getMessage());
			issuedCode.recordSendResult(LoginEmailOtpEntity.FAILED, null);
			return new Next("SEND_FAILED", email, app, canEnroll, null);
		}
		issuedCode.recordSendResult(LoginEmailOtpEntity.SENT, Timestamp.from(Instant.now()));
		challenge.setActiveMailVersion(version);
		return new Next("SENT", email, app, canEnroll, null);
	}

	/** 이메일 코드로 본인 확인을 마친 주소를 소유 확인한 주소로 남긴다 */
	private void verifiedEmail(OtpPolicyEntity policy, String emailAddress, Timestamp now, String id) {
		if (policy != null) policy.verifyEmail(emailAddress, now, id);
	}

	/**
	 * OTP 메일. 내용 템플릿(otpEmailSend)이 있고 사용 중이면 그 제목 · 본문을 쓰고, 없거나 본문에 코드가 들어가지 않으면 기본 문구로 보낸다.
	 * 템플릿의 ${otpCode}, ${expiresMinutes} 자리에 값을 넣는다.
	 */
	private MimeMessage emailMessage(String to, String code, long expiresMinutes) throws Exception {
		Map<String, Object> variables = Map.of("otpCode", code, "expiresMinutes", expiresMinutes);
		String from = Configuration.getInstance().getMailConfigBean().getFromUser();
		String subject = DEFAULT_SUBJECT;
		String body = render(DEFAULT_BODY, variables);
		boolean html = false;

		ContentTemplateEntity template = contentTemplateRepository.findById(OTP_EMAIL_TEMPLATE_ID).filter(ContentTemplateEntity::isUseYn).orElse(null);
		if (template != null) {
			if (template.getSendUser() != null && !template.getSendUser().isBlank()) from = template.getSendUser().trim();
			if (template.getSendSubject() != null && !template.getSendSubject().isBlank()) {
				String rendered = render(template.getSendSubject(), variables);
				if (!rendered.isBlank()) subject = rendered;
			}
			if (template.getTemplateCont() != null && !template.getTemplateCont().isBlank()) {
				String rendered = render(template.getTemplateCont(), variables);
				// 코드가 빠진 메일은 쓸모가 없다
				if (rendered.contains(code)) {
					body = rendered;
					html = "HTML".equalsIgnoreCase(template.getTemplateType());
				} else {
					logger.warn("content template {} has no ${otpCode}. default text is used.", OTP_EMAIL_TEMPLATE_ID);
				}
			}
		}

		MimeMessage message = mail.createMimeMessage();
		MimeMessageHelper helper = new MimeMessageHelper(message, false, VarsqlConstants.CHAR_SET);
		helper.setFrom(from);
		helper.setTo(to);
		helper.setSubject(subject);
		helper.setText(body, html);
		return message;
	}

	/** 템플릿의 ${이름} 을 값으로 바꾼다. 모르는 이름은 그대로 둔다 */
	public static String render(String template, Map<String, Object> variables) {
		String result = template;
		for (Map.Entry<String, Object> entry : variables.entrySet()) {
			result = result.replace("${" + entry.getKey() + "}", String.valueOf(entry.getValue()));
		}
		return result;
	}

	private static byte[] randomBytes(int length) {
		byte[] bytes = new byte[length];
		RANDOM.nextBytes(bytes);
		return bytes;
	}

	/** 인증 앱 등록을 시작한다 : 새 비밀키를 대기 키로 두고 화면에 보여 줄 키를 돌려준다 */
	private Next beginEnrollment(HttpSession session, String id, String cid, long expires, boolean email, boolean app) {
		String key = new Base32().encodeToString(randomBytes(20));
		String encrypted = PasswordCryptionFactory.getInstance().encrypt(key);
		Timestamp expiresAt = stamp(expires);
		Timestamp updatedAt = Timestamp.from(Instant.now());
		Optional<TotpEntity> enrollment = totpRepository.findById(id);
		if (enrollment.isPresent()) {
			enrollment.orElseThrow().stageEnrollment(encrypted, KEY_ID, expiresAt, updatedAt);
		} else {
			totpRepository.save(new TotpEntity(id, encrypted, KEY_ID, expiresAt, updatedAt));
		}
		// 이 요청에서 내준 키만 확인할 수 있게 세션에 묶는다
		session.setAttribute(SESSION_KEY + ".pending", binding(cid, encrypted, id));
		return new Next("SETUP", email, app, false, key);
	}

	private boolean checkEmail(LoginChallengeEntity challenge, String cid, String code, Timestamp now) {
		Integer version = challenge.getActiveMailVersion();
		if (version == null) return false;

		return loginEmailOtpRepository.findById(new LoginEmailOtpId(cid, version))
				.filter(mailCode -> mailCode.isUsable(KEY_ID, now))
				.map(mailCode -> MessageDigest.isEqual(HexFormat.of().parseHex(mailCode.getCodeMac().trim()),
						HexFormat.of().parseHex(emailMac(cid, version, code))))
				.orElse(false);
	}

	private static String newId() {
		return UUID.randomUUID().toString().replace("-", "");
	}

	private static String binding(String... parts) {
		try {
			return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(
					String.join("|", parts).getBytes(StandardCharsets.UTF_8)));
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	private static String emailMac(String cid, int version, String code) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			String master = Configuration.getInstance().getDbPwSecurityKey();
			mac.init(new SecretKeySpec(master.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
			return HexFormat.of().formatHex(mac.doFinal(("login-email:" + cid + ":" + version + ":" + code).getBytes(StandardCharsets.US_ASCII)));
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}

	/** 코드가 맞는 시간 구간(앞뒤 30초까지 허용). 없으면 -1 */
	private static long matchedStep(String encrypted, String code, long now) {
		String key = PasswordCryptionFactory.getInstance().decrypt(encrypted);
		for (long step = now / 30 - 1; step <= now / 30 + 1; step++) {
			if (MessageDigest.isEqual(totp(key, step).getBytes(StandardCharsets.US_ASCII), code.getBytes(StandardCharsets.US_ASCII))) return step;
		}
		return -1;
	}

	/** 기존 복구 코드를 버리고 새로 내준다. 원문은 이때 한 번만 화면에 보인다 */
	private List<String> issueRecoveryCodes(String id) {
		totpRecoveryRepository.deleteByUserId(id);
		List<String> codes = new ArrayList<String>();
		for (int i = 0; i < RECOVERY_CODE_COUNT; i++) {
			String code = HexFormat.of().formatHex(randomBytes(12));
			totpRecoveryRepository.save(new TotpRecoveryEntity(newId(), id, HASH.encode(code)));
			codes.add(code);
		}
		return codes;
	}

	/** RFC 6238 TOTP(HMAC-SHA1, 30초, 6자리) — Google · Microsoft Authenticator 와 같다 */
	public static String totp(String base32, long step) {
		try {
			Mac mac = Mac.getInstance("HmacSHA1");
			mac.init(new SecretKeySpec(new Base32().decode(base32), "HmacSHA1"));
			byte[] hash = mac.doFinal(ByteBuffer.allocate(8).putLong(step).array());
			int offset = hash[hash.length - 1] & 15;
			int binary = ByteBuffer.wrap(hash, offset, 4).getInt() & 0x7fffffff;
			return String.format(Locale.ROOT, "%06d", binary % 1000000);
		} catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}
}
