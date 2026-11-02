# Database Schema & Entity Relationship Diagram (ERD)

## 1. Entity Relationship Overview
Setiap entitas mengimplementasikan `tenant_id` untuk kesiapan multi-tenant dari tingkat TPS3R tunggal hingga platform agregator daerah.

```mermaid
erDiagram
    TENANT ||--o{ ORGANIZATION : owns
    ORGANIZATION ||--o{ TPS3R : manages
    ORGANIZATION ||--o{ VILLAGE : covers
    VILLAGE ||--o{ RW : contains
    RW ||--o{ RT : contains
    RT ||--o{ HOUSEHOLD : registers
    HOUSEHOLD ||--o{ PICKUP_REQUEST : requests
    HOUSEHOLD ||--o{ WASTE_BANK_ACCOUNT : owns
    HOUSEHOLD ||--o{ GREEN_POINT_ACCOUNT : owns

    VEHICLE ||--o{ ROUTE : assigned_to
    COLLECTOR ||--o{ ROUTE : drives
    ROUTE ||--o{ ROUTE_STOP : includes
    ROUTE_STOP ||--|| PICKUP_REQUEST : services

    PICKUP_REQUEST ||--o| PICKUP_RECORD : completes
    PICKUP_RECORD ||--o| PICKUP_QUALITY : assesses
    PICKUP_RECORD ||--o| PICKUP_ISSUE : logs_failure

    ROUTE ||--o{ TPS_DELIVERY : delivers
    TPS_DELIVERY ||--o{ WEIGHING_RECORD : measures
    TPS_DELIVERY ||--o{ PROCESSING_BATCH : feeds

    PROCESSING_BATCH ||--o{ INVENTORY_MOVEMENT : produces
    INVENTORY_ITEM ||--o{ INVENTORY_MOVEMENT : tracks
    INVENTORY_ITEM ||--o{ MATERIAL_SALE : sold_in
    OFFTAKER ||--o{ MATERIAL_SALE : buys

    WASTE_BANK_ACCOUNT ||--o{ WASTE_BANK_TRANSACTION : records
    GREEN_POINT_ACCOUNT ||--o{ GREEN_POINT_TRANSACTION : records
    GREEN_POINT_ACCOUNT ||--o{ REWARD_REDEMPTION : redeems

    HOUSEHOLD ||--o{ COMPLAINT_TICKET : files
    HOUSEHOLD ||--o{ INVOICE : billed
```

## 2. Core Entities Definition

### A. Geografis & Master Wilayah
1. **Tenant**: `id`, `name`, `code`, `tier`, `created_at`
2. **Organization**: `id`, `tenant_id`, `name`, `type` (Desa, KSM, Swasta)
3. **TPS3R**: `id`, `organization_id`, `name`, `code`, `capacity_kg_day`, `lat`, `lng`
4. **Village**: `id`, `organization_id`, `name`, `district_name`
5. **RW**: `id`, `village_id`, `rw_number`, `leader_name`
6. **RT**: `id`, `rw_id`, `rt_number`, `leader_name`
7. **Household**: `id`, `rt_id`, `code` (`BS-RT05-0183`), `head_name`, `phone`, `members_count`, `address`, `lat`, `lng`, `waste_score`, `tier`, `active`

### B. Operasional Penjemputan & Armada
8. **Vehicle**: `id`, `tps_id`, `plate_number`, `type` (Motor Tiga Roda, Pick-up, Dump Truck), `capacity_kg`, `status` (`AVAILABLE`, `ON_ROUTE`, `FULL`, `MAINTENANCE`)
9. **Collector**: `id`, `user_id`, `tps_id`, `name`, `phone`, `license_number`, `rating`, `active_route_id`
10. **PickupRequest**: `id`, `household_id`, `waste_type` (`ORGANIC`, `RECYCLABLE`, `RESIDUE`, `B3`), `bag_count`, `est_volume_liters`, `status`, `sla_deadline`, `created_at`, `photo_url`
11. **Route**: `id`, `tps_id`, `vehicle_id`, `collector_id`, `name`, `zone`, `status`, `scheduled_date`, `total_stops`, `completed_stops`
12. **RouteStop**: `id`, `route_id`, `household_id`, `pickup_request_id`, `sequence`, `status`, `arrival_time`, `completed_time`
13. **PickupRecord**: `id`, `request_id`, `collector_id`, `household_id`, `timestamp`, `lat`, `lng`, `waste_type`, `bag_count`, `geofence_verified`
14. **PickupQuality**: `id`, `pickup_record_id`, `rating` (`EXCELLENT`, `GOOD`, `CONTAMINATED`, `UNSORTED`), `contamination_types` (`PLASTIC`, `DIAPERS`, `GLASS`, `HAZARDOUS`), `feedback_sent`
15. **PickupIssue**: `id`, `pickup_request_id`, `reason_code` (`NOT_FOUND`, `NOT_SORTED`, `ACCESS_BLOCKED`, `VEHICLE_FULL`, `ROAD_OBSTACLE`), `notes`, `photo_url`

