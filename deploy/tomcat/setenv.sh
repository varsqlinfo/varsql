#!/bin/sh
# VarSQL 배포판 설정. 설치 경로(설정 · 내부 DB · 업로드 파일)는 Tomcat 폴더 옆의 varsql-home 이다.
# 다른 곳을 쓰려면 Tomcat 을 띄우기 전에 환경 변수 VARSQL_HOME 을 지정한다. Java 21 이상이 필요하다(JAVA_HOME).
if [ -z "$VARSQL_HOME" ]; then
  VARSQL_HOME="$(cd "$CATALINA_HOME/.." && pwd)/varsql-home"
fi
CATALINA_OPTS="$CATALINA_OPTS -Xms512m -Xmx2g -Dfile.encoding=UTF-8 -Dcom.varsql.resource.root=$VARSQL_HOME"
