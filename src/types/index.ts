/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type UserRole =
  | 'SUPER_ADMIN'
  | 'VILLAGE_ADMIN'
  | 'TPS_MANAGER'
  | 'FIELD_COORDINATOR'
  | 'COLLECTOR'
  | 'TPS_OPERATOR'
  | 'WASTE_BANK_OPERATOR'
  | 'TREASURER'
  | 'CITIZEN'
  | 'BUSINESS_PARTNER';

export type WasteType = 'ORGANIC' | 'RECYCLABLE' | 'RESIDUE' | 'B3_SPECIAL';

export type PickupStatus =
  | 'REPORTED'
  | 'SCHEDULED'
  | 'ASSIGNED'
  | 'ON_ROUTE'
  | 'ARRIVED'
  | 'COLLECTED'
  | 'DELIVERED_TO_TPS'
  | 'WEIGHED'
  | 'PROCESSED'
  | 'FAILED_PICKUP'
  | 'CANCELLED'
  | 'RESCHEDULED';

export type SlaStatus = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'BREACH' | 'FAILED' | 'COLLECTED' | 'NO_REQUEST';

export type SortingRating = 'EXCELLENT' | 'GOOD' | 'CONTAMINATED' | 'UNSORTED';

export type ContaminationType = 'PLASTIC' | 'DIAPERS' | 'GLASS' | 'METAL' | 'HAZARDOUS' | 'OTHER';

export type FailedReason =
  | 'NOT_FOUND'
  | 'NOT_PUT_OUT'
  | 'UNSORTED'
  | 'ACCESS_BLOCKED'
  | 'VEHICLE_FULL'
  | 'VEHICLE_BROKEN'
  | 'ROAD_IMPASSABLE'
  | 'HAZARDOUS_CONDITION'
  | 'OTHER';

export type VehicleStatus = 'AVAILABLE' | 'ASSIGNED' | 'ON_ROUTE' | 'FULL' | 'MAINTENANCE' | 'BROKEN';

export type ProcessingMethod = 'COMPOST_AEROBIC' | 'MAGGOT_BSF' | 'SHREDDING' | 'RESIDUE_BALING';

export type TicketStatus = 'OPEN' | 'ASSIGNED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED';

export type SubscriptionType = 'RESIDENTIAL' | 'BUSINESS_SMALL' | 'BUSINESS_MEDIUM' | 'BUSINESS_LARGE';

export interface UserSession {
  id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  rt?: string;
  rw?: string;
  role: UserRole;
  roleLabel: string;
  avatar: string;
  organizationId: string;
  tpsId?: string;
  householdId?: string;
}

export interface Household {
  id: string;
  code: string; // e.g., 'BS-RT05-0183'
  headName: string;
  phone: string;
  membersCount: number;
  address: string;
  village: string;
  rw: string;
  rt: string;
  zone: string;
  lat: number;
  lng: number;
  type: 'HOUSEHOLD' | 'BUSINESS';
  businessName?: string;
  subscriptionPlan: SubscriptionType;
  wasteScore: number; // 0 - 100
  tier: 'BRONZE' | 'SILVER' | 'GOLD' | 'CHAMPION';
  active: boolean;
  bankBalance: number;
  greenPoints: number;
  currentPickupRequestId?: string;
}

export interface PickupRequest {
  id: string;
  householdId: string;
  householdCode: string;
  headName: string;
  address: string;
  rt: string;
  rw: string;
  lat: number;
  lng: number;
  wasteType: WasteType;
  bagCount: number;
  estVolumeLiters: number;
  photoUrl?: string;
  notes?: string;
  status: PickupStatus;
  reportedAt: string; // ISO
  scheduledDate: string;
  slaDeadline: string; // ISO
  ageHours: number;
  slaStatus: SlaStatus;
  assignedCollectorId?: string;
  assignedVehicleId?: string;
  assignedRouteId?: string;
  collectedAt?: string;
  sortingRating?: SortingRating;
  contaminations?: ContaminationType[];
  failedReason?: FailedReason;
  failedNotes?: string;
}

export interface RouteStop {
  id: string;
  routeId: string;
  householdId: string;
  pickupRequestId: string;
  sequence: number;
  status: 'PENDING' | 'ARRIVED' | 'COMPLETED' | 'FAILED';
  householdCode: string;
  headName: string;
  address: string;
  wasteType: WasteType;
  bagCount: number;
  lat: number;
  lng: number;
  notes?: string;
  priorityScore: number;
}

export interface Route {
  id: string;
  tpsId: string;
  name: string;
  zone: string;
  wasteType: WasteType;
  collectorId: string;
  collectorName: string;
  vehicleId: string;
  vehiclePlate: string;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED';
  date: string;
  totalStops: number;
  completedStops: number;
  stops: RouteStop[];
  estDistanceKm: number;
  distanceEstimateType?: 'STRAIGHT_LINE'|'UNAVAILABLE'|'ROAD';
  roadDurationSeconds?:number;
  roadPlannedAt?:string;
  estimatedLoadKg?:number;
  remainingCapacityKg?:number;
  capacityAssessment?:'UNESTIMATED'|'ESTIMATED_WITHIN_LIMIT';
}

