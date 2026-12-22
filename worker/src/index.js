// Copyright (c) 2026 Sanghyeok Park (tkdgur7234) - PS-Archiver
// Licensed under the MIT License.

export const SOLVED_AC_API_BASE = 'https://solved.ac/api/v4/problems';
export const CACHE_CONTROL_HEADER = 'public, max-age=86400';

export const CORS_HEADERS = Object.freeze({
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
});

/**
 * solved.ac API v4 응답의 `titles` 배열에서 우선순위에 따라 제목을 추출합니다.
 * 우선순위: language === "ko" -> isOriginal === true -> titles[0].title
 *
 * @param {Array<{ language?: string, title?: string, isOriginal?: boolean }>} titles
 * @returns {string}
 */
export function extractKoreanTitle(titles) {
  if (!Array.isArray(titles) || titles.length === 0) {
    return '';
  }

  const koEntry = titles.find(
    (item) =>
      item &&
      item.language === 'ko' &&
      typeof item.title === 'string' &&
      item.title.trim() !== ''
  );
  if (koEntry) {
    return koEntry.title;
  }

  const originalEntry = titles.find(
    (item) =>
      item &&
      item.isOriginal === true &&
      typeof item.title === 'string' &&
      item.title.trim() !== ''
  );
  if (originalEntry) {
    return originalEntry.title;
  }

  const firstValid = titles.find(
    (item) => item && typeof item.title === 'string' && item.title.trim() !== ''
  );
  return firstValid ? firstValid.title : '';
}

function jsonResponse(body, status, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...CORS_HEADERS,
      ...extraHeaders,
    },
  });
}

function isPositiveIntegerString(value) {
  if (!/^[1-9]\d*$/.test(value)) {
    return false;
  }
  const num = Number(value);
  return Number.isSafeInteger(num) && num >= 1;
}

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: { ...CORS_HEADERS },
      });
    }

    const url = new URL(request.url);
    const problemPrefix = '/api/problem/';

    if (!url.pathname.startsWith(problemPrefix)) {
      return jsonResponse(
        { error: 'Not Found' },
        404,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (request.method !== 'GET') {
      return jsonResponse(
        { error: 'Method Not Allowed' },
        405,
        { 'Cache-Control': 'no-store' }
      );
    }

    const rawProblemId = url.pathname.slice(problemPrefix.length).replace(/\/$/, '');
    if (!isPositiveIntegerString(rawProblemId)) {
      return jsonResponse(
        { error: 'Invalid problemId: must be a positive integer' },
        400,
        { 'Cache-Control': 'no-store' }
      );
    }

    const problemId = Number(rawProblemId);
    const cache = typeof caches !== 'undefined' && caches?.default ? caches.default : null;
    const cacheKey = new Request(`${url.origin}${problemPrefix}${problemId}`, {
      method: 'GET',
    });

    if (cache) {
      const cachedResponse = await cache.match(cacheKey);
      if (cachedResponse) {
        return cachedResponse;
      }
    }

    const clientId = env?.SOLVED_AC_CLIENT_ID;
    const clientSecret = env?.SOLVED_AC_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      return jsonResponse(
        { error: 'Server credentials not configured' },
        502,
        { 'Cache-Control': 'no-store' }
      );
    }

    let upstreamRes;
    try {
      upstreamRes = await fetch(`${SOLVED_AC_API_BASE}/${problemId}`, {
        method: 'GET',
        headers: {
          'x-client-id': clientId,
          'x-client-secret': clientSecret,
          Accept: 'application/json',
        },
      });
    } catch {
      return jsonResponse(
        { error: 'Failed to reach solved.ac API' },
        502,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (upstreamRes.status === 404) {
      return jsonResponse(
        { error: 'Problem not found' },
        404,
        { 'Cache-Control': 'no-store' }
      );
    }

    if (!upstreamRes.ok) {
      const extraHeaders = { 'Cache-Control': 'no-store' };
      const retryAfter = upstreamRes.headers.get('Retry-After');
      if (retryAfter) {
        extraHeaders['Retry-After'] = retryAfter;
      }
      return jsonResponse(
        { error: `Upstream solved.ac error (${upstreamRes.status})` },
        502,
        extraHeaders
      );
    }

    let data;
    try {
      data = await upstreamRes.json();
    } catch {
      return jsonResponse(
        { error: 'Invalid JSON from solved.ac API' },
        502,
        { 'Cache-Control': 'no-store' }
      );
    }

    const refinedPayload = {
      problemId: typeof data?.problemId === 'number' ? data.problemId : problemId,
      level: typeof data?.level === 'number' ? data.level : 0,
      title: extractKoreanTitle(data?.titles),
    };

    const response = jsonResponse(refinedPayload, 200, {
      'Cache-Control': CACHE_CONTROL_HEADER,
    });

    if (cache) {
      const putPromise = cache.put(cacheKey, response.clone());
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }

    return response;
  },
};
