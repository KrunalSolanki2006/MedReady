# MedRelay — Algorithm Specification

All intelligence algorithms execute exclusively in backend domain services (`server/src/services/`), never in React components or Express controllers.

## 1. Usable Stock & Effective Supply

For any `(facilityId, medicineId)` at evaluation time $t$:
- **Lot Usable Quantity**:
  $$\text{usable}(lot) = \max(0, \text{currentQuantity} - \text{reservedQuantity} - \text{quarantinedQuantity})$$
  for lots where `status === 'available'` and `expiryDate > t`.
- **Facility Usable Stock**:
  $$S_{\text{usable}} = \sum \text{usable}(lot)$$
- **Inbound Within Lead Time**:
  $$S_{\text{inbound}} = \sum \text{expectedQuantity}$$
  for `InboundShipment` records with `status` in `['scheduled', 'in_transit', 'arrived']` and `expectedArrivalDate <= t + leadTimeDays`.

## 2. Weighted Daily Demand & Stockout Prediction

To balance recent demand surges against baseline stability while dampening single-day anomalies (`isOutlier = true` excluded or capped):
- $\bar{D}_{7}$: 7-day average daily dispensed quantity
- $\bar{D}_{30}$: 30-day average daily dispensed quantity
- **Weighted Daily Demand**:
  $$D_{w} = 0.65 \cdot \bar{D}_{7} + 0.35 \cdot \bar{D}_{30}$$
- **Days of Cover (DoC)**:
  $$\text{DoC} = \begin{cases} \frac{S_{\text{usable}}}{D_{w}} & \text{if } D_{w} > 0 \\ \infty \text{ (capped at 365)} & \text{if } D_{w} = 0 \end{cases}$$
- **Predicted Stockout Date**:
  $$t_{\text{stockout}} = t + \lfloor \text{DoC} \rfloor \text{ days}$$
- **Risk Classification** (relative to `medicine.reorderConfig`):
  - `critical`: $\text{DoC} \le \text{safetyStockDays}$ or $S_{\text{usable}} = 0$
  - `high`: $\text{safetyStockDays} < \text{DoC} \le \text{reorderPointDays}$
  - `moderate`: $\text{reorderPointDays} < \text{DoC} \le \text{reorderPointDays} + \text{leadTimeDays}$
  - `low` / `healthy`: above threshold

Every `ForecastSnapshot` records human-readable `primaryDrivers` (e.g., `"7d demand (+34% vs 30d baseline)"`, `"250 units quarantined"`, `"No inbound shipment within 5-day lead time"`).

## 3. Expiry Intelligence

For each available lot with `expiryDate` in the evaluation horizon (e.g., 30, 60, 90 days):
- **Days to Expiry**: $d_{\text{exp}} = \max(0, \lfloor (\text{expiryDate} - t) / 1\text{ day} \rfloor)$
- **Projected Consumable Before Expiry** (FEFO order across earlier-expiring lots):
  $$C_{\text{proj}} = \max(0, D_{w} \cdot d_{\text{exp}} - Q_{\text{earlier\_lots}})$$
- **Projected Waste Quantity**:
  $$W_{\text{proj}} = \max(0, \text{usable}(lot) - C_{\text{proj}})$$
- **Value at Risk**: $W_{\text{proj}} \times \text{unitCostUsd}$

Lots with $W_{\text{proj}} > 0$ are prioritized candidates for outbound redistribution.

## 4. Smart Redistribution (Donor-Safe Matching)

For a recipient facility $R$ with deficit ($D_{\text{target}} = \text{targetStockDays} \cdot D_{w,R} - S_{\text{usable},R} - S_{\text{inbound},R} > 0$):
1. **Donor Eligibility**:
   - `facility.operatingStatus === 'operational'`
   - `facility.supportedStorage` includes `medicine.storageRequirement`
   - **Donor Safety Floor**: Donor $F$ must retain at least `safetyStockDays + bufferDays` (e.g., `safetyStockDays + 5`) after transfer:
     $$\text{surplus}(F) = \max\left(0, S_{\text{usable},F} - (\text{safetyStockDays} + 5) \cdot D_{w,F}\right)$$
   - Donor post-transfer DoC must never drop into `critical` or `high` risk.
2. **Transit Feasibility** (via Google Maps Routes API):
   - Compute driving distance and `estimatedTransitMinutes`.
   - Transfer must arrive before recipient's `predictedStockoutDate` (and within cold-chain transit limits if `cold_chain_2_to_8c` or `frozen_minus_20c`).
3. **FEFO Lot Allocation**:
   - Select donor lots with shortest remaining shelf life that still exceed `transitTime + 7 days` at recipient.
4. **Feasibility Score (0–100)**:
   - Weighted composite of: recipient urgency relief, donor post-transfer DoC margin, transit time efficiency, and expiry-waste rescue bonus.

## 5. Procurement Intelligence (Post-Redistribution Net Shortfall)

Procurement is computed **after** accounting for approved/feasible redistributions ($Q_{\text{transfer}}$) and scheduled inbound shipments ($S_{\text{inbound}}$):
$$\text{NetShortfall} = \max\left(0, \text{targetStockDays} \cdot D_{w} - (S_{\text{usable}} + S_{\text{inbound}} + Q_{\text{transfer}})\right)$$
If $\text{NetShortfall} > 0$:
$$\text{RecommendedOrderQty} = \max(\text{NetShortfall}, \text{minOrderQuantity})$$
$$\text{OrderByDate} = t_{\text{stockout}} - \text{supplier.averageLeadTimeDays}$$
