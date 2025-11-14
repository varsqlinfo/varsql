package com.varsql.web.util;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class MarkdownXssUtilsTest {

	@Test
	void test() {
		String markdown = """
        		asdfasdf
        		
        		
        		<script>
        		
        		alert('xss')
        		
        		</script>

<b>허용 bold</b>
<i>허용 italic</i>
<iframe src="evil.com"></iframe>
<img src=x onerror=alert('XSS')>
<a href="javascript:alert('xss')">링크</a>

inline <object data="xss" onload="evil()"></object> text
        		""";
        
		assertNotEquals(markdown, MarkdownXssUtils.sanitizeAndSerializeHTML(markdown));

	}

}
