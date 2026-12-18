import { test } from 'node:test';
import assert from 'node:assert/strict';

async function load(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  return import('../src/lib/archivePosition.ts?' + encodeURIComponent(t.name));
}

test('restore only a bare home visit and respect explicit destinations', async t => {
  const { initialShelf, savedPosition } = await load(t, {
    getItem: () => JSON.stringify({ shelf: 'romcom', top: 415, cover: 'nisekoi' }),
  });
  assert.equal(initialShelf(new URL('https://example.org/')).search, '?shelf=romcom');
  assert.equal(savedPosition().top, 415);
  for (const path of ['/?shelf=music', '/anime/hyouka', '/#main-content', '/admin']) {
    assert.equal(initialShelf(new URL(path, 'https://example.org')), undefined);
  }
});

test('a new shelf clears the old scroll position and retains only the last opened anime', async t => {
  let stored;
  const { rememberPosition } = await load(t, {
    getItem: () => '{invalid',
    setItem: (_, value) => { stored = JSON.parse(value); },
  });
  rememberPosition('favorites', { top: 220, lastAnime: 'hyouka' });
  rememberPosition('favorites', { lastAnime: 'frieren', cover: 'frieren' });
  assert.equal(stored.top, 220);
  rememberPosition('music', {});
  assert.deepEqual(stored, { shelf: 'music', lastAnime: 'frieren' });
});

test('blocked storage still supports in-memory navigation', async t => {
  const blocked = () => { throw new Error('blocked'); };
  const { rememberPosition, savedPosition } = await load(t, { getItem: blocked, setItem: blocked });
  rememberPosition('music', { cover: 're-creators' });
  assert.equal(savedPosition().cover, 're-creators');
});
