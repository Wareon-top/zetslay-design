import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function harness() {
  const sent = [];
  const scope = {
    sessionGeneration:0, navigator:{}, window:{}, API_BASE_URL:'https://example.test',
    authState:{user:{email:'private'}, token:'dummy'}, AbortSignal,
    fetch:async (url, opts) => {
      sent.push({url, opts, data:JSON.parse(opts.body)});
      throw Error('offline');
    },
    IntersectionObserver:class {
      constructor(fn) {this.fn = fn;}
      observe() {this.fn([{isIntersecting:true}],this);}
      disconnect() {}
    }
  };
  vm.runInNewContext(readFileSync(new URL('funpay-learning.js',import.meta.url),'utf8'),scope);
  const player = Object.assign(new EventTarget(),{dataset:{},isConnected:true});
  return {scope, sent, player, api:scope.window.ZetSlayLearning,
    list:() => sent.map(({data}) => data.step + ':' + data.metric)};
}

test('one observation per stage per page, no fields or referral URL, no false back progress', () => {
  const {api,sent,list} = harness();
  api.wizard(0,true);
  api.wizard(0,false);
  api.wizard(0,false);
  api.error(); api.error();
  api.guide(0,{isConnected:true});
  api.wizard(1,false);
  api.wizard(0,false); api.wizard(1,false);
  assert.deepEqual(list(),['plan:shown','plan:advanced','bot:shown','bot:error','bot:guide','bot:advanced_guide','telegram:shown']);
  for (const {url,opts,data} of sent) {
    assert.equal(url,'https://example.test/api/v1/onboarding/learning');
    assert.deepEqual(Object.keys(data),['step','metric']);
    assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.credentials,'omit');
    assert.equal(opts.redirect,'error');
  }
});

test('actual media events only, deduplicated replay, isolated attribution and real preflight', () => {
  const {api,player,list} = harness();
  api.video(player,'2'); api.video(player,'2');
  player.dispatchEvent(new Event('ended'));
  assert.deepEqual(list(),[]);
  api.wizard(2,false);
  api.guide(2,{isConnected:true});
  for (const name of ['playing','playing','ended','ended']) player.dispatchEvent(new Event(name));
  api.connected();
  api.wizard(3,false);
  api.wizard(4,false);
  api.connected(); api.connected();
  assert.deepEqual(list(),['key:shown','key:guide','key:playing','key:ended','key:advanced_clip',
    'proxy:shown','proxy:advanced','verify:shown','verify:advanced']);
});

test('privacy controls, demo and session changes prevent accidental attribution', () => {
  const {api,scope,list,player} = harness();
  scope.navigator.doNotTrack = '1'; api.wizard(0,false);
  scope.navigator.doNotTrack = '0'; scope.navigator.globalPrivacyControl = true; api.wizard(1,false);
  scope.navigator.globalPrivacyControl = false; scope.authState.user = null; api.wizard(2,false);
  assert.deepEqual(list(),[]);
  scope.authState.user = {};
  api.wizard(0,false); api.video(player,'full');
  player.dispatchEvent(new Event('playing'));
  api.wizard(1,false);
  scope.sessionGeneration++;
  player.dispatchEvent(new Event('ended'));
  api.wizard(1,false); api.wizard(2,false);
  assert.deepEqual(list(),['bot:shown','full:playing','bot:advanced_full','telegram:shown','telegram:shown','telegram:advanced','key:shown']);
});
