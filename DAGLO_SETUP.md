# 다글로 API 연결 설정

1. 다글로 개발자 콘솔에서 발급한 토큰을 복사합니다. 채팅에 붙여넣지 마세요.
2. Vercel → voice-calendar 프로젝트 → Settings → Environment Variables.
3. 이름 `DAGLO_API_TOKEN`, 값은 발급된 토큰 원문을 입력합니다. `Bearer ` 접두어나 따옴표 없이 넣습니다.
4. Production에 적용하고 Save. Deployments → 최신 배포 → Redeploy.
5. 사이트 새로고침 후 짧은 녹음 또는 TXT로 확인합니다.

이 변수가 설정되면 보관함 녹음·TXT 정리의 받아쓰기와 요약은 모두 다글로로 처리합니다. 변수 미설정 시 기존 OpenAI 방식이 유지됩니다. 다글로 처리 실패 시 다른 업체로 몰래 전환하지 않습니다. AI 비서 등 다른 기능의 기존 OpenAI 설정은 유지해야 합니다.

다글로 토큰은 서버에서만 읽으며 브라우저 번들, Firebase 문서, 응답에 포함하지 않습니다. Google 계정과 PIN 확인 후에만 API를 호출하며 요약 작업 조회 권한은 계정에 묶인 서명 토큰으로 검증합니다.

원본은 기존처럼 개인 Drive에 저장합니다. 녹음은 브라우저에서 30초 이하 WAV 구간으로 나눠 다글로 동기 받아쓰기 API에 전송합니다. 음성 전체 제한은 300MB·120분입니다. TXT는 전사를 생략합니다. 요약은 다글로 비동기 Minutes API로 생성하고 주제별 제목·항목·중요 표시를 Markdown으로 저장합니다. 다글로가 제공하지 않은 담당자·기한·시간은 추가하지 않습니다. API 결과가 다글로 웹사이트의 요약과 완전히 동일하다고 보장하지 않습니다.

분석 중 페이지를 유지해주세요. 취소·일시 오류 뒤 같은 페이지에서 이어서 분석하면 이미 완료된 음성 구간과 대기 중인 요약 작업을 재사용합니다. 새로고침하면 진행 상태는 유지되지 않습니다. 다글로 API 이용 권한·요금 및 크레딧은 개발자 콘솔에서 확인합니다.

공식 규격:
- https://developers.daglo.ai/guide/STT-Sync.html
- https://developers.daglo.ai/guide/Language-minutes-summary.html
