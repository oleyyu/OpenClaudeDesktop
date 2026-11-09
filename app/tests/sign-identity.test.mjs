import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_IDENTITY_NAME, chooseIdentity, isStableRequirement, parseFindIdentity} from '../scripts/sign-identity.mjs';

const A = 'A27C9653C6C00E4F310453263D190A25405CC313';
const B = '1111111111111111111111111111111111111111';
const C = '2222222222222222222222222222222222222222';
const listing = `
Policy: Code Signing
  Matching identities
  1) ${A} "Apple Development: Someone (5SGP44932G)"
  2) ${B} "${DEFAULT_IDENTITY_NAME}" (CSSMERR_TP_NOT_TRUSTED)
     2 identities found

  Valid identities only
  1) ${A} "Apple Development: Someone (5SGP44932G)"
     1 valid identities found
`;

test('find-identity output lists each identity once, untrusted self-signed ones included', () => {
  assert.deepEqual(parseFindIdentity(listing), [
    {hash: A, name: 'Apple Development: Someone (5SGP44932G)', problem: null},
    {hash: B, name: DEFAULT_IDENTITY_NAME, problem: 'CSSMERR_TP_NOT_TRUSTED'},
  ]);
});

test('the default certificate is picked by name and signed by SHA-1', () => {
  assert.deepEqual(chooseIdentity(parseFindIdentity(listing), undefined), {mode: 'identity', sign: B, name: DEFAULT_IDENTITY_NAME});
});

test('without the default certificate the build falls back to ad-hoc', () => {
  const choice = chooseIdentity(parseFindIdentity(listing).filter(identity => identity.hash !== B), undefined);
  assert.equal(choice.mode, 'adhoc');
  assert.equal(choice.sign, '-');
  assert.match(choice.reason, /OpenClaude Local Code Signing/);
});

test('OPENCLAUDE_SIGN_IDENTITY picks ad-hoc, a name or a SHA-1, and a missing one is an error, not ad-hoc', () => {
  const identities = parseFindIdentity(listing);
  assert.equal(chooseIdentity(identities, '-').mode, 'adhoc');
  assert.deepEqual(chooseIdentity(identities, 'Apple Development: Someone (5SGP44932G)'), {mode: 'identity', sign: A, name: 'Apple Development: Someone (5SGP44932G)'});
  assert.deepEqual(chooseIdentity(identities, A.toLowerCase()), {mode: 'identity', sign: A, name: 'Apple Development: Someone (5SGP44932G)'});
  assert.equal(chooseIdentity(identities, 'Nobody').mode, 'error');
  assert.equal(chooseIdentity(identities, C).mode, 'error');
});

test('two certificates with the default name are an error, and an expired one is not used', () => {
  const twice = [...parseFindIdentity(listing), {hash: C, name: DEFAULT_IDENTITY_NAME, problem: null}];
  assert.equal(chooseIdentity(twice, undefined).mode, 'error');
  const expired = [{hash: B, name: DEFAULT_IDENTITY_NAME, problem: 'CSSMERR_TP_CERT_EXPIRED'}];
  assert.equal(chooseIdentity(expired, undefined).mode, 'adhoc');
});

test('a stable designated requirement names the identifier and a certificate, never a cdhash', () => {
  assert.equal(isStableRequirement(`designated => identifier "local.code-desktop" and certificate root = H"${B.toLowerCase()}"`, 'local.code-desktop'), true);
  assert.equal(isStableRequirement('designated => cdhash H"a4ef4c627569fc27830f8b1e9f81fc5d967584d7"', 'local.code-desktop'), false);
  assert.equal(isStableRequirement(`designated => identifier "other" and certificate root = H"${B}"`, 'local.code-desktop'), false);
});
