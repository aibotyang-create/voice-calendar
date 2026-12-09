# AI-calendar Android APK와 자동 로그인

## 설치
휴대폰에서 https://aiagentkorea.vercel.app/downloads/ai-calendar-1.0.0.apk 를 내려받아 설치합니다. Android 8 이상과 최신 Chrome이 필요합니다. 웹 화면을 안전한 Chrome 기반 앱 창으로 여는 TWA 방식입니다. 별도 Android용 Google/Firebase 키를 APK에 넣지 않습니다.

## 자동 로그인 활성화: 관리자 최초 설정 두 가지
1. Google Cloud Console → Google Auth Platform → Clients (또는 APIs & Services → Credentials)에서 현재 Vercel `GOOGLE_CLIENT_ID`와 같은 **웹 애플리케이션 OAuth 클라이언트**를 엽니다.
2. Authorized redirect URIs / 승인된 리디렉션 URI에 다음 주소를 추가하고 저장합니다.
   `https://aiagentkorea.vercel.app/api/mobile?action=callback`
3. 같은 클라이언트의 Client secret / 클라이언트 보안 비밀번호를 복사합니다. 채팅이나 앱 소스에 넣지 않습니다.
4. Vercel → voice-calendar → Settings → Environment Variables에 `GOOGLE_CLIENT_SECRET` 이름으로 등록합니다. Production에 적용합니다. 기존 `GOOGLE_CLIENT_ID`는 바꾸지 않습니다.
5. Deployments → 최신 배포 → Redeploy. APK를 다시 열고 Google 로그인·권한 동의·PIN 확인을 한 번 진행합니다. PIN을 확인한 휴대폰만 자동 로그인에 등록됩니다.

기존 Firebase Admin 키, APP_LOCK_PEPPER와 PIN 설정은 그대로 사용합니다. Firebase 보안 규칙을 열거나 변경할 필요는 없습니다. 관리자 Google 계정과 앱 로그인 계정이 달라도 되지만, 앱 로그인은 기존 ALLOWED_EMAIL 계정을 사용해야 합니다.

## 동작과 제한
- 앱 실행 주소에 `mobile=1`이 있는 앱 화면에서만 자동 로그인을 시도합니다. 일반 웹 주소의 PIN 방식은 유지합니다.
- Google 갱신 토큰은 AES-256-GCM으로 암호화해 서버 전용 `_privateDevices` 컬렉션에 저장합니다. 기기 쿠키는 임의의 256비트 자격증명으로 HttpOnly·Secure·SameSite=Strict이며 원문은 데이터베이스에 저장하지 않습니다. PIN 원문·서비스 계정·OAuth 비밀키를 APK에 넣지 않습니다.
- 등록된 기기는 최대 90일 동안 Google·PIN 재입력을 생략하고 인맥 관리도 바로 열립니다. 앱이 열려 있으면 짧은 서버 세션을 자동 갱신합니다. 서버는 허용 계정·기기 만료·해제·Google 계정 비활성화를 재검사합니다.
- 설정의 Google 연결 해제를 누르면 현재 기기 등록과 세션을 해제합니다. 다시 사용할 때 로그인·PIN을 확인합니다.
- Google 권한을 취소하거나 Chrome 사이트 데이터/쿠키를 삭제하면 다시 인증해야 합니다. TWA는 Chrome의 사이트 저장소를 사용하므로 APK 재설치만으로 쿠키가 삭제된다고 보장하지 않습니다. 휴대폰을 양도할 때 앱의 연결 해제를 사용합니다.
- Google OAuth 앱이 Testing 상태면 Drive·Calendar 갱신 토큰이 7일 후 만료될 수 있습니다. 장기 사용하려면 Google 콘솔의 Audience/게시 상태와 필요한 설정을 확인합니다. https://developers.google.com/identity/protocols/oauth2#expiration
- 오프라인 앱은 아닙니다. 기존 일정·문서·녹음 업로드는 인터넷 연결이 필요합니다. 실제 휴대폰 설치와 Google 콘솔 설정 완료 후 최종 로그인 흐름을 확인해야 합니다.

## 빌드와 서명
프로젝트: `android/`. JDK 17, Gradle 8.13, Android SDK 36 / Build Tools 35.0.0 사용. `gradle assembleRelease` 실행 시 AI_ANDROID_KEYSTORE, AI_ANDROID_STORE_PASSWORD, AI_ANDROID_KEY_PASSWORD 환경변수로 서명을 지정합니다. 키 별칭은 ai-calendar입니다. APK 다운로드에는 서명키를 포함하지 않습니다.

이번 서명키와 비밀번호 파일은 로컬 작업 도구 폴더 `work/android-tools/signing`에 별도로 보관했습니다. 저장소에 커밋하지 않습니다. 같은 앱의 업데이트를 설치하려면 이 키를 유지해야 합니다. `public/.well-known/assetlinks.json`의 공개 인증서 지문은 APK 서명과 일치합니다.
