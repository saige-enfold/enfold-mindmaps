const {describe, it} = require('node:test');
const assert = require('node:assert/strict');
require('./presence.js');

const P = globalThis.EnfoldPresence;
const NOW = 1_700_000_000_000;

function peer(id, name, ageMs, extra) {
  return {id, name, color: '#5b7186', t: NOW - ageMs, ...extra};
}

describe('isFresh', () => {
  it('rejects entries with no heartbeat timestamp', () => {
    assert.equal(P.isFresh({name: 'Steve'}, NOW), false);
    assert.equal(P.isFresh({name: 'Steve', t: null}, NOW), false);
    assert.equal(P.isFresh({name: 'Steve', t: 'nope'}, NOW), false);
  });

  it('accepts a recent heartbeat and rejects one older than the stale window', () => {
    assert.equal(P.isFresh({t: NOW - 5000}, NOW), true);
    assert.equal(P.isFresh({t: NOW - P.STALE_MS}, NOW), true);
    assert.equal(P.isFresh({t: NOW - P.STALE_MS - 1}, NOW), false);
  });

  it('accepts numeric timestamps stored as strings', () => {
    assert.equal(P.isFresh({t: String(NOW - 1000)}, NOW), true);
  });
});

describe('liveSessions', () => {
  it('keeps named peers with a fresh heartbeat and drops ghosts', () => {
    const entries = P.parsePresence({
      a: {name: 'Saige', t: NOW - 2000},
      b: {name: 'Steve', t: NOW - 120000},
      c: {name: 'Steve'},
      d: {color: '#fff', t: NOW - 1000},
      e: {name: '  ', t: NOW - 1000}
    });
    assert.deepEqual(P.liveSessions(entries, NOW).map(p => p.id), ['a']);
  });
});

describe('dedupePeople', () => {
  it('shows each person once even when they have several live sessions', () => {
    const self = {id: 'me', name: 'Saige', me: true};
    const sessions = [
      peer('s1', 'Saige', 1000),
      peer('s2', 'saige', 500),
      peer('v1', 'Steve', 4000),
      peer('v2', 'Steve', 800)
    ];
    const faces = P.dedupePeople(sessions, self);
    assert.deepEqual(faces.map(p => p.name), ['Saige', 'Steve']);
    assert.equal(faces[1].id, 'v2');
  });

  it('matches the reported leftover-session screenshot once stale rows are gone', () => {
    const raw = {
      a: {name: 'Steve'},
      b: {name: 'Steve', t: NOW - 86400000},
      c: {name: 'Saige'},
      d: {name: 'Saige', t: NOW - 90000},
      e: {name: 'Steve', t: NOW - 400000},
      f: {name: 'Saige', t: NOW - 1500}
    };
    const live = P.liveSessions(P.parsePresence(raw), NOW);
    const faces = P.dedupePeople(live, {id: 'f', name: 'Saige', me: true});
    assert.deepEqual(faces.map(p => p.name), ['Saige']);
  });
});

describe('staleIds', () => {
  it('lists leftover ids and keeps the active local session', () => {
    const raw = {
      me: {name: 'Saige', t: NOW - 1000},
      old: {name: 'Steve', t: NOW - 90000},
      blank: {name: 'Steve'}
    };
    assert.deepEqual(P.staleIds(raw, NOW, 'me').sort(), ['blank', 'old']);
  });
});
