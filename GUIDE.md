# PS-Archiver 설치 및 사용 가이드

**PS-Archiver**는 백준(BOJ)·프로그래머스 풀이를 정답 판정 시 GitHub에 자동 업로드하고, GitHub Actions를 통해 `README.md`(최근 10건 대시보드)와 `docs/*.md`(전체·플랫폼별 아카이브)를 자동으로 정리해 주는 도구입니다.  
SWEA와 LeetCode도 지정된 폴더 규칙대로 파일을 올리면 동일한 아카이브에 함께 집계됩니다.

---

## 전체 설정 순서 요약

1. 템플릿으로 본인 GitHub 저장소 생성 (`Use this template`)
2. GitHub 업로드용 토큰(Fine-grained PAT) 발급
3. 브라우저 확장 프로그램(Violentmonkey) 및 업로드 스크립트 설치
4. 백준 또는 프로그래머스 **지정 페이지**에서 저장소·토큰 연결

---

## 1단계: 템플릿으로 본인 저장소 생성

1. 배포용 템플릿 저장소 [ps-archiver-template/PS-Archiver](https://github.com/ps-archiver-template/PS-Archiver)로 이동합니다.
2. 우측 상단의 초록색 **`Use this template`** 버튼 → **`Create a new repository`**를 클릭합니다.
3. **Repository name**에 원하는 이름(예: `PS-Archiver`, `algorithm-study` 등)을 입력하고, 공개 범위(`Public` 또는 `Private`)를 선택한 뒤 **`Create repository`**를 클릭합니다.
4. 생성된 본인 저장소 상단 **`Settings`** → 좌측 **`Actions`** → **`General`**로 이동합니다.
5. 페이지 아래쪽 **`Workflow permissions`** 항목이 **`Read and write permissions`**로 선택되어 있는지 확인합니다. (되어 있지 않다면 변경 후 **`Save`** 클릭)

> **참고:** 저장소를 막 생성한 직후에는 풀이 기록과 `docs/` 폴더가 아직 없어 `README.md`의 `ALL`, `BAEKJOON` 등 아카이브 배지를 눌러도 404 페이지가 뜹니다. 첫 번째 문제 풀이가 올라가면 GitHub Actions가 실행되면서 `docs/` 폴더와 목록 파일들이 자동으로 생성됩니다.

---

## 2단계: GitHub 업로드용 토큰(Fine-grained PAT) 발급

브라우저에서 본인 저장소로 풀이 파일을 올리기 위해 업로드 전용 토큰이 필요합니다.

1. GitHub 우측 상단 프로필 사진 클릭 → **`Settings`**로 이동합니다.
2. 좌측 메뉴 맨 아래의 **`Developer settings`**를 클릭합니다.
3. **`Personal access tokens`** → **`Fine-grained tokens`** → **`Generate new token`**을 클릭합니다.
4. 아래 항목을 순서대로 설정합니다.
   - **Token name:** 구분하기 쉬운 이름 입력 (예: `ps-archiver-upload`)
   - **Expiration:** 토큰 만료 기간 선택 (만료일이 지나면 업로드가 중단되므로 추후 재발급 후 4단계 설정에서 토큰만 교체하면 됩니다.)
   - **Repository access:** **`Only select repositories`** 선택 → 1단계에서 만든 본인 저장소 지정
   - **Permissions → Repository permissions:** 목록에서 **`Contents`**를 찾아 권한을 **`Read and write`**로 변경 (다른 권한은 건드리지 않아도 됩니다.)
5. 하단의 **`Generate token`**을 클릭하고 화면에 나타난 토큰(`github_pat_...`)을 복사해 안전한 곳에 잠시 메모해 둡니다. *(페이지를 벗어나면 다시 볼 수 없습니다.)*

---

## 3단계: 확장 프로그램(Violentmonkey) 및 스크립트 설치

### 3-1. 브라우저 확장 프로그램 설치
사용 중인 브라우저에 **Violentmonkey**를 설치합니다.
- **Chrome / Edge / Whale 등 Chromium 계열:** Chrome 웹 스토어에서 `Violentmonkey` 검색 후 설치
- **Firefox:** Firefox 부가 기능(Add-ons)에서 `Violentmonkey` 검색 후 설치

> **Chrome(138 이상)·Edge 사용자 확인 사항:** 설치 후에도 백준/프로그래머스에서 스크립트가 인식되지 않는다면 주소창에 `chrome://extensions`(또는 `edge://extensions`)를 입력하고, Violentmonkey의 **`세부정보(Details)`**에서 **`사용자 스크립트 허용(Allow User Scripts)`** 토글을 켠 뒤 브라우저를 재시작하세요.

### 3-2. PS-Archiver 유저스크립트 설치
1. 아래 설치 링크를 클릭합니다.  
   👉 **[ps_auto_uploader.user.js 설치하기](https://raw.githubusercontent.com/tkdgur7234/PS-Archiver/main/scripts/ps_auto_uploader.user.js)**
2. Violentmonkey 설치 화면이 자동으로 열리면 우측 상단 **`설치 확인(Confirm installation)`**을 클릭합니다.

---

## 4단계: 저장소 및 토큰 연결 (접속 페이지 주의)

설정한 스크립트는 **지정된 백준·프로그래머스 페이지에 접속해 있을 때만** Violentmonkey 메뉴에 표시됩니다. GitHub 화면이나 백준·프로그래머스 메인 홈에서는 설정 메뉴가 보이지 않습니다.

### 메뉴가 표시되는 페이지
아래 두 사이트 중 아무 페이지나 하나 열면 됩니다. (한 곳에서 한 번만 설정하면 백준과 프로그래머스 양쪽에 공통 적용됩니다.)

- **백준(BOJ):** 아래 3개 경로 중 하나에 접속
  - 문제 설명 페이지 (`https://www.acmicpc.net/problem/1000` 또는 `https://acmicpc.net/problem/1000`)
  - 코드 제출 페이지 (`https://www.acmicpc.net/submit/1000`)
  - 채점 현황 / 내 제출 페이지 (`https://www.acmicpc.net/status...`)
- **프로그래머스(Programmers):** 실제 문제를 푸는 에디터 화면에 접속
  - 문제 풀이 페이지 (`https://school.programmers.co.kr/learn/courses/.../lessons/...`)
  - *(주의: 문제 목록 페이지에서는 표시되지 않습니다.)*

### 설정 입력 방법
1. 위 페이지에 접속한 상태에서 브라우저 우측 상단의 **Violentmonkey 아이콘**을 클릭합니다.
2. 팝업에 `PS-Archiver Auto Uploader (BOJ & Programmers)`가 표시되는지 확인하고, 아래 메뉴 **`[PS-Archiver] GitHub 설정 (레포지토리 & 토큰)`**을 클릭합니다.
3. 순서대로 뜨는 3개의 입력창에 값을 넣고 확인을 누릅니다.
   - **GitHub 저장소:** `본인깃허브아이디/저장소이름` *(예: `honggildong/PS-Archiver` — URL 전체가 아니라 `아이디/레포명` 형식)*
   - **대상 브랜치:** `main` *(기본값 그대로 확인)*
   - **GitHub Fine-grained PAT:** 2단계에서 복사한 토큰 붙여넣기
4. `설정이 저장되었습니다.` 알림창이 뜨면 연동이 완료됩니다.

---

## 5단계: 사용 방법

### 자동 업로드 (백준 · 프로그래머스)
- **백준:** 로그인한 상태로 `/submit/` 페이지에서 코드를 제출하면, 채점 현황(`/status`)에서 **`맞았습니다!!`**(서브태스크 100점 포함) 판정이 뜰 때 자동으로 업로드됩니다.
  - *참고:* 제출 버튼을 누를 때 코드를 임시 저장하는 방식이므로, 새로 제출하지 않고 예전에 맞았던 제출 기록 페이지(`/status`)만 열었을 때는 업로드되지 않습니다.
  - *참고:* 틀렸습니다·시간 초과·부분 점수(서브태스크 미완성) 시에는 업로드되지 않습니다.
- **프로그래머스:** 문제 풀이 화면에서 **`제출 후 채점하기`**를 눌러 **`정답입니다`** 결과 창이 뜨면 자동으로 업로드됩니다.
- 업로드가 완료되면 화면 우측 하단에 초록색 알림(Toast)이 표시되며, 잠시 뒤(보통 20~40초 내외) GitHub Actions가 `README.md`와 `docs/` 목록을 자동으로 갱신합니다.

### 수동 업로드 (SWEA · LeetCode)
브라우저 자동 업로드를 지원하지 않는 SWEA와 LeetCode는 본인 저장소에 아래 경로 규칙으로 파일을 올리면 GitHub Actions가 동일하게 자동 집계합니다.

- **경로 규칙:** `{플랫폼}/{난이도}/{문제번호}. {문제제목}.{확장자}`
- **예시:**
  - `swea/d2/2001. 파리 퇴치.py`
  - `leetcode/easy/1. Two Sum.py`
  - `leetcode/medium/15. 3Sum.cpp`
- **지원 확장자:** `.py`, `.cpp`, `.c`, `.java`, `.js`, `.ts`, `.kt`, `.swift`, `.go`, `.rs`, `.cs`

### 복습 이력(`⭐`) 누적 규칙
- **다른 날짜에 같은 문제를 다시 푼 경우:** 기존 날짜의 아카이브 기록은 유지되고, 새 날짜 행의 문제명 우측에 `⭐`가 1개씩 누적됩니다.
- **같은 날짜에 같은 문제를 다시 제출한 경우:** 중복 행이나 별표를 추가하지 않고 해당 날짜의 소스 코드 파일만 최신 코드로 갱신합니다.

---

## 6단계: 스크립트 및 집계 엔진 업데이트 안내

- **GitHub Actions 집계 엔진 (`sync_ps.py`):** 별도로 수정할 필요가 없습니다. 실행 시점에 원본 엔진(`@v3`)을 불러와 동작하므로 버그 수정이나 기능 개선이 자동 반영됩니다.
- **브라우저 유저스크립트 (`ps_auto_uploader.user.js`):** 원본에 새 버전이 배포되더라도 **즉시 업데이트되지는 않습니다.** Violentmonkey가 백그라운드에서 일정 주기(기본 설정 기준 보통 하루 1회)마다 업데이트를 확인해 자동 반영합니다.
  - **바로 최신 버전을 받고 싶을 때:** Violentmonkey 아이콘 클릭 → 톱니바퀴(대시보드) → 설치된 스크립트 목록에서 **`업데이트 확인(Check for updates)`** 버튼을 누르거나, 3-2단계 설치 링크를 다시 열어 덮어쓰기 설치하면 됩니다.

---

## 자주 발생하는 문제 해결 (FAQ)

| 증상 | 주요 원인 및 해결 방법 |
| :--- | :--- |
| **Violentmonkey 팝업에 스크립트가 안 뜸** | 1. 4단계에 안내된 지정 페이지(백준 `/problem`, `/submit`, `/status` 또는 프로그래머스 문제 풀이 화면)에 있는지 확인하세요.<br>2. Chrome(138+)·Edge라면 확장 프로그램 세부정보에서 **`사용자 스크립트 허용(Allow User Scripts)`**을 켜고 브라우저를 재시작하세요. |
| **업로드 실패 (`GitHub API Error 401 / 403 / 404`)** | - **401:** 토큰 오타 또는 만료 → 토큰을 재발급해 4단계에서 다시 입력<br>- **403:** 토큰에 `Contents: Read and write` 권한 누락 → 토큰 권한 확인<br>- **404:** 저장소 이름 오타(`아이디/레포명` 형식 확인) 또는 해당 저장소에 토큰 접근 권한 미부여 |
| **파일은 올라갔는데 `README.md`가 안 바뀜** | 본인 저장소의 **`Actions`** 탭을 확인하세요. 워크플로우가 실패(`X`)했다면 1단계의 **`Settings > Actions > General > Workflow permissions`**가 `Read and write permissions`로 되어 있는지 점검하세요. |
| **프로그래머스에서 같은 코드를 다시 제출했는데 업로드가 안 됨** | 같은 화면에서 코드 변경 없이 재제출하면 중복 업로드를 막기 위해 건너뜁니다. 페이지를 새로고침하거나 코드를 수정한 뒤 제출하면 다시 업로드됩니다. |