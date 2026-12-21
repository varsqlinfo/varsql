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

}
