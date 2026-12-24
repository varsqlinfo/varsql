package com.varsql.core.crypto;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Properties;

import org.junit.jupiter.api.Test;

import com.varsql.core.exception.VarsqlRuntimeException;

/** 설정 파일(db.xml)에 넣는 내부 db 비밀번호 암호화 */
class DbConfigPasswordTest {

	private static Properties props(String key) {
		Properties props = new Properties();
		props.setProperty("varsql.db.pw.secret.key", key);
		return props;
	}

	@Test
	void encryptsAndDecryptsWithTheSameKey() {
		Properties props = props("test-secret-key-0123456789-abcdefghij");
		String plain = "t3st!pw<&>";

		String value = DbConfigPassword.encrypt(props, plain);

		assertTrue(DbConfigPassword.isEncrypted(value));
		assertFalse(value.contains(plain));
		assertEquals(plain, DbConfigPassword.decrypt(props, value));
	}

	/** 예전 설치의 평문 값과 빈 값은 그대로 쓴다 */
	@Test
	void plainValueIsUsedAsIs() {
		Properties props = new Properties();

		assertEquals("plainpw", DbConfigPassword.decrypt(props, "plainpw"));
		assertEquals("", DbConfigPassword.decrypt(props, ""));
		assertEquals("", DbConfigPassword.decrypt(props, null));
		assertEquals("", DbConfigPassword.encrypt(props, ""));
		assertEquals("", DbConfigPassword.encrypt(props, null));
		assertFalse(DbConfigPassword.isEncrypted("ENC()"));
	}

	/** 키가 다르면 풀리지 않는다(다른 값이 나오거나 오류) */
	@Test
	void differentKeyDoesNotDecrypt() {
		String value = DbConfigPassword.encrypt(props("test-secret-key-0123456789-abcdefghij"), "t3stpw");
		Properties other = props("other-secret-key-9876543210-zyxwvutsrq");

		try {
			assertNotEquals("t3stpw", DbConfigPassword.decrypt(other, value));
		} catch (VarsqlRuntimeException e) {
			assertTrue(e.getMessage().contains("varsql.db.pw.secret.key"));
		}
	}

	/** 방식이 aes / seed 가 아닌데 custom class 가 없으면 원인과 함께 실패한다 */
	@Test
	void unknownCryptoTypeFails() {
		Properties props = props("test-secret-key-0123456789-abcdefghij");
		props.setProperty("varsql.db.pw.crpyto", "custom");

		assertThrows(VarsqlRuntimeException.class, () -> DbConfigPassword.encrypt(props, "t3stpw"));
	}
}
