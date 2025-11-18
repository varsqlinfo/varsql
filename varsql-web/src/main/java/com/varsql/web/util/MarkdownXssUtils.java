package com.varsql.web.util;

import org.jsoup.Jsoup;
import org.jsoup.nodes.Document;
import org.jsoup.safety.Cleaner;
import org.jsoup.safety.Safelist;

import com.vladsch.flexmark.html.HtmlRenderer;
import com.vladsch.flexmark.parser.Parser;
import com.vladsch.flexmark.util.ast.Node;

/**
 * markdown xss util
 */
public class MarkdownXssUtils {

	private static final Safelist safeList = Safelist.basic()
    .addTags("h1", "h2", "h3", "h4", "h5", "h6")
    .addTags("code", "pre", "hr")
    .addTags("table", "thead", "tbody", "tr", "th", "td")
    .addAttributes("a", "href", "title")
    .addAttributes("img", "src", "alt", "title")
    .addAttributes("code", "class")
    .addProtocols("a", "href", "http", "https", "mailto")
    .addProtocols("img", "src", "http", "https");
	
	static {
		safeList.preserveRelativeLinks(true); // 상대경로 유지!
	}
	
    /** 메인 API — Markdown 내에서 XSS 위험 요소를 코드 블록/인라인 코드로 감싼다. */
    public static String sanitizeAndSerializeHTML(String markdown) {
        
        Node document = Parser.builder().build().parse(markdown);
        
        String html =  HtmlRenderer.builder().build().render(document);
        
        
        Document dirty = Jsoup.parse(html, "http://localhost"); // baseUri 설정!
        Cleaner cleaner = new Cleaner(safeList);

        Document cleanedDoc = cleaner.clean(dirty);
        
        String cleanHtml = cleanedDoc.body().html();

        return cleanHtml;
    }
}
