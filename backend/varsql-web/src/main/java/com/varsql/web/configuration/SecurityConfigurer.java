package com.varsql.web.configuration;

import java.io.IOException;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.beans.factory.BeanFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.rememberme.PersistentTokenBasedRememberMeServices;
import org.springframework.security.web.authentication.rememberme.PersistentTokenRepository;
import org.springframework.security.web.authentication.www.BasicAuthenticationFilter;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.savedrequest.HttpSessionRequestCache;
import org.springframework.security.web.savedrequest.RequestCache;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;
import org.springframework.security.web.session.HttpSessionEventPublisher;
import org.springframework.security.web.util.matcher.AndRequestMatcher;
import org.springframework.security.web.util.matcher.NegatedRequestMatcher;
import org.springframework.security.web.util.matcher.OrRequestMatcher;
import org.springframework.security.web.util.matcher.RequestHeaderRequestMatcher;
import org.springframework.security.web.util.matcher.RequestMatcher;

import com.varsql.core.auth.AuthorityTypeImpl;
import com.varsql.core.common.code.VarsqlSsoType;
import com.varsql.core.configuration.VarsqlWebConfig;
import com.varsql.web.common.filter.AppInitFilter;
import com.varsql.web.common.filter.VarsqlSsoFilter;
import com.varsql.web.common.sso.SsoBeanFactory;
import com.varsql.web.common.sso.SsoComponent;
import com.varsql.web.constants.ResourceConfigConstants;
import com.varsql.web.constants.SecurityConstants;
import com.varsql.web.security.UserService;
import com.varsql.web.security.VarsqlAccessDeniedHandler;
import com.varsql.web.security.VarsqlAuthenticationFailHandler;
import com.varsql.web.security.VarsqlAuthenticationLogoutHandler;
import com.varsql.web.security.VarsqlAuthenticationLogoutSuccessHandler;
import com.varsql.web.security.LoginOtpService;
import com.varsql.web.security.VarsqlAuthenticationProvider;
import com.varsql.web.security.VarsqlAuthenticationSuccessHandler;
import com.varsql.web.security.VarsqlBasicAuthenticationEntryPoint;
import com.varsql.web.security.rememberme.RememberMeTokenRepository;
import com.varsql.web.security.rememberme.RememberMeUserService;
import com.varsql.web.util.SpringUtils;

import lombok.RequiredArgsConstructor;

