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
# gradle.properties 의 org.gradle.java.home 은 개발 PC 경로라서 이미지의 JDK(JAVA_HOME)로 덮어쓴다
WORKDIR /build/backend
RUN sed -i "s/\r$//" ./gradlew && chmod +x ./gradlew && ./gradlew :varsql-web:bootWar -x test --no-daemon -Dorg.gradle.java.home="$JAVA_HOME"

###### // 톰캣 구성 #####
# Spring Boot 3 는 Jakarta Servlet 6 이므로 Tomcat 10.1 이상이 필요하다
FROM tomcat:10.1-jdk21-temurin

ENV CATALINA_HOME=/usr/local/tomcat
ENV PATH=$CATALINA_HOME/bin:$PATH

ENV JAVA_OPTS="-Xms512m -Xmx1024m"
# 설치 경로(설정, 내부 DB, 업로드 파일). 이전 이미지와 같은 위치({Tomcat}/resources)를 명시한다
ENV VARSQL_HOME=/usr/local/tomcat/resources
ENV CATALINA_OPTS="-Dfile.encoding=UTF8 -Dcom.varsql.resource.root=/usr/local/tomcat/resources"

# 컨텍스트 경로 /varsql (React 화면은 /varsql/app/, API 는 /varsql/api)
COPY --from=gradleBuilder /build/backend/varsql-web/build/libs/varsql-docker.war $CATALINA_HOME/webapps/varsql.war

# 데이터는 볼륨에 둔다. -v 를 주지 않아도 익명 볼륨이 만들어져 컨테이너를 다시 띄워도 남고,
# 이미지를 새 버전으로 바꿀 때는 이름 있는 볼륨(-v varsql-data:/usr/local/tomcat/resources)을 써야 이어진다
RUN mkdir -p $VARSQL_HOME
VOLUME ["/usr/local/tomcat/resources"]

#start tomcat
EXPOSE 8080
CMD ["catalina.sh", "run"]
