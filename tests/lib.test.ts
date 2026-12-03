// Run with: npm test  (Node 22.18+ runs TypeScript directly)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openSource } from '../src/lib/source.ts';
import {
  buildGraph, applyFilters, cleanupRows, graphSummary, parseCount, fmtCount, parseFollowerDump,
  selectRows, diffSnapshots, makeSnapshot, toCsv, parseWhen,
} from '../src/lib/insta.ts';
import { patchNote, cleanNotes } from '../src/lib/store.ts';

const fixture = (name: string, type = 'application/zip') =>
  new File([readFileSync(new URL(`./fixtures/${name}`, import.meta.url))], name, { type });

for (const zipName of ['export-deflate.zip', 'export-stored.zip']) {
  test(`reads a JSON export from ${zipName}`, async () => {
    const src = await openSource([{ file: fixture(zipName), path: zipName }]);
    assert.ok(!src.members.some((m) => m.endsWith('.jpg')), 'media files are skipped');
    const g = await buildGraph(src);
    assert.equal(g.me, 'me_test');
    assert.deepEqual([...g.followers.keys()].sort(), ['alice', 'bob', 'café']);
    assert.deepEqual([...g.following.keys()].sort(), ['alice', 'dave', 'erin']);
    assert.equal(g.engagement.get('alice')?.likes, 1);
    assert.equal(g.engagement.get('erin')?.dms, 2);

    const non = selectRows(g, {}, 'non-followers').map((r) => r.username).sort();
    assert.deepEqual(non, ['dave', 'erin']);
    const s = graphSummary(g);
    assert.equal(s.mutuals, 1);
    assert.equal(s.fans, 2);

    const cand = cleanupRows(g, {});
    const dave = cand.find((r) => r.username === 'dave')!;
    assert.equal(dave.score, 90); // no follow-back + never interacted + followed > 1y ago
    assert.ok(dave.reasons!.some((r) => r.code === 'never-interacted'));
  });
}

test('reads follower lists saved as HTML', async () => {
  const html = (users: string[]) => users.map((u) => `<a href="/${u}/">${u}</a><a href="/explore/">x</a>`).join('');
  const src = await openSource([
    { file: new File([html(['ann', 'ben'])], 'followers.html'), path: 'saved/followers.html' },
    { file: new File([html(['ben', 'cy'])], 'following.html'), path: 'saved/following.html' },
  ]);
  const g = await buildGraph(src);
  assert.equal(g.kind, 'html');
  assert.deepEqual(selectRows(g, {}, 'non-followers').map((r) => r.username), ['cy']);
  assert.ok(!cleanupRows(g, {})[0].reasons!.some((r) => r.code === 'never-interacted'), 'no fake engagement signal');
});

test('filters, statuses and sorting', async () => {
  const g = await buildGraph(await openSource([{ file: fixture('export-deflate.zip'), path: 'x.zip' }]));
  let notes = patchNote({}, 'dave', { status: 'unfollowed' });
  notes = patchNote(notes, 'erin', { their_followers: '1,2 M' });
  assert.equal(notes.erin.their_followers, 1_200_000);
  const rows = selectRows(g, notes, 'following');
  assert.deepEqual(applyFilters(rows, { status: 'todo' }, g.now).rows.map((r) => r.username), ['alice', 'erin']);
  assert.deepEqual(applyFilters(rows, { max_followers: 50_000 }, g.now).rows.map((r) => r.username), ['alice', 'dave']);
  assert.deepEqual(applyFilters(rows, { sort: 'i_followed', desc: true }, g.now).rows[0].username, 'erin');
  assert.equal(applyFilters(rows, { search: '([' }, g.now).rows.length, 0, 'bad regex falls back to text search');
  assert.equal(applyFilters(rows, { since: 'nope' }, g.now).problems.length, 1);
  assert.deepEqual(cleanNotes({ accounts: notes }), notes, 'round-trips the .insta-notes.json format');
});

test('counts', () => {
  assert.equal(parseCount('1.2M'), 1_200_000);
  assert.equal(parseCount('450 mil'), 450_000);
  assert.equal(parseCount('12,345'), 12345);
  assert.equal(parseCount('12.345'), 12345);
  assert.equal(parseCount('1,2 M'), 1_200_000);
  assert.equal(parseCount('lots'), null);
  assert.equal(fmtCount(1_500_000), '1.5M');
  assert.equal(fmtCount(12_000), '12k');
  const { pairs, skipped } = parseFollowerDump('cristiano 650M\n@natgeo, 280M\nbroken line here');
  assert.deepEqual(pairs, [['cristiano', 650_000_000], ['natgeo', 280_000_000]]);
  assert.equal(skipped.length, 1);
  assert.equal(parseWhen('2026-01-31', 0), Date.UTC(2026, 0, 31) / 1000);
});

test('snapshots diff and csv', async () => {
  const g = await buildGraph(await openSource([{ file: fixture('export-deflate.zip'), path: 'x.zip' }]));
  const now = makeSnapshot(g);
  const before = { followers: { alice: 1, zed: 1 }, following: { alice: 1 } };
  const [f, fg] = diffSnapshots(before, now);
  assert.deepEqual(f.lost, ['zed']);
  assert.deepEqual(f.gained, ['bob', 'café']);
  assert.deepEqual(fg.gained, ['dave', 'erin']);
  const csv = toCsv(selectRows(g, {}, 'followers'));
  assert.match(csv.split('\n')[0], /^username,url,/);
});
