package com.varsql.web.tags;

import java.io.IOException;

import jakarta.servlet.jsp.JspException;
import jakarta.servlet.jsp.JspWriter;
import jakarta.servlet.jsp.tagext.TagSupport;

import com.varsql.web.exception.VarsqlTagException;
import com.varsql.web.security.User;
import com.varsql.web.util.SecurityUtil;
import com.daracl.common.utils.DaraclReflectionUtils;

public class VarsqlUserInfo extends TagSupport {

	private static final long serialVersionUID = 1L;

	private String var;
	
	private String property;

	@Override
	public int doStartTag() throws JspException {
		JspWriter jw= pageContext.getOut();

		try {
			Object propVal = null;
			if(SecurityUtil.isAnonymous()) {
				propVal =  User.ANONYMOUS_USERNAME;
			}else {
				propVal = DaraclReflectionUtils.getProperty(SecurityUtil.loginInfo(), property);
			}
			
			if(var ==null){
				jw.write(String.valueOf(propVal));
			}else{
				pageContext.setAttribute(var, propVal);
			}
		} catch (IOException e) {
			throw new VarsqlTagException("tag error ",e); 
		}

		return SKIP_BODY;
	}

	public String getVar() {
		return var;
	}

	public void setVar(String var) {
		this.var = var;
	}

	public String getProperty() {
		return property;
	}

	public void setProperty(String property) {
		this.property = property;
	}
}
