import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context={window:{}};
vm.runInNewContext(fs.readFileSync(new URL('./recommendation-ranking.js',import.meta.url),'utf8'),context);
const ranking=context.window.Sho1re1RecommendationRanking;

test('normalizes JSON arrays and plain hashtag strings',()=>{
 assert.deepEqual(Array.from(ranking.normalizeTags('["#Food","Heritage"]')),['food','heritage']);
 assert.deepEqual(Array.from(ranking.normalizeTags('#Food, #Market')),['food','market']);
});
test('matches case-insensitively and ignores duplicate tags',()=>{
 assert.equal(ranking.matchCount({hashtags:'["#Food","food","Market"]'},['FOOD','#market']),2);
});
test('strongly boosts matches while keeping unmatched order stable',()=>{
 const items=[{id:'near',hashtags:'local'},{id:'match-one',hashtags:'food'},{id:'middle',hashtags:'local'},{id:'match-two',hashtags:'food heritage'},{id:'far',hashtags:'local'}];
 const ranked=ranking.rank(items,['food','heritage'],(_,i)=>[30,20,40,30,50][i]);
 assert.deepEqual(Array.from(ranked,x=>x.id),['match-two','match-one','near','middle','far']);
 assert.deepEqual(Array.from(items,x=>x.id),['near','match-one','middle','match-two','far']);
});
test('empty interests preserve baseline order',()=>{
 const items=[{id:'a'},{id:'b'},{id:'c'}];
 assert.deepEqual(Array.from(ranking.rank(items,[],(_,i)=>i)),items);
});
test('missing GPS scores remain behind valid nearby items',()=>{
 const items=[{id:'near'},{id:'no-gps',hashtags:'food'}];
 assert.deepEqual(Array.from(ranking.rank(items,['food'],x=>x.id==='near'?0:Infinity),x=>x.id),['near','no-gps']);
});
