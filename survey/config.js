/* ═══════════════════════════════════════════════════════════════
   설문 설정 파일 — 문항이 바뀌면 이 파일만 고치면 됩니다.
   참가자에게 보이는 글은 영어, 주석은 한국어입니다.
   ═══════════════════════════════════════════════════════════════ */
window.SURVEY_CONFIG = {

  /* ── 1. 기본 설정 ─────────────────────────────────────────── */
  STUDY_ID: 'livestream-ai-chat-2026',     // 바꾸면 브라우저에 저장된 진행 상태가 초기화됩니다

  // Apps Script 웹 앱 주소(…/exec). 비어 있으면 일반 참가자는 진행할 수 없습니다.
  API_URL: 'https://script.google.com/macros/s/AKfycbxGM2u9Di-sO1XJtU0hk-tn68JNAXz9CtF_5jn3yThhVYNGMmDZqPZTldr2Y4lpNFDWrQ/exec',
  // 참가자 진행을 허용합니다. 완료 URL/코드 등 필수 설정 검사는 별도로 적용됩니다.
  PARTICIPANT_OPEN: true,
  ASSET_VERSION: '2026-11-23-completion-status-v1',
  // true면 동의서 전에 조건을 먼저 배정받고, 동의서 본문의 swap[조건] 문장을 그 조건에 맞춰 바꿔 보여 줌 (12/4~)
  // false면 원래대로 동의서·방송 전 안내 뒤에 배정 (모두 같은 동의서)
  ASSIGN_BEFORE_CONSENT: true,

  // 자극물 주소. 끝에 ?c=셀코드&panel_id=참가자ID 가 자동으로 붙습니다.
  // 현재 설문과 같은 사이트의 상위 폴더에서 방송을 띄웁니다. 로컬 확인도 같은 경로를 사용합니다.
  // 주소를 바꾸면 index.html 맨 위 frame-src 줄의 주소도 같이 바꿀 것
  STIMULUS_URL: new URL('../', window.location.href).href.split('?')[0],
  // 자극물에 추가로 넘길 값. 예: 자극물 자체 안내 화면을 끄려면 { intro: 'off' }
  STIMULUS_EXTRA: {intro: 'off'},
  // 채팅 닉네임을 자극물에 넘길 때 쓰는 주소 값 이름 (자극물 쪽과 맞출 것)
  NICK_PARAM: 'nick',

  /* 자극물을 설문 페이지 안에 띄우는 방식(true).
     참가자가 [Finish participation]을 누르면 설문이 감지해 사후 문항으로 넘어갑니다.
     설문과 자극물이 같은 사이트에 있어야 종료 감지와 T1 읽기가 동작합니다.
     false면 자극물로 이동하고, 자극물의 복귀 주소(RETURN_URL)로 돌아오는 방식입니다. */
  STIMULUS_EMBED: true,
  // 자극물의 투표 결과(T1 선택·확신도)와 자극물 세션 ID를 읽어 설문 데이터에 함께 저장(읽기만 함)
  READ_T1: true,
  // 종료 화면이 뜬 뒤 자극물이 로그를 다 보낼 때까지 기다리는 최대 시간(ms)
  STIM_FLUSH_WAIT_MS: 6000,

  // CloudResearch Connect가 주소 뒤에 붙여 주는 값의 이름
  ID_PARAM: 'participantId',
  EXTRA_PARAMS: ['assignmentId', 'projectId'],
  // 자극물이 받는 panel_id 형식. 어긋나면 자극물이 ID를 버리므로 입장 전에 막습니다.
  ID_PATTERN: /^[A-Za-z0-9_-]{1,64}$/,

  // 모바일 접속 차단 여부 (자극물이 PC 기준이면 true)
  BLOCK_MOBILE: true,

  /* ── 2. 실험 셀 (3 × 3) ───────────────────────────────────────
     code = 자극물의 조건 코드. 자극물 담당자가 코드를 바꾸면 여기도 같이 바꿉니다.
     group: ai | human | mixed  →  4번의 조건별 설명문을 고릅니다.
     cong : all(100%) | half(50%) | none(0%) */
  CELLS: [
    { id: 'AI_100',    group: 'ai',    cong: 'all',  code: 'q7' },
    { id: 'AI_50',     group: 'ai',    cong: 'half', code: 'm2' },
    { id: 'AI_0',      group: 'ai',    cong: 'none', code: 'z5' },
    { id: 'HUMAN_100', group: 'human', cong: 'all',  code: 'b9' },
    { id: 'HUMAN_50',  group: 'human', cong: 'half', code: 'k3' },
    { id: 'HUMAN_0',   group: 'human', cong: 'none', code: 'r6' },
    { id: 'MIXED_100', group: 'mixed', cong: 'all',  code: 'v3' },
    { id: 'MIXED_50',  group: 'mixed', cong: 'half', code: 't8' },
    { id: 'MIXED_0',   group: 'mixed', cong: 'none', code: 'f1' }
  ],
  CELL_QUOTA: 0,               // 표시용 기본값. 실제 정원은 Supabase study_assignment_settings.cell_quota에서 설정 (0 = 제한 없음)
  IN_PROGRESS_MINUTES: 60,     // Supabase in_progress_minutes의 기본값 (진행 중 자리 유지 시간)

  /* ── 3. 투표 주제 ─────────────────────────────────────────────
     자극물의 투표와 같은 질문·선택지로 맞춥니다. A/B 값은 자극물 로그의 choice(A/B)와 같아야
     T1(자극물 투표)과 T2(사후 재투표)를 바로 비교할 수 있습니다. 문구 안에서 {{topic_q}},
     {{topic_A}}, {{topic_B}}로 불러 쓸 수 있습니다. */
  TOPIC: {                     // 자극물 hj 브랜치(11/12) 기준
    q: 'Do you think that violent video games contribute to youth violence?',
    A: 'Yes',
    B: 'No',
    order: ['A', 'B']          // 자극물 화면의 선택지 순서와 같게
  },

  /* ── 4. 이동 주소 (CloudResearch Connect에서 받은 값) ─────── */
  REDIRECTS: {
    // Connect 본조사 프로젝트(공개 이름 Live-Streaming Viewing Experiences Survey) 주소. 파일럿 주소는 STORAGE.md 기록 참고
    complete: 'https://connect.cloudresearch.com/participant/project/81EDD2E3E3/complete',      // 완료 (Default, Manual review, $1.67)
    screenedOut: '',           // 선별 문항을 없애서 안 씀 (본조사 프로젝트에는 선별 탈락 분기 없음)
    // 방송 중 투표 안 함 → 부분 보상으로 종료 (NO_VOTE_EXIT). Partial complete 분기 'Did not vote': 6분, NO_VOTE_PAY($0.78), 최대 60명
    noVote: 'https://connect.cloudresearch.com/participant/project/80D1FF30AC/complete',
    // 디브리핑에서 데이터 철회한 참가자. Partial complete 분기 'Withdrew data'($1.67 전액)로 보내서 Connect 완료 인원에 안 들어가게 함
    // (DB 배정 인원에서도 빠지므로 그 자리는 새 참가자가 채움). 비워 두면 예전처럼 complete 주소로 보냄
    withdrawn: 'https://connect.cloudresearch.com/participant/project/C2AB8E7C48/complete',
    attentionFail: '',         // 주의 점검 탈락 (ATTENTION.action이 'end'일 때만)
    full: ''                   // 모든 셀 마감
  },
  COMPLETION_CODE: '',

  // 주의 점검 문항 처리. 'flag' = 기록만 하고 계속(분석 시 제외) / 'end' = 설문 종료
  // ※ 연구계획서·동의서의 문구와 반드시 같게 맞출 것
  ATTENTION: { maxFails: 2, action: 'flag' },

  // 방송 중 투표(T1: 선택 + 확신도)를 끝내지 않은 참가자 처리. true면 방송 직후 설문 없이 종료하고 REDIRECTS.noVote로 보냄.
  // 상태는 attention_fail로 저장 (배정 자리는 다시 채워짐), end_reason = novote. 파일럿에서는 39명 중 4명 (방송 끝까지 약 6.4분)
  NO_VOTE_EXIT: true,
  // 투표 안 한 참가자에게 주는 부분 보상. 종료 문구({{novote_pay}})에 쓰임 (방송 전 안내에는 금액 안 씀). Connect 분기 금액·동의서 2번·9번과 같게 맞출 것
  NO_VOTE_PAY: '$0.78',

  INTRO_MIN_SECONDS: 45,       // 조건별 설명문 강제 체류 시간(초). 항목 3개가 이 시간을 3등분해 하나씩 나타납니다 (45초 = 항목당 15초)

  /* ── 5. 동의서 ─────────────────────────────────────────────── */
  /* Live_Streaming_Survey_IRB.docx 동의서 그대로. 바꾼 곳 두 군데:
     ① 2. Procedures 끝에 주의집중 점검 문항 안내 문장 추가 (IRB 요청)
     ② 4. 개인정보 보호의 참가자 ID 사용 범위를 10번(삭제 요청)과 맞춤
     ③ 2. Procedures·9. Compensation에 부분 보상 문장 추가 (본조사 결정, IRB 확인 필요). 금액은 NO_VOTE_PAY와 같게.
        방송 전에는 투표를 미리 알리지 않으려고 "방송 중 안내를 따르라"로만 씀 (실제 조건은 방송 중 투표 안 함)
     sections: { html } = 본문 / { choice: { id, text, options:[{value,label,decline?}] } } = 하나 고르는 문항.
     decline: true인 답을 고르면 참여하지 않는 것으로 보고 종료 화면(declined)으로 갑니다.
     choice 답은 응답 시트에 id 이름 열로 저장됩니다 (consent_pi, consent_future, consent_agree). */
  CONSENT: {
    title: 'Research Participant Consent Form',
    lead: '※ The researchers of this study would like to ask you to participate in a survey. Please read the following information carefully, and if you have any questions, please contact the researcher, Hyerin Park, by email (hrp0112@g.skku.edu).',
    // 맨 위 요약 칸 (비우면 표시하지 않음). 본문 값과 같게 맞출 것
    facts: [
      { label: 'Time', value: 'About 10 minutes' },
      { label: 'Payment', value: '$1.67' },
      { label: 'Device', value: 'Computer only' }
    ],
    sections: [
      { html: `
        <p><b>Project Title:</b> A Study on Live-Streaming Viewing Experiences</p>
        <p><b>1. Background</b><br>AI viewers, which are labeled as AI, have recently begun to participate in the chat on live-streaming platforms. This study aims to understand what experiences and perceptions viewers have while watching live streams.</p>
        <p><b>2. Procedures</b><br>If you agree to participate, you will join a live stream. While watching, you may use the chat, like, and subscribe features only if you wish. You will then respond to a survey. Due to the nature of this study, some details will be explained in a debriefing after your participation. The entire study will take about 10 minutes. Please follow the instructions shown during the live stream. If you do not follow them, your participation may end after the stream and you will receive a partial payment of $0.78 for your time.
        The survey includes an attention-check question that asks you to select a specific answer to confirm that you are reading the questions carefully. Responses that do not pass this check may be excluded from the analysis.</p>
        <p><b>3. Benefits of Participation</b><br>You will not receive any direct benefit from participating in this study. The knowledge gained from this study may be published in academic papers so that it is available to everyone, and the results of the study may develop into commercial value, such as royalties, in the future. However, such future benefits will not be provided directly to you.</p>
        <p><b>4. Confidentiality of Personal Information</b><br>This study does not collect directly identifying information, such as your name, contact information, address, or email address, or any sensitive information. The information collected in this study includes your CloudResearch participant ID, demographic information (gender, year of birth, education, and employment status), your survey responses, and records of your activity while watching the broadcast (your responses during the stream, chat messages you type, likes, and whether you subscribed). Your CloudResearch participant ID will be used only to confirm compensation and to process requests to delete your data, and it will be stored separately from the analysis data. The collected data will be kept for 3 years after the study ends and then destroyed.</p>`,
        // 사람 셀 배정자만 배경 첫 문장에서 AI를 뺀 문장으로 봄 (ASSIGN_BEFORE_CONSENT: true일 때). [원래 문장, 바꿀 문장], 원래 문장은 위 본문과 글자 하나까지 같아야 함
        swap: { human: [[
          'AI viewers, which are labeled as AI, have recently begun to participate in the chat on live-streaming platforms.',
          'Viewers participate in the chat on live-streaming platforms.'
        ]] } },
      { choice: {
        id: 'consent_pi',
        text: '* Consent to the collection of personal information (please check one)',
        options: [
          { value: '1', label: 'My responses may be recorded, but I do not consent to the use of my personal information.' },
          { value: '2', label: 'I consent to providing my personal information, as it is necessary for the nature of this study.' },
          { value: '3', label: 'I do not consent to the collection of my personal information and will not participate in this study.', decline: true }
        ] } },
      { html: `
        <p><b>5. Risks of Participation</b><br>This study is a minimal-risk study that does not exceed the level of risk encountered in daily life. You may feel fatigue or mild discomfort while responding; in that case, you may stop participating at any time by closing your browser window. If a health problem occurs during your participation, please stop participating and contact a local medical facility or emergency services (911 in the United States). The researchers will make every effort to protect your personal information and prevent your identity from being disclosed.</p>
        <p><b>6. Participant Responsibilities</b><br>If you agree to participate, you will complete a survey for this study. Please answer the survey questions sincerely.</p>
        <p><b>7. Study Period and Number of Participants</b><br>This study is scheduled to be conducted from November 2026 to November 2027 with a total of 450 participants.</p>
        <p><b>8.</b> There are no additional costs for participating in this study.</p>
        <p><b>9. Compensation and Benefits</b><br>Participants who complete the survey will receive $1.67 through CloudResearch Connect. Participants whose participation ends early because they did not follow the instructions during the live stream will receive a partial payment of $0.78 instead. Withdrawing the use of your data in the debriefing will not affect your compensation.</p>
        <p><b>10. Voluntary Participation and Freedom to Decline or Withdraw</b><br>Your participation in this study is entirely voluntary. If you do not wish to participate, you do not have to consent. Even after consenting, if you change your mind, you may stop participating at any time by closing your browser window, and you may request the deletion of your data through the CloudResearch Connect messaging feature or by emailing the researcher.</p>
        <p><b>11. Confidentiality</b><br>Your personal information will be kept confidential in any reports or publications resulting from this study and will be protected by law.</p>
        <p><b>12. Consent to Additional Use of Data</b><br>If this study goes well, your data may also be used in other future studies to achieve better results. Please indicate one of the following regarding the use of your data in other future studies.</p>` },
      { choice: {
        id: 'consent_future',
        text: 'Use of your data in other future studies',
        options: [
          { value: '1', label: 'I consent to my data being provided for all other future studies.' },
          { value: '2', label: 'I consent only for researchers at Sungkyunkwan University.' },
          { value: '3', label: 'I consent only for the researchers of this study.' },
          { value: '4', label: 'I do not consent.' }
        ] } },
      { html: `
        <p><b>13. Information on Your Rights as a Research Participant</b><br>This study has been reviewed and approved by the Sungkyunkwan University Institutional Review Board (IRB). If any information arises in the future that may harm your rights as a research participant, the researchers will inform you as soon as possible. If you have any questions about this study, you may contact the researcher, Hyerin Park, by email (hrp0112@g.skku.edu). If you have any questions about the violation of your rights as a research participant, you may contact the Sungkyunkwan University Institutional Review Board at +82-31-299-6711 or skkuedu@skku.edu.</p>
        <p><b>14.</b> By clicking the "I agree" button below, you confirm that you have read and understood the information above and voluntarily agree to participate in this study.</p>` },
      { choice: {
        id: 'consent_agree',
        text: 'Do you agree to participate in this study?',
        options: [
          { value: '1', label: 'I agree' },
          { value: '2', label: 'I do not agree', decline: true }
        ] } },
      { html: `<p class="note">※ This form is valid only if it has been reviewed and approved by the Institutional Review Board (IRB).</p>` }
    ],
    // sections를 쓰지 않을 때만 쓰는 예전 방식 (체크박스 하나)
    agree: 'I have read the information above and agree to participate.',
    // [Next] 옆 작은 안내. 비우면 표시하지 않습니다.
    declineNote: ''
  },

  /* ── 6. 조건별 설명문 (자극물 입장 직전, INTRO_MIN_SECONDS 체류) ──
     항목 3개가 INTRO_MIN_SECONDS를 3등분한 간격으로 하나씩 나타나고, 끝나면 입장 버튼이 켜집니다.
     세 조건의 화면 구성·그림·애니메이션은 똑같고, groups의 문장(headline, sub)과 미리보기 채팅의 AI 배지만 다릅니다.
     (조건 간 차이가 "시청자가 누구인지" 하나로만 남도록)
     headline = 크게 보이는 핵심 문장, sub = 그 아래 보조 문장
     <span class="hl">…</span> = 강조색으로 표시할 단어 (세 조건 모두 같은 색)
     문구 안 <span class="aib">AI</span> = 방송 화면과 같은 AI 배지 */
  INTRO: {
    title: 'Before you join the stream',
    lead: 'Three things to know. Please read each one.',
    viewers: {
      heading: 'Who is watching with you',
      chatTitle: 'Stream chat',
      caption: 'Example: how the chat will look'
    },
    actions: {
      heading: 'What you can do',
      headline: 'You can freely watch the stream and type in the chat.',
      sub: 'You can also use the like and subscribe buttons. Chatting is optional.',
      demoMessage: 'great stream!',        // 그림 속 입력칸에 타이핑 → 전송되는 예시. 주제와 관련 없는 말만
      demoName: 'You',                     // 그림 속 내 채팅 이름. 참가자 ID는 보여 주지 않음
      caption: 'Example: the controls under the video'
    },
    finish: {
      heading: 'When the stream ends',
      headline: 'Click the red <span style="white-space:nowrap">Finish participation</span> button to continue.',
      sub: 'It appears in the center of the video. If you close the window without clicking it, your participation will not be complete.',
      mockTitle: 'The stream has ended',
      mockButton: 'Finish participation',
      caption: 'Example: the end of the stream'
    },
    enterNote: 'The stream opens full screen. Please keep this window open until it ends.',
    groups: {
      ai: {
        headline: '<span class="hl">All</span> other viewers in this stream are <span class="hl">AI</span>.',
        sub: 'Every chat message is written by AI, not by people. Messages written by AI are marked with an <span class="aib">AI</span> label.',
        aiRows: [1, 1, 1, 1]          // 미리보기 채팅 줄마다 AI 배지 여부
      },
      human: {
        headline: '<span class="hl">All</span> other viewers in this stream are <span class="hl">people</span>.',
        sub: 'Every chat message is written by people.',
        aiRows: [0, 0, 0, 0]
      },
      mixed: {
        // 비율(반반)은 말하지 않고, AI와 사람이 함께 있는 공간이라고만 안내
        headline: 'Other viewers in this stream are both <span class="hl">AI</span> and <span class="hl">people</span>.',
        sub: 'Some chat messages are written by AI, and others by people. Messages written by AI are marked with an <span class="aib">AI</span> label.',
        aiRows: [1, 0, 0, 1]
      }
    },
    // 미리보기 채팅. 주제와 관련 없는 인사만 넣을 것(의견에 영향을 주지 않도록)
    chatPreview: [
      { name: 'maple_22',   text: 'hi everyone' },
      { name: 'jaykim',     text: 'hello!' },
      { name: 'riverstone', text: 'just joined' },
      { name: 'nova8',      text: 'hey all' }
    ]
  },
  ENTER_BUTTON: 'Enter the stream',

  /* ── 7. 디브리핑 ───────────────────────────────────────────── */
  /* Live_Streaming_Survey_IRB.docx 디브리핑 그대로.
     html = 연구 목적 + 미리 알리지 않은 정보 / question·keep·withdraw = 데이터 사용 선택 / after = 연락처 + 마지막 안내 */
  DEBRIEF: {
    title: 'Debriefing',
    html: `
      <p>Thank you for participating in this study. Before you finish, please read the following information about the study.</p>
      <p><b>Purpose of the study</b><br>This study examined how other viewers' opinions in a live-stream chat influence viewers' own opinions. Specifically, we examined whether the composition of the viewers in the chat (human viewers only, AI viewers only, or both) and the extent to which their opinions agreed with your vote affect your opinion. If participants knew this purpose in advance, we could not measure how they respond to others' opinions. For this reason, the purpose and the following information were not disclosed before your participation.</p>
      <div class="callout">
        <p><b>Information that was not disclosed in advance</b></p>
        <p>1. The live-streaming environment you used was developed by the research team for this study. It is not an actual streaming platform.</p>
        <p>2. All chat messages, including those shown as written by human viewers, were scripted in advance by the research team.</p>
        <p>3. The poll results (the percentage of votes for each option and the total number of voters) were values set by the research team and did not reflect actual votes.</p>
        <p>4. Although the broadcast appeared to be live, it was a pre-recorded video, and there were no other viewers.</p>
        <p>5. Any chat messages you typed were not shown to anyone else.</p>
      </div>
      <p>The opinions in the chat messages were written for research purposes and do not represent the views of the researchers or actual public opinion. To protect the quality of this research, please do not share the details of this study with others who may participate.</p>`,
    question: '<b>Use of your data</b><br><span style="font-weight:400">Now that you know the full purpose and procedures of this study, please choose whether you allow the researchers to use your data. If you withdraw, your data will be deleted and will not be used in the analysis. Your choice will not affect your compensation.</span>',
    keep: 'I agree to the use of my data in this study.',
    withdraw: 'I withdraw. Please delete my data.',
    after: `
      <p><b>Contact</b><br>If you have any questions about this study, please contact the researcher, Hyerin Park, by email (hrp0112@g.skku.edu) or through the CloudResearch Connect messaging feature. If you have questions about your rights as a research participant, you may contact the Sungkyunkwan University Institutional Review Board at +82-31-299-6711 or skkuedu@skku.edu.</p>
      <p>Please click "Next" to return to CloudResearch Connect and complete the study.</p>`,
    button: 'Next'
  },

  /* ── 8. 문항 페이지 ───────────────────────────────────────────
     screen = 동의 전 선별 (답은 동의할 때 함께 저장, 탈락하면 상태만) / pre = 동의 후 · 자극물 전 / post = 자극물 후 · 디브리핑 전
     ※ 「라이브스트리밍_설문문항_근거」 엑셀 합본_1113 시트 + Live_Streaming_Survey_IRB.docx 기준.
       문항 문구는 시트 Revised 열, 지시문(구성개념별)·선별 문항·구간 안내는 IRB 문서 그대로.
       쪽 순서: 확신도 → 재투표 → 변화 여부 → 시청자 지각 → 여론·영향 → 즐거움·관심·이용 의도 → 조작 지각·자유 위협·신뢰 → 조작점검 → 조절변수 → 통제변수 → 인구통계
       (11/21 팀 피드백: 조작·압박 문항은 즐거움·이용 의도 뒤로. 확신도·재투표 순서와 여론 지각 위치는 그대로)

     페이지: { id, title?, blocks:[…], showIf?: ctx => bool, minSeconds? }
     블록 type
       html      : 안내문           { html }
       single    : 하나 선택         { id, text, options, required?, randomize?, horizontal?, screen?, attention? }
       multi     : 여러 개 선택      { id, text, options, min?, max? }
       likert    : 척도 묶음         { id, text, items:[{id,text,attention?}], points, labels:{1:'..',7:'..'}, randomize?, rawKeys? }
       textarea  : 주관식           { id, text, minChars? }
       text      : 한 줄 입력        { id, text, help?, pattern?, maxLength?, msg?, notPid? }
       number    : 숫자 (키보드로만 입력, 숫자 외 글자는 자동으로 지움)  { id, text, min?, max? }
       select    : 드롭다운          { id, text, options }
     options: ['문구', …] 또는 [{value:'코드', label:'문구', other:true(기타 입력칸)}]
     screen   : single = { allowed:['값', …] } 그 외를 고르면 탈락 / multi = { required:['값', …] } 그 값을 다 골라야 통과
     attention: { correct:'값' }       → 틀리면 ATTENTION 규칙 적용 (likert는 항목에 붙임)
     dependsOn: '같은 쪽 single 문항 id' + textByAnswer: { 값: '질문' }
                → 그 문항에 답하기 전엔 숨기고, 고른 답에 맞는 질문으로 바꿔 보여 줌 (3번 쪽 주관식)
     splash   : 문항 없는 단계 안내 화면 { steps, current, kicker, title, body, pagesFmt, button } (main_start 참고)
     showIf   : ctx => 조건. ctx.group('ai'|'human'|'mixed'), ctx.cong, ctx.answers 사용 가능
     저장되는 열 이름: single/number/textarea = id, likert = id_항목id (rawKeys: true면 항목id 그대로), multi = id_값(1/0) */
  PAGES: {
    // 선별 문항 없앰 (본조사 결정: 라이브 방송 시청 경험이 있는 사람만 Connect 모집 단계에서 받음).
    // 다시 쓰려면 git 기록에서 scr_online 블록을 가져오면 됨
    screen: [],

    pre: [
      /* ── 방송 전 안내 (본조사 결정: 방송 중 투표 필수, 안 하면 방송 직후 부분 보상으로 종료)
            금액은 여기에 쓰지 않음 (동의서 9번과 종료 화면에만) ── */
      {
        id: 'before_stream',
        title: 'Before the live stream',
        blocks: [
          { type: 'html', html: `<p>You are about to join a live stream. Please give this study your full attention.</p>
            <ul>
              <li>Please watch the live stream carefully and <b>follow any instructions shown during the stream</b>.</li>
              <li>If you do not take part properly (for example, if you do not follow the instructions shown during the stream), <b>the study may end early and you will receive a reduced payment</b> instead of the full payment.</li>
              <li>The questionnaire after the stream includes an attention-check question. Responses that do not pass it may be excluded from the analysis.</li>
            </ul>` },
          { type: 'single', id: 'notice_ack', required: true,
            text: 'Please confirm that you have read the instructions above.',
            options: [ { value: '1', label: 'I understand. I will watch the stream carefully and follow the instructions.' } ] }
        ]
      },
      /* ── 채팅 닉네임 (팀 피드백: 채팅에 참가자 ID 대신 이 이름이 보이도록)
            자극물 주소에 &nick=…으로 넘김. 자극물이 nick을 읽어야 화면에 반영됨 ── */
      {
        id: 'nickname',
        blocks: [
          { type: 'text', id: 'nickname', required: true, notPid: true, maxLength: 20,
            pattern: '^[A-Za-z0-9_]{2,20}$',
            text: 'Please create a username to use in the live stream chat.',
            help: 'This name will be shown next to your messages in the chat.<br>Do not use your real name or any personal information.',
            msg: 'Please use 2–20 letters, numbers, or underscores (no spaces), and do not use your participant ID.' }
        ]
      }
    ],

    post: [
      {
        // 방송 끝난 직후 본조사 시작 안내 (문항 없음). 쪽 수는 이 뒤로 남은 쪽을 세서 자동으로 넣음
        id: 'main_start',
        splash: {
          steps: ['Consent', 'Live stream', 'Questionnaire', 'Finish'],
          current: 2,                                   // 0부터 셈. 2 = Questionnaire
          kicker: 'The live stream is over',
          title: 'Now, the main questionnaire',
          body: 'Please answer the following questions about the live stream you just watched. There are no right or wrong answers.',
          pagesFmt: n => `About ${n} pages`,
          button: 'Start the questionnaire'
        },
        blocks: []
      },

      /* ── 1번page. 종속변수: Opinion confidence ── */
      {
        id: 'p1_confidence',
        title: 'Main Survey',
        blocks: [
          { type: 'html', html: '<p>Please answer the following questions based on the live stream you just watched.</p>' },
          { type: 'likert', id: 'op_conf', required: true,
            text: `Think back to your vote during the live stream. How confident are you now in the choice you made on the question “Do violent video games contribute to youth violence?”`,
            points: 7, labels: { 1: 'Not at all confident', 7: 'Extremely confident' },
            items: [{ id: 'x', text: '' }] }
        ]
      },

      /* ── 2번page. 종속변수: Opinion change (re-vote) ── */
      {
        id: 'p2_revote',
        blocks: [
          { type: 'single', id: 't2_vote', required: true,
            text: `If you could go back and vote in the poll again, what would you choose now? Please vote again.<br><i>“Do violent video games contribute to youth violence?”</i>`,
            options: 'TOPIC' }     // 'TOPIC' = 자극물 투표와 같은 A/B 코드 (A = Yes, B = No) → t1_vote와 바로 비교
        ]
      },

      /* ── 3번page. 종속변수: Opinion change (self-report) + 이유(주관식) ── */
      {
        id: 'p3_change',
        blocks: [
          { type: 'single', id: 'op_changed', required: true,
            text: 'Is your choice now different from the one you made during the live stream, or is it the same?',
            options: [
              { value: '1', label: 'My choice is different from before.' },
              { value: '2', label: 'My choice is the same as before.' }
            ] },
          { type: 'textarea', id: 'op_why', required: true, dependsOn: 'op_changed',
            textByAnswer: {
              '1': 'Why did your choice change? Please explain in detail.',
              '2': 'Why did your choice stay the same? Please explain in detail.'
            } }
        ]
      },

      /* ── 4번page. 매개변수: Social presence · Mind perception · Shared social identity · Group entitativity
            (+ 주의집중 점검) / Shared reality ── */
      {
        id: 'p4_viewers',
        blocks: [
          { type: 'likert', id: 'sp', rawKeys: true, required: true,
            text: 'Think about your experience of watching the live stream with other viewers. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'sp_1', text: 'I felt as if the other viewers were there with me.' },
              { id: 'sp_2', text: 'While watching the live stream, I was constantly aware of the other viewers.' },
              { id: 'sp_3', text: 'I felt as if the other viewers had real emotions.' }
            ] },
          { type: 'likert', id: 'mind', rawKeys: true, required: true,
            text: 'Think about how you perceived the other viewers in the live stream you just watched. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'mind_1', text: 'It seemed to me that the other viewers were capable of thinking.' },
              { id: 'mind_2', text: 'It seemed to me that the other viewers were capable of conveying their thoughts and feelings to others.' },
              { id: 'mind_3', text: 'It seemed to me that the other viewers were capable of understanding how others feel.' },
              { id: 'mind_4', text: 'It seemed to me that the other viewers were capable of telling right from wrong and trying to do what is right.' }
            ] },
          { type: 'likert', id: 'sid', rawKeys: true, required: true,
            text: 'Think about your relationship with the other viewers in the live stream you just watched. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'sid_1', text: 'The other viewers seemed to share a sense of “we-ness” with me.' },
              { id: 'sid_2', text: 'The other viewers seemed to share the same identity as me, despite our differences.' },
              { id: 'sid_3', text: 'The other viewers seemed to feel a sense of unity with me.' }
            ] },
          { type: 'likert', id: 'ent', rawKeys: true, required: true,
            text: 'Think about how the other viewers in the live stream you just watched appeared to you as a whole. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'ent_1', text: 'The other viewers seemed like a community.' },
              { id: 'ent_2', text: 'The other viewers seemed like a single unit.' },
              { id: 'ent_3', text: 'The other viewers felt like a group.' }
            ] },
          { type: 'likert', id: 'att_1', required: true,          // 주의집중 점검 (정답 6)
            text: 'If you are reading carefully, please select 6 for this statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [{ id: 'x', text: '', attention: { correct: '6' } }] },
          { type: 'likert', id: 'sr', rawKeys: true, required: true,
            text: 'Think about your views on the issue raised in the poll, and those of the other viewers, while you were watching the live stream. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'sr_1', text: 'I thought that the other viewers and I were on the same wavelength with regard to violent video games.' },
              { id: 'sr_2', text: 'I felt the same way about violent video games as the other viewers did.' },
              { id: 'sr_3', text: 'I agreed with the other viewers\' point of view of violent video games.' },
              { id: 'sr_4', text: 'The other viewers and I saw violent video games in the same way.' },
              { id: 'sr_5', text: 'I agreed with the other viewers\' perception of violent video games.' }
            ] }
        ]
      },

      /* ── 5번page. 매개변수: Perceived public opinion / Informational influence
            (Normative influence nor_1~2는 파일럿에서 두 문항이 묶이지 않아(α = .04) 본조사에서 뺌) ── */
      {
        id: 'p5_comments',
        blocks: [
          { type: 'likert', id: 'pub_op', required: true,
            text: 'How much do you think the general public agrees with the statement “Violent video games contribute to youth violence”?',
            points: 7, labels: { 1: 'The general public strongly disagrees', 7: 'The general public strongly agrees' },
            items: [{ id: 'x', text: '' }] },
          { type: 'likert', id: 'inf', rawKeys: true, required: true,
            text: 'Think about how you felt about the comments other viewers posted in the live stream you just watched. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'inf_1', text: 'My opinion was influenced by the comments.' },
              { id: 'inf_2', text: 'I was persuaded by the comments and accepted the opinion they expressed.' }
            ] }
        ]
      },

      /* ── 종속변수: Enjoyment / Live-streaming interest / Platform future use intention ── */
      {
        id: 'p6_platform',
        blocks: [
          { type: 'likert', id: 'enjoy', rawKeys: true, required: true,
            text: 'Think about your experience participating in the live stream you just watched. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'enj_1', text: 'I enjoyed participating in the live stream.' },
              { id: 'enj_2', text: 'I had fun participating in the live stream.' },
              { id: 'enj_3', text: 'I found participating in the live stream exciting.' }
            ] },
          { type: 'likert', id: 'interest', rawKeys: true, required: true,
            text: 'Think about how viewers can participate in live streams on the platform you just used. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'int_1', text: 'I am interested in the way of participating in live streams on this platform.' },
              { id: 'int_2', text: 'I like the way of participating in live streams on this platform.' },
              { id: 'int_3', text: 'The way of participating in live streams on this platform gives me a positive impression.' }
            ] },
          { type: 'likert', id: 'future', rawKeys: true, required: true,
            text: 'Imagine that the platform on which you just watched the live stream were actually available to you. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'fut_1', text: 'I would use this platform in the future.' },
              { id: 'fut_2', text: 'I would choose this platform over other platforms.' },
              { id: 'fut_3r', text: 'If possible, I would avoid using this platform in the future.' }   // 역문항
            ] }
        ]
      },

      /* ── 매개변수: Perceived manipulation · Threat to freedom · Message credibility
            (팀 피드백: 조작·압박을 묻는 문항이 즐거움·이용 의도 응답에 영향을 주지 않도록 그 뒤로) ── */
      {
        id: 'p7_comments_eval',
        blocks: [
          { type: 'likert', id: 'manip', rawKeys: true, required: true,
            text: 'Think about the comments other viewers posted in the live stream you just watched about the issue raised in the poll. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'manip_1', text: 'The comments felt manipulative.' },
              { id: 'manip_2', text: 'The comments seemed to be trying to influence viewers\' judgments in ways I didn\'t like.' },
              { id: 'manip_3', text: 'The comments seemed to be trying to inappropriately control viewers\' judgments.' },
              { id: 'manip_4', text: 'The comments seemed intentionally designed to influence viewers\' judgments without their awareness.' }
            ] },
          { type: 'likert', id: 'thr', rawKeys: true, required: true,
            text: 'Think about what you thought of the opinions expressed in the comments other viewers posted in the live stream you just watched. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'thr_1', text: 'The comments seemed to threaten my freedom to form my own opinion.' },
              { id: 'thr_2', text: 'The comments seemed to be trying to make the decision for me.' },
              { id: 'thr_3', text: 'The comments seemed to be trying to manipulate me.' },
              { id: 'thr_4', text: 'The comments seemed to be pressuring me to hold a particular opinion.' }
            ] },
          { type: 'likert', id: 'cred', rawKeys: true, required: true,
            text: 'Think about the content of the comments other viewers posted in the live stream you just watched. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'cred_1', text: 'Overall, the comments were accurate.' },
              { id: 'cred_2', text: 'Overall, the comments were authentic.' },
              { id: 'cred_3', text: 'Overall, the comments were believable.' }
            ] }
        ]
      },

      /* ── 조작점검 ── */
      {
        id: 'p8_manip',
        blocks: [
          { type: 'single', id: 'mc_match', required: true,
            text: 'How closely do you think the other viewers\' opinions matched your vote during the live stream?',
            options: [
              { value: '1', label: 'Almost all other viewers voted the same way as I did.' },
              { value: '2', label: 'About half of the other viewers voted the same way as I did.' },
              { value: '3', label: 'Almost all other viewers voted differently from me.' }
            ] },
          { type: 'single', id: 'mc_comp', required: true,
            text: 'Who were the other viewers of the live stream you just watched, excluding yourself?',
            options: [
              { value: '1', label: 'Only AI viewers' },
              { value: '2', label: 'Both human and AI viewers' },
              { value: '3', label: 'Only human viewers' }
            ] }
        ]
      },

      /* ── 조절변수: Bandwagon heuristic · Personal issue importance · Subjective knowledge · Conformity tendency · Trust in AI ── */
      {
        id: 'p9_traits',
        title: 'Additional Survey',
        blocks: [
          { type: 'html', html: '<p>The following questions are about your general beliefs and experiences.</p>' },
          { type: 'likert', id: 'bandwagon', rawKeys: true, required: true,
            text: 'Think about your general beliefs about the opinions and judgments of groups of people. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'bw_1', text: 'Large groups of people are good at telling which opinions are right, so it is reasonable to trust their judgment.' },
              { id: 'bw_2', text: 'An opinion that many people believe is right is likely to actually be right.' }
            ] },
          { type: 'likert', id: 'importance', rawKeys: true, required: true,
            text: 'The following statements are about the issue of whether violent video games contribute to youth violence. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'imp_1', text: 'This issue is personally important to me.' },
              { id: 'imp_2', text: 'I care a great deal about this issue.' }
            ] },
          { type: 'likert', id: 'knowledge', rawKeys: true, required: true,
            text: 'The following statements are about your knowledge of whether violent video games contribute to youth violence. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'know_1', text: 'I know quite a lot about this issue.' },
              { id: 'know_2', text: 'Among my friends, I am one of the “experts” on this issue.' }
            ] },
          { type: 'likert', id: 'conformity', rawKeys: true, required: true,
            text: 'Think about how you actually are in most situations. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'conf_1', text: 'I often rely on others\' advice and follow it.' },
              { id: 'conf_2', text: 'If someone is persuasive, I tend to change my opinion and go along with them.' }
            ] },
          { type: 'likert', id: 'trust_ai', rawKeys: true, required: true,
            text: 'Think about how much you generally trust AI. Please indicate how much you agree with each statement.',
            points: 7, labels: { 1: 'Strongly disagree', 7: 'Strongly agree' },
            items: [
              { id: 'tai_1', text: 'AI is reliable.' },
              { id: 'tai_2', text: 'AI is dependable.' }
            ] }
        ]
      },

      /* ── 통제변수 ── */
      {
        id: 'p10_controls',
        blocks: [
          { type: 'multi', id: 'genres', required: true, min: 1,
            text: 'What kinds of live streams do you enjoy watching the most? (Choose all that apply)',
            options: [
              { value: '1', label: 'Gaming' },
              { value: '2', label: 'In real life (daily life and personal stories)' },
              { value: '3', label: 'Music, singing, dancing' },
              { value: '4', label: 'Creative (art, crafts)' },
              { value: '5', label: 'Food (mukbang, cooking)' },
              { value: '6', label: 'Health and fitness' },
              { value: '7', label: 'Education and knowledge' },
              { value: '8', label: 'Science and technology' },
              { value: '9', label: 'Variety shows' },
              { value: '10', label: 'Traveling' },
              { value: '11', label: 'Live events' },
              { value: '12', label: 'Talk and chatting with viewers' },
              { value: '13', label: 'Current affairs and debate' },
              { value: '14', label: 'Other' }
            ] },
          { type: 'single', id: 'watch_days', required: true,
            text: 'On how many days of the week do you usually watch live streams?',
            options: [
              { value: '1', label: 'Less than 1 day per week' },
              { value: '2', label: '1–3 days per week' },
              { value: '3', label: '4–5 days per week' },
              { value: '4', label: '6–7 days per week' }
            ] },
          { type: 'likert', id: 'ai_familiar', required: true,
            text: 'How familiar are you with AI services?',
            points: 7, labels: { 1: 'Not at all familiar', 7: 'Very familiar' },
            items: [{ id: 'x', text: '' }] },
          { type: 'single', id: 'genai_freq', required: true,
            text: 'How often do you use generative AI, such as ChatGPT, Gemini, or Copilot?',
            options: [
              { value: '1', label: 'Never' },
              { value: '2', label: 'Less than once a month' },
              { value: '3', label: '1–3 times a month' },
              { value: '4', label: 'About once a week' },
              { value: '5', label: 'Several times a week' },
              { value: '6', label: 'Daily' }
            ] },
          { type: 'multi', id: 'genai_purpose', required: true, min: 1,
            text: 'For what purposes do you use generative AI, such as ChatGPT, Gemini, or Copilot? (Select all that apply.)',
            options: [
              { value: '1', label: 'Searching for information' },
              { value: '2', label: 'Work-related tasks' },
              { value: '3', label: 'Studying or learning' },
              { value: '4', label: 'Writing or editing text' },
              { value: '5', label: 'Creating images, videos, or other content' },
              { value: '6', label: 'Coding or programming' },
              { value: '7', label: 'Entertainment or casual conversation' },
              { value: '8', label: 'Personal advice or emotional support' },
              { value: '9', label: 'Other (please specify)', other: true },
              { value: '10', label: 'I do not use generative AI' }
            ] },
          { type: 'likert', id: 'game_freq', required: true,
            text: 'How often do you play video games?',
            points: 7, labels: { 1: 'Never', 7: 'Always' },
            items: [{ id: 'x', text: '' }] },
          { type: 'likert', id: 'violent_familiar', required: true,
            text: 'How familiar are you with violent video games?',
            points: 7, labels: { 1: 'Not at all familiar', 7: 'Very familiar' },
            items: [{ id: 'x', text: '' }] }
        ]
      },

      /* ── 인구통계 ── */
      {
        id: 'demo',
        title: 'Demographics',
        blocks: [
          { type: 'html', html: '<p>The following questions are about you. Please select one option or fill in the blank.</p>' },
          { type: 'number', id: 'birth_year', required: true, min: 1920, max: 2008,
            text: 'What is your year of birth?' },
          { type: 'single', id: 'gender', required: true, text: 'What is your gender?',
            options: [
              { value: '1', label: 'Male' },
              { value: '2', label: 'Female' },
              { value: '3', label: 'Non-binary' },
              { value: '4', label: 'Prefer to self-describe', other: true },
              { value: '5', label: 'Prefer not to say' }
            ] },
          { type: 'single', id: 'education', required: true,
            text: 'What is the highest level of education you have completed?',
            options: [
              { value: '1', label: 'Less than high school' },
              { value: '2', label: 'High school graduate' },
              { value: '3', label: 'Some college' },
              { value: '4', label: 'Associate degree / 2-year college degree' },
              { value: '5', label: 'College graduate (4-year degree)' },
              { value: '6', label: 'Master\'s degree' },
              { value: '7', label: 'Doctoral or professional degree' },
              { value: '8', label: 'Prefer not to say' }
            ] },
          { type: 'single', id: 'employment', required: true,
            text: 'What is your current employment status?',
            options: [
              { value: '1', label: 'Employed full-time' },
              { value: '2', label: 'Employed part-time' },
              { value: '3', label: 'Unemployed, looking for work' },
              { value: '4', label: 'Unemployed, not looking for work' },
              { value: '5', label: 'Retired' },
              { value: '6', label: 'Student' },
              { value: '7', label: 'Homemaker' },
              { value: '8', label: 'Prefer not to say' },
              { value: '9', label: 'Other' }
            ] }
        ]
      }
    ]
  },

  /* ── 9. 화면 공통 문구 ─────────────────────────────────────── */
  TEXT: {
    next: 'Next',
    finish: 'Finish',
    studyName: 'Research Study',               // 상단 바 왼쪽 이름
    parts: {                                    // 상단 바 오른쪽 단계 이름
      screen: 'Part 1 of 4 · Screening', consent: 'Part 1 of 4 · Consent', pre: 'Part 1 of 4 · About you', stream: 'Part 2 of 4 · Live stream',
      post: 'Part 3 of 4 · After the stream', debrief: 'Part 4 of 4 · About this study', done: 'Complete'
    },
    questionFmt: n => `Question ${n}`,
    optional: 'Optional',
    noBack: "You can't go back after pressing Next.",
    introLoading: 'Loading…',                  // 방송 전 안내에서 입장 버튼이 켜지기 전 로딩 표시. 화면엔 안 보이고 화면 읽기 프로그램용 (남은 시간도 안 보여 줌)
    errorSumFmt: n => n === 1 ? '1 question needs an answer' : `${n} questions need an answer`,
    msg: {                                      // 문항별 오류 문구
      single: 'Please choose one answer.',
      multiFmt: n => n > 1 ? `Please choose at least ${n}.` : 'Please choose at least one.',
      likert: 'Please answer every statement.',
      scale: 'Please choose a number.',
      number: 'Please enter a number.',
      rangeFmt: (a, b) => `Enter a number from ${a} to ${b}.`,
      text: 'Please write an answer.',
      minCharsFmt: n => `Please write at least ${n} characters.`
    },
    waitFmt: s => `You can continue in ${s} s`,
    required: 'Please answer all questions on this page.',
    saving: 'Saving…',
    idTitle: 'Enter your ID',
    idBody: 'We could not find your CloudResearch ID. Please enter it below.',
    idInvalid: 'Please enter a valid ID (letters, numbers, - or _).',
    mobileBlocked: 'This study must be completed on a computer (desktop or laptop). Please return the study.',
    screenedMsg: 'Thank you. Unfortunately you are not eligible for this study. Redirecting you to CloudResearch…',
    attentionMsg: 'Thank you. Unfortunately, your responses did not meet the study\'s quality requirements.',
    noVoteMsg: 'Thank you for watching. Because you did not vote in the poll during the live stream, the study ends here. You will receive a partial payment of {{novote_pay}} for your time. Redirecting you to CloudResearch…',
    // 답(Yes/No)만 고르고 확신도·제출을 마치지 못한 채 투표가 닫힌 경우 (t1_unsubmitted_choice가 있음)
    noVoteUnsubmittedMsg: 'Thank you for watching. You chose an answer in the poll during the live stream, but your vote was not submitted before the poll closed, so the study ends here. You will receive a partial payment of {{novote_pay}} for your time. Redirecting you to CloudResearch…',
    fullMsg: 'This study is now full. Thank you for your interest.',
    returnStream: 'It looks like you have not finished the stream yet. Click below to go back to it.',
    returnStreamBtn: 'Return to the stream',
    stimFinishing: 'Saving your responses. Please wait…',
    stimFallback: 'Continue to the survey',     // 자극물 종료를 감지하지 못하는 환경에서만 나타남
    lostTitle: 'Session not found',
    lostMsg: 'We could not find your session. Please contact the researcher with your ID.',
    alreadyDone: 'You have already completed this study. Thank you!',
    doneTitle: 'Thank you!',
    doneRedirect: 'Your responses have been saved. Redirecting you to CloudResearch…',
    doneSaved: 'Your responses have been saved. You may now close this window.',
    doneCodeLead: 'Your responses have been saved. Enter this completion code on CloudResearch.',
    copy: 'Copy', copied: 'Copied.', copyManual: 'Press Ctrl+C (Cmd+C on Mac) to copy the selected code.',
    endTitles: { screened: 'Thank you', attention: 'Thank you', novote: 'Thank you', full: 'Study full', mobile: 'Computer required', declined: 'Thank you' },
    declinedMsg: 'You have chosen not to participate in this study. Thank you for your time. You may now close this window.',   // 동의서에서 비동의 답을 고른 경우
    redirectLink: 'Click here if you are not redirected automatically.',
    errorSave: 'Connection problem while saving. Retrying…'
  }
};