/**
 * -----------------------------------------------------------------------------
* @fileName		: SecurityConfig.java
* @desc		: security configuration
* @author	: ytkim
*-----------------------------------------------------------------------------
  DATE			AUTHOR			DESCRIPTION
*-----------------------------------------------------------------------------
*2020. 4. 21. 			ytkim			최초작성
*2026. 12. 19.			varsql			Spring Security 6 (SecurityFilterChain) 로 전환. 기존 인가/CSRF/세션 동작 유지

*-----------------------------------------------------------------------------
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfigurer {

	private static final String CSRF_TOKEN_NAME = "varsql_ct";

	private static final String LOGOUT_URL = SecurityConstants.LOGOUT_URL;

	private final VarsqlBasicAuthenticationEntryPoint varsqlBasicAuthenticationEntryPoint;

	private final VarsqlAuthenticationFailHandler varsqlAuthenticationFailHandler;

	private final VarsqlAuthenticationSuccessHandler varsqlAuthenticationSuccessHandler;

	private final VarsqlAuthenticationLogoutHandler varsqlAuthenticationLogoutHandler;

	private final VarsqlAuthenticationLogoutSuccessHandler varsqlAuthenticationLogoutSuccessHandler;

	private final BeanFactory beanFactory;

	// web static resource path
	private final OrRequestMatcher staticRequestMatcher = new OrRequestMatcher(
		SpringUtils.toAntPathMatchers("/i18nMessage", "/error/**", "/**/favicon.ico", "/favicon.ico"
			// React 화면 정적 자원(화면 권한은 화면이 API 응답으로 처리한다)
			, "/app", "/app/**"
		)
	);

	private final OrRequestMatcher csrfIgnoreRequestMatcher = new OrRequestMatcher(
		SpringUtils.toAntPathMatchers("/ws/**", "/login/**", LOGOUT_URL)
	);

	// ajax header matcher
	private final RequestMatcher ajaxRequestMatcher = new RequestHeaderRequestMatcher("X-Requested-With", "XMLHttpRequest");

	// REST API(React 화면) 요청 matcher
	private final OrRequestMatcher apiRequestMatcher = new OrRequestMatcher(SpringUtils.toAntPathMatchers("/api/**"));

	// JSON 으로 응답할 요청(기존 ajax + REST API)
	private final OrRequestMatcher jsonRequestMatcher = new OrRequestMatcher(ajaxRequestMatcher, apiRequestMatcher);

	// CSRF 검사 대상: 기존 화면의 ajax 요청 전체(기존 동작) + REST API 의 상태 변경 요청(GET/HEAD/OPTIONS/TRACE 제외)
	// React 화면은 /api/** 에도 X-Requested-With 를 보내므로 ajax 규칙에서 /api/** 를 빼야 첫 GET(토큰 쿠키가 없을 때)이 거부되지 않는다
	private final OrRequestMatcher csrfRequireRequestMatcher = new OrRequestMatcher(
			new AndRequestMatcher(ajaxRequestMatcher, new NegatedRequestMatcher(apiRequestMatcher))
			, new AndRequestMatcher(apiRequestMatcher, CsrfFilter.DEFAULT_CSRF_MATCHER));

	@Bean
	public SecurityFilterChain varsqlSecurityFilterChain(HttpSecurity http) throws Exception {

		if(!com.varsql.core.configuration.Configuration.getInstance().isInit()) {
			// 초기 설정 전: 설정 화면만 동작하도록 필터만 등록한다(기존 동작과 같이 인가 규칙 없음).
			http.addFilterBefore(new AppInitFilter(), BasicAuthenticationFilter.class);
			// CSRF 는 설정 후와 같이 쿠키(varsql_ct, httpOnly false)로 내려준다. React 설정 화면이 쿠키 값을 헤더로 보낸다
			// (기본 세션 저장소는 JSP 가 페이지에 넣어 주던 방식이라 React 화면에서는 토큰을 읽을 수 없다)
			CsrfTokenRequestAttributeHandler setupCsrfRequestHandler = new CsrfTokenRequestAttributeHandler();
			setupCsrfRequestHandler.setCsrfRequestAttributeName(null);
			http.csrf(csrf -> csrf
				.csrfTokenRepository(getCookieCsrfTokenRepository())
				.csrfTokenRequestHandler(setupCsrfRequestHandler));
			return http.build();
		}

		configureRememberMe(http);
		configureHttpSecurity(http);
		return http.build();
	}

	private void configureHttpSecurity(HttpSecurity http) throws Exception {

		// sso 처리.
		if(VarsqlSsoType.ALWAYS.equals(VarsqlWebConfig.getInstance().getSsoConfig().getMode())) { // sso interceptor 등록.
			http.addFilterBefore(new VarsqlSsoFilter(beanFactory.getBean(ResourceConfigConstants.APP_SSO_BEAN_FACTORY, SsoBeanFactory.class)
					,beanFactory.getBean(ResourceConfigConstants.APP_SSO_COMPONENT, SsoComponent.class)), BasicAuthenticationFilter.class);
		}

		// 5.x 와 같이 마스킹하지 않은 토큰을 쓰고, 요청마다 토큰을 바로 읽어 쿠키를 내려준다.
		CsrfTokenRequestAttributeHandler csrfRequestHandler = new CsrfTokenRequestAttributeHandler();
		csrfRequestHandler.setCsrfRequestAttributeName(null);

		http.headers(headers -> headers
				.frameOptions(frame -> frame.sameOrigin())
				.httpStrictTransportSecurity(hsts -> hsts.disable()))
			.csrf(csrf -> csrf
				.csrfTokenRepository(getCookieCsrfTokenRepository())
				.csrfTokenRequestHandler(csrfRequestHandler)
				.ignoringRequestMatchers(staticRequestMatcher, csrfIgnoreRequestMatcher)
				.requireCsrfProtectionMatcher(csrfRequireRequestMatcher))
			.sessionManagement(session -> session
				.sessionCreationPolicy(SessionCreationPolicy.IF_REQUIRED) // 세션 생성 방법
				.sessionFixation(fixation -> fixation.newSession()) // sessionFixation 세션 id 처리 방법
				.sessionAuthenticationErrorUrl(SecurityConstants.APP_LOGIN_URL)) // remmember me error 처리 페이지.
			.formLogin(form -> form
				// 로그인 화면은 React. 로그인하지 않고 화면 주소를 열면 여기로 보낸다
				.loginPage(SecurityConstants.APP_LOGIN_URL)
				.loginProcessingUrl(SecurityConstants.LOGIN_PROCESSING_URL)
				.usernameParameter("vsql_login_id")
				.passwordParameter("vsql_login_password")
				// 로그인 추가 인증(OTP)이 세션과 OTP 파라미터를 읽을 수 있게 요청을 넘긴다
				.authenticationDetailsSource(LoginOtpService.Details::new)
				.successHandler(varsqlAuthenticationSuccessHandler)
				.failureHandler(varsqlAuthenticationFailHandler)
				.permitAll())
			.authenticationProvider(new VarsqlAuthenticationProvider(userService(), beanFactory.getBeanProvider(LoginOtpService.class)))
			.authorizeHttpRequests(auth -> auth
				// Security 5 의 authorizeRequests 는 forward/error/include 디스패치를 다시 검사하지 않았다. 같은 동작을 유지한다.
				.dispatcherTypeMatchers(DispatcherType.FORWARD, DispatcherType.ERROR, DispatcherType.INCLUDE, DispatcherType.ASYNC).permitAll()
				.requestMatchers(staticRequestMatcher).permitAll()
				.requestMatchers(SpringUtils.toAntPathMatchers("/i18nMessage", SecurityConstants.LOGIN_PROCESSING_URL, "/progress/**")).permitAll()
				.requestMatchers(SpringUtils.toAntPathMatchers("/sso/proc")).permitAll()
				// REST API 권한 (기존 화면 경로와 같은 기준)
				.requestMatchers(SpringUtils.toAntPathMatchers("/api/admin/**")).hasAuthority(AuthorityTypeImpl.ADMIN.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/api/manager/**")).hasAnyAuthority(AuthorityTypeImpl.ADMIN.name(), AuthorityTypeImpl.MANAGER.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/api/user/**", "/api/databases/**")).hasAnyAuthority(AuthorityTypeImpl.ADMIN.name(), AuthorityTypeImpl.MANAGER.name(), AuthorityTypeImpl.USER.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/api/guest/**")).hasAuthority(AuthorityTypeImpl.GUEST.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/admin/**")).hasAuthority(AuthorityTypeImpl.ADMIN.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/manager/**")).hasAnyAuthority(AuthorityTypeImpl.ADMIN.name(), AuthorityTypeImpl.MANAGER.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/user/**", "/database/**")).hasAnyAuthority(AuthorityTypeImpl.ADMIN.name(), AuthorityTypeImpl.MANAGER.name(), AuthorityTypeImpl.USER.name())
				.requestMatchers(SpringUtils.toAntPathMatchers("/guest/**")).hasAuthority(AuthorityTypeImpl.GUEST.name())
				// 예전 화면 주소는 React 화면으로 보내기만 한다(LoginController). 로그인한 사용자도 보낼 수 있게 열어 둔다
				.requestMatchers(SpringUtils.toAntPathMatchers("/", "/login", "/accessDenied", "/lostPassword", "/resetPassword")).permitAll()
				.requestMatchers(SpringUtils.toAntPathMatchers("/join/**", "/api/join/**", "/api/auth/password/**")).anonymous()
				.anyRequest().authenticated())
			.exceptionHandling(ex -> ex
				.defaultAuthenticationEntryPointFor(new HttpStatusEntryPoint(HttpStatus.NOT_FOUND), staticRequestMatcher)
				.defaultAuthenticationEntryPointFor(restAuthenticationEntryPoint(), jsonRequestMatcher)
				.accessDeniedHandler(accessDeniedHandler()))
			.logout(logout -> logout
				.logoutUrl(LOGOUT_URL)
				.logoutRequestMatcher(PathPatternRequestMatcher.withDefaults().matcher(HttpMethod.GET, LOGOUT_URL))
				.addLogoutHandler(varsqlAuthenticationLogoutHandler)
				.logoutSuccessHandler(varsqlAuthenticationLogoutSuccessHandler)
				.invalidateHttpSession(true)
				.deleteCookies(SecurityConstants.JSESSION_ID_COOKIE_NAME, SecurityConstants.REMEMBERME_COOKIENAME)
				.permitAll())
			.httpBasic(basic -> basic
				.authenticationEntryPoint(varsqlBasicAuthenticationEntryPoint));
	}

	// ajax call entry point
	private AuthenticationEntryPoint restAuthenticationEntryPoint() {
		return new AuthenticationEntryPoint() {
			@Override
			public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException authException) throws IOException, ServletException {
				request.getRequestDispatcher("/invalidLogin").forward(request, response);
			}
		};
	}

	private CsrfTokenRepository getCookieCsrfTokenRepository() {
		CookieCsrfTokenRepository csrf = new CookieCsrfTokenRepository();
		// React(SPA)가 쿠키 값을 읽어 같은 이름의 요청 헤더로 보내야 하므로 httpOnly 를 끈다(varhub 와 동일, double submit 방식)
		csrf.setCookieCustomizer(cookie -> cookie.httpOnly(false));
		csrf.setCookieName(CSRF_TOKEN_NAME);
		csrf.setHeaderName(CSRF_TOKEN_NAME);
		csrf.setParameterName(CSRF_TOKEN_NAME);
		return csrf;
	}

	@Bean("varsqlRequestCache")
	public RequestCache requestCache() {
		// 로그인 뒤 돌아갈 주소로 기억하는 요청은 화면 이동(GET)뿐이다.
		// API · ajax · WebSocket 연결 요청까지 기억하면 로그인하지 않은 요청마다 세션이 새로 만들어져 세션 쿠키(VSQLJSID)가 다시 내려간다.
		// 쿠키는 포트를 구분하지 않으므로, 같은 호스트의 다른 포트에 떠 있는 VarSQL 의 로그인 쿠키를 덮어써 그쪽 로그인이 풀린다.
		HttpSessionRequestCache requestCache = new HttpSessionRequestCache();
		requestCache.setRequestMatcher(request -> HttpMethod.GET.matches(request.getMethod())
				&& !"websocket".equalsIgnoreCase(request.getHeader("Upgrade"))
				&& !jsonRequestMatcher.matches(request)
				&& !csrfIgnoreRequestMatcher.matches(request));
		return requestCache;
	}

	@Bean
	public HttpSessionEventPublisher httpSessionEventPublisher() {
		return new HttpSessionEventPublisher();
	}

	@Bean(ResourceConfigConstants.APP_PASSWORD_ENCODER)
	public PasswordEncoder varsqlPasswordEncoder(){
		return new BCryptPasswordEncoder();
	}

	@Bean
	public UserService userService() {
		return new UserService();
	}

	@Bean
	public VarsqlAccessDeniedHandler accessDeniedHandler() {
		return new VarsqlAccessDeniedHandler(VarsqlWebConfig.getInstance().getPageConfig().getPage403());
	}

	private void configureRememberMe(HttpSecurity http) throws Exception {
		PersistentTokenRepository tokenRepository = rememberMeTokenRepository();
		RememberMeUserService rememberMeUserService = rememberMeUserService();
		http.rememberMe(rememberMe -> rememberMe
			.key(SecurityConstants.REMEMBERME_KEY)
			.rememberMeServices(rememberMeServices(tokenRepository, rememberMeUserService))
			.authenticationSuccessHandler(varsqlAuthenticationSuccessHandler)
			.tokenRepository(tokenRepository)
			.userDetailsService(rememberMeUserService));
	}

	@Bean(ResourceConfigConstants.REMEMBERME_USER_DETAIL_SERVICE)
	public RememberMeUserService rememberMeUserService() {
		return new RememberMeUserService();
	}

	@Bean
	public PersistentTokenBasedRememberMeServices rememberMeServices(PersistentTokenRepository tokenRepository, RememberMeUserService rememberMeUserService) {
		PersistentTokenBasedRememberMeServices rememberMeServices = new
				PersistentTokenBasedRememberMeServices(SecurityConstants.REMEMBERME_KEY, rememberMeUserService, tokenRepository);
		rememberMeServices.setParameter(SecurityConstants.REMEMBERME_PARAMETER);
		rememberMeServices.setAlwaysRemember(false);
		rememberMeServices.setTokenValiditySeconds(60 * 60 * 24 * 7);
		rememberMeServices.setCookieName(SecurityConstants.REMEMBERME_COOKIENAME);
		return rememberMeServices;
	}

	@Bean
	public RememberMeTokenRepository rememberMeTokenRepository() {
		return new RememberMeTokenRepository();
	}
}
