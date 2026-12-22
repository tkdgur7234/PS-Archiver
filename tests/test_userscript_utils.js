const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  PROXY_BASE_URL,
  parseBojTier,
  extractTierFromImgSrc,
  extractTitleFromV4Response,
  resolveBojMeta,
} = require('../scripts/ps_auto_uploader.user.js');

describe('parseBojTier', () => {
  it('maps boundary values 1~30 to 6 folders and detailed tier names', () => {
    assert.deepEqual(parseBojTier(1), { folder: 'bronze', display: 'Bronze 5' });
    assert.deepEqual(parseBojTier(5), { folder: 'bronze', display: 'Bronze 1' });
    assert.deepEqual(parseBojTier(6), { folder: 'silver', display: 'Silver 5' });
    assert.deepEqual(parseBojTier(10), { folder: 'silver', display: 'Silver 1' });
    assert.deepEqual(parseBojTier(11), { folder: 'gold', display: 'Gold 5' });
    assert.deepEqual(parseBojTier(15), { folder: 'gold', display: 'Gold 1' });
    assert.deepEqual(parseBojTier(16), { folder: 'platinum', display: 'Platinum 5' });
    assert.deepEqual(parseBojTier(20), { folder: 'platinum', display: 'Platinum 1' });
    assert.deepEqual(parseBojTier(21), { folder: 'diamond', display: 'Diamond 5' });
    assert.deepEqual(parseBojTier(25), { folder: 'diamond', display: 'Diamond 1' });
    assert.deepEqual(parseBojTier(26), { folder: 'ruby', display: 'Ruby 5' });
    assert.deepEqual(parseBojTier(30), { folder: 'ruby', display: 'Ruby 1' });
  });

  it('returns unknown for out-of-range or invalid values', () => {
    for (const invalid of [0, 31, -1, 1.5, null, undefined, NaN, '', 'abc']) {
      assert.deepEqual(
        parseBojTier(invalid),
        { folder: 'unknown', display: 'Unknown' },
        `Expected unknown for ${String(invalid)}`
      );
    }
  });
});

describe('extractTierFromImgSrc', () => {
  it('extracts numeric tier from BOJ/solved.ac SVG URLs', () => {
    assert.equal(
      extractTierFromImgSrc('https://d2gd6pc034wcta.cloudfront.net/tier/5.svg'),
      5
    );
    assert.equal(
      extractTierFromImgSrc('https://static.solved.ac/tier_small/12.svg'),
      12
    );
    assert.equal(
      extractTierFromImgSrc('https://static.solved.ac/tier/30.svg?v=1'),
      30
    );
  });

  it('returns null for non-matching or out-of-range URLs', () => {
    assert.equal(extractTierFromImgSrc('https://example.com/images/logo.png'), null);
    assert.equal(extractTierFromImgSrc('https://static.solved.ac/tier/0.svg'), null);
    assert.equal(extractTierFromImgSrc('https://static.solved.ac/tier/31.svg'), null);
    assert.equal(extractTierFromImgSrc('https://static.solved.ac/tier/abc.svg'), null);
    assert.equal(extractTierFromImgSrc(''), null);
    assert.equal(extractTierFromImgSrc(null), null);
    assert.equal(extractTierFromImgSrc(undefined), null);
  });
});

describe('extractTitleFromV4Response', () => {
  it('parses solved.ac v4 titles array with ko -> isOriginal -> first priority', () => {
    assert.equal(
      extractTitleFromV4Response({
        problemId: 1000,
        level: 1,
        titles: [
          { language: 'en', title: 'A+B EN', isOriginal: true },
          { language: 'ko', title: 'A+B', isOriginal: false },
        ],
      }),
      'A+B'
    );

    assert.equal(
      extractTitleFromV4Response({
        titles: [
          { language: 'ja', title: '和', isOriginal: false },
          { language: 'en', title: 'Original EN', isOriginal: true },
        ],
      }),
      'Original EN'
    );

    assert.equal(
      extractTitleFromV4Response({
        titles: [
          { language: 'en', title: 'First Fallback', isOriginal: false },
          { language: 'fr', title: 'Second', isOriginal: false },
        ],
      }),
      'First Fallback'
    );
  });

  it('supports refined proxy response and handles empty/invalid responses', () => {
    assert.equal(
      extractTitleFromV4Response({ problemId: 1157, level: 5, title: '단어 공부' }),
      '단어 공부'
    );
    assert.equal(extractTitleFromV4Response({ titles: [] }), '');
    assert.equal(extractTitleFromV4Response(null), '');
    assert.equal(extractTitleFromV4Response(undefined), '');
  });
});

describe('resolveBojMeta (Priority 1 DOM -> Priority 2 Proxy Fallback)', () => {
  it('uses DOM tier and title without calling proxy when both are present', async () => {
    let proxyCalled = false;
    const result = await resolveBojMeta(
      '1157',
      { domLevelNum: 5, domTitle: '단어 공부' },
      async () => {
        proxyCalled = true;
        return { problemId: 1157, level: 10, title: 'Should Not Be Used' };
      }
    );

    assert.equal(proxyCalled, false);
    assert.deepEqual(result, {
      folder: 'bronze',
      displayLevel: 'Bronze 1',
      title: '단어 공부',
    });
  });

  it('calls proxy fallback when DOM tier is missing and preserves DOM title', async () => {
    let calledWith = null;
    const result = await resolveBojMeta(
      '1157',
      { domLevelNum: null, domTitle: '단어 공부' },
      async (pid) => {
        calledWith = pid;
        return { problemId: 1157, level: 5, title: '프록시 제목' };
      }
    );

    assert.equal(calledWith, '1157');
    assert.deepEqual(result, {
      folder: 'bronze',
      displayLevel: 'Bronze 1',
      title: '단어 공부',
    });
  });

  it('calls proxy fallback when DOM title is missing and handles proxy failure gracefully', async () => {
    const fromProxy = await resolveBojMeta(
      '1000',
      { domLevelNum: 1, domTitle: '' },
      async () => ({ problemId: 1000, level: 1, title: 'A+B' })
    );
    assert.deepEqual(fromProxy, {
      folder: 'bronze',
      displayLevel: 'Bronze 5',
      title: 'A+B',
    });

    const onError = await resolveBojMeta(
      '9999',
      { domLevelNum: null, domTitle: '' },
      async () => {
        throw new Error('network error');
      }
    );
    assert.deepEqual(onError, {
      folder: 'unknown',
      displayLevel: 'Unknown',
      title: 'Problem 9999',
    });
  });
});

describe('userscript metadata and constraints', () => {
  it('has v3.1.0 header, valid proxy URL, no v3 API, and no hardcoded secrets', () => {
    const src = fs.readFileSync(
      path.resolve(__dirname, '../scripts/ps_auto_uploader.user.js'),
      'utf-8'
    );
    assert.equal(PROXY_BASE_URL, 'https://ps-archiver-solvedac-proxy.tkdgur7234.workers.dev');
    assert.match(src, /@version\s+3\.1\.0/);
    assert.match(src, /@connect\s+ps-archiver-solvedac-proxy\.tkdgur7234\.workers\.dev/);
    assert.doesNotMatch(src, /api\/v3/);
    assert.doesNotMatch(src, /x-client-secret/i);
    assert.doesNotMatch(src, /x-client-id/i);
  });
});
