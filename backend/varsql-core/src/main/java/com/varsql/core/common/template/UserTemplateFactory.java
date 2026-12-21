package com.varsql.core.common.template;

import java.io.IOException;
import java.io.StringWriter;
import java.io.Writer;
import java.math.MathContext;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.Future;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.commons.jexl3.JexlArithmetic;
import org.apache.commons.jexl3.JexlBuilder;
import org.apache.commons.jexl3.JexlEngine;
import org.apache.commons.jexl3.JexlException;
import org.apache.commons.jexl3.JexlFeatures;
import org.apache.commons.jexl3.JexlInfo;
import org.apache.commons.jexl3.JxltEngine;
import org.apache.commons.jexl3.MapContext;
import org.apache.commons.jexl3.introspection.JexlPermissions;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.common.template.helper.UserTemplateHelpers;
import com.varsql.core.exception.VarsqlRuntimeException;

/**
 * 사용자 템플릿(객체 메뉴 코드 생성, 텍스트 변환) 실행. 문법은 DDL / SQL 템플릿(TemplateFactory)과 같은 JEXL 템플릿(JXLT)이다.
 *
 * <pre>
 *   ${식}                 값 출력
 *   $$ 문장               0열에서 $$ 로 시작하는 줄은 스크립트(if / for / var). 그 줄은 출력되지 않는다
 *   ${h:camelCase(c.name)} 도우미 함수(UserTemplateHelpers, 네임스페이스 h)
 *   \#{  \${              # / $ 를 글자 그대로 출력
 * </pre>
 *
 * 사용자가 쓴 템플릿을 서버에서 실행하므로 TemplateFactory 와 따로 제한한다.
 * <ul>
 *   <li>권한 : JEXL RESTRICTED(리플렉션 / 클래스 로더 / System / Runtime / 파일 / 스레드 차단) + 도우미 패키지만. String.repeat 차단</li>
 *   <li>기능 : new(객체 생성), import / namespace pragma, annotation, lambda 를 쓰지 못한다</li>
 *   <li>데이터 : 호출하는 쪽이 JSON 값(Map / List / 문자열 / 숫자 / boolean)만 넘긴다</li>
 *   <li>자원 : 템플릿 길이, 결과 길이, 문자열 이어붙이기 길이, 실행 시간(시간이 지나면 취소), 동시 실행 수를 제한한다</li>
 * </ul>
 */
public final class UserTemplateFactory {

	/** 템플릿 최대 길이(문자) */
	public static final int MAX_TEMPLATE_LENGTH = 64 * 1024;

	/** 결과 최대 길이(문자) */
	public static final int MAX_OUTPUT_LENGTH = 2 * 1024 * 1024;

	/** 실행 제한 시간(ms) */
	public static final long TIMEOUT_MILLIS = 3000;

	private static final Pattern INFO_PREFIX = Pattern.compile("^\\S*?template@(\\d+):(\\d+)\\s*(?:\\S+\\s+error\\s*:?\\s*)?");

	private final JxltEngine jxlt;

	private final ThreadPoolExecutor executor;

	private static class FactoryHolder {
		private static final UserTemplateFactory instance = new UserTemplateFactory();
	}

	public static UserTemplateFactory getInstance() {
		return FactoryHolder.instance;
	}

	private UserTemplateFactory() {
		JexlFeatures features = new JexlFeatures()
			.newInstance(false)
			.importPragma(false)
			.namespacePragma(false)
			.annotation(false)
			.lambda(false)
			.pragma(false)
			.loops(true);

		JexlEngine jexl = new JexlBuilder()
			.namespaces(Map.of("h", new UserTemplateHelpers()))
			.permissions(JexlPermissions.RESTRICTED.compose(
				"com.varsql.core.common.template.helper.*",
				// 큰 문자열을 한 번에 만드는 메소드
				"java.lang { String { repeat(); } }"))
			.features(features)
			.strict(true)
			.arithmetic(new LimitedArithmetic(false, MathContext.DECIMAL128, Integer.MIN_VALUE))
			.safe(true)
			.silent(false)
			// 시간이 지나면 실행 스레드를 interrupt 해 반복문을 멈춘다
			.cancellable(true)
			.cache(256)
			.create();
		jxlt = jexl.createJxltEngine();

		AtomicInteger seq = new AtomicInteger();
		executor = new ThreadPoolExecutor(2, 4, 60, TimeUnit.SECONDS, new ArrayBlockingQueue<>(32), r -> {
			Thread t = new Thread(r, "varsql-user-template-" + seq.incrementAndGet());
			t.setDaemon(true);
			return t;
		});
		executor.allowCoreThreadTimeOut(true);
	}

