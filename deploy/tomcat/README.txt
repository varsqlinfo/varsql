VarSQL (Tomcat 포함 배포판)

필요한 것
  - Java 21 이상 (환경 변수 JAVA_HOME)

실행
  Windows : apache-tomcat\bin\startup.bat
  Linux   : apache-tomcat/bin/startup.sh
  접속    : http://127.0.0.1:8080/varsql/   (처음 접속하면 설치 화면이 나온다)
  종료    : apache-tomcat/bin/shutdown.bat 또는 shutdown.sh

폴더
  apache-tomcat/   Tomcat 과 VarSQL(webapps/varsql.war)
  varsql-home/     설치 경로(설정, 내부 DB, 업로드 파일). 처음 실행할 때 만들어진다.
                   다른 경로를 쓰려면 환경 변수 VARSQL_HOME 을 지정한다.
                   경로에 공백이 없어야 한다.

새 버전으로 바꾸기
  1. Tomcat 을 멈춘다.
  2. varsql-home 을 백업한다.
  3. 새 배포판의 apache-tomcat 폴더로 바꾼다(varsql-home 은 그대로 둔다).
  4. Tomcat 을 띄운다.

포트를 바꾸려면 apache-tomcat/conf/server.xml 의 Connector port 를 고친다.
