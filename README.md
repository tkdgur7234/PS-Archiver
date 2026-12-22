### PS-Archiver

연동 및 자동 업로드 설정 방법은 [GUIDE.md](https://github.com/tkdgur7234/PS-Archiver/blob/main/GUIDE.md)를 참고하세요.  
다른 날짜에 동일 문제를 다시 풀이할 경우 기존 기록은 유지되며, 새 기록의 문제명 우측에 `⭐` 표시가 누적됩니다.

<br>

#### Archive

[![ALL](https://img.shields.io/badge/ALL-5-374151?style=for-the-badge&labelColor=111827)](./docs/ALL.md) [![BAEKJOON](https://img.shields.io/badge/BAEKJOON-3-374151?style=for-the-badge&labelColor=0076C0)](./docs/BAEKJOON.md) [![PROGRAMMERS](https://img.shields.io/badge/PROGRAMMERS-1-374151?style=for-the-badge&labelColor=1E2B37)](./docs/PROGRAMMERS.md) [![SWEA](https://img.shields.io/badge/SWEA-1-374151?style=for-the-badge&labelColor=0057B8)](./docs/SWEA.md) [![LEETCODE](https://img.shields.io/badge/LEETCODE-0-374151?style=for-the-badge&labelColor=FFA116&logo=leetcode&logoColor=white)](./docs/LEETCODE.md)

<br>

#### 최근 풀이 기록 (최대 10개)

| 날짜 | 플랫폼 | 난이도 | 문제 | 언어 |
| :---: | :---: | :---: | :--- | :---: |
| 2026-12-22 | [![BAEKJOON](https://img.shields.io/badge/BAEKJOON-0076C0?style=flat-square)](https://www.acmicpc.net) | Unknown | [1157. 단어 공부](./baekjoon/unknown/1157.%20%EB%8B%A8%EC%96%B4%20%EA%B3%B5%EB%B6%80.py) | Python |
| 2026-12-22 | [![BAEKJOON](https://img.shields.io/badge/BAEKJOON-0076C0?style=flat-square)](https://www.acmicpc.net) | Bronze | [10811. 바구니 뒤집기 ⭐](./baekjoon/bronze/10811.%20%EB%B0%94%EA%B5%AC%EB%8B%88%20%EB%92%A4%EC%A7%91%EA%B8%B0.py) | Python |
| 2026-12-22 | [![BAEKJOON](https://img.shields.io/badge/BAEKJOON-0076C0?style=flat-square)](https://www.acmicpc.net) | Bronze | [31403. A + B - C ⭐](./baekjoon/bronze/31403.%20A%20%2B%20B%20-%20C.py) | Python |
| 2026-12-18 | [![BAEKJOON](https://img.shields.io/badge/BAEKJOON-0076C0?style=flat-square)](https://www.acmicpc.net) | Bronze | [31403. A + B - C](./baekjoon/bronze/31403.%20A%20%2B%20B%20-%20C.py) | Python |
| 2026-12-17 | [![BAEKJOON](https://img.shields.io/badge/BAEKJOON-0076C0?style=flat-square)](https://www.acmicpc.net) | Bronze | [10811. 바구니 뒤집기](./baekjoon/bronze/10811.%20%EB%B0%94%EA%B5%AC%EB%8B%88%20%EB%92%A4%EC%A7%91%EA%B8%B0.py) | Python |
| 2026-12-15 | [![Programmers](https://img.shields.io/badge/Programmers-1E2B37?style=flat-square)](https://school.programmers.co.kr) | Lv. 0 | [181871. 문자열이 몇 번 등장하는지 세기](./programmers/lv0/181871.%20%EB%AC%B8%EC%9E%90%EC%97%B4%EC%9D%B4%20%EB%AA%87%20%EB%B2%88%20%EB%93%B1%EC%9E%A5%ED%95%98%EB%8A%94%EC%A7%80%20%EC%84%B8%EA%B8%B0.py) | Python |
| 2026-12-15 | [![SWEA](https://img.shields.io/badge/SWEA-0057B8?style=flat-square)](https://swexpertacademy.com) | D2 | [2001. 파리 퇴치](./swea/d2/2001.%20%ED%8C%8C%EB%A6%AC%20%ED%87%B4%EC%B9%98.py) | Python |

<br>

---

<details>
<summary><strong>System Architecture & Engineering Notes</strong></summary>

<br>

#### 1. 업로드와 문서 집계의 파이프라인 분리
- **Browser (Violentmonkey):** 정답 판정 시 메타데이터 주석이 포함된 단일 소스 파일 1개만 GitHub Contents API로 커밋합니다.
- **CI (GitHub Actions Reusable Workflow):** 문제 디렉터리(`baekjoon/`, `programmers/`, `swea/`, `leetcode/`) 변경을 감지해 루트 `README.md`(최근 10건 대시보드)와 `docs/*.md`(전체·플랫폼별 아카이브)를 일괄 재계산합니다.
- 자동 업로드(BOJ·Programmers)와 수동 푸시(SWEA·LeetCode)가 동일한 집계 로직을 타며, 브라우저와 Actions가 같은 문서를 동시에 수정해 발생하는 Git 충돌을 구조적으로 차단했습니다.

#### 2. 해결한 주요 예외 및 엣지 케이스
- **연속 제출 시 동시성 충돌 방지:** 짧은 간격으로 여러 문제를 제출할 때 발생하는 `non-fast-forward` 푸시 실패를 Actions `concurrency` 직렬화와 푸시 직전 `git pull --rebase`로 방지했습니다.
- **다중·병합 커밋 누락 방지:** 단일 `HEAD` 비교 대신 `github.event.before..HEAD` 범위를 조회해 여러 문제의 일괄 푸시나 병합 커밋에서도 변경 파일이 누락되지 않도록 처리했습니다.
- **한글·특수문자 경로 파싱 오류 해결:** Git의 한글 경로 옥탈 이스케이프(`core.quotepath=false`)와 파일명 괄호 `()`로 인한 마크다운 링크 파싱 깨짐(`urllib.parse.quote/unquote`)을 보완했습니다.
- **비동기 채점 상태 및 서브태스크 처리:** 백준 채점 현황의 CSS 클래스(`.result-ac`, `.result-pac`)와 오답 종료 키워드를 구분해, 서브태스크 만점은 집계하고 부분 점수·오답 시에는 불필요한 폴링 타이머를 즉시 종료합니다.
- **이력 보존 및 깨진 링크 자가 정리:** 다른 날짜 재풀이 시 기존 기록을 덮어쓰지 않고 `⭐`를 누적하되 당일 중복 제출은 코드만 갱신하며, 파일이 삭제·이름 변경된 경우 디스크 실존 여부를 대조해 깨진 링크를 자동 정리합니다.

</details>

<br>

#### Appendix

- **Engine:** [tkdgur7234/PS-Archiver](https://github.com/tkdgur7234/PS-Archiver)
- **Public Template:** [ps-archiver-template/PS-Archiver](https://github.com/ps-archiver-template/PS-Archiver)
- **Author:** Sanghyeok Park ([@tkdgur7234](https://github.com/tkdgur7234))
- **License:** MIT License
