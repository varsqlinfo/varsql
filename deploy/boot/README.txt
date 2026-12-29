VarSQL (실행형 배포판)

Tomcat 을 따로 설치하지 않는다. app/varsql.war 안에 웹 서버가 들어 있다.

필요한 것
  - Java 21 이상
    JRE 포함 배포판(파일 이름에 -jre 가 붙은 것)은 jre 폴더에 Java 가 들어 있어 따로 설치하지 않아도 된다.

실행
  Windows : bin\start.bat          (종료는 bin\stop.bat 또는 이 창에서 Ctrl+C)
            bin\startBg.bat        (백그라운드 실행. 창을 닫아도 계속 뜬다. 종료는 bin\stop.bat,
                                    콘솔 로그는 varsql-home\logs\console.log. Windows 에서 로그아웃하면 내려간다)
  Linux   : bin/start.sh           (백그라운드 실행, 종료는 bin/stop.sh)
            bin/start.sh run       (이 터미널에서 실행, 종료는 Ctrl+C)
  접속    : http://127.0.0.1:12345/varsql/   (처음 접속하면 설치 화면이 나온다)

  기동에는 1분쯤 걸린다.

설정 (bin/env.bat, bin/env.sh)
  VARSQL_JAVA_HOME   Java 21 이상이 설치된 폴더.
                     start 가 "Java 21 or later is required" 라고 하면 여기에 경로를 적는다.
                     비우면 jre 폴더(JRE 포함 배포판)의 Java, 그다음 JAVA_HOME, 그다음 PATH 의 java 를 쓴다.
  VARSQL_HOME        설치 경로(설정, 내부 DB, 업로드 파일, 로그). 비우면 이 폴더의 varsql-home.
  VARSQL_PORT        포트. 기본 12345.

서버 설정 (varsql-home/config/application.properties)
  설치하면 만들어진다. 값은 모두 주석이고, 바꿀 줄의 맨 앞 # 을 지운 뒤 다시 시작하면 그 값이 쓰인다.
  주석으로 둔 줄은 기본 값이 쓰인다. 올리는 파일 크기 제한 등 Spring Boot 설정을 적을 수 있다.
  포트는 여기 적어도 bin/env.bat/.sh 의 VARSQL_PORT 가 쓰인다.
  VARSQL_JAVA_OPTS   JVM 옵션. 기본 -Xms512m -Xmx2g.

  접속 경로(/varsql)는 바꿀 수 없다.

JDBC 드라이버 (내부 DB 를 H2 밖의 것으로 쓸 때)
  설치 화면에서 DB 를 고르고 드라이버 jar 를 올린다(varsql-home/jdbcDriver/meta 에 저장된다).
  직접 넣으려면 jar 를 app 폴더(varsql.war 와 같은 곳)에 넣고 다시 띄운다.

파일
  app/varsql.war     VarSQL (JDBC 드라이버 jar 도 이 폴더에 넣는다)
  bin/start.bat/.sh  기동
  bin/startBg.bat    기동(Windows, 백그라운드)
  bin/stop.bat/.sh   종료. 내부 DB 를 디스크에 쓴 뒤 끝낸다.
                     작업 관리자나 taskkill /F, kill -9 로 강제 종료하면 내부 DB 파일이 깨질 수 있다.
  bin/env.bat/.sh    설정
  varsql-home/       설치 경로. 처음 실행할 때 만들어진다.
  LICENSE.txt        VarSQL 라이선스(Apache License 2.0)
  THIRD-PARTY-LICENSES.txt, licenses/   함께 들어 있는 제3자 소프트웨어 · 글꼴의 라이선스
  jre/               (JRE 포함 배포판) Java 런타임. 라이선스와 출처는 licenses/JRE-NOTICE.txt, 원문은 런타임의 legal 폴더
                     Java 보안 패치를 받으려면 새 VarSQL 배포판의 jre 폴더로 바꾸거나 VARSQL_JAVA_HOME 으로 다른 Java 를 지정한다.

로그
  varsql-home/logs/            (Linux 백그라운드 실행의 콘솔 출력은 console.log)

새 버전으로 바꾸기
  1. VarSQL 을 멈춘다.
  2. varsql-home 을 백업한다.
  3. app/varsql.war 와 bin 의 start / stop 스크립트를 새 것으로 바꾼다(app 에 넣은 드라이버 jar 는 그대로 둔다).
     JRE 포함 배포판이면 jre 폴더도 새 것으로 바꾼다.
     bin/env.bat, bin/env.sh 와 varsql-home 은 그대로 둔다.
  4. 다시 띄운다.

Tomcat 에 올리려면 app/varsql.war 를 Tomcat 10.1 이상의 webapps 에 넣는다.
