package com.varsql.web.util;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class MarkdownXssUtilsTest {

	@Test
	void test() {
		String markdown = """
        		asdfasdf
        		
        		
        		http://localhost:12345/varsql/user/


[http://localhost:12345/varsql/user/sss](http://localhost:12345/varsql/user/)
        		
        		
        		![image.png](/varsql/imageView/20251143377d01f3b8445d8a6d849ca7388aad)
        		
        		<script>
        		
        		alert('xss')
        		
        		</script>

<b>허용 bold</b>
<i>허용 italic</i>
```
<iframe src="evil.com"></iframe>
<img src=x onerror=alert('XSS')>
<a href="javascript:alert('xss')">링크</a>
```
<iframe src="evil.com"></iframe>
<img src=x onerror=alert('XSS')>
<a href="javascript:alert('xss')">링크</a>

inline <object data="xss" onload="evil()"></object> text
        		""";
		
		System.out.println("ffffffffff : "+MarkdownXssUtils.sanitizeAndSerializeHTML(markdown));
        
		//assertNotEquals(markdown, MarkdownXssUtils.sanitizeAndSerializeHTML(markdown));

	}

	@Test
	void boardImageUrlIsKeptAndOtherRelativeOrDataUrlsAreRemoved() {
		String ok = "<p><img src=\"/varsql/api/files/images/202612ab12CD34\" alt=\"a\"></p>";
		assertTrue(MarkdownXssUtils.sanitizeAndSerializeHTML(ok).contains("src=\"/varsql/api/files/images/202612ab12CD34\""));
		// 컨텍스트 경로가 없을 때
		assertTrue(MarkdownXssUtils.sanitizeAndSerializeHTML("<img src=\"/api/files/images/202612abcd\">").contains("/api/files/images/202612abcd"));
		// 외부 주소는 그대로
		assertTrue(MarkdownXssUtils.sanitizeAndSerializeHTML("<img src=\"https://varsql.com/a.png\">").contains("https://varsql.com/a.png"));

		for (String bad : new String[] {
				"/varsql/api/files/images/../../admin", "/varsql/api/files/download?x=1", "/varsql/api/files/images/202612ab?x=1",
				"data:image/png;base64,AAAA", "javascript:alert(1)", "//evil.com/api/files/images/202612ab" }) {
			String html = MarkdownXssUtils.sanitizeAndSerializeHTML("<img src=\"" + bad + "\" onerror=\"x()\">");
			assertFalse(html.contains("src="), bad + " -> " + html);
			assertFalse(html.contains("onerror"), html);
		}
	}

}
