import assert from 'node:assert/strict';
import test from 'node:test';
import { createDatabase, shouldUseSslForDatabaseUrl } from '../db.js';

test('shouldUseSslForDatabaseUrl enables SSL for Supabase/remote hosts and disables for localhost', () => {
  assert.equal(
    shouldUseSslForDatabaseUrl('postgresql://postgres.abc:pass@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres'),
    true,
  );
  assert.equal(
    shouldUseSslForDatabaseUrl('postgresql://postgres:pass@localhost:5432/roadtrip'),
    false,
  );
  assert.equal(
    shouldUseSslForDatabaseUrl('postgresql://postgres:pass@127.0.0.1:5432/roadtrip'),
    false,
  );
});

test('createDatabase(:memory:) initializes SQLite store with premades, CRUD, and backup export/import', async () => {
  const store = await createDatabase({ dbPath: ':memory:' });
  try {
    assert.equal(store.backendName, 'sqlite');
    const premades = await store.listCharacters();
    assert.equal(premades.length, 5);

    const exported = await store.exportAllData();
    assert.equal(exported.characters.length, 5);

    const imported = await store.importAllData({
      characters: [
        {
          ...premades[0],
          id: 'custom-test-hero',
          name: 'Test Hero',
          source: 'custom',
        },
      ],
    });
    assert.equal(imported.charactersImported, 1);

    const fetched = await store.getCharacter('custom-test-hero');
    assert.equal(fetched?.name, 'Test Hero');
  } finally {
    await store.close();
  }
});
