###### // frontend(React) build #####
# 2026. 12. Boot 3 / React 전환: 화면(frontend/dist)을 먼저 만들고 war 의 {컨텍스트}/app/** 로 넣는다
FROM node:22-alpine AS frontendBuilder
WORKDIR /build/frontend
RUN corepack enable

# package.json / lock 이 바뀌었을 때만 의존 패키지를 다시 받는다
COPY frontend/package.json frontend/pnpm-lock.yaml frontend/pnpm-workspace.yaml* /build/frontend/
COPY frontend/vendor /build/frontend/vendor
RUN pnpm install --frozen-lockfile

COPY frontend /build/frontend
RUN pnpm build

###### // gradle build #####
# Java 21 / Spring Boot 3(Jakarta). gradle 은 wrapper(gradle/wrapper) 버전을 쓴다
FROM eclipse-temurin:21-jdk AS gradleBuilder
WORKDIR /build

COPY . /build
# frontend 빌드 결과(backend/varsql-web/build.gradle 의 bootWar 가 ../frontend/dist 를 war 에 넣는다)
COPY --from=frontendBuilder /build/frontend/dist /build/frontend/dist
# Windows 에서 받은 소스는 gradlew 줄 끝이 CRLF 일 수 있다
# Gradle 루트는 backend/ (저장소: backend/ + frontend/)
WORKDIR /build/backend
RUN sed -i "s/\r$//" ./gradlew && chmod +x ./gradlew && ./gradlew :varsql-web:bootWar -x test --no-daemon

###### // 톰캣 구성 #####
# Spring Boot 3 는 Jakarta Servlet 6 이므로 Tomcat 10.1 이상이 필요하다
FROM tomcat:10.1-jdk21-temurin

ENV CATALINA_HOME=/usr/local/tomcat
ENV PATH=$CATALINA_HOME/bin:$PATH

ENV JAVA_OPTS="-Xms512m -Xmx1024m"
ENV CATALINA_OPTS="-Dfile.encoding=UTF8"

# 컨텍스트 경로 /varsql (React 화면은 /varsql/app/, API 는 /varsql/api)
COPY --from=gradleBuilder /build/backend/varsql-web/build/libs/varsql-docker.war $CATALINA_HOME/webapps/varsql.war

#start tomcat
EXPOSE 8080
CMD ["catalina.sh", "run"]
