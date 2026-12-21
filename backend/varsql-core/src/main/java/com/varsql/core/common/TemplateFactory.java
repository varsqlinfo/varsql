package com.varsql.core.common;

import java.beans.BeanInfo;
import java.beans.IntrospectionException;
import java.beans.Introspector;
import java.beans.PropertyDescriptor;
import java.io.StringWriter;
import java.lang.reflect.Method;
import java.util.HashMap;
import java.util.Map;

import org.apache.commons.jexl3.JexlArithmetic;
import org.apache.commons.jexl3.JexlBuilder;
import org.apache.commons.jexl3.JexlContext;
import org.apache.commons.jexl3.JexlEngine;
import org.apache.commons.jexl3.JexlException;
import org.apache.commons.jexl3.JxltEngine;
import org.apache.commons.jexl3.MapContext;
import org.apache.commons.jexl3.introspection.JexlPermissions;

import com.varsql.core.common.code.VarsqlAppCode;
import com.varsql.core.exception.VarsqlRuntimeException;
import com.varsql.core.sql.template.TemplateHelpers;

/**
 * -----------------------------------------------------------------------------
 * @desc		: 텍스트 템플릿(DDL / SQL / 설정 파일). Apache Commons JEXL 템플릿(JXLT)을 쓴다.
 *
 * <pre>
 * 문법
 *   ${식}            값 출력(HTML 이스케이프 없음)
 *   $$ 문장          0열에서 $$ 로 시작하는 줄은 스크립트(if / for / var). 그 줄은 출력되지 않는다
 *   \#{name}         #{name} 을 그대로 출력(JXLT 지연 식 #{} 과 구분). SQL 바인드 자리에 쓴다
 *   ${h:함수(...)}   TemplateHelpers 의 함수(네임스페이스 h)
 *
 *   $$ if (ddlOpt.addDropClause) {
 *   DROP TABLE ${objectName};
 *   $$ }
 *   $$ for (var c : columnList) {
 *       ${c.name}
 *   $$ }
 * </pre>
 *
 * <ul>
 *   <li>파라미터가 Map 이면 키를, 객체면 getter 프로퍼티를 변수로 쓴다.</li>
 *   <li>없는 변수 / null 은 빈 값(false)으로 본다. 허용되지 않은 클래스의 프로퍼티나 없는 프로퍼티를 읽으면 오류가 난다.</li>
 *   <li>템플릿은 소스에 들어 있는 것만 쓴다(사용자 입력을 템플릿으로 컴파일하지 않는다). 값은 그대로 출력되므로
 *       SQL 식별자처럼 사용자 값이 들어가는 곳은 호출하는 쪽에서 검증한다.</li>
 * </ul>
 * -----------------------------------------------------------------------------
 */
public class TemplateFactory {

	/** 템플릿이 프로퍼티를 읽을 수 있는 패키지(JEXL 기본 권한 RESTRICTED 에 더한다) */
	private static final String[] ALLOW_PACKAGES = {
		"com.varsql.core.db.valueobject.*",
		"com.varsql.core.db.valueobject.ddl.*",
		"com.varsql.core.sql.template.*",
		"com.daracl.common.app.beans.*",
	};

	private final JxltEngine jxlt;

	private static class FactoryHolder{
		private static final TemplateFactory instance = new TemplateFactory();
	}

	public static TemplateFactory getInstance() {
		return FactoryHolder.instance;
	}

	private TemplateFactory(){
		JexlEngine jexl = new JexlBuilder()
			.namespaces(Map.of("h", new TemplateHelpers()))
			.permissions(JexlPermissions.RESTRICTED.compose(ALLOW_PACKAGES))
			// 프로퍼티 / 메소드를 못 찾으면 오류(권한 누락, 오타를 바로 드러낸다)
			.strict(true)
			// 연산에서 null 은 빈 값 / false 로 본다. null 객체의 프로퍼티는 null
			.arithmetic(new JexlArithmetic(false))
			.safe(true)
			.silent(false)
			.create();
		jxlt = jexl.createJxltEngine();
	}

	/**
	 * 템플릿 컴파일. 컴파일한 템플릿은 여러 스레드에서 같이 써도 된다.
	 *
	 * @param template 템플릿 문자열
	 * @return 컴파일한 템플릿
	 */
	public TextTemplate compileInline(String template) {
		try {
			return new TextTemplate(jxlt.createTemplate(template));
		} catch (JexlException e) {
			throw new VarsqlRuntimeException(VarsqlAppCode.EC_TEMPLATE_CONFIGURATION, "template compile error : " + e.getMessage(), e);
		}
	}

	/**
	 * template render
	 *
	 * @param template 템플릿
	 * @param param 템플릿 파람(Map 또는 객체)
	 * @return 결과 문자열
	 <pre>
	 Map param = new HashMap();
	 param.put("aaa","asdf");
	 String renderTempalte = render("&lt;test&gt;${aaa}&lt;/test&gt;",param);
	 </pre>
	 */
	public String render(String template, Object param) {
		return compileInline(template).apply(param);
	}

	/** 컴파일한 템플릿 */
	public static final class TextTemplate {
		private final JxltEngine.Template template;

		private TextTemplate(JxltEngine.Template template) {
			this.template = template;
		}

		public String apply(Object param) {
			StringWriter writer = new StringWriter();
			try {
				template.evaluate(toContext(param), writer);
			} catch (JexlException e) {
				throw new VarsqlRuntimeException(VarsqlAppCode.EC_TEMPLATE_CONFIGURATION, "template render error : " + e.getMessage(), e);
			}
			return writer.toString();
		}
	}

	/** 없는 변수를 null 로 보는 컨텍스트 */
	private static final class TemplateContext extends MapContext {
		TemplateContext(Map<String, Object> vars) {
			super(vars);
		}

		@Override
		public boolean has(String name) {
			return true;
		}
	}

	/** 파라미터를 템플릿 변수로 바꾼다. Map 은 키, 객체는 getter 프로퍼티(값은 원래 객체 그대로) */
	static JexlContext toContext(Object param) {
		return new TemplateContext(toVars(param));
	}

	/** 파라미터 -> 템플릿 변수 Map(toContext 와 같은 규칙) */
	static Map<String, Object> toVars(Object param) {
		Map<String, Object> vars = new HashMap<>();
		if (param instanceof Map<?, ?> map) {
			map.forEach((k, v) -> vars.put(String.valueOf(k), v));
		} else if (param != null) {
			try {
				BeanInfo info = Introspector.getBeanInfo(param.getClass(), Object.class);
				for (PropertyDescriptor pd : info.getPropertyDescriptors()) {
					Method read = pd.getReadMethod();
					if (read != null) {
						vars.put(pd.getName(), read.invoke(param));
					}
				}
			} catch (IntrospectionException | ReflectiveOperationException e) {
				throw new VarsqlRuntimeException(VarsqlAppCode.EC_TEMPLATE_CONFIGURATION, "template param error : " + param.getClass().getName(), e);
			}
		}
		return vars;
	}
}
