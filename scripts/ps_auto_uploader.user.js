// ==UserScript==
// @name         PS-Archiver Auto Uploader (BOJ & Programmers)
// @namespace    https://github.com/tkdgur7234/PS-Archiver
// @version      3.0.2
// @description  백준 및 프로그래머스 정답 시 메타데이터 주석 포함 단일 파일만 업로드 (집계는 GitHub Actions 처리)
// @author       Sanghyeok Park (tkdgur7234)
// @homepageURL  https://github.com/tkdgur7234/PS-Archiver
// @supportURL   https://github.com/tkdgur7234/PS-Archiver/issues
// @updateURL    https://raw.githubusercontent.com/tkdgur7234/PS-Archiver/main/scripts/ps_auto_uploader.user.js
// @downloadURL  https://raw.githubusercontent.com/tkdgur7234/PS-Archiver/main/scripts/ps_auto_uploader.user.js
// @match        https://*.acmicpc.net/problem/*
// @match        https://*.acmicpc.net/submit/*
// @match        https://*.acmicpc.net/status*
// @match        https://school.programmers.co.kr/learn/courses/*/lessons/*
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @connect      api.github.com
// @connect      solved.ac
// @connect      acmicpc.net
// @connect      www.acmicpc.net
// ==/UserScript==

// Copyright (c) 2026 Sanghyeok Park (tkdgur7234) - PS-Archiver
// Licensed under the MIT License.

