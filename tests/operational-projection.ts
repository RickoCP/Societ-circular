import assert from 'node:assert/strict';
import {completedPickupCounts,projectMaterialCatalog} from '../src/domain/operationalProjection.ts';
const material={id:'m',code:'PET',name:'PET',category:'PLASTIC',unit:'kg',grade:'A',purchasePricePerKg:2000,sellingPricePerKg:3000,stockKg:50,effectiveDate:'2026-12-04'};
for(const role of ['CITIZEN','BUSINESS_PARTNER']){
 const row=projectMaterialCatalog([material],role)[0];
 assert.equal(row.purchasePricePerKg,2000);assert.equal('stockKg' in row,false);assert.equal('sellingPricePerKg' in row,false);
}
assert.deepEqual(projectMaterialCatalog([material],'TPS_MANAGER'),[material]);
const now=Date.parse('2026-12-04T01:00:00Z');
const count=completedPickupCounts([
 {assignedCollectorId:'c',collectedAt:'2026-12-03T17:00:00Z',status:'COLLECTED'},
 {assignedCollectorId:'c',collectedAt:'2026-12-03T16:59:59Z',status:'COLLECTED'},
 {assignedCollectorId:'c',collectedAt:'2026-12-04T00:00:00Z',status:'PROCESSED'},
 {assignedCollectorId:'c',collectedAt:'2026-12-04T02:00:00Z',status:'COLLECTED'},
 {assignedCollectorId:'c',collectedAt:'2026-12-04T00:00:00Z',status:'FAILED_PICKUP'},
 {assignedCollectorId:'d',collectedAt:'invalid',status:'COLLECTED'},
],now);
assert.deepEqual([...count],[['c',2]]);
console.log('Operational projection assertions passed');