export interface Vehicle {
  id: string;
  tpsId: string;
  plateNumber: string;
  name: string;
  type: 'Motor Roda Tiga' | 'Pick-up' | 'Dump Truck';
  capacityKg: number;
  currentLoadKg: number;
  status: VehicleStatus;
  driverName?: string;
  fuelPercent: number;
  odometerKm: number;
  lat: number;
  lng: number;
}

export interface Collector {
  id: string;
  name: string;
  phone: string;
  tpsId: string;
  vehicleId?: string;
  rating: number;
  active: boolean;
  activeRouteId?: string;
  completedTodayCount: number;
  attendanceStatus: 'PRESENT' | 'ON_DUTY' | 'LEAVE' | 'OFF';
}

export interface WasteMaterial {
  id: string;
  code: string;
  name: string;
  category: 'PLASTIC' | 'PAPER' | 'METAL' | 'GLASS' | 'ORGANIC_PROCESSED' | 'OTHER';
  unit: string;
  grade: string;
  purchasePricePerKg: number;
  sellingPricePerKg: number;
  effectiveDate: string;
  stockKg: number;
}

export interface WasteBankTransaction {
  id: string;
  householdId: string;
  householdCode: string;
  householdName: string;
  materialId: string;
  materialName: string;
  grossWeightKg: number;
  deductionKg: number;
  netWeightKg: number;
  unitPrice: number;
  amountRp: number;
  type: 'DEPOSIT' | 'WITHDRAWAL';
  timestamp: string;
  operatorName: string;
  notes?: string;
  voided?: boolean;
  voidedAt?: string;
  voidedBy?: string;
}

export interface GreenPointTransaction {
  id: string;
  householdId: string;
  householdCode: string;
  householdName: string;
  pointsChange: number;
  balanceAfter: number;
  reason: string;
  timestamp: string;
  relatedRequestId?: string;
  sourceOrigin?: 'REGULAR' | 'SPONSORED';
  programId?: string;
  sourceActivityId?: string;
}

export interface RewardCatalogItem {
  id: string;
  name: string;
  category: 'SEED' | 'FERTILIZER' | 'GARDEN_KIT' | 'GROCERY';
  pointsRequired: number;
  stock: number;
  description: string;
  imageUrl: string;
}

export interface RewardRedemption {
  id: string;
  householdId: string;
  householdName: string;
  rewardId: string;
  rewardName: string;
  pointsSpent: number;
  status: 'PENDING' | 'READY_FOR_PICKUP' | 'COLLECTED' | 'CANCELLED';
  timestamp: string;
  cancelledAt?:string;
  cancellationReason?:string;
  partnerCode?: string;
  externalRef?: string;
  exchangeStatus?: string;
}

export interface Offtaker {
  id: string;
  name: string;
  companyName: string;
  phone: string;
  materialsAccepted: string[];
  paymentTerm: string;
  contractStatus: 'ACTIVE' | 'EXPIRED' | 'TRIAL';
}

export interface MaterialSale {
  paymentStatus?: 'PAID' | 'UNPAID';
  paidAt?: string;
  paymentReference?: string;
  allocations?: {sourceId:string;weightKg:number;costRp?:number}[];
  id: string;
  offtakerId: string;
  offtakerName: string;
  materialId: string;
  materialName: string;
  weightKg: number;
  salePricePerKg: number;
  totalSaleRp: number;
  cogsRp: number;
  marginRp: number;
  transactionDate: string;
  recordedAt?:string;
  recordedBy: string;
}

export interface ProcessingBatch {
  sourceWeighingId?: string;
  sourceInputs?: Array<{ weighingId: string; inputKg: number; quantityGram?: string }>;
  id: string;
  code: string;
  method: ProcessingMethod;
  inputKg: number;
  outputKg: number;
  residueKg: number;
  startDate: string;
  estimatedFinishDate: string;
  actualHarvestedAt?: string;
  status: 'IN_PROCESS' | 'MATURED' | 'HARVESTED';
  notes: string;
}

export interface InventoryItem {
  id: string;
  tpsId: string;
  materialCode: string;
  category: 'PLASTIC' | 'PAPER' | 'METAL' | 'GLASS' | 'ORGANIC_PROCESSED' | 'OTHER';
  name: string;
  currentStockKg: number;
  minThresholdKg: number;
  locationBin: string;
  avgPurchasePrice: number;
  estSalesPrice: number;
}

export interface WeighingRecord {
  routeId?: string;
  sourceType?:'ROUTE'|'MANUAL_INTAKE';
  capacityExceeded?:boolean;
  capacityAtDispatchKg?:number;
  id: string;
  tpsId: string;
  facilityId?: string;
  externalTicketRef?: string;
  vehiclePlate: string;
  collectorName: string;
  routeZone: string;
  wasteType: WasteType;
  grossKg: number;
  tareKg: number;
  netKg: number;
  weighedAt: string;
  operatorName: string;
}