(function () {
  'use strict';

  GM_registerMenuCommand('[PS-Archiver] GitHub 설정 (레포지토리 & 토큰)', () => {
    const currentRepo = GM_getValue('github_repo', '아이디/PS-Archiver');
    const repo = prompt('GitHub 저장소를 "아이디/레포이름" 형식으로 입력하세요:', currentRepo);
    if (repo === null) return;

    const currentBranch = GM_getValue('github_branch', 'main');
    const branch = prompt('대상 브랜치 이름을 입력하세요 (예: main):', currentBranch);
    if (branch === null) return;

    const currentToken = GM_getValue('github_token', '');
    const token = prompt('GitHub Fine-grained PAT (Contents Read/Write 권한)를 입력하세요:', currentToken);
    if (token === null) return;

    GM_setValue('github_repo', repo.trim());
    GM_setValue('github_branch', branch.trim() || 'main');
    GM_setValue('github_token', token.trim());
    alert(`설정이 저장되었습니다.\n- 저장소: ${repo.trim()}\n- 브랜치: ${branch.trim() || 'main'}`);
  });

  function getConfig() {
    const repoFull = GM_getValue('github_repo', '');
    const branch = GM_getValue('github_branch', 'main');
    const token = GM_getValue('github_token', '');
    const [owner, repo] = repoFull.split('/');
    return { owner, repo, branch, token };
  }

  function getNowKST() {
    const now = new Date();
    const kst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    const iso = kst.toISOString();
    return `${iso.slice(0, 10)} ${iso.slice(11, 16)}`;
  }

  function sanitizeName(str) {
    return str.replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();
  }

  function getExtension(lang) {
    const l = lang.toLowerCase();
    if (l.includes('python') || l.includes('pypy')) return 'py';
    if (l.includes('c++')) return 'cpp';
    if (l === 'c' || l.startsWith('c11') || l.startsWith('c99')) return 'c';
    if (l.includes('java')) return 'java';
    if (l.includes('javascript') || l.includes('node')) return 'js';
    if (l.includes('typescript')) return 'ts';
    if (l.includes('kotlin')) return 'kt';
    if (l.includes('swift')) return 'swift';
    if (l.includes('go')) return 'go';
    if (l.includes('rust')) return 'rs';
    if (l.includes('c#')) return 'cs';
    return 'txt';
  }

  function formatDisplayLanguage(lang) {
    const l = lang.toLowerCase();
    if (l.includes('python') || l.includes('pypy')) return 'Python';
    if (l.includes('c++')) return 'C++';
    if (l === 'c' || l.startsWith('c11') || l.startsWith('c99')) return 'C';
    if (l.includes('javascript') || l.includes('node')) return 'JavaScript';
    if (l.includes('typescript')) return 'TypeScript';
    if (l.includes('java')) return 'Java';
    if (l.includes('kotlin')) return 'Kotlin';
    if (l.includes('swift')) return 'Swift';
    if (l.includes('go')) return 'Go';
    if (l.includes('rust')) return 'Rust';
    if (l.includes('c#')) return 'C#';
    return lang.trim();
  }

  function formatDisplayPlatform(platform) {
    const map = {
      baekjoon: 'Baekjoon',
      programmers: 'Programmers',
      swea: 'SWEA',
      leetcode: 'LeetCode',
    };
    return map[platform] || platform;
  }

  function formatDisplayLevel(platform, rawLevel) {
    if (platform === 'programmers') {
      const numMatch = rawLevel.match(/(\d+)/);
      return numMatch ? `Lv. ${numMatch[1]}` : rawLevel;
    }
    return rawLevel.charAt(0).toUpperCase() + rawLevel.slice(1);
  }

  function buildHeaderComment(ext, { displayPlatform, displayLevel, safeTitle, dateTimeMinute, displayLanguage, problemUrl }) {
    const prefix = ext === 'py' ? '#' : '//';
    const bar = '='.repeat(78);
    return [
      `${prefix} ${bar}`,
      `${prefix} [${displayLevel}] ${safeTitle}`,
      `${prefix} - 플랫폼: ${displayPlatform}`,
      `${prefix} - 난이도: ${displayLevel}`,
      `${prefix} - 풀이 날짜: ${dateTimeMinute}`,
      `${prefix} - 언어: ${displayLanguage}`,
      `${prefix} - 문제 링크: ${problemUrl}`,
      `${prefix} ${bar}`,
      '',
      '',
    ].join('\n');
  }

  function toBase64(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
  }

  function request(options) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        ...options,
        onload: (res) => resolve(res),
        onerror: (err) => reject(err),
      });
    });
  }

  async function getGitHubFile(path, cfg) {
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${encodedPath}?ref=${cfg.branch}`;
    const res = await request({
      method: 'GET',
      url,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
      },
    });
    if (res.status === 200) {
      return JSON.parse(res.responseText);
    }
    return null;
  }

  async function putGitHubFile(path, content, message, cfg) {
    const existing = await getGitHubFile(path, cfg);
    const encodedPath = path.split('/').map(encodeURIComponent).join('/');
    const url = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${encodedPath}`;

    const body = {
      message,
      content: toBase64(content),
      branch: cfg.branch,
    };
    if (existing && existing.sha) {
      body.sha = existing.sha;
    }

    const res = await request({
      method: 'PUT',
      url,
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
      },
      data: JSON.stringify(body),
    });

    if (res.status !== 200 && res.status !== 201) {
      throw new Error(`GitHub API Error (${res.status}): ${res.responseText}`);
    }
    return JSON.parse(res.responseText);
  }

  function showToast(msg, isError = false) {
    let toast = document.getElementById('ps-uploader-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'ps-uploader-toast';
      Object.assign(toast.style, {
        position: 'fixed',
        bottom: '24px',
        right: '24px',
        zIndex: '999999',
        padding: '12px 18px',
        borderRadius: '8px',
        color: '#fff',
        fontSize: '14px',
        fontWeight: '600',
        boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
        transition: 'opacity 0.3s ease',
      });
      document.body.appendChild(toast);
    }
    toast.style.backgroundColor = isError ? '#d93025' : '#188038';
    toast.textContent = msg;
    toast.style.opacity = '1';
    setTimeout(() => {
      toast.style.opacity = '0';
    }, 4500);
  }

  async function uploadSolution({ platform, level, problemId, title, language, code, problemUrl }) {
    const cfg = getConfig();
    if (!cfg.owner || !cfg.repo || !cfg.token) {
      showToast('⚠️ 저장소 또는 Token이 설정되지 않았습니다. Violentmonkey 메뉴에서 설정해주세요.', true);
      return;
    }

    const safeTitle = sanitizeName(`${problemId}. ${title}`);
    const ext = getExtension(language);
    const filePath = `${platform}/${level}/${safeTitle}.${ext}`;
    const dateTimeMinute = getNowKST();

    const displayPlatform = formatDisplayPlatform(platform);
    const displayLevel = formatDisplayLevel(platform, level);
    const displayLanguage = formatDisplayLanguage(language);

    try {
      showToast(`⏳ GitHub 업로드 중... (${safeTitle}.${ext})`);

      const headerComment = buildHeaderComment(ext, {
        displayPlatform,
        displayLevel,
        safeTitle,
        dateTimeMinute,
        displayLanguage,
        problemUrl,
      });
      const fullContent = headerComment + code.trimStart();

      await putGitHubFile(filePath, fullContent, `feat(${platform}): solve ${safeTitle}`, cfg);

      showToast(`✅ 업로드 완료: ${filePath} (목록 자동 집계 중)`);
    } catch (err) {
      console.error('[PS-Archiver Uploader Error]', err);
      showToast(`❌ 업로드 실패: ${err.message}`, true);
    }
  }

  // 1. 프로그래머스 (Programmers)
  if (location.hostname === 'school.programmers.co.kr') {
    let lastUploadedKey = '';

    function extractProgrammersCode() {
      const cmEl = document.querySelector('.CodeMirror');
      if (cmEl && cmEl.CodeMirror) {
        return cmEl.CodeMirror.getValue();
      }
      const textarea = document.querySelector('textarea#code');
      if (textarea) return textarea.value;
      return '';
    }

    function extractProgrammersInfo() {
      const idMatch = location.pathname.match(/lessons\/(\d+)/);
      const problemId = idMatch ? idMatch[1] : '00000';

      const titleEl =
        document.querySelector('.algorithm-title') ||
        document.querySelector('.challenge-title') ||
        document.querySelector('li.active');
      const title = titleEl ? titleEl.textContent.trim() : document.title.split('|')[0].trim();

      let level = 'lv0';
      const levelAttr = document.querySelector('[data-challenge-level]');
      if (levelAttr) {
        level = `lv${levelAttr.getAttribute('data-challenge-level')}`;
      } else {
        const breadcrumbText = document.body.innerText;
        const lvMatch = breadcrumbText.match(/Lv\.\s*(\d)/i);
        if (lvMatch) level = `lv${lvMatch[1]}`;
      }

      const langBtn =
        document.querySelector('#tour7 .btn-dark') ||
        document.querySelector('.editor-language-button') ||
        document.querySelector('button[data-toggle="dropdown"]');
      const language = langBtn ? langBtn.textContent.trim() : 'Python';

      return { problemId, title, level, language };
    }

    const observer = new MutationObserver(() => {
      const modalTitle = document.querySelector('.modal-title');
      if (modalTitle && modalTitle.textContent.includes('정답입니다')) {
        const info = extractProgrammersInfo();
        const code = extractProgrammersCode();
        const uniqueKey = `${info.problemId}::${code}`;

        if (code && lastUploadedKey !== uniqueKey) {
          lastUploadedKey = uniqueKey;
          uploadSolution({
            platform: 'programmers',
            level: info.level,
            problemId: info.problemId,
            title: info.title,
            language: info.language,
            code,
            problemUrl: location.href.split('?')[0],
          });
        }
      }
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // 2. 백준 (BOJ)
  if (location.hostname === 'www.acmicpc.net' || location.hostname === 'acmicpc.net') {
    if (location.pathname.startsWith('/submit/')) {
      const problemId = location.pathname.split('/')[2];
      const submitBtn = document.getElementById('submit_button');
      if (submitBtn) {
        submitBtn.addEventListener('click', () => {
          const cmEl = document.querySelector('.CodeMirror');
          const code = cmEl && cmEl.CodeMirror ? cmEl.CodeMirror.getValue() : document.getElementById('source')?.value || '';
          const langSelect = document.getElementById('language');
          const language = langSelect ? langSelect.options[langSelect.selectedIndex].text : 'Python';
          if (code) {
            GM_setValue(`boj_pending_${problemId}`, JSON.stringify({ code, language, ts: Date.now() }));
          }
        });
      }
    }

    if (location.pathname.startsWith('/status')) {
      const myUserEl = document.querySelector('.loginbar a[href^="/user/"]');
      const myUsername = myUserEl ? myUserEl.textContent.trim() : '';

      const TERMINAL_FAIL_KEYWORDS = [
        '틀렸습니다',
        '시간 초과',
        '메모리 초과',
        '출력 초과',
        '런타임 에러',
        '컴파일 에러',
        '출력 형식',
      ];

      async function getBojProblemMeta(problemId, fallbackTitle = '') {
        try {
          const res = await request({
            method: 'GET',
            url: `https://solved.ac/api/v3/problem/show?problemId=${problemId}`,
            anonymous: true,
            headers: {
              Accept: 'application/json',
              'x-solvedac-language': 'ko',
            },
          });
          if (res.status === 200) {
            const data = JSON.parse(res.responseText);
            const title = data.titleKo || fallbackTitle || `Problem ${problemId}`;
            const levelNum = data.level || 0;
            let tier = 'unknown';
            if (levelNum >= 1 && levelNum <= 5) tier = 'bronze';
            else if (levelNum >= 6 && levelNum <= 10) tier = 'silver';
            else if (levelNum >= 11 && levelNum <= 15) tier = 'gold';
            else if (levelNum >= 16 && levelNum <= 20) tier = 'platinum';
            else if (levelNum >= 21 && levelNum <= 25) tier = 'diamond';
            else if (levelNum >= 26 && levelNum <= 30) tier = 'ruby';
            return { title, tier };
          }
          console.warn('[PS-Archiver] solved.ac 비정상 응답:', res.status, res.responseText);
        } catch (e) {
          console.warn('[PS-Archiver] solved.ac 요청 실패:', e);
        }
        return { title: fallbackTitle || `Problem ${problemId}`, tier: 'unknown' };
      }

      const checkInterval = setInterval(async () => {
        const firstRow = document.querySelector('#status-table tbody tr');
        if (!firstRow) return;

        const rowUser = firstRow.querySelector('td:nth-child(2)')?.textContent.trim();
        const resultCell = firstRow.querySelector('.result-text');
        const problemLink = firstRow.querySelector('a[href^="/problem/"]');
        const solutionId = firstRow.querySelector('td:nth-child(1)')?.textContent.trim();

        if (!resultCell || !problemLink || (myUsername && rowUser !== myUsername)) return;

        const resultText = resultCell.textContent.trim();

        if (resultCell.classList.contains('result-pac') || TERMINAL_FAIL_KEYWORDS.some((kw) => resultText.includes(kw))) {
          clearInterval(checkInterval);
          return;
        }

        if (resultCell.classList.contains('result-ac') || resultText.includes('맞았습니다')) {
          clearInterval(checkInterval);

          const uploadedSolutions = JSON.parse(GM_getValue('boj_uploaded_ids', '[]'));
          if (uploadedSolutions.includes(solutionId)) return;

          const problemId = problemLink.textContent.trim();
          const pendingRaw = GM_getValue(`boj_pending_${problemId}`, '');
          if (!pendingRaw) return;

          const { code, language } = JSON.parse(pendingRaw);
          uploadedSolutions.push(solutionId);
          GM_setValue('boj_uploaded_ids', JSON.stringify(uploadedSolutions.slice(-100)));
          GM_deleteValue(`boj_pending_${problemId}`);

          const fallbackTitle = (problemLink.getAttribute('data-original-title') || problemLink.getAttribute('title') || '').trim();
          const meta = await getBojProblemMeta(problemId, fallbackTitle);
          await uploadSolution({
            platform: 'baekjoon',
            level: meta.tier,
            problemId,
            title: meta.title,
            language,
            code,
            problemUrl: `https://www.acmicpc.net/problem/${problemId}`,
          });
        }
      }, 1500);
    }
  }
})();