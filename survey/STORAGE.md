# 응답·행동 지표 저장 연결

## 2026-12-04 응답 저장과 시트 반영 분리

- 버전 6 운영 중에도 12월 4일 15:10:10 시작 `doPost`가 369.345초 후 시간 초과됐고, 저장 로그는 15:10:12.292~15:16:44.290(한국시간) 사이에 비어 있었습니다. 상세 Cloud 로그가 없어 지연된 내부 호출은 확정하지 않습니다. 잠금 대기 제한은 잠금 획득 후 지연되는 시트 서비스까지 중단하지 못합니다.
- `supabase_response_queue.sql`은 서버 전용 `survey_response_states`, `survey_response_queue`와 저장·기존 상태 이관·반영 확인 RPC를 추가합니다. 익명/인증 참가자는 테이블·RPC에 접근할 수 없습니다. 기존 배정 함수와 같은 연구 잠금으로 응답 수락, 완료 상태 갱신, 큐 적재를 한 트랜잭션에서 처리합니다. 기존 모집 설정과 조건 배정 규칙은 유지합니다.
- `DURABLE_RESPONSES=true`에서 참가자의 `save`, `assign`, `get`은 시트나 Apps Script 공용 잠금을 호출하지 않습니다. 저장 응답은 DB의 영구 저장 확인 후에만 성공합니다. 시트 반영 실패가 참가자 전체의 저장을 막지 않게 분리합니다. **전환 이전 응답의 원본은 기존 시트에 남으며**, 전환 이후 변경분이 DB 큐에도 저장됩니다. 전체 과거 응답을 DB로 이관하는 변경은 아닙니다.
- `Queue.gs`의 `syncSurveyResponses`를 1분마다 실행해 기존 `responses`, `log`, `assignments`에 반영합니다. 최대 500개 이벤트를 읽고 참가자 최대 50명의 페이지별 변경을 합쳐 씁니다. 시트가 느리면 반영은 지연될 수 있으며 DB의 미반영 이벤트는 남습니다. 기존 행동 동기화와 같은 시트 잠금을 사용하되 참가자 API는 이 잠금을 사용하지 않습니다.
- 시트 쓰기와 `flush()` 성공 이후 정확히 처리한 이벤트 ID만 확인 처리합니다. 실패·응답 유실 시 같은 배치를 재적용하며, 겹친 작업의 오래된 스냅샷은 세대 번호로 거부합니다. DB의 최초 완료 시각을 유지합니다. 철회는 DB 큐의 과거 답변을 즉시 지우고, 시트·로그·행동 요약은 다음 성공한 동기화에서 기존 철회 처리로 정리합니다.
- 적용 순서: SQL 설치 → `Code.gs`, `Behavior.gs`, `Queue.gs`를 같은 프로젝트에 저장 → 기존 `/exec` 배포를 새 버전으로 갱신 → 이전 배포의 실행이 모두 끝나도록 최소 7분 대기 → 편집기에서 `enableDurableResponses` 실행. 함수는 1분 트리거가 있는지 먼저 확인하고 기존 응답의 상태·시각만 DB에 이관합니다. 이관 전후 시트 상태가 같을 때 공용 잠금 안에서 전환 스위치를 켭니다. 도중 응답이 바뀌면 스위치를 켜지 않고 재실행을 요청합니다.
- 전환 후 시트 지연을 이유로 이전 배포로 즉시 되돌리거나 스위치를 끄지 않습니다. 먼저 DB 미반영 큐를 모두 반영하고 상태를 대조해야 합니다. 상태 이관 RPC는 이미 수락한 새 응답을 덮어쓰지 않습니다.
- 검증: `node tests/check_response_queue.cjs`(실제 PostgreSQL/PGlite의 저장·중복 재시도·완료/철회·기존 상태 이관·권한·500건 보존), `node tests/check_queue_worker.cjs`(시트 장애 중 API 저장·배정·재접속, 페이지 변경 병합, flush/확인 실패 복구, 동기화 중첩), 기존 `check_behavior.cjs`, `check_completion.cjs`. 이는 실제 500명 동시 접속 부하 시험을 대신하지 않습니다.
- 운영 반영: 12월 4일 16:19 기존 URL에 버전 8 배포를 확인했고, 이전 버전 6이 교체된 16:12부터 7분 이상 지난 뒤 16:20:56에 전환했습니다. 기존 응답 232건의 상태·시각을 이관했으며 실제 답변 내용이나 기존 배정은 덮어쓰지 않았습니다. `TEST_` 새 ID로 배정, 저장, 완료, 중복 재시도, DB 상태 조회, 자동 시트 반영, 철회 및 시트 정리를 확인했습니다. 테스트 저장·완료 응답은 약 2.5~3.1초였고, 테스트는 실제 표본 집계에서 제외됩니다. 참가자용 공개 키의 새 테이블 읽기 차단도 확인했습니다. 16:26 점검에서 새 실제 저장이 계속 들어오면서 이전 미반영 이벤트가 처리되는 것을 확인했습니다. 이후 RPC의 최초 생성 시각 보존도 보완했습니다. 시트 반영은 1분 주기이며 Google 서비스 지연 시 더 늦어질 수 있습니다.

