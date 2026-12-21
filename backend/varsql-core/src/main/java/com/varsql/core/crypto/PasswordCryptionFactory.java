package com.varsql.core.crypto;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.configuration.Configuration;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.daracl.common.crypto.EncryptDecryptException;
import com.daracl.common.crypto.impl.AESEncryptDecrypt;
import com.daracl.common.crypto.impl.AbstractCrypto;
import com.daracl.common.crypto.impl.DaraclSeed;
import com.daracl.common.utils.StringUtils;
import com.daracl.common.utils.DaraclReflectionUtils;

/**
 *
 * @FileName  : PasswordCryptionFactory.java
 * @프로그램 설명 : 암호 factory
 * @Date      : 2017. 12. 1.
 * @작성자      : ytkim
 * @변경이력 :
 */
public class PasswordCryptionFactory {
	private final Logger logger = LoggerFactory.getLogger(PasswordCryptionFactory.class);

	private AbstractCrypto abstractCrypto;

	/** 초기화 실패 원인. encrypt/decrypt 호출 시 원인과 함께 실패시킨다 */
	private Throwable initError;

	private static class ConfigurationHolder{
        private static final PasswordCryptionFactory instance = new PasswordCryptionFactory();
    }

	public static PasswordCryptionFactory getInstance() {
		return ConfigurationHolder.instance;
    }

	private PasswordCryptionFactory(){

		String secretKey = Configuration.getInstance().getDbPwSecurityKey();
		String cryptoType = Configuration.getInstance().getDbPWCryptoType();
		String customClass = Configuration.getInstance().getDbPWCustomClass();
		try {
			logger.debug("password crypto type  : {}" , cryptoType);
			if("aes".equals(cryptoType.toLowerCase())) {
				abstractCrypto = new AESEncryptDecrypt(secretKey);
			}else if("seed".equals(cryptoType.toLowerCase())) {
				abstractCrypto = new DaraclSeed(secretKey);
			}else{
				logger.debug("password crypto custom class  : {}" , customClass);
				if("".equals(customClass)) {
					throw new EncryptDecryptException("custom crypto class not found : ["+customClass+"]");
				}else {
					abstractCrypto = (AbstractCrypto)DaraclReflectionUtils.getConstructorIfAvailable(DaraclReflectionUtils.forName(customClass), String.class).newInstance(secretKey);
				}
			}
		}catch(EncryptDecryptException e){
			initError = e;
			logger.error("EncryptionFactory init error :  ",e);
		}catch (Exception | Error e) {
			// AESEncryptDecrypt 는 16자 미만 키에 Error 를 던진다. 잡지 않으면 클래스 초기화가 실패해 이후 호출이 모두 NoClassDefFoundError 가 된다
			initError = e;
			logger.error("password crypto type  : {} :  ",cryptoType);
			logger.error("password crypto custom class  : {}" , customClass);
			logger.error("EncryptionFactory init error :  ",e);
		}
	}

	/** 초기화에 실패했으면 원인과 함께 실패한다(예전에는 abstractCrypto 가 null 이라 NullPointerException 이 났다) */
	private void checkInitialized() {
		if (abstractCrypto == null) {
			throw new VarsqlRuntimeException(VarsqlAppCode.COMM_PASSWORD_ENCRYPTION, "password crypto is not initialized. check db password crypto config", initError);
		}
	}

	public String encrypt(String enc){
		if (StringUtils.isBlank(enc)) {
			return enc;
		}
		checkInitialized();
		try {
			return StringUtils.isBlank(enc) ? enc : abstractCrypto.encrypt(enc);
		}catch(Exception e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.COMM_PASSWORD_ENCRYPTION ,e);
		}
	}

	public String decrypt(String enc){
		if (StringUtils.isBlank(enc)) {
			return enc;
		}
		checkInitialized();
		try {
			return StringUtils.isBlank(enc) ? enc : abstractCrypto.decrypt(enc);
		}catch(Exception e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.COMM_PASSWORD_ENCRYPTION ,e);
		}
	}
}