export interface ComplaintTicket {
  id: string;
  ticketNo: string; // e.g. WASTE-20261102-0041
  householdId: string;
  householdName: string;
  householdAddress: string;
  phone: string;
  category: 'MISSED_PICKUP' | 'LATE_PICKUP' | 'SPILLAGE' | 'STAFF_CONDUCT' | 'ODOR' | 'SYSTEM_AUTO_SLA';
  description: string;
  status: TicketStatus;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'EMERGENCY';
  createdAt: string;
  assignedStaff?: string;
  resolutionNotes?: string;
  resolvedAt?: string;
}

export interface CashflowEntry {
  id: string;
  reversalOf?:string;
  reversalReason?:string;
  type: 'INCOME' | 'EXPENSE';
  category:
    | 'BANK_WITHDRAWAL'
    | 'BANK_WITHDRAWAL_REVERSAL'
    | 'SUBSCRIPTION_IURAN'
    | 'RECYCLABLE_SALE'
    | 'COMPOST_SALE'
    | 'MAGGOT_SALE'
    | 'SALARY'
    | 'FUEL_MAINTENANCE'
    | 'ELECTRICITY_UTILITY'
    | 'OPERATIONAL_OTHER'
    | 'CARBON_SALE_RECEIPT'
    | 'CARBON_PROJECT_COST'
    | 'CARBON_VERIFICATION_COST'
    | 'CARBON_EXCHANGE_FEE'
    | 'CARBON_BENEFIT_PAYOUT'
    | 'CARBON_REFUND_REVERSAL';
  title: string;
  amountRp: number;
  date: string;
  referenceNo?: string;
}

export interface AuditLog {
  id: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  targetEntity: string;
  details: string;
  timestamp: string;
}

export interface SubscriptionInvoice {
  id: string;
  invoiceNo: string;
  householdId: string;
  householdCode: string;
  headName: string;
  rt: string;
  rw: string;
  plan: SubscriptionType;
  period: string;
  amountRp: number;
  status: 'PAID' | 'UNPAID';
  paidAt?: string;
  recordedBy?: string;
}

export interface ResidueTransfer {
  allocations?: {sourceId:string;weightKg:number;costRp?:number}[];
  id: string;
  weightKg: number;
  vehiclePlate: string;
  destinationTpa: string;
  transferredAt: string;
  operatorName: string;
  notes?: string;
}

export interface RegisteredUser extends UserSession {
  password?: string;
  createdAt: string;
}

export interface PriceChange {
 id:string; materialId:string; materialName:string; oldPurchasePricePerKg:number;oldSellingPricePerKg:number;purchasePricePerKg:number;sellingPricePerKg:number;reason:string;
 status:'PENDING'|'APPROVED'|'REJECTED';proposedBy:string;proposedByName:string;proposedAt:string;decidedBy?:string;decidedByName?:string;decidedAt?:string;decisionNotes?:string;
}
export interface MaintenanceRecord {id:string;vehicleId:string;vehiclePlate:string;scheduledDate:string;description:string;status:'PLANNED'|'IN_PROGRESS'|'COMPLETED';createdAt:string;completedAt?:string;notes?:string}
export interface SafetyCheck {id:string;collectorId:string;collectorName:string;gloves:boolean;mask:boolean;boots:boolean;vest:boolean;tools:boolean;notes:string;passed:boolean;checkedAt:string;checkedBy:string}

export interface PickupEvidence {
 id:string;pickupId:string;householdId:string;actorId:string;actorName:string;
 capturedAt:string;receivedAt:string;latitude?:number;longitude?:number;accuracyMeters?:number;
 photoJpeg?:string;notes:string;
}

export interface RewardStockMovement {id:string;rewardId:string;rewardName:string;delta:number;stockAfter:number;kind:'OPENING'|'RESTOCK'|'REDEEM'|'REFUND';redemptionId?:string;reason:string;actorName:string;timestamp:string}

export interface OpeningBalanceReview {id:string;householdId:string;householdName:string;bankRp:number;points:number;reference:string;reason:string;status:'PENDING'|'APPROVED'|'REJECTED';proposedBy:string;proposedAt:string;decidedBy?:string;decidedAt?:string;decisionNotes?:string}

export interface RewardOpeningReview {id:string;rewardId:string;rewardName:string;openingStock:number;reference:string;reason:string;status:'PENDING'|'APPROVED'|'REJECTED';proposedBy:string;proposedAt:string;decidedBy?:string;decidedAt?:string;decisionNotes?:string}

export interface HistoricalLedgerReview {id:string;kind:'FIFO'|'SALE'|'INVOICE'|'WITHDRAWAL'|'WITHDRAWAL_REVERSAL';targetId:string;reference:string;reason:string;fingerprint:string;status:'PENDING'|'APPROVED'|'REJECTED';proposedBy:string;proposedAt:string;decidedBy?:string;decidedAt?:string;decisionNotes?:string}
export interface FleetPosition {id:string;vehicleId:string;routeId:string;collectorId:string;actorId:string;lat:number;lng:number;accuracyMeters:number;capturedAt:string;receivedAt:string}