## 2026-12-03 저장 지연·행동 동기화 보완

- 12월 3일 운영 실행 기록에서 11:59:51 시작 `doPost`가 369.353초 후 시간 초과된 것을 확인했습니다. 시트의 저장 로그는 11:59:58.585~12:06:32.783(한국시간) 사이에 비어 있었습니다. 장기 실행이 공용 잠금을 점유했을 가능성이 높지만, 해당 실행의 상세 로그가 없어 어느 내부 호출이 지연됐는지는 확정하지 않습니다.
- Supabase의 세션 조회는 `id=in.(UUID1,UUID2,...)`로 여러 ID를 필터링할 수 있습니다. 기존 최대 100개 UUID 조회는 Apps Script URL 길이 제한을 넘었습니다. `Behavior.gs`는 이벤트 페이지 100건을 유지하면서 세션 조회만 최대 20개씩 나눕니다. 중간 조회가 실패하면 시트와 커서를 갱신하지 않습니다.
- `Code.gs`는 공용 잠금을 시트 읽기·쓰기 구간에 적용하며, 조건 배정·상태 갱신·행동 원본 조회 등 Supabase 요청은 잠금 밖에서 실행합니다. 잠금 대기는 최대 5초이며, 혼잡 시 기존 브라우저 재시도 큐를 사용합니다. 잠금을 없앤 것이 아니므로 시트 서비스 자체가 오래 지연되는 경우까지 차단을 보장하지 않습니다.
- 외부 요청에는 `timeoutSeconds: 15`를 설정합니다. [Google 공식 URL Fetch 문서](https://developers.google.com/apps-script/reference/url-fetch/url-fetch-app)는 URL 최대 2,082자와 요청 시간 제한 옵션을 명시합니다. 이는 Google 요청의 대기 제한이며 원격 DB 작업을 취소한다는 뜻은 아닙니다. 기존 DB의 중복 방지·상태 보호와 브라우저 재시도를 유지합니다.
- 행동 동기화는 원본을 읽은 뒤 잠금을 얻어 커서가 그대로인지 다시 확인합니다. 다른 동기화가 먼저 완료했으면 이전 스냅샷은 쓰지 않습니다. 철회 목록은 잠금 안에서 최신 응답으로 확인하며, 시트 쓰기를 `flush()`한 후 커서를 진행합니다. 늦게 돌아온 배정 조회는 더 최신 시트 복제본을 덮어쓰지 않습니다.
- 실행 로그에는 작업 단계, 시작·종료, 소요 시간, 잠금 혼잡을 기록합니다. 오류 기록에 시트 쓰기를 추가하지 않으므로 장애 중 로그 기록 때문에 같은 잠금을 다시 기다리지 않습니다. 참가자 ID·응답·키·전체 URL은 진단 로그에 기록하지 않습니다. 정상 저장의 `log` 백업은 유지합니다.
- 적용에는 **Code.gs와 Behavior.gs를 모두 교체하고, 기존 웹 앱 배포를 새 버전으로 갱신**해야 합니다. 시간 트리거는 편집기의 최신 코드(Head), 참가자 웹 앱은 배포 버전을 사용합니다. 프런트 설정·SQL·권한 변경은 필요하지 않습니다. 12월 3일 12:42(한국시간)에 기존 URL의 **버전 6** 배포 완료를 확인했습니다. 이전 운영 버전은 5입니다.
- 교체 후 `syncBehaviorMeasures`를 실행해 남은 원본을 가져옵니다. 실패한 실행은 커서를 진행하지 않았으므로 먼저 기존 커서에서 이어서 실행합니다. 커서를 임의로 삭제하거나 과거 응답을 다시 만들지 않습니다. `responses.stim_session_id = behavior.session_id`를 대조해 완료 응답과 행동 요약이 연결되는지 확인합니다.
- 회귀검사: `node tests/check_behavior.cjs` (500명 모의 데이터, URL 제한, 세션 묶음의 부분 실패, 외부 통신 중 다른 저장, 조회 중 철회, 동기화 중첩, flush 실패, 혼잡 재시도, 완료·철회·오래된 배정 복제 보호), `node tests/check_completion.cjs`. 실제 Google 서비스의 동시 부하 시험은 별도입니다.
- 운영 복구 확인: 12:41:46~12:41:52 수동 동기화가 약 5.7초 만에 완료됐고, 12:43:18~12:43:20 추가 실행에는 미처리 종료 이벤트가 없었습니다. 시트 읽기 결과 behavior는 중복 없는 74세션이며, 당시 완료 응답 61건 모두 세션 ID로 연결됐습니다. 이는 해당 조회 시점의 수치입니다.
- 배포 후 기존 참가자용 `/exec` 주소에서 새 `TEST_` ID의 테스트 배정, 응답 저장, 같은 저장 재시도, 철회와 DB 상태 조회가 성공했습니다. 테스트 응답 내용은 철회로 정리했고, `is_test=1`인 철회 기록만 남깁니다. 실제 참가자 응답과 Connect 지급·모집 설정은 이 검증에서 변경하지 않았습니다.

## 2026-11-23 완료 상태 확인

- `Code.gs`와 설문 사이트를 함께 반영한다. Apps Script는 기존 배포 관리에서 새 버전으로 갱신해야 한다.
- 저장 API는 실제 저장된 `status`를 반환한다. 설문은 최종 저장에 `complete`가 확인된 뒤에만 완료 안내와 Connect 복귀를 제공한다. 구버전 API가 상태를 반환하지 않으면 완료 안내 대신 저장 재시도를 표시한다.
- `mobile`로 차단된 ID는 PC에서 다시 접속하면 같은 ID로 참여할 수 있다. 저장 요청의 `is_mobile=0`과 진행 상태를 확인해 기존 모바일 종료 표시를 해제한다. Supabase의 `set_condition_status`도 수정된 SQL로 갱신해야 한다.
- `full`은 모집 재개 후 재시도 가능한 상태다. 재접속 시 초기 화면부터 다시 진행하고 조건 배정 시 현재 모집 설정을 확인한다. `Code.gs`와 `supabase_mobile_resume.sql`도 함께 갱신한다.
- `screened`, `attention_fail`, `technical`, `declined`로 종료된 ID는 추가 저장을 차단한다. 철회 요청은 허용하며 철회된 ID는 복구하지 않는다.
- 완료 시 서버 시각으로 `completed_at`을 저장하며, 재시도 시 최초 완료 시각을 보존한다. 기존 기록을 소급 수정하지 않는다.
- 테스트 재시작에는 새 `TEST_` ID를 사용한다. 현재 저장 구조는 참가자 ID당 한 행이므로 같은 ID를 새 시도로 재사용하지 않는다.

Google 시트와 Apps Script 웹 앱 배포 주소가 준비되어 `config.js`의 `API_URL`에 연결했습니다. 2026-11-14에 로그인 없는 GET 요청에서 HTTP 200과 `{"ok":true,"msg":"survey backend is running"}`을 확인했습니다. 이는 웹 앱 접근 확인이며, 실제 조건 배정·응답 저장·행동 동기화·부하 검증은 별도로 해야 합니다. 2026-11-21 사용자 요청으로 `PARTICIPANT_OPEN`은 true로 변경했습니다. 현재 Connect 파일럿의 완료·선별 탈락 URL도 연결되어 있으며, 아래에 설정을 기록했습니다.

## CloudResearch Connect 완료·부분 보상 설정

### 본조사 프로젝트 (현재 `config.js` 값)

2026-11-24 사용자 제공 값을 기준으로 기록했습니다. 공개 이름 Live-Streaming Viewing Experiences Survey, 미국·데스크톱, 성별 Quota(Male 225 / Female 225), 파일럿 프로젝트 참가자 제외. Connect 대시보드의 처리 조건을 직접 조회한 기록은 아닙니다.

| 구분 | Redirect URL | Code | Connect 처리 | 설문 설정 위치 |
|---|---|---|---|---|
| Default (완료) | `https://connect.cloudresearch.com/participant/project/81EDD2E3E3/complete` | `81EDD2E3E3` | Manual review, $1.67. 14일이 지나면 자동 승인 | `config.js` → `REDIRECTS.complete` |
| Did not vote (방송 중 투표 안 함) | `https://connect.cloudresearch.com/participant/project/80D1FF30AC/complete` | `80D1FF30AC` | Partial complete: **$0.78 (6분)**, 최대 **60명** | `config.js` → `REDIRECTS.noVote` |
| Withdrew data (디브리핑에서 데이터 철회, 사람 셀 추가 모집부터) | `https://connect.cloudresearch.com/participant/project/C2AB8E7C48/complete` | `C2AB8E7C48` | Partial complete: **$1.67 (전액)**. 완료 인원에 안 들어가서 철회자 자리를 새 참가자가 채움 | `config.js` → `REDIRECTS.withdrawn` (비면 `complete`로 보냄) |

### 파일럿 프로젝트 (Online Media Experiences Survey, 2026-11, 종료)

| 구분 | Redirect URL | Code | Connect 처리 |
|---|---|---|---|
| Default (완료) | `https://connect.cloudresearch.com/participant/project/5339FAA3CE/complete` | `5339FAA3CE` | Manual review |
| Screened out (선별 탈락) | `https://connect.cloudresearch.com/participant/project/3D79EC9870/complete` | `3D79EC9870` | Partial complete: $0.13 (1분), 최대 60명 |

- 현재 설문은 Redirect URL로 복귀하며, `COMPLETION_CODE`는 빈 값으로 유지합니다. 표의 Code는 운영 참고 기록입니다.
- 수동 승인·거절, 14일 후 자동 승인, 부분 보상 금액과 최대 인원은 Connect에서 관리하는 설정입니다. 설문 코드가 별도로 집행하는 조건은 아닙니다.
- Connect 프로젝트를 새로 열면 두 Redirect URL과 이 기록을 함께 갱신합니다. 부분 보상 금액을 바꾸면 `NO_VOTE_PAY`와 동의서 2번·9번도 같이 맞춥니다.

## 데이터 흐름

- 조건 배정: 설문 → Apps Script → Supabase `assign_condition` → 배정 원본 저장, 시트 `assignments`에 복제. [설치·규칙](ASSIGNMENT.md).

- 설문 응답: `survey/index.html` → Apps Script `Code.gs` → `responses` (참가자당 1행).
- 자극물 원본 행동 이벤트: `index.html` → Supabase `sessions`, `events` (기존 저장 경로 유지).
- 분석용 행동 요약: `Behavior.gs` → Supabase의 `leave` 이벤트를 읽어 Google 시트 `behavior`에 세션당 1행 저장.
- 설문과 행동은 `responses.stim_session_id = behavior.session_id`로 결합합니다. 같은 참가자의 재접속 세션을 혼동할 수 있어 `pid`만으로 합치지 않습니다.

`behavior`에는 T1 선택·확신도, 시청 시간, 댓글 작성 수, 텍스트 선택 수, 프로필 열기·클릭 수, 다음 영상 클릭 수, 좋아요/싫어요, 구독 상태, 채팅 스크롤·노출량, AI·사람별 의견 댓글 수를 저장합니다. 원본 이벤트와 텍스트 선택 내용은 Supabase에 남습니다. 새로 추가된 요약 필드가 없는 과거 세션은 해당 열을 빈 값으로 두며, 측정되지 않은 값을 0으로 바꾸지 않습니다.

2026-11-14 행동 측정 보완으로 화면이 보인 상태의 재생·댓글 재개 후 시간, 종료 후 화면 체류, 첫 추천 영상 선택과 지연 시간, AI·사람 × 일치·불일치 의견의 화면 노출을 추가했습니다. [지표 정의·분석상 제한·업데이트 절차](MEASURES.md). `behavior`는 58열이며 기존 40열 시트는 다음 데이터 동기화 때 열 이름을 기준으로 확장합니다. 연구자가 추가한 열과 과거 행은 유지합니다.

## 설치

0. Supabase에서 `supabase_assignment.sql`을 실행해 배정 함수를 설치합니다. 기존 시트 배정이 있다면 먼저 이관합니다. [자동 배정 안내](ASSIGNMENT.md).
1. 연구자 계정으로 Google 스프레드시트를 만들고 **확장 프로그램 → Apps Script**를 엽니다.
2. 저장소의 `apps-script/Code.gs`와 `apps-script/Behavior.gs`를 같은 프로젝트의 두 파일로 추가합니다.
3. **프로젝트 설정 → 스크립트 속성**에 다음을 설정합니다.
   - `SPREADSHEET_ID`: 연결할 Google 스프레드시트 ID. 코드가 `openById`로 명시적으로 열므로 웹 앱에서도 같은 시트에 기록합니다.
   - `SUPABASE_URL`: 현재 자극물과 같은 프로젝트 URL.
   - `SUPABASE_SERVICE_ROLE_KEY`: 서버에서 조회할 수 있는 service role 또는 secret 키. 공개 HTML·`config.js`·Git 저장소에는 넣지 않습니다. 자극물의 publishable 키로는 읽을 수 없습니다.
   - 선택: `ASSIGNMENT_STUDY_ID` (기본 `livestream-ai-chat-2026`). 정원·모집 상태는 Supabase `study_assignment_settings`에서 설정합니다. [자동 배정 설치](ASSIGNMENT.md)를 먼저 완료합니다.
4. 편집기에서 `syncBehaviorMeasures`를 한 번 실행하고 권한을 승인합니다. 처리할 종료 로그가 있으면 `behavior` 시트를 만들고 최대 100건을 가져옵니다. 처리할 로그가 없으면 탭이 아직 생기지 않을 수 있습니다.
5. `installBehaviorSync`를 한 번 실행하면 **5분마다** 동기화합니다. 미처리 종료 이벤트가 100건 이상이면 다음 실행에서 이어서 가져옵니다. 수동 실행을 반복해도 됩니다.
6. Apps Script를 **웹 앱**, 실행 계정 **나**, 접근 **모든 사용자**로 배포하고 `…/exec` 주소를 `survey/config.js`의 `API_URL`에 넣습니다. 이후 코드 변경은 새 버전으로 다시 배포합니다.
7. CloudResearch의 완료 주소 또는 코드를 `REDIRECTS.complete` / `COMPLETION_CODE`에 설정합니다. 동의서·디브리핑의 기존 자리표시자도 실제 연구 정보로 채웁니다.

8. 연구자 화면(`/survey/?admin=1`)의 **Participant setup** 항목을 확인합니다. `PARTICIPANT_OPEN: true`로 설정되어 있어도 완료 URL/코드 등 필수 설정과 실제 파일럿 확인이 필요합니다. 현재 완료·선별 탈락 URL은 위 Connect 파일럿 설정으로 연결되어 있습니다.

참가자 배포 링크는 `/survey/?v=2026-11-14-storage-pilot-v1&participantId=[ID]`를 기준으로 설정합니다. 관리자·debug·pilot 파라미터는 실제 참가자 링크에 포함하지 않습니다. 새 배포에서 파일 구성이 바뀌면 `ASSET_VERSION`과 HTML의 config.js 버전도 함께 갱신합니다.

## 모집 전 연구자 저장 테스트

완료 주소·보상·동의서 최종 정보가 미정이어도, 다음 링크에서 기술적인 저장 흐름을 점검할 수 있습니다.

`https://skku-livestreaming.github.io/watch/survey/?pilot=1&participantId=TEST_FLOW_20261114_01&v=2026-11-14-storage-pilot-v1`

- 실제 연구팀의 기술 점검용이다. 화면에 테스트 안내를 표시하며, 정식 참가자 동의서·보상 안내를 대신하는 모집 링크로 사용하지 않는다. 실제 개인정보 대신 테스트 응답을 입력한다.
- `TEST_` 뒤에 영문·숫자·밑줄·하이픈이 있는 ID만 허용한다. 전체 길이는 최대 64자다. 일반 ID나 ID 없는 링크로는 진행할 수 없다.
- `PARTICIPANT_OPEN`과 DB의 `enrollment_open`을 열 필요가 없다. HTTPS API, 같은 출처 자극물, T1 읽기 설정과 실제 DB 배정 함수는 필요하다.
- `admin=1`·`debug=1`과 달리 실제 설문·자극물 저장 경로를 사용한다. 서버에서 테스트 배정임을 확인하고, 응답에 `is_test=1`, `storage_test=1`을 남긴다. 배정의 실제 표본 집계에서는 제외되지만 시트의 테스트 응답·행동 행은 남는다.
- 테스트 전용 안내·디브리핑을 사용한다. Connect 완료 주소·완료 코드를 사용하거나 지급 완료 신호를 보내지 않는다. 실제 연구 설정 파일의 미정 값을 임의로 채우지 않는다.
- 완료 화면은 설문 저장 응답을 확인한 뒤 표시하며, 테스트 ID와 자극물 세션 ID를 보여준다. 동기화 후 `responses.stim_session_id = behavior.session_id`로 대조한다.
- 같은 ID는 저장 상태·배정을 재사용한다. 처음부터 다시 점검하려면 `_02`, `_03`처럼 새로운 ID를 쓴다. 테스트용 브라우저 진행 상태는 일반 참가자·관리자 미리보기와 분리한다.

이번 테스트 진입 기능은 사이트 코드 변경이며 추가 SQL이나 Apps Script 변경이 필요하지 않다. 새 행동 요약 58열을 저장하려면 앞서 안내한 최신 `Behavior.gs`가 적용되어 있어야 한다. 테스트를 끝낸 뒤 최대 5분 기다리거나 Apps Script의 `syncBehaviorMeasures`를 수동 실행한다.

시트의 행·열 수가 부족하면 코드가 자동으로 확장합니다. `BEHAVIOR_EVENT_CURSOR` 속성은 성공한 마지막 종료 이벤트 ID입니다. 전체 재동기화가 필요하면 이 속성만 지우고 다시 실행합니다. 세션 ID로 갱신하므로 중복 행을 만들지 않으며, 단순 창 닫기 기록이 완료 기록을 덮어쓰지 않습니다. 시트 쓰기 실패 시 커서를 진행시키지 않아 다음 실행에서 재시도합니다.

설문 철회 시 `responses`·`log`에 더해 `behavior`도 지웁니다. 이후 동기화에서도 철회 ID는 가져오지 않습니다. **Supabase 원본 삭제는 기존과 같이 연구자 작업으로 남습니다.**

## 500명 검토

- **총 표본 500명**: 행동 요약은 약 500행 × 58열 = 29,000셀입니다. 설문이 300열이라는 가정이면 150,000셀입니다. 이는 규모 산정이며, 문항 추가에 따라 달라집니다.
- **원본 로그 용량**: 기존 가정인 1인당 2,000건·건당 0.3KB라면 약 300MB입니다. JSON 크기·인덱스·기존 데이터가 추가되므로 무료 DB 용량에 무조건 들어간다고 보장하지 않습니다. 실제 파일럿의 세션당 저장량과 프로젝트 여유 용량을 확인해야 합니다.
- **500명 동시 접속**: 현재 Apps Script 웹 앱으로 수용을 보장할 수 없습니다. 공식 제한은 계정당 동시 실행 30개, 스크립트당 1,000개, 실행당 6분이며, `Code.gs`는 시트 읽기·쓰기를 공용 잠금으로 직렬 처리합니다. Supabase 요청은 잠금 밖에서 실행해 다른 요청을 막는 시간을 줄이지만, 동시 요청이 몰리면 대기·재시도가 발생합니다. [Apps Script 공식 할당량](https://developers.google.com/apps-script/guides/services/quotas).
- **동작 검증**: `node tests/check_behavior.cjs`로 500명 모의 데이터의 100건 단위 동기화, 중복 방지, 완료 기록 우선, 실패 후 재시도, 철회 제외와 시트 크기 확장을 확인했습니다. 네트워크·Google 서버의 실제 부하 시험을 대신하지 않습니다.
- **운영 전**: 소규모 파일럿에서 조건 배정·T1·T2·행동 데이터 결합·철회·오프라인 재전송을 확인하고, 모집을 나누어 점진적으로 늘립니다. 500명 동시 입장이 필요하면 배정·응답을 처리하는 서버/DB를 별도로 마련하고 부하 시험을 해야 합니다.

현재 구현은 `SpreadsheetApp`을 사용합니다. 추후 Sheets REST API를 직접 쓰는 서버로 바꾸면 읽기·쓰기 각각 프로젝트당 분당 300회, 사용자·프로젝트당 분당 60회가 기본 제한이므로 묶음 처리와 재시도가 필요합니다. [Sheets API 공식 제한](https://developers.google.com/workspace/sheets/api/limits).

## 참가자 배포 점검 결과

- `admin=1`과 `debug=1`은 각각 별도의 브라우저 저장 공간을 사용하고 설문 API와 자극물 DB에 쓰지 않습니다. 연구자의 화면 이동·조건 전환·빠른 미리보기는 유지합니다.
- 참가자 진행 기록은 ID별로 분리합니다. 지원 브라우저의 Web Locks로 같은 ID의 중복 탭을 막고, 새로고침 시 진행 단계·현재 쪽의 입력 초안·무작위 문항 순서를 복원합니다.
- 서버 조건 배정에 실패하면 재시도 화면에서 기다립니다. 실제 참가자에게 임의 조건을 배정하지 않습니다.
- 설문 완료 코드와 복귀 링크는 서버 저장 확인 뒤에만 표시합니다. 실패한 응답은 브라우저에 유지하고 다시 보낼 수 있습니다. 현재 자극물의 종료 로그도 저장을 확인한 후 사후 문항으로 이동합니다. 6초가 지나도 미완료면 재시도 버튼이 나옵니다.
- 자극물 요청은 전송 전에 재시도 큐에 보관하고 큰 이벤트 묶음은 약 48KiB로 나눕니다. 세션 재전송은 같은 UUID를 중복 생성하지 않으며, 예전 세션의 실패가 새 참가자 저장을 막지 않습니다. 저장소가 차면 해당 페이지의 메모리에서 재시도하므로 저장 성공 전에는 페이지를 닫지 않도록 안내합니다.
- 세션은 `return=minimal` 일반 INSERT로 저장합니다. 서버가 저장한 뒤 응답만 끊긴 경우에는 같은 UUID를 재전송하고, `409 / 23505 / sessions_pkey` 충돌만 이미 저장된 세션으로 인정합니다. 다른 중복 제약·RLS 오류는 실패로 유지합니다. `on_conflict=id`를 쓰면 `id` SELECT 정책도 검사되어 INSERT-only RLS에서 `42501`이 발생할 수 있으므로 사용하지 않습니다. 이를 해결하려고 참가자에게 SELECT 정책을 추가할 필요는 없습니다.
- iframe 로드 실패는 재시도할 수 있으며, 참가자용 수동 건너뛰기는 제공하지 않습니다. 영상 재생이 반복 실패하면 기술 오류로 종료하고 정상 완료로 처리하지 않습니다.
- 서버의 늦은 요청이 완료 상태를 이전 단계로 되돌리거나 철회한 응답을 다시 저장하지 못하게 했습니다.

검증 명령: `python tests/check_stimulus.py`, `python tests/check_revision.py`, `python tests/check_participant.py`, `python tests/check_sink.py`, `node tests/check_behavior.cjs`, `python tests/check_media.py` (실제 MP4, 미리보기 8배속).
브라우저 검사는 실제 외부 요청을 차단합니다. 일반 회귀검사는 모의 API·미디어를 사용하고, `check_media.py`는 저장소의 실제 MP4를 디코딩해 시작·종료를 확인합니다. 실제 API 배포, Google 계정 권한/CORS, 실제 영상 디코딩·네트워크 성능과 동시 모집 부하는 운영 파일럿에서 확인해야 합니다.

`42501: new row violates row-level security policy for table "sessions"`가 나오면 실제 정책은 [읽기 전용 점검 SQL](../supabase_storage_audit.sql)로 확인합니다. 이 오류만으로 INSERT 정책 누락을 단정하지 않습니다. INSERT 권한·정책이 있어도 기존의 `on_conflict=id` 요청이 읽기 정책 검사에 걸릴 수 있습니다. 실제 INSERT 정책이 없다면 프런트 수정만으로 해결되지 않으므로 점검 결과에 따라 별도로 복구합니다.

RLS 회귀검사 `node tests/check_storage_rls.cjs`는 격리된 메모리 PostgreSQL(PGlite)에 저장소의 스키마를 설치해 기존 요청의 `42501`, 일반 INSERT, 응답 유실 후 세션 재전송, 익명 읽기 차단과 실제 INSERT 정책 누락을 확인합니다. `@electric-sql/pglite`가 필요하며 별도 QA 폴더에 설치했다면 `PGLITE_MODULE`을 해당 모듈 경로로 지정합니다. 연구 DB나 실제 참가자 데이터는 사용하지 않습니다.
