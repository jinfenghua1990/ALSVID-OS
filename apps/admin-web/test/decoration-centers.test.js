import {test} from 'node:test';
import assert from 'node:assert/strict';
import {designDisplayCode, designModulesForScope, HOME_DISPLAY_MODULES, pageModule} from '../src/pages/design-module-registry.js';

test('new management numbers do not change saved editor IDs and scopes cannot overlap', () => {
 const listing=designModulesForScope('listing','home');
 const common=designModulesForScope('public','list');
 assert.deepEqual(listing.map(x=>designDisplayCode(x.id)), ['SP-01','SP-02','SP-03','SP-04','SP-05']);
 assert.ok(listing.every(x=>x.editor==='catalog-layout'&&x.path==='/products'));
 assert.deepEqual(common.map(x=>designDisplayCode(x.id)), ['GG-01','GG-02','GG-03','GG-04']);
 assert.deepEqual(common.map(x=>x.kind), ['announcement','header','footer',undefined]);
 assert.equal(common.at(-1).scope,'reference');
 assert.equal(pageModule('ALSVID-P02-GALLERY').editor,'product-listing');
 assert.equal(designDisplayCode('ALSVID-P02-GALLERY'),'XQ-02');
 assert.equal(designDisplayCode('ALSVID-P02'),'XQ-05');
 assert.equal(designDisplayCode('ALSVID-P04'),'XQ-06');
 assert.deepEqual(HOME_DISPLAY_MODULES.map(([id])=>id),['SY-01','SY-02','SY-03','SY-04','SY-05']);
});
