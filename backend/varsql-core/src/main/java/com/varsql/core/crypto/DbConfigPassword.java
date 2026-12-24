package com.varsql.core.crypto;

import java.util.Properties;

import com.daracl.common.crypto.EncryptDecryptException;
import com.daracl.common.crypto.impl.AESEncryptDecrypt;
import com.daracl.common.crypto.impl.AbstractCrypto;
import com.daracl.common.crypto.impl.DaraclSeed;
import com.daracl.common.utils.DaraclReflectionUtils;
import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.exception.VarsqlRuntimeException;

/**
 * 설정 파일(config/db.xml)에 넣는 내부 db 비밀번호의 암호화.
 * 암호화한 값은 ENC(...) 로 감싸서 넣고, 감싸지 않은 값은 예전 설치의 평문으로 보고 그대로 쓴다.
 * 키와 방식은 varsql.properties 의 varsql.db.pw.secret.key / varsql.db.pw.crpyto / varsql.db.pw.custom.class 를 쓴다
 * (접속 정보 비밀번호와 같은 키). 키를 바꾸면 db.xml 의 비밀번호도 다시 넣어야 한다.
 * Configuration 이 db.xml 을 읽는 도중에 쓰므로 Configuration 을 참조하지 않는다.
 */
public final class DbConfigPassword {

	public static final String PREFIX = "ENC(";
	public static final String SUFFIX = ")";

	/** varsql.properties 에 값이 없을 때의 기본 값(Configuration 의 기본 값과 같다) */
	public static final String DEFAULT_SECRET_KEY = "MTZkNzMwM2QtMDQ4NS0zOTlhLWEyZmMtODAwNTg0NDY0NzZk";
	public static final String DEFAULT_CRYPTO_TYPE = "aes";

	private DbConfigPassword() {
	}

	/** 암호화한 값(ENC(...))인지 */
	public static boolean isEncrypted(String value) {
		return value != null && value.length() > PREFIX.length() + SUFFIX.length() && value.startsWith(PREFIX) && value.endsWith(SUFFIX);
	}

	/**
	 * db.xml 에 넣을 값. 빈 비밀번호는 그대로 빈 값이다
	 *
	 * @param props varsql.properties
	 * @param plain 비밀번호
	 * @return ENC(암호문)
	 */
	public static String encrypt(Properties props, String plain) {
		if(plain == null || plain.isEmpty()) {
			return "";
		}
		try {
			return PREFIX + newCrypto(props).encrypt(plain) + SUFFIX;
		} catch (Exception | Error e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.COMM_PASSWORD_ENCRYPTION, "db.xml password encrypt error : " + e.getMessage(), e);
		}
	}

	/**
	 * db.xml 의 값에서 비밀번호를 얻는다. ENC(...) 가 아니면 평문으로 보고 그대로 돌려준다
	 *
	 * @param props varsql.properties
	 * @param value db.xml 의 password 값
	 * @return 비밀번호
	 */
	public static String decrypt(Properties props, String value) {
		if(!isEncrypted(value)) {
			return value == null ? "" : value;
		}
		try {
			return newCrypto(props).decrypt(value.substring(PREFIX.length(), value.length() - SUFFIX.length()));
		} catch (Exception | Error e) {
			// 값은 남기지 않는다
			throw new VarsqlRuntimeException(VarsqlAppCode.COMM_PASSWORD_ENCRYPTION
				, "db.xml password decrypt error. check varsql.db.pw.secret.key in varsql.properties : " + e.getMessage(), e);
		}
	}

	private static AbstractCrypto newCrypto(Properties props) throws Exception {
		String secretKey = props.getProperty("varsql.db.pw.secret.key", DEFAULT_SECRET_KEY);
		String cryptoType = props.getProperty("varsql.db.pw.crpyto", DEFAULT_CRYPTO_TYPE).toLowerCase();
		String customClass = props.getProperty("varsql.db.pw.custom.class", "");

		if("aes".equals(cryptoType)) {
			return new AESEncryptDecrypt(secretKey);
		}
		if("seed".equals(cryptoType)) {
			return new DaraclSeed(secretKey);
		}
		if("".equals(customClass)) {
			throw new EncryptDecryptException("custom crypto class not found : [" + customClass + "]");
		}
		return (AbstractCrypto) DaraclReflectionUtils.getConstructorIfAvailable(DaraclReflectionUtils.forName(customClass), String.class).newInstance(secretKey);
	}
}
