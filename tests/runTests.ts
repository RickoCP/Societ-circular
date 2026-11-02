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
  computeStopPriorityScore,
  getMarkerColor,
} from '../src/domain/rules';
import { Tps3rDatabaseRepository } from '../src/db/repository';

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
  console.log('🧪 TPS3R Operating System — Automated Test Suite');
  console.log('======================================================\n');

  // --- 1. UNIT TESTS: DOMAIN RULES & CALCULATIONS ---
  console.log('📌 1. Unit Tests: SLA, Scoring & Calculations');

  // 1.1 SLA status tests
  const slaNormal = calculateSlaStatus('2026-11-02T10:00:00Z', 'REPORTED');
  assert(slaNormal.slaStatus === 'NORMAL', 'SLA < 24 jam status is NORMAL');

  const slaWarning = calculateSlaStatus('2026-11-01T08:00:00Z', 'REPORTED');
  assert(slaWarning.slaStatus === 'WARNING', 'SLA >= 24 jam status is WARNING');

  const slaCritical = calculateSlaStatus('2026-10-31T08:00:00Z', 'REPORTED');
  assert(slaCritical.slaStatus === 'CRITICAL', 'SLA >= 48 jam status is CRITICAL');

  const slaBreach = calculateSlaStatus('2026-10-29T08:00:00Z', 'REPORTED');
  assert(slaBreach.slaStatus === 'BREACH', 'SLA >= 72 jam status is BREACH');

  const slaCollected = calculateSlaStatus('2026-10-29T08:00:00Z', 'COLLECTED');
  assert(slaCollected.slaStatus === 'COLLECTED', 'Collected pickup status is always COLLECTED');

  // 1.2 Marker Colors
  const blueColor = getMarkerColor('NORMAL', true);
  assert(blueColor.color === '#3b82f6', 'Normal marker is Blue');

  const redColor = getMarkerColor('BREACH', true);
  assert(redColor.color === '#ef4444', 'SLA Breach marker is Red');

  const grayColor = getMarkerColor('NO_REQUEST', false);
  assert(grayColor.color === '#94a3b8', 'No-request marker is Gray');

  // 1.3 Green Point Organic Formula
  const excellentPoint = calculateGreenPointsEarned('EXCELLENT', [], true);
  assert(excellentPoint.points === 25, 'Excellent sorting earns 25 points (10 base + 5 cons + 10 quality)');

  const contaminatedPoint = calculateGreenPointsEarned('CONTAMINATED', ['PLASTIC'], true);
  assert(contaminatedPoint.points === 10, 'Contaminated sorting earns 10 points (15 - 5 penalty)');

  const diaperPenalty = calculateGreenPointsEarned('UNSORTED', ['DIAPERS'], false);
  assert(diaperPenalty.points === 0, 'Heavy contamination with diapers floors to 0 points');

  // 1.4 Gross - Tare = Net weight math
  const netWeight = computeNetWeight(1500, 1100);
  assert(netWeight === 400, 'Gross 1500 - Tare 1100 = Net 400kg');

  // 1.5 Off-taker sale margin math
  const marginCalc = computeOfftakerSaleMargin(100, 5400, 3800, 300);
  // Total Sale: 100 * 5400 = 540,000. COGS: 100 * (3800 + 300) = 410,000. Margin: 130,000
  assert(marginCalc.totalSale === 540000 && marginCalc.margin === 130000, 'Offtaker sale margin calculation is exact');

  // 1.6 North Star Diversion Rate
  const diversion = calculateDiversionRate(1860, 1500, 2100);
  // (1860 + 1500) / (1860 + 1500 + 2100) = 3360 / 5460 = ~61.5%
  assert(diversion > 60 && diversion < 65, 'Diversion rate calculation correctly divides diverted by total waste');

  // --- 2. INTEGRATION TESTS: DATABASE REPOSITORY & WORKFLOW ---
  console.log('\n📌 2. Integration Tests: Database Repository & Multi-Tenant Operations');
  const repo = new Tps3rDatabaseRepository();

  // 2.1 Create pickup request
  const newReq = repo.createPickupRequest({
    householdId: 'hh_rt05_01',
    wasteType: 'ORGANIC',
    bagCount: 2,
    estVolumeLiters: 15,
    notes: 'Test pickup',
  });
  assert(newReq.status === 'REPORTED', 'New pickup request created with status REPORTED');
  assert(newReq.householdCode === 'BS-RT05-0183', 'Household code correctly matched');

  // 2.2 Verify pickup
  const verifyResult = repo.verifyAndCompletePickup(newReq.id, 'EXCELLENT', []);
  assert(verifyResult.request.status === 'COLLECTED', 'Pickup successfully verified and marked COLLECTED');
  assert(verifyResult.greenPointsEarned > 0, 'Green points earned on organic completion');

  // 2.3 Bank Sampah Deposit
  const depositTx = repo.recordWasteBankDeposit({
    householdId: 'hh_rt03_02',
    materialId: 'mat_pet_clean',
    grossWeightKg: 5.2,
    deductionKg: 0.2, // net 5.0 kg
    notes: 'Test deposit 5kg PET',
  });
  assert(depositTx.netWeightKg === 5.0, 'Bank sampah net weight calculated (5.2 - 0.2 = 5.0kg)');
  assert(depositTx.amountRp === 5.0 * 3800, 'Deposit amount credited exact (5.0 * Rp 3.800 = Rp 19.000)');

  // 2.4 Off-taker sale
  const sale = repo.sellMaterialToOfftaker({
    offtakerId: 'off_001',
    materialId: 'mat_pet_clean',
    weightKg: 20,
    salePricePerKg: 5400,
  });
  assert(sale.totalSaleRp === 20 * 5400, 'Material sale registered with correct total');
  assert(sale.marginRp > 0, 'Positive profit margin recorded for TPS 3R');

  // 2.5 Truck weighing scale
  const truckWeigh = repo.recordTruckWeighing({
    vehiclePlate: 'D 3341 SKM',
    collectorName: 'Budi Santoso',
    routeZone: 'Zona Barat',
    wasteType: 'ORGANIC',
    grossKg: 520,
    tareKg: 210,
  });
  assert(truckWeigh.netKg === 310, 'Truck scale net weight computed: 520 - 210 = 310kg');

  // --- 3. NEGATIVE TESTS: GUARDS & REJECTIONS ---
  console.log('\n📌 3. Negative Tests: Data Integrity & Error Handling');

  // 3.1 Prevent duplicate completion (Idempotency)
  try {
    repo.verifyAndCompletePickup(newReq.id, 'GOOD', []);
    assert(false, 'Should throw error when completing already collected request');
  } catch (err: any) {
    assert(err.message.includes('Idempotent'), 'Duplicate pickup completion rejected idempotently');
  }

  // 3.2 Insufficient balance withdrawal
  const overWithdraw = repo.withdrawBankBalance('hh_rt03_02', 99999999);
  assert(overWithdraw === false, 'Withdrawal exceeding wallet balance is rejected');

  // 3.3 Negative weight rejection
  try {
    repo.recordTruckWeighing({
      vehiclePlate: 'D 3341 SKM',
      collectorName: 'Budi Santoso',
      routeZone: 'Zona Barat',
      wasteType: 'ORGANIC',
      grossKg: 100,
      tareKg: 200, // Gross < Tare
    });
    assert(false, 'Should throw error when Gross < Tare');
  } catch (err: any) {
    assert(err.message.includes('Gross weight tidak boleh'), 'Negative net weight rejected');
  }

  // 3.4 Duplicate idempotency key in Bank Sampah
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

  // --- 4. E2E BUSINESS FLOW SCENARIOS (Pasal 56 & 78) ---
  console.log('\n📌 4. E2E Scenarios (A, B, C, D)');

  // Scenario A: Citizen organic report -> Collector complete -> Points credited
  const e2eReqA = repo.createPickupRequest({
    householdId: 'hh_rt05_01',
    wasteType: 'ORGANIC',
    bagCount: 1,
    estVolumeLiters: 10,
  });
  const finishA = repo.verifyAndCompletePickup(e2eReqA.id, 'EXCELLENT', []);
  assert(finishA.request.status === 'COLLECTED' && finishA.greenPointsEarned === 25, 'Scenario A completed with full points');

  // Scenario B: Recyclable setoran -> Bank balance -> Offtaker sale
  const e2eTxB = repo.recordWasteBankDeposit({
    householdId: 'hh_rt03_02',
    materialId: 'mat_cardboard',
    grossWeightKg: 10,
    deductionKg: 0,
  });
  assert(e2eTxB.amountRp === 20000, 'Scenario B bank sampah deposit credited Rp 20.000');

  // Scenario C: SLA Overdue & auto-ticket on failure
  const failC = repo.failPickup(e2eReqA.id, 'ACCESS_BLOCKED', 'Pagar digembok');
  assert(failC.request.status === 'FAILED_PICKUP', 'Scenario C status is FAILED_PICKUP');
  assert(failC.ticket.category === 'MISSED_PICKUP', 'Auto-escalation ticket generated');

  // Scenario D: Complaint resolution
  const resolvedTicket = repo.resolveComplaint(failC.ticket.id, 'Petugas mengambil ulang pukul 16:00');
  assert(resolvedTicket.status === 'RESOLVED', 'Scenario D complaint resolved successfully');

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
