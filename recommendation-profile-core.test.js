import test from 'node:test';
import assert from 'node:assert/strict';
import { readRecommendationTags } from './recommendation-profile-core.js';
test('reads only the authenticated Google user interests',async()=>{
 let query;
 const tags=await readRecommendationTags({identityType:'google',email:'User@Example.com'},async(sql,params)=>{query={sql,params};return [{results:[{hash_recom:'["#Food","heritage","FOOD"]'}]}];},async()=>{});
 assert.match(query.sql,/email/); assert.deepEqual(query.params,['user@example.com']); assert.deepEqual(tags,['food','heritage']);
});
test('reads guest interests using signed guest identity',async()=>{
 let query;
 const tags=await readRecommendationTags({identityType:'guest',guestCode:'123456'},async(sql,params)=>{query={sql,params};return [{results:[{hash_recom:'["food"]'}]}];},async()=>{});
 assert.match(query.sql,/guest_code/); assert.deepEqual(query.params,['123456']); assert.deepEqual(tags,['food']);
});
test('returns empty list for a missing profile row',async()=>{
 const tags=await readRecommendationTags({identityType:'google',email:'nobody@example.com'},async()=>[{results:[]}],async()=>{});
 assert.deepEqual(tags,[]);
});
test('rejects missing identity',async()=>{
 await assert.rejects(()=>readRecommendationTags(null,async()=>[],async()=>{}),/verified identity/);
});
