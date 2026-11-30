// Run only against a dedicated synthetic patient encounter and test inventory.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const env=process.env;
if(env.EMR_TEST_CONFIRM!=='FICTIONAL_PATIENT_ONLY')throw Error('Set EMR_TEST_CONFIRM=FICTIONAL_PATIENT_ONLY; test creates retained clinical and stock records.');
for(const k of ['EMR_ORG_ID','EMR_FACILITY_ID','EMR_ENCOUNTER_ID','EMR_DOCTOR_EMAIL','EMR_DOCTOR_PASSWORD','EMR_PHARMACY_EMAIL','EMR_PHARMACY_PASSWORD'])if(!env[k])throw Error('Missing '+k);
const api=(env.EMR_API_URL??'http://localhost:3000/api/v1').replace(/\/$/,'');
const org=env.EMR_ORG_ID,fid=env.EMR_FACILITY_ID,enc=env.EMR_ENCOUNTER_ID;
const care=`/organizations/${org}/encounters/${enc}/care`,ph=`/organizations/${org}/pharmacy/${fid}`;
async function req(token,path,method='GET',body){const r=await fetch(api+path,{method,headers:{...(token?{Authorization:`Bearer ${token}`}:{}) ,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,body:await r.json().catch(()=>null)};}
async function ok(token,path,method='GET',body){const r=await req(token,path,method,body);assert.ok(r.status>=200&&r.status<300,`${method} ${path}: HTTP ${r.status} ${JSON.stringify(r.body?.message??'')}`);return r.body;}
async function login(email,password){const auth=await ok('', '/auth/login','POST',{email,password});const session=await ok(auth.accessToken,'/auth/switch-organization','POST',{organizationId:org});return session.accessToken;}
const doctor=await login(env.EMR_DOCTOR_EMAIL,env.EMR_DOCTOR_PASSWORD),pharmacist=await login(env.EMR_PHARMACY_EMAIL,env.EMR_PHARMACY_PASSWORD);
const visit=await ok(doctor,`/organizations/${org}/encounters/${enc}`);assert.equal(visit.facilityId,fid);assert.equal(visit.status,'IN_PROGRESS');assert.equal((await ok(doctor,`${care}/orders`)).length,0,'Use a synthetic encounter with no existing orders.');
const facilities=await ok(pharmacist,`/organizations/${org}/pharmacy/facilities`);assert.ok(facilities.some(x=>x.id===fid),'Pharmacist must be assigned to this facility.');
const doctorAccess=await req(doctor,`${ph}/dashboard`);if(env.EMR_DOCTOR_EMAIL!==env.EMR_PHARMACY_EMAIL&&env.EMR_DOCTOR_IS_ADMIN!=='true')assert.equal(doctorAccess.status,403,'A doctor without pharmacy role must not see dashboard.');
const suffix=randomUUID().slice(0,8),name=`SYNTHETIC PHARMACY TEST ${suffix}`,sku=`PH-TEST-${suffix}`;
const product=await ok(pharmacist,`${ph}/products`,'POST',{requestId:randomUUID(),sku,name,genericName:'Synthetic test only',brandName:'',manufacturer:'',barcode:'',strength:'Test specification',form:'Test form',unit:'test unit',type:'MEDICINE',verified:true});
const receive=async(lot,quantity,expiry,requestId=randomUUID())=>ok(pharmacist,`${ph}/inventory/receive`,'POST',{requestId,productId:product.id,lot,quantity,expiry,supplier:'Synthetic test fixture',verified:true});
const receiptId=randomUUID();const late=await receive('LATE',4,'2099-12-31',receiptId);assert.deepEqual(await receive('LATE',4,'2099-12-31',receiptId),late,'Identical receipt retry must replay.');const early=await receive('EARLY',6,'2098-12-31');
const med={pharmacyProductId:product.id,name,strength:'Test specification',form:'Test form',dose:'Synthetic test only',route:'Not for clinical use',frequency:'Test only',duration:'Test only',quantity:12,quantityUnit:'test unit',instructions:'Synthetic order — do not administer.'};
const availabilityPayload=()=>({name:med.name,strength:med.strength,form:med.form,quantityUnit:med.quantityUnit,quantity:med.quantity,pharmacyProductId:product.id});
const check=()=>ok(doctor,`${care}/pharmacy-availability`,'POST',availabilityPayload());
assert.equal((await check()).availableQuantity,10);assert.equal((await check()).status,'INSUFFICIENT');
let order=await ok(doctor,`${care}/orders`,'POST',{requestId:randomUUID(),expectedVersion:0,kind:'MEDICATION',medication:med});
let draftList=await ok(pharmacist,`${ph}/prescriptions?q=${encodeURIComponent(visit.number)}`);assert.equal(draftList.items.some(x=>x.id===order.id),false,'Draft must not enter queue.');
order=await ok(doctor,`${care}/orders/${order.id}/action`,'POST',{expectedVersion:order.version,action:'ISSUE',reason:'',reviewed:true});assert.equal((await check()).availableQuantity,10,'Prescribing must not deduct stock.');
const detail=()=>ok(pharmacist,`${ph}/prescriptions/${order.id}`);let d=await detail();assert.equal(d.stock.availableQuantity,10);assert.equal(d.batches[0].id,early.id);
const dispense={requestId:randomUUID(),productId:product.id,quantity:7,expectedIssued:0,expectedVersion:d.row.version,expectedAllergyVersion:d.allergy?.version??0,reviewed:true,allocations:[{batchId:early.id,quantity:6},{batchId:late.id,quantity:1}]};
const other={...dispense,requestId:randomUUID()};const requests=[dispense,other];const results=await Promise.all(requests.map(x=>req(pharmacist,`${ph}/prescriptions/${order.id}/dispense`,'POST',x)));
const success=results.findIndex(x=>x.status>=200&&x.status<300);assert.notEqual(success,-1,JSON.stringify(results));assert.equal(results.filter(x=>x.status>=200&&x.status<300).length,1);assert.equal(results.find((_,i)=>i!==success).status,409);assert.equal(results[success].body.status,'PARTIALLY_DISPENSED');assert.deepEqual(await ok(pharmacist,`${ph}/prescriptions/${order.id}/dispense`,'POST',requests[success]),results[success].body);
d=await detail();assert.equal(d.row.pharmacyFulfillment.issuedMilli,7000);assert.equal(d.stock.availableQuantity,3);assert.equal(d.movements.length,2);assert.equal((await check()).availableQuantity,3);
const final=await ok(pharmacist,`${ph}/prescriptions/${order.id}/close`,'POST',{requestId:randomUUID(),expectedVersion:d.row.version,expectedIssued:7,reason:'Synthetic test: remainder not dispensed'});assert.equal(final.status,'CLOSED_WITH_UNISSUED_ITEMS');assert.equal(final.issuedQuantity,7);assert.equal((await check()).availableQuantity,3);
const done=await detail();assert.equal(done.row.pharmacyFulfillment.status,'CLOSED_WITH_UNISSUED_ITEMS');assert.equal(done.movements.length,2);
const clinical=(await ok(doctor,`${care}/orders`)).find(x=>x.id===order.id);assert.equal(clinical.pharmacyFulfillment.issuedMilli,7000);
const pending=await ok(pharmacist,`${ph}/prescriptions?q=${encodeURIComponent(visit.number)}`);assert.equal(pending.items.some(x=>x.id===order.id),false);
if(env.EMR_UNAUTHORIZED_FACILITY_ID){const denied=await req(pharmacist,`/organizations/${org}/pharmacy/${env.EMR_UNAUTHORIZED_FACILITY_ID}/dashboard`);assert.ok([403,404].includes(denied.status),'Use a facility not assigned to this pharmacist.');}
console.log(`PASS: live receipt replay, facility availability, draft/issued queue, no deduction on issue, same-version race, FEFO partial dispensing, idempotent retry, closure and clinical history. Synthetic product ${product.id}, order ${order.id} retained.`);
