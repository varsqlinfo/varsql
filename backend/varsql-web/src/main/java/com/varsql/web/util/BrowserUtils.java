package com.varsql.web.util;

import com.daracl.common.app.beans.ClientInfo;

/**
 * 브라우저 판별. daracl-common 의 CommUtils 에서 브라우저 판별 메소드가 빠져서 따로 둔다.
 * ClientInfo.browser 값은 CommUtils.getClientPcInfo(request) 가 채운다.
 */
public final class BrowserUtils {

	private BrowserUtils() {}

	public static boolean isIE(final ClientInfo clientInfo) {
		return "msie".equalsIgnoreCase(clientInfo.getBrowser());
	}

	public static boolean isChrome(final ClientInfo clientInfo) {
		return "chrome".equalsIgnoreCase(clientInfo.getBrowser());
	}

	public static boolean isFirefox(final ClientInfo clientInfo) {
		return "firefox".equalsIgnoreCase(clientInfo.getBrowser());
	}

	public static boolean isSafari(final ClientInfo clientInfo) {
		return "safari".equalsIgnoreCase(clientInfo.getBrowser());
	}

	public static boolean isOpera(final ClientInfo clientInfo) {
		return "opera".equalsIgnoreCase(clientInfo.getBrowser());
	}
}
