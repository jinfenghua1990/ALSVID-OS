import test from 'node:test';
import assert from 'node:assert/strict';
import { publishedHeaderLinks } from '../src/lib/published-header-links.ts';
const defaults = [{label:'Modelle',href:'/de/e-bikes'},{label:'Händler weltweit',href:'/de/dealers'},{label:'Markengeschichte',href:'/de/brand'}];

test('published header labels appear at the approved destinations, in the approved order', () => {
  const configured = [{label:'Marke',href:'/de/brand'},{label:'Unsere Bikes',href:'/e-bikes'},{label:'Partner',href:'/www/de/dealers'}];
  assert.deepEqual(publishedHeaderLinks(defaults, configured, 'de'), defaults.map((link,i)=>({...link,label:['Unsere Bikes','Partner','Marke'][i]})));
});
test('missing configuration keeps defaults; invalid, cross-locale and extra destinations cannot replace them', () => {
  assert.deepEqual(publishedHeaderLinks(defaults, undefined, 'de'), defaults);
  assert.deepEqual(publishedHeaderLinks(defaults, [{label:'Account',href:'/de/account'},{label:'Wrong language',href:'/en/e-bikes'},{label:'External',href:'https://example.com/de/dealers'},{label:'   ',href:'/de/brand'}], 'de'), defaults);
});
test('partial publication updates only matching labels without removing required entries', () => {
  const result=publishedHeaderLinks(defaults,[{label:'  Händler  ',href:'/de/dealers/'}],'de');
  assert.deepEqual(result,[defaults[0],{...defaults[1],label:'Händler'},defaults[2]]);
});
