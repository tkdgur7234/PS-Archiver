import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import worker, {
  extractKoreanTitle,
  CACHE_CONTROL_HEADER,
} from '../src/index.js';

const MOCK_ENV = {
  SOLVED_AC_CLIENT_ID: 'test-client-id',
  SOLVED_AC_CLIENT_SECRET: 'test-client-secret',
};

function createMockCache() {
  const store = new Map();
  return {
    store,
    async match(request) {
      const key = typeof request === 'string' ? request : request.url;
      const found = store.get(key);
      return found ? found.clone() : undefined;
    },
    async put(request, response) {
      const key = typeof request === 'string' ? request : request.url;
      store.set(key, response.clone());
    },
  };
}

describe('extractKoreanTitle', () => {
  it('prefers language === "ko" over isOriginal and earlier entries', () => {
    const titles = [
      { ojId: 'boj', language: 'en', title: 'A+B', isOriginal: true },
      { ojId: 'boj', language: 'ko', title: 'A+B (한국어)', isOriginal: false },
    ];
    assert.equal(extractKoreanTitle(titles), 'A+B (한국어)');
  });

  it('falls back to isOriginal === true when no "ko" title exists', () => {
    const titles = [
      { ojId: 'boj', language: 'ja', title: '和', isOriginal: false },
      { ojId: 'boj', language: 'en', title: 'Sum Original', isOriginal: true },
    ];
    assert.equal(extractKoreanTitle(titles), 'Sum Original');
  });

  it('falls back to titles[0].title when neither "ko" nor isOriginal exists', () => {
    const titles = [
      { ojId: 'boj', language: 'en', title: 'First Fallback', isOriginal: false },
      { ojId: 'boj', language: 'fr', title: 'Second', isOriginal: false },
    ];
    assert.equal(extractKoreanTitle(titles), 'First Fallback');
  });

  it('returns empty string for empty array or invalid inputs', () => {
    assert.equal(extractKoreanTitle([]), '');
    assert.equal(extractKoreanTitle(null), '');
    assert.equal(extractKoreanTitle(undefined), '');
    assert.equal(extractKoreanTitle([{ language: 'ko', title: '   ' }]), '');
  });
});

