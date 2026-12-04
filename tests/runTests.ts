/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  calculateDiversionRate,
  calculateGreenPointsEarned,
  calculateSlaStatus,
  computeNetWeight,
  computeOfftakerSaleMargin,
} from '../src/domain/rules.ts';
import { Tps3rDatabaseRepository } from '../src/db/repository.ts';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName} - ${detail || 'Assertion failed'}`);
    failed++;
  }
}

async function runTestSuite() {
  console.log('\n======================================================');
  console.log('🧪 SocieT Circular (TPS3R) — Automated Test Suite');
  console.log('======================================================\n');

  // --- 1. UNIT TESTS: DOMAIN RULES & CALCULATIONS ---
  console.log('📌 1. Unit Tests: SLA, Scoring & Calculations');

  const slaNormal = calculateSlaStatus('2026-11-02T10:00:00Z', 'REPORTED', Date.parse('2026-11-02T12:00:00Z'));
  assert(slaNormal.slaStatus === 'NORMAL', 'SLA < 24 jam status is NORMAL');

  const slaWarning = calculateSlaStatus('2026-11-01T08:00:00Z', 'REPORTED', Date.parse('2026-11-02T12:00:00Z'));
  assert(slaWarning.slaStatus === 'WARNING', 'SLA >= 24 jam status is WARNING');

  const slaCritical = calculateSlaStatus('2026-10-31T08:00:00Z', 'REPORTED', Date.parse('2026-11-02T12:00:00Z'));
  assert(slaCritical.slaStatus === 'CRITICAL', 'SLA >= 48 jam status is CRITICAL');

  const slaBreach = calculateSlaStatus('2026-10-29T08:00:00Z', 'REPORTED', Date.parse('2026-11-02T12:00:00Z'));
  assert(slaBreach.slaStatus === 'BREACH', 'SLA >= 72 jam status is BREACH');

  const slaCollected = calculateSlaStatus('2026-10-29T08:00:00Z', 'COLLECTED', Date.parse('2026-11-02T12:00:00Z'));
  assert(slaCollected.slaStatus === 'COLLECTED', 'Collected pickup status is always COLLECTED');

  const excellentPoint = calculateGreenPointsEarned('EXCELLENT', [], true);
  assert(excellentPoint.points === 25, 'Excellent sorting earns 25 points (10 base + 5 cons + 10 quality)');

  const contaminatedPoint = calculateGreenPointsEarned('CONTAMINATED', ['PLASTIC'], true);
  assert(contaminatedPoint.points === 10, 'Contaminated sorting earns 10 points (15 - 5 penalty)');

  const diaperPenalty = calculateGreenPointsEarned('UNSORTED', ['DIAPERS'], false);
  assert(diaperPenalty.points === 0, 'Heavy contamination with diapers floors to 0 points');

  const netWeight = computeNetWeight(1500, 1100);
  assert(netWeight === 400, 'Gross 1500 - Tare 1100 = Net 400kg');

  const marginCalc = computeOfftakerSaleMargin(100, 5400, 3800, 300);
  assert(marginCalc.totalSale === 540000 && marginCalc.margin === 130000, 'Offtaker sale margin calculation is exact');

  const diversion = calculateDiversionRate(1860, 1500, 2100);
  assert(diversion > 60 && diversion < 65, 'Diversion rate calculation correctly divides diverted by total waste');

  // --- 2. INTEGRATION TESTS: DATABASE REPOSITORY & WORKFLOW ---
  console.log('\n📌 2. Integration Tests: Database Repository & Multi-Tenant Operations');
  const repo = new Tps3rDatabaseRepository();

  const newReq = repo.createPickupRequest({
    householdId: 'hh_rt05_01',
    wasteType: 'ORGANIC',
    bagCount: 2,
    estVolumeLiters: 15,
    notes: 'Test pickup',
  });
  assert(newReq.status === 'REPORTED', 'New pickup request created with status REPORTED');
  assert(newReq.householdCode === 'BS-RT05-0183', 'Household code correctly matched');

  // 2.1b Pickup Request Update & Cancel
  const editableReq = repo.createPickupRequest({
    householdId: 'hh_rt05_01',
    wasteType: 'RECYCLABLE',
    bagCount: 1,
    estVolumeLiters: 10,
  });
  const updatedReq = repo.updatePickupRequest(editableReq.id, { bagCount: 4, notes: 'Updated bags' });
  assert(updatedReq.bagCount === 4 && updatedReq.notes === 'Updated bags', 'Pickup request updated when REPORTED');
  const cancelled = repo.cancelPickupRequest(editableReq.id);
  assert(cancelled === true, 'Pickup request cancelled cleanly when REPORTED');

  const verifyResult = repo.verifyAndCompletePickup(newReq.id, 'EXCELLENT', []);
  assert(verifyResult.request.status === 'COLLECTED', 'Pickup successfully verified and marked COLLECTED');
  assert(verifyResult.greenPointsEarned > 0, 'Green points earned on organic completion');

  const depositTx = repo.recordWasteBankDeposit({
    householdId: 'hh_rt03_02',
    materialId: 'mat_pet_clean',
    grossWeightKg: 5.2,
    deductionKg: 0.2,
    notes: 'Test deposit 5kg PET',
  });
  assert(depositTx.netWeightKg === 5.0, 'Bank sampah net weight calculated (5.2 - 0.2 = 5.0kg)');
  assert(depositTx.amountRp === 5.0 * 3800, 'Deposit amount credited exact (5.0 * Rp 3.800 = Rp 19.000)');

  // 2.3b Void Waste Bank Deposit rollback
  const hhBeforeVoid = repo.getHouseholdById('hh_rt03_02')!.bankBalance;
  const matBeforeVoid = repo.getMaterials().find((m) => m.id === 'mat_pet_clean')!.stockKg;
  const voidedTx = repo.voidWasteBankTransaction(depositTx.id, 'Bambang S.');
  const hhAfterVoid = repo.getHouseholdById('hh_rt03_02')!.bankBalance;
  const matAfterVoid = repo.getMaterials().find((m) => m.id === 'mat_pet_clean')!.stockKg;
  assert(voidedTx.voided === true, 'Waste bank transaction marked voided');
  assert(hhAfterVoid === hhBeforeVoid - depositTx.amountRp, 'Void rolls back household bankBalance');
  assert(matAfterVoid === matBeforeVoid - depositTx.netWeightKg, 'Void rolls back material stock');

  const sale = repo.sellMaterialToOfftaker({
    offtakerId: 'off_001',
    materialId: 'mat_pet_clean',
    weightKg: 20,
    salePricePerKg: 5400,
  });
  assert(sale.totalSaleRp === 20 * 5400, 'Material sale registered with correct total');
  assert(sale.marginRp > 0, 'Positive profit margin recorded for TPS 3R');
  assert(repo.getMaterialSales().length >= 1, 'Material sale persisted in materialSales history');

  const truckWeigh = repo.recordTruckWeighing({
    vehiclePlate: 'D 3341 SKM',
    collectorName: 'Budi Santoso',
    routeZone: 'Zona Barat',
    wasteType: 'ORGANIC',
    grossKg: 520,
    tareKg: 210,
  });
  assert(truckWeigh.netKg === 310, 'Truck scale net weight computed: 520 - 210 = 310kg');

  // --- 3. CRUD EXTENSIONS: HOUSEHOLDS, FLEET, MATERIALS, OFFTAKERS, FINANCE, TPS, COMPLAINTS ---
  console.log('\n📌 3. CRUD Extensions: Households, Fleet, Materials, Offtakers, Finance, TPS, Complaints');

  // 3.1 Household CRUD
  const hhNew = repo.createHousehold({
    headName: 'Ibu Nani Suryani',
    phone: '0813-7777-8888',
    address: 'Jl. Kenanga No. 9',
    rt: '02',
    rw: '01',
    type: 'HOUSEHOLD',
    subscriptionPlan: 'RESIDENTIAL',
  });
  assert(hhNew.active === true && hhNew.rt === 'RT 02', 'Household created with formatted RT and active flag');
  const hhEdited = repo.updateHousehold(hhNew.id, { active: false, subscriptionPlan: 'BUSINESS_SMALL' });
  assert(hhEdited.active === false && hhEdited.subscriptionPlan === 'BUSINESS_SMALL', 'Household updated');
  assert(repo.deleteHousehold(hhNew.id) === true, 'Household deleted cleanly');

  // 3.2 Vehicle & Collector CRUD
  const vehNew = repo.createVehicle({
    plateNumber: 'D 9901 SKM',
    name: 'Viar Test Unit',
    type: 'Motor Roda Tiga',
    capacityKg: 450,
    currentLoadKg: 0,
    status: 'AVAILABLE',
    fuelPercent: 100,
    odometerKm: 500,
  });
  assert(vehNew.plateNumber === 'D 9901 SKM', 'Vehicle created');
  const vehUpd = repo.updateVehicle(vehNew.id, { status: 'MAINTENANCE', fuelPercent: 60 });
  assert(vehUpd.status === 'MAINTENANCE' && vehUpd.fuelPercent === 60, 'Vehicle updated');
  assert(repo.deleteVehicle(vehNew.id) === true, 'Vehicle deleted');

  const colNew = repo.createCollector({
    name: 'Dadan Test',
    phone: '0812-0000-1111',
    active: true,
    attendanceStatus: 'PRESENT',
  });
  const colUpd = repo.updateCollector(colNew.id, { attendanceStatus: 'OFF', active: false });
  assert(colUpd.attendanceStatus === 'OFF' && colUpd.active === false, 'Collector updated with OFF attendance');
  assert(repo.deleteCollector(colNew.id) === true, 'Collector deleted');

  // 3.3 Material & Offtaker CRUD
  const matNew = repo.createMaterial({
    code: 'ALU-TEST',
    name: 'Kaleng Aluminium Test',
    category: 'METAL',
    unit: 'kg',
    grade: 'A',
    purchasePricePerKg: 11000,
    sellingPricePerKg: 15000,
    stockKg: 12,
  });
  const matUpd = repo.updateMaterial(matNew.id, { purchasePricePerKg: 12000 });
  assert(matUpd.purchasePricePerKg === 12000, 'Material purchase price updated');
  assert(repo.deleteMaterial(matNew.id) === true, 'Material deleted');

  const offNew = repo.createOfftaker({
    name: 'Pak Roni',
    companyName: 'CV Logam Jaya',
    phone: '0812-1111-2222',
    materialsAccepted: ['METAL'],
    paymentTerm: 'COD',
    contractStatus: 'TRIAL',
  });
  const offUpd = repo.updateOfftaker(offNew.id, { contractStatus: 'ACTIVE' });
  assert(offUpd.contractStatus === 'ACTIVE', 'Offtaker contract status updated');
  assert(repo.deleteOfftaker(offNew.id) === true, 'Offtaker deleted');

  // 3.4 Finance Cashflow & Subscription Payment
  const cfNew = repo.addCashflowEntry({
    type: 'EXPENSE',
    category: 'FUEL_MAINTENANCE',
    title: 'Beli Oli Viar',
    amountRp: 120000,
    date: '2026-11-10',
  });
  const cfUpd = repo.updateCashflowEntry(cfNew.id, { amountRp: 135000 });
  assert(cfUpd.amountRp === 135000, 'Cashflow entry updated');
  assert(repo.deleteCashflowEntry(cfNew.id) === true, 'Cashflow entry deleted');

  const unpaidInv = repo.getSubscriptionInvoices().find((i) => i.status === 'UNPAID');
  assert(!!unpaidInv, 'Seeded unpaid subscription invoice exists');
  if (unpaidInv) {
    const payRes = repo.recordSubscriptionPayment(unpaidInv.householdId, unpaidInv.period, 'Ibu Ratna');
    assert(payRes.invoice.status === 'PAID', 'Subscription invoice marked PAID');
    assert(payRes.cashflowEntry.category === 'SUBSCRIPTION_IURAN', 'Subscription payment creates INCOME cashflow');
  }

  // 3.5 Truck Weighing Edit/Delete, Batch CRUD, Residue Transfer
  const weighUpd = repo.updateTruckWeighing(truckWeigh.id, { grossKg: 620, tareKg: 210 });
  assert(weighUpd.netKg === 410, 'Truck weighing edit recalculates netKg');
  assert(repo.deleteTruckWeighing(truckWeigh.id) === true, 'Truck weighing deleted');

  const batchNew = repo.startProcessingBatch({ method: 'COMPOST_AEROBIC', inputKg: 250, notes: 'Test batch' });
  const batchHarv = repo.harvestProcessingBatch(batchNew.id, 140, 25);
  assert(batchHarv.status === 'HARVESTED' && batchHarv.residueKg === 25, 'Batch harvested with output & residue');
  assert(repo.deleteProcessingBatch(batchNew.id) === true, 'Processing batch deleted');

  const transfer = repo.transferResidueToTpa({
    weightKg: 350,
    vehiclePlate: 'D 9110 SKM',
    destinationTpa: 'TPA Sarimukti',
  });
  assert(transfer.weightKg === 350 && repo.getResidueTransfers().length >= 1, 'Residue transfer to TPA recorded');

  // --- 4. NEGATIVE TESTS: GUARDS & REJECTIONS ---
  console.log('\n📌 4. Negative Tests: Data Integrity & Error Handling');

  try {
    repo.verifyAndCompletePickup(newReq.id, 'GOOD', []);
    assert(false, 'Should throw error when completing already collected request');
  } catch (err: any) {
    assert(err.message.includes('Idempotent'), 'Duplicate pickup completion rejected idempotently');
  }

  const overWithdraw = repo.withdrawBankBalance('hh_rt03_02', 99999999);
  assert(overWithdraw === false, 'Withdrawal exceeding wallet balance is rejected');

  try {
    repo.recordTruckWeighing({
      vehiclePlate: 'D 3341 SKM',
      collectorName: 'Budi Santoso',
      routeZone: 'Zona Barat',
      wasteType: 'ORGANIC',
      grossKg: 100,
      tareKg: 200,
    });
    assert(false, 'Should throw error when Gross < Tare');
  } catch (err: any) {
    assert(err.message.includes('Gross weight tidak boleh'), 'Negative net weight rejected');
  }

  const testKey = 'unique_tx_key_001';
  repo.recordWasteBankDeposit({
    householdId: 'hh_rt03_02',
    materialId: 'mat_cardboard',
    grossWeightKg: 2.0,
    deductionKg: 0,
    idempotencyKey: testKey,
  });
  try {
    repo.recordWasteBankDeposit({
      householdId: 'hh_rt03_02',
      materialId: 'mat_cardboard',
      grossWeightKg: 2.0,
      deductionKg: 0,
      idempotencyKey: testKey,
    });
    assert(false, 'Should reject duplicate idempotency key');
  } catch (err: any) {
    assert(err.message.includes('Idempotency Key detected'), 'Duplicate transaction key rejected');
  }

  // --- 5. E2E BUSINESS FLOW SCENARIOS ---
  console.log('\n📌 5. E2E Scenarios (A, B, C, D)');

  const e2eReqA = repo.createPickupRequest({
    householdId: 'hh_rt05_01',
    wasteType: 'ORGANIC',
    bagCount: 1,
    estVolumeLiters: 10,
  });
  const finishA = repo.verifyAndCompletePickup(e2eReqA.id, 'EXCELLENT', []);
  assert(finishA.request.status === 'COLLECTED' && finishA.greenPointsEarned === 25, 'Scenario A completed with full points');

  const e2eTxB = repo.recordWasteBankDeposit({
    householdId: 'hh_rt03_02',
    materialId: 'mat_cardboard',
    grossWeightKg: 10,
    deductionKg: 0,
  });
  assert(e2eTxB.amountRp === 20000, 'Scenario B bank sampah deposit credited Rp 20.000');

  const failedRequest = repo.createPickupRequest({householdId:'hh_rt05_01',wasteType:'ORGANIC',bagCount:1,estVolumeLiters:10});
  const failC = repo.failPickup(failedRequest.id, 'ACCESS_BLOCKED', 'Pagar digembok');
  assert(failC.request.status === 'FAILED_PICKUP', 'Scenario C status is FAILED_PICKUP');
  assert(failC.ticket.category === 'MISSED_PICKUP', 'Auto-escalation ticket generated');

  const assignedTicket = repo.assignComplaint(failC.ticket.id, 'Asep Supriatna');
  assert(
    assignedTicket.status === 'ASSIGNED' && assignedTicket.assignedStaff === 'Asep Supriatna',
    'Complaint ticket assigned with staff persisted'
  );

  const resolvedTicket = repo.resolveComplaint(
    failC.ticket.id,
    'Petugas mengambil ulang pukul 16:00',
    'Koor Lapangan',
    'Asep Supriatna'
  );
  assert(resolvedTicket.status === 'RESOLVED' && resolvedTicket.assignedStaff === 'Asep Supriatna', 'Scenario D complaint resolved successfully');

  // Audit logs check
  assert(repo.getAuditLogs().length > 10, 'Audit logs recorded for repository mutations');

  console.log('\n======================================================');
  console.log(`🎉 TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('======================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
