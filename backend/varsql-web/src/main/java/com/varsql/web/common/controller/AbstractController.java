package com.varsql.web.common.controller;

import org.springframework.web.servlet.ModelAndView;

/**
 * 컨트롤러 공통.
 * 화면은 React({컨텍스트}/app/**)가 그리므로 서버는 화면을 만들지 않는다. 화면 주소로 보내는 이동만 남긴다.
 *
 * 2026. 12. 23. JSP 제거: 화면(view) 이름을 만드는 메서드를 없앴다.
 */
public abstract class AbstractController implements Controller{

	/** 컨텍스트 경로 기준 주소로 이동 */
	protected ModelAndView getRedirectModelAndView(String viewPath) {
		return new ModelAndView("redirect:" + viewPath);
	}
}
