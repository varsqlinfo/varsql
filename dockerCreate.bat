@rem

@rem "resources 디렉토리 만들기"
rmdir /s /q resources
mkdir resources

@rem "resources 디렉토리 복사하기"
xcopy C:\zzz\varsql-app-1.3.12\resources resources /E /Y

@rem "도커 만들기"
docker build -t varsql/app:latest --no-cache .

@rem "카피 했던 resources 디렉토리 삭제."
rmdir /s /q resources

@rem "이미지 도커 허브에 push"
docker push varsql/app:latest