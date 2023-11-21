###### // gradle build ##### 
FROM gradle:7.3.3-jdk11-alpine as gradleBuilder
WORKDIR /build

# 그래들 파일이 변경되었을 때만 새롭게 의존패키지 다운로드 받게함.
COPY build.gradle settings.gradle /build/
RUN gradle build -x test --parallel --continue > /dev/null 2>&1 || true

# 빌더 이미지에서 애플리케이션 빌드
COPY . /build
RUN gradle clean build -x test

###### // 톰켓 구성 ##### 
FROM tomcat:9-jdk11-temurin-focal

#ENV JAVA_HOME=/opt/java/openjdk

ENV CATALINA_HOME=/usr/local/tomcat
ENV PATH $CATALINA_HOME/bin:$PATH


ENV JAVA_OPTS="-Xms512m -Xmx1024m"
ENV CATALINA_OPTS="-Dfile.encoding=UTF8"

#추후 간단한 파일 편집을 위해 컨테이너 내부에 vim 설치
RUN ["apt-get", "update"]
RUN ["apt-get", "install", "vim", "-y"]

#컨테이너 내부에 필요한 파일을 복사한다. 예를들어 war, 위 타임존 세팅할 때 사용할 setenv.sh 파일
#COPY {복사할 파일} {복사하여 붙여넣을 컨테이너 내 위치}
COPY --from=gradleBuilder /build/varsql-web/build/libs/vsql-docker.war $CATALINA_HOME/webapps/vsql.war

RUN mkdir -p "$CATALINA_HOME/resources"

############################################
# 주의사항. 
# resource 부분을 varsql 루트 폴더에 복사후 작업할것.
############################################
COPY ./resources $CATALINA_HOME/resources


#start tomcat
EXPOSE 8080
CMD ["catalina.sh", "run"]

#ENTRYPOINT ["/bin/bash", "/usr/local/tomcat/bin/catalina.sh", "run"]