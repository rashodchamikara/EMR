require('reflect-metadata');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const root=process.env.PHARMACY_TEST_COMPILED_ROOT||path.join(__dirname,'../.pharmacy-test/src/modules/pharmacy');
const {milli,localDay,expiryDate,usable,fefo,identityMatches}=require(path.join(root,'pharmacy-rules.js'));
const {PharmacyService}=require(path.join(root,'pharmacy.service.js'));
const {availability,matchProduct}=require(path.join(root,'pharmacy-stock.js'));
const med={name:'Synthetic item',strength:'Test strength',form:'Test form',quantityUnit:'test unit',quantity:12,pharmacyProductId:'p'};
const product={id:'p',organizationId:'org',active:true,name:med.name,strength:med.strength,form:med.form,unit:med.quantityUnit};
const actor={userId:'staff',organizationId:'org',roles:['PHARMACIST'],permissions:['pharmacy.manage'],firstName:'Test',lastName:'Pharmacist'};
const facility={id:'fac',timezone:'Asia/Colombo'};
const batch=(id,remainingMilli,expiry,status='AVAILABLE')=>({id,remainingMilli,expiry:expiry?expiryDate(expiry):null,status,createdAt:new Date('2026-01-01T00:00:00Z')});
function fixture(){
 let s={orders:[{id:'rx',kind:'MEDICATION',status:'ISSUED',version:2,content:{...med},encounter:{status:'COMPLETED',patientId:'patient',number:'TEST-001'}}],fulfillment:null,batches:[batch('late',4000,'2099-12-31'),batch('early',6000,'2098-12-31'),batch('expired',80000,'2000-01-01'),batch('blocked',90000,'2099-12-31','QUARANTINED')],products:[product],operations:[],movements:[],events:[],allergyVersion:1};
 let failAudit=false,chain=Promise.resolve();
 const clone=structuredClone;
 const tx={
  userSystemRole:{findFirst:async()=>null},
  facility:{findFirst:async({where})=>where.id==='fac'&&where.organizationId==='org'&&where.staffAssignments?.some.membership.userId==='staff'?facility:null},
  pharmacyProduct:{findMany:async({where})=>s.products.filter(p=>p.organizationId===where.organizationId&&p.active&&(!where.id||where.id===p.id)&&(!where.name||where.name.equals===p.name))},
  pharmacyInventory:{findUnique:async({where})=>where.facilityId_productId.facilityId==='fac'&&where.facilityId_productId.productId==='p'?{id:'inv',productId:'p',reorderMilli:2000,batches:clone(s.batches)}:null},
  careOrder:{findFirst:async({where})=>where.encounter.organizationId==='org'&&where.encounter.facilityId==='fac'?clone(s.orders.find(o=>o.id===where.id)?{...s.orders.find(o=>o.id===where.id),pharmacyFulfillment:s.fulfillment}:null):null,update:async({where,data})=>{const row=s.orders.find(o=>o.id===where.id);row.version+=data.version.increment;return clone(row);}},
  careAllergyProfile:{findUnique:async()=>({version:s.allergyVersion})},
  pharmacyOperation:{findUnique:async({where})=>clone(s.operations.find(o=>o.id===where.id)??null),create:async({data})=>{s.operations.push(clone(data));return data;}},
  pharmacyBatch:{updateMany:async({where,data})=>{const b=s.batches.find(b=>b.id===where.id&&b.status===where.status&&b.remainingMilli===where.remainingMilli);if(!b)return {count:0};b.remainingMilli-=data.remainingMilli.decrement;return {count:1};}},
  pharmacyMovement:{create:async({data})=>{s.movements.push(clone(data));return data;}},
  pharmacyFulfillment:{upsert:async({create,update})=>{s.fulfillment=s.fulfillment?{...s.fulfillment,...clone(update)}:clone(create);return clone(s.fulfillment);}},
  careOrderEvent:{create:async({data})=>{if(failAudit)throw new Error('audit failure');s.events.push(clone(data));return data;}},
 };
 const repo={db:tx,transaction:(org,fn)=>{const task=chain.then(async()=>{const old=clone(s);try{return await fn(tx);}catch(e){s=old;throw e;}});chain=task.catch(()=>{});return task;}};
 const service=new PharmacyService(repo);
 const dto=(extra={})=>({requestId:randomUUID(),productId:'p',quantity:7,expectedVersion:2,expectedIssued:0,expectedAllergyVersion:1,reviewed:true,allocations:[{batchId:'early',quantity:6},{batchId:'late',quantity:1}],...extra});
 return {tx,service,dto,state:()=>s,fail:()=>{failAudit=true;}};
}
test('fixed-point quantities and invalid precision',()=>{assert.equal(milli(1.125),1125);assert.equal(milli(0,true),0);for(const n of [0,-1,1.0001,NaN,Infinity,100001,'1'])assert.throws(()=>milli(n));});
test('facility local date and strict date parsing',()=>{assert.equal(localDay('Asia/Colombo',new Date('2026-11-30T20:00:00Z')).toISOString(),'2026-12-01T00:00:00.000Z');assert.throws(()=>expiryDate('2026-02-30'));assert.throws(()=>expiryDate('2026-2-01'));assert.equal(expiryDate('2028-02-29').toISOString(),'2028-02-29T00:00:00.000Z');});
test('expired and blocked stock excluded; FEFO puts undated last',()=>{const day=expiryDate('2026-11-30'),list=[batch('z',2,null),batch('b',1,'2027-01-01'),batch('a',1,'2026-11-30'),batch('x',100,'2026-11-29'),batch('y',100,'2027-01-01','RECALLED')];assert.deepEqual(fefo(list.filter(b=>usable(b,day))).map(b=>b.id),['a','b','z']);});
test('exact identity includes unit and strength; no automatic substitution',()=>{assert.ok(identityMatches(product,med));assert.equal(identityMatches(product,{...med,strength:'different'}),false);assert.equal(identityMatches(product,{...med,quantityUnit:'boxes'}),false);});
test('availability excludes non-usable stock and isolates facility',async()=>{const f=fixture();const s=await availability(f.tx,'org',facility,med);assert.equal(s.status,'INSUFFICIENT');assert.equal(s.availableQuantity,10);assert.equal((await availability(f.tx,'org',{...facility,id:'other'},med)).status,'OUT_OF_STOCK');assert.equal((await availability(f.tx,'other',facility,med)).status,'NOT_CATALOGUED');});
test('ambiguous free-text identities do not auto-match',async()=>{const f=fixture();f.state().products.push({...product,id:'different'});assert.equal(await matchProduct(f.tx,'org',{...med,pharmacyProductId:undefined}),null);assert.equal((await matchProduct(f.tx,'org',med)).id,'p');});
test('partial dispense allocates FEFO, updates history, and replays identical request',async()=>{const f=fixture(),d=f.dto();const result=await f.service.dispense('org','fac',actor,'rx',d);assert.equal(result.status,'PARTIALLY_DISPENSED');assert.equal(result.issuedQuantity,7);assert.deepEqual(f.state().batches.slice(0,2).map(b=>b.remainingMilli),[3000,0]);assert.equal(f.state().movements.length,2);assert.equal(f.state().events[0].version,3);assert.deepEqual(await f.service.dispense('org','fac',actor,'rx',d),result);assert.equal(f.state().movements.length,2);await assert.rejects(f.service.dispense('org','fac',actor,'rx',{...d,quantity:6}));});
test('stale order versions and simultaneous requests cannot double issue',async()=>{const f=fixture();const outcomes=await Promise.allSettled([f.service.dispense('org','fac',actor,'rx',f.dto()),f.service.dispense('org','fac',actor,'rx',f.dto())]);assert.equal(outcomes.filter(x=>x.status==='fulfilled').length,1);assert.equal(f.state().fulfillment.issuedMilli,7000);});
test('changed allocation, allergy version, or cancelled prescription is rejected',async()=>{const f=fixture();await assert.rejects(f.service.dispense('org','fac',actor,'rx',f.dto({allocations:[{batchId:'late',quantity:4},{batchId:'early',quantity:3}]})));await assert.rejects(f.service.dispense('org','fac',actor,'rx',f.dto({expectedAllergyVersion:0})));f.state().orders[0].status='CANCELLED';await assert.rejects(f.service.dispense('org','fac',actor,'rx',f.dto()));assert.equal(f.state().movements.length,0);});
test('failed audit rolls back batch deductions and fulfillment',async()=>{const f=fixture();f.fail();await assert.rejects(f.service.dispense('org','fac',actor,'rx',f.dto()),/audit failure/);assert.deepEqual(f.state().batches.slice(0,2).map(b=>b.remainingMilli),[4000,6000]);assert.equal(f.state().fulfillment,null);assert.equal(f.state().movements.length,0);assert.equal(f.state().operations.length,0);});
test('close outstanding quantity without changing stock',async()=>{const f=fixture();await f.service.dispense('org','fac',actor,'rx',f.dto());const result=await f.service.close('org','fac',actor,'rx',{requestId:randomUUID(),expectedVersion:3,expectedIssued:7,reason:'Synthetic unavailable remainder'});assert.equal(result.status,'CLOSED_WITH_UNISSUED_ITEMS');assert.equal(result.issuedQuantity,7);assert.equal(f.state().batches[0].remainingMilli,3000);await assert.rejects(f.service.dispense('org','fac',actor,'rx',f.dto({expectedVersion:4,expectedIssued:7})));});
test('doctor, wrong facility, wrong organization and unreviewed dispense rejected',async()=>{const f=fixture();await assert.rejects(f.service.dispense('org','fac',{...actor,roles:['DOCTOR']},'rx',f.dto()));await assert.rejects(f.service.dispense('org','wrong',actor,'rx',f.dto()));await assert.rejects(f.service.dispense('other','fac',actor,'rx',f.dto()));await assert.rejects(f.service.dispense('org','fac',actor,'rx',f.dto({reviewed:false})));assert.equal(f.state().operations.length,0);});
