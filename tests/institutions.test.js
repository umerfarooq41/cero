import test from 'node:test';
import assert from 'node:assert/strict';
import {institutionOptions} from '../src/lib/institutions.js';
test('no preloaded institutions',()=>assert.deepEqual(institutionOptions(),[]));
test('saved and linked names deduplicate case insensitively',()=>assert.deepEqual(institutionOptions([{institution_name:'my bank'}],[{name:'My Bank'},{name:'Unused'}]),['My Bank','Unused']));