	/**
	 * 템플릿 실행.
	 *
	 * @param template 템플릿
	 * @param data 템플릿 변수(키가 변수 이름). JSON 값만 넣는다
	 * @return 결과
	 * @throws VarsqlRuntimeException EC_TEMPLATE_CONFIGURATION(메시지 : 오류 위치와 내용)
	 */
	public String render(String template, Map<String, ?> data) {
		if (template == null || template.isEmpty()) {
			return "";
		}
		if (template.length() > MAX_TEMPLATE_LENGTH) {
			throw error(null, "template.error.too.long", MAX_TEMPLATE_LENGTH);
		}

		final JxltEngine.Template compiled;
		try {
			compiled = jxlt.createTemplate(new JexlInfo("template", 1, 1), template);
		} catch (JexlException e) {
			throw located(e, "template.error.syntax", e);
		}

		Map<String, Object> vars = data == null ? new HashMap<>() : new HashMap<>(data);
		Future<String> future;
		try {
			future = executor.submit(() -> {
				LimitedWriter writer = new LimitedWriter();
				compiled.evaluate(new TemplateContext(vars), writer);
				return writer.toString();
			});
		} catch (RejectedExecutionException e) {
			throw error(e, "template.error.busy");
		}

		try {
			return future.get(TIMEOUT_MILLIS, TimeUnit.MILLISECONDS);
		} catch (TimeoutException e) {
			future.cancel(true);
			throw error(e, "template.error.timeout", TIMEOUT_MILLIS / 1000);
		} catch (InterruptedException e) {
			future.cancel(true);
			Thread.currentThread().interrupt();
			throw error(e, "template.error.interrupted");
		} catch (ExecutionException e) {
			Throwable cause = e.getCause();
			if (hasCause(cause, TextLimitException.class)) {
				throw error(cause, "template.error.output.too.long", MAX_OUTPUT_LENGTH);
			}
			if (cause instanceof JexlException je) {
				Throwable root = je.getCause();
				if (root instanceof OutputLimitException || (root != null && root.getCause() instanceof OutputLimitException)) {
					throw error(je, "template.error.output.too.long", MAX_OUTPUT_LENGTH);
				}
				throw located(je, "template.error.run", je);
			}
			if (cause instanceof OutputLimitException) {
				throw error(cause, "template.error.output.too.long", MAX_OUTPUT_LENGTH);
			}
			if (cause instanceof StackOverflowError) {
				throw error(cause, "template.error.stack");
			}
			throw error(cause, "template.error.run", String.valueOf(cause));
		}
	}

	/** 한국어 기본 문구(서버가 다국어 메시지를 찾지 못할 때, 로그). 화면 문구는 nl/messages*.xml 의 같은 키를 쓴다 */
	static final Map<String, String> DEFAULT_MESSAGES = Map.ofEntries(
			Map.entry("template.error.too.long", "템플릿이 너무 깁니다(최대 {0}자)."),
			Map.entry("template.error.syntax", "문법 오류 : {0}"),
			Map.entry("template.error.syntax.at", "문법 오류 ({0}줄 {1}열) : {2}"),
			Map.entry("template.error.busy", "템플릿 실행 요청이 많습니다. 잠시 후 다시 실행하세요."),
			Map.entry("template.error.timeout", "실행 시간({0}초)을 넘었습니다. 끝나지 않는 반복문이 있는지 확인하세요."),
			Map.entry("template.error.interrupted", "실행이 중단되었습니다."),
			Map.entry("template.error.output.too.long", "결과가 너무 깁니다(최대 {0}자)."),
			Map.entry("template.error.run", "실행 오류 : {0}"),
			Map.entry("template.error.run.at", "실행 오류 ({0}줄 {1}열) : {2}"),
			Map.entry("template.error.stack", "실행 오류 : 호출이 너무 깊습니다."));