### C. Pengolahan di TPS 3R & Inventori
16. **TpsDelivery**: `id`, `route_id`, `tps_id`, `delivered_at`, `vehicle_id`, `collector_id`
17. **WeighingRecord**: `id`, `delivery_id`, `gross_kg`, `tare_kg`, `net_kg`, `waste_type`, `weighed_by`
18. **ProcessingBatch**: `id`, `tps_id`, `batch_code`, `method` (`COMPOST_AEROBIC`, `MAGGOT_BSF`, `SHREDDING`, `RESIDUE_BALING`), `input_kg`, `output_kg`, `loss_or_residue_kg`, `start_date`, `finish_date`, `status`
19. **InventoryItem**: `id`, `tps_id`, `material_code`, `category`, `name`, `current_stock_kg`, `min_threshold_kg`, `location_bin`, `avg_purchase_price`, `est_sales_price`
20. **InventoryMovement**: `id`, `inventory_item_id`, `type` (`IN_SORTING`, `IN_PROCESSING`, `OUT_SALE`, `OUT_RESIDUE_TPA`), `qty_kg`, `reference_id`, `timestamp`

### D. Bank Sampah & Green Point
21. **WasteMaterial**: `id`, `code`, `name`, `category`, `unit`, `grade`, `purchase_price_per_unit`, `selling_price_per_unit`, `active`
22. **MaterialPriceHistory**: `id`, `material_id`, `old_purchase_price`, `new_purchase_price`, `old_selling_price`, `new_selling_price`, `effective_date`, `updated_by`
23. **WasteBankAccount**: `id`, `household_id`, `account_no`, `current_balance`, `total_deposited_kg`, `total_earned_rp`
24. **WasteBankTransaction**: `id`, `account_id`, `material_id`, `weight_kg`, `unit_price`, `deduction_rp`, `net_amount_rp`, `type` (`DEPOSIT`, `WITHDRAWAL`), `operator_id`
25. **GreenPointAccount**: `id`, `household_id`, `total_points`, `current_points`, `level` (`BRONZE`, `SILVER`, `GOLD`, `CHAMPION`)
26. **GreenPointTransaction**: `id`, `account_id`, `points_change`, `reason` (`ORGANIC_PICKUP`, `CONSISTENCY_BONUS`, `CONTAMINATION_PENALTY`, `REWARD_REDEMPTION`)
27. **RewardItem**: `id`, `name`, `category` (`SEED`, `FERTILIZER`, `GARDEN_KIT`), `points_required`, `stock_qty`, `image_url`
28. **RewardRedemption**: `id`, `account_id`, `reward_id`, `points_spent`, `status` (`ORDERED`, `READY_FOR_PICKUP`, `COLLECTED`)

### E. Penjualan Off-taker & Keuangan
29. **Offtaker**: `id`, `name`, `company`, `phone`, `materials_accepted`, `contract_status`, `payment_terms`
30. **MaterialSale**: `id`, `offtaker_id`, `material_id`, `qty_kg`, `sale_price_per_kg`, `total_sale_rp`, `cogs_rp`, `margin_rp`, `transaction_date`
31. **SubscriptionPlan**: `id`, `name` (`Residential`, `Small Business`, `Restaurant`, `Large Business`), `monthly_fee_rp`
32. **HouseholdInvoice**: `id`, `household_id`, `period_month_year`, `amount_rp`, `due_date`, `paid_at`, `status` (`PENDING`, `PAID`, `OVERDUE`)
33. **CashflowLedger**: `id`, `tps_id`, `category` (`INCOME_SUBSCRIPTION`, `INCOME_OFFTAKER`, `EXPENSE_SALARY`, `EXPENSE_FUEL`, `EXPENSE_MAINTENANCE`), `amount_rp`, `type` (`IN`, `OUT`), `notes`

### F. Keluhan, Audit, & Sistem
34. **ComplaintTicket**: `id`, `ticket_no` (`WASTE-YYYYMMDD-XXXX`), `household_id`, `category` (`MISSED_PICKUP`, `LATE_PICKUP`, `SPILLAGE`, `STAFF_CONDUCT`, `ODOR`), `status` (`OPEN`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`), `assigned_to`
35. **AuditLog**: `id`, `user_id`, `entity_type`, `entity_id`, `action`, `before_state_json`, `after_state_json`, `timestamp`, `ip_address`