describe('Cloudflare Worker fetch handler', () => {
  const originalFetch = globalThis.fetch;
  const originalCachesDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'caches');

  let mockCache;
  let fetchCalls;

  beforeEach(() => {
    fetchCalls = [];
    mockCache = createMockCache();
    Object.defineProperty(globalThis, 'caches', {
      value: { default: mockCache },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalCachesDescriptor) {
      Object.defineProperty(globalThis, 'caches', originalCachesDescriptor);
    } else {
      delete globalThis.caches;
    }
  });

  it('returns refined 200 JSON with v4 auth headers, CORS, and Cache API caching', async () => {
    globalThis.fetch = async (url, init) => {
      fetchCalls.push({ url, init });
      return new Response(
        JSON.stringify({
          problemId: 1000,
          level: 1,
          acceptedUserCount: 300000,
          tags: [{ key: 'implementation' }],
          titles: [
            {
              ojId: 'boj',
              language: 'en',
              title: 'A+B EN',
              isOriginal: false,
            },
            {
              ojId: 'boj',
              language: 'ko',
              title: 'A+B',
              isOriginal: true,
              latex: false,
              html: false,
            },
          ],
        }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    };

    const waitUntilPromises = [];
    const ctx = { waitUntil: (p) => waitUntilPromises.push(p) };

    const req1 = new Request('https://proxy.example.workers.dev/api/problem/1000');
    const res1 = await worker.fetch(req1, MOCK_ENV, ctx);
    await Promise.all(waitUntilPromises);

    assert.equal(res1.status, 200);
    assert.equal(res1.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res1.headers.get('Cache-Control'), CACHE_CONTROL_HEADER);

    const body1 = await res1.json();
    assert.deepEqual(body1, {
      problemId: 1000,
      level: 1,
      title: 'A+B',
    });

    // Verify solved.ac API v4 endpoint and auth headers
    assert.equal(fetchCalls.length, 1);
    assert.equal(fetchCalls[0].url, 'https://solved.ac/api/v4/problems/1000');
    assert.equal(fetchCalls[0].init.headers['x-client-id'], 'test-client-id');
    assert.equal(fetchCalls[0].init.headers['x-client-secret'], 'test-client-secret');

    // Second request should be served from Cache API without calling upstream fetch again
    const req2 = new Request('https://proxy.example.workers.dev/api/problem/1000?ignored=1');
    const res2 = await worker.fetch(req2, MOCK_ENV, ctx);
    assert.equal(res2.status, 200);
    assert.equal(res2.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res2.headers.get('Cache-Control'), CACHE_CONTROL_HEADER);
    assert.deepEqual(await res2.json(), {
      problemId: 1000,
      level: 1,
      title: 'A+B',
    });
    assert.equal(fetchCalls.length, 1);
  });

  it('returns 400 JSON error with CORS headers for invalid problemId values', async () => {
    globalThis.fetch = async () => {
      throw new Error('Upstream fetch should not be called for invalid problemId');
    };

    for (const invalid of ['abc', '0', '-5', '1.5', '01', '']) {
      const req = new Request(`https://proxy.example.workers.dev/api/problem/${invalid}`);
      const res = await worker.fetch(req, MOCK_ENV);
      assert.equal(res.status, 400, `Expected 400 for problemId="${invalid}"`);
      assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
      const body = await res.json();
      assert.ok(typeof body.error === 'string' && body.error.length > 0);
    }
  });

  it('forwards 404 from solved.ac with CORS headers and does not cache it', async () => {
    globalThis.fetch = async (url) => {
      fetchCalls.push({ url });
      return new Response(JSON.stringify({ message: 'Not Found' }), { status: 404 });
    };

    const req = new Request('https://proxy.example.workers.dev/api/problem/99999999');
    const res = await worker.fetch(req, MOCK_ENV);

    assert.equal(res.status, 404);
    assert.equal(res.headers.get('Access-Control-Allow-Origin'), '*');
    const body = await res.json();
    assert.ok(body.error);
    assert.equal(mockCache.store.size, 0);
  });

  it('returns 502 JSON error with CORS headers on upstream HTTP error (500, 429)', async () => {
    globalThis.fetch = async () =>
      new Response('Too Many Requests', {
        status: 429,
        headers: { 'Retry-After': '10' },
      });

    const req429 = new Request('https://proxy.example.workers.dev/api/problem/1000');
    const res429 = await worker.fetch(req429, MOCK_ENV);

    assert.equal(res429.status, 502);
    assert.equal(res429.headers.get('Access-Control-Allow-Origin'), '*');
    assert.equal(res429.headers.get('Retry-After'), '10');
    const body429 = await res429.json();
    assert.ok(body429.error);

    globalThis.fetch = async () => new Response('Internal Server Error', { status: 500 });
    const req500 = new Request('https://proxy.example.workers.dev/api/problem/1001');
    const res500 = await worker.fetch(req500, MOCK_ENV);

    assert.equal(res500.status, 502);
    assert.equal(res500.headers.get('Access-Control-Allow-Origin'), '*');
    const body500 = await res500.json();
    assert.ok(body500.error);
  });

  it('returns 502 JSON error with CORS headers on network failure or invalid JSON', async () => {
    globalThis.fetch = async () => {
      throw new Error('network down');
    };

    const reqNet = new Request('https://proxy.example.workers.dev/api/problem/1000');
    const resNet = await worker.fetch(reqNet, MOCK_ENV);
    assert.equal(resNet.status, 502);
    assert.equal(resNet.headers.get('Access-Control-Allow-Origin'), '*');
    assert.ok((await resNet.json()).error);

    globalThis.fetch = async () => new Response('not-json', { status: 200 });
    const reqBadJson = new Request('https://proxy.example.workers.dev/api/problem/1001');
    const resBadJson = await worker.fetch(reqBadJson, MOCK_ENV);
    assert.equal(resBadJson.status, 502);
    assert.equal(resBadJson.headers.get('Access-Control-Allow-Origin'), '*');
    assert.ok((await resBadJson.json()).error);
  });

  it('handles OPTIONS preflight, missing credentials, and invalid routes/methods with CORS', async () => {
    const optRes = await worker.fetch(
      new Request('https://proxy.example.workers.dev/api/problem/1000', { method: 'OPTIONS' }),
      MOCK_ENV
    );
    assert.equal(optRes.status, 204);
    assert.equal(optRes.headers.get('Access-Control-Allow-Origin'), '*');

    const notFoundRes = await worker.fetch(
      new Request('https://proxy.example.workers.dev/unknown'),
      MOCK_ENV
    );
    assert.equal(notFoundRes.status, 404);
    assert.equal(notFoundRes.headers.get('Access-Control-Allow-Origin'), '*');

    const methodRes = await worker.fetch(
      new Request('https://proxy.example.workers.dev/api/problem/1000', { method: 'POST' }),
      MOCK_ENV
    );
    assert.equal(methodRes.status, 405);
    assert.equal(methodRes.headers.get('Access-Control-Allow-Origin'), '*');

    const noCredRes = await worker.fetch(
      new Request('https://proxy.example.workers.dev/api/problem/1000'),
      {}
    );
    assert.equal(noCredRes.status, 502);
    assert.equal(noCredRes.headers.get('Access-Control-Allow-Origin'), '*');
  });
});