	/** JEXL 오류의 위치(줄, 열)와 내용. 위치가 없으면 line / column 이 null */
	record Located(String line, String column, String detail) {
	}

	/** JEXL 오류 메시지 → 위치(줄:열)와 내용 */
	static Located locate(JexlException e) {
		String msg = String.valueOf(e.getMessage()).trim();
		// 연산 오류는 원인 메시지를 쓴다
		for (Throwable cause = e.getCause(); cause != null; cause = cause.getCause()) {
			if (cause instanceof ArithmeticException && cause.getMessage() != null) {
				msg = msg.replaceFirst("JEXL error : .*$", "") + " " + cause.getMessage();
				break;
			}
		}
		Matcher m = INFO_PREFIX.matcher(msg);
		if (m.find()) {
			return new Located(m.group(1), m.group(2), msg.substring(m.end()).trim());
		}
		return new Located(null, null, msg);
	}

	/** 기본 문구의 {0}, {1} … 를 인자로 바꾼다 */
	static String format(String pattern, Object... args) {
		String text = pattern;
		for (int i = 0; i < args.length; i++) {
			text = text.replace("{" + i + "}", String.valueOf(args[i]));
		}
		return text;
	}

	private static boolean hasCause(Throwable e, Class<? extends Throwable> type) {
		for (Throwable cause = e; cause != null; cause = cause.getCause()) {
			if (type.isInstance(cause)) {
				return true;
			}
		}
		return false;
	}

	/** 위치가 있으면 key.at(줄, 열, 내용), 없으면 key(내용) */
	private static VarsqlRuntimeException located(JexlException e, String key, Throwable cause) {
		Located located = locate(e);
		return located.line() == null
				? error(cause, key, located.detail())
				: error(cause, key + ".at", located.line(), located.column(), located.detail());
	}

	private static VarsqlRuntimeException error(Throwable cause, String key, Object... args) {
		return new VarsqlRuntimeException(VarsqlAppCode.EC_TEMPLATE_CONFIGURATION, format(DEFAULT_MESSAGES.get(key), args), cause).withMessage(key, args);
	}

	/** 없는 변수는 null(빈 값) */
	private static final class TemplateContext extends MapContext {
		TemplateContext(Map<String, Object> vars) {
			super(vars);
		}

		@Override
		public boolean has(String name) {
			return true;
		}
	}

	/** 결과 길이 제한 */
	static final class OutputLimitException extends IOException {
		private static final long serialVersionUID = 1L;

		OutputLimitException() {
			super("output limit");
		}
	}

	private static final class LimitedWriter extends Writer {
		private final StringWriter out = new StringWriter();

		private int length;

		@Override
		public void write(char[] cbuf, int off, int len) throws IOException {
			length += len;
			if (length > MAX_OUTPUT_LENGTH) {
				throw new OutputLimitException();
			}
			out.write(cbuf, off, len);
		}

		@Override
		public void write(String str, int off, int len) throws IOException {
			length += len;
			if (length > MAX_OUTPUT_LENGTH) {
				throw new OutputLimitException();
			}
			out.write(str, off, len);
		}

		@Override
		public void flush() {
		}

		@Override
		public void close() {
		}

		@Override
		public String toString() {
			return out.toString();
		}
	}

	/** 이어붙인 문자열이 너무 길다(결과 길이 제한 오류로 알린다) */
	static final class TextLimitException extends ArithmeticException {
		private static final long serialVersionUID = 1L;

		TextLimitException() {
			super("text too long (max " + MAX_OUTPUT_LENGTH + ")");
		}
	}

	/** 문자열 이어붙이기 결과 길이 제한(반복문으로 큰 문자열을 만드는 것을 막는다) */
	static final class LimitedArithmetic extends JexlArithmetic {
		LimitedArithmetic(boolean strict, MathContext context, int scale) {
			super(strict, context, scale);
		}

		@Override
		protected JexlArithmetic createWithOptions(boolean strict, MathContext context, int scale) {
			return new LimitedArithmetic(strict, context, scale);
		}

		@Override
		public Object add(Object left, Object right) {
			Object result = super.add(left, right);
			if (result instanceof CharSequence cs && cs.length() > MAX_OUTPUT_LENGTH) {
				throw new TextLimitException();
			}
			return result;
		}
	}
}
