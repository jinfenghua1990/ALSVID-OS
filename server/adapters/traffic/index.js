'use strict';

const plausible = require('./plausible');
const gsc = require('./gsc');
const serpbear = require('./serpbear');
const goaccess = require('./goaccess');
const cloudflare = require('./cloudflare');
const { lighthouse, crux } = require('./webvitals');

function registerTrafficAdapters(register) {
  register('plausible', plausible);
  register('gsc', gsc);
  register('serpbear', serpbear);
  register('goaccess', goaccess);
  register('cloudflare', cloudflare);
  register('lighthouse', lighthouse);
  register('crux', crux);
}

module.exports = {
  plausible,
  gsc,
  serpbear,
  goaccess,
  cloudflare,
  lighthouse,
  crux,
  registerTrafficAdapters,
};
