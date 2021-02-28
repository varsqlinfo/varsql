package com.varsql.core.sql.template;

import java.util.HashMap;
import java.util.Map;

import com.github.jknack.handlebars.Helper;
import com.github.jknack.handlebars.Options;

public enum TemplateHelpers implements Helper<Object> {

	/**
	 * Capitalizes the first character of the value. For example:
	 *
	 * <pre>
	 * {{capitalizeFirst value}}
	 * </pre>
	 *
	 * If value is "handlebars.java", the output will be "Handlebars.java".
	 */
	ddlIndexKeyword {
		@Override
		public String apply(final Object context, final Options options) {
			String mode = (String)context;
			Map item =options.param(0, new HashMap());

			if("unique".equalsIgnoreCase(mode)) {
				return "UQ".equals(item.get("TYPE"))?"unique" :"";
			}

			if("ascDesc".equalsIgnoreCase(mode)) {
				return "ASC".equals(item.get("ASC_OR_DESC"))?"" :"desc";
			}
			return "";
		}
	}
	,addChar {
		@Override
		public String apply(final Object context, final Options options) {
			int idx = (int)context;
			String firstStr = options.param(0,"");
			String otherStr = options.param(1,"");

			return idx < 1 ? firstStr: otherStr;
		}
	}

}
