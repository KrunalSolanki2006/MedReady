# MedRelay — Hackathon Live Demonstration Script

## Pre-Demo Preparation
1. Ensure MongoDB is running and seeded:
   ```bash
   npm run seed -w @medrelay/server
   DEMO_SEED_PASSWORD="Demo!Password123" npm run seed:auth -w @medrelay/server
   ```
2. Start the monorepo: `npm run dev` (Frontend `http://localhost:5173`, API `http://localhost:8080`).

## 5-Minute Judge Walkthrough: Medicine X Stockout Prevention

1. **Sign In**: Open `http://localhost:5173`, click **Sign In**, and authenticate as `network.admin@medrelay-sim.local` (`Demo!Password123`).
2. **Command Center**: Show the 6 live KPIs—highlight **Critical & High Shortages** and **Transferable Surplus**.
3. **Stockout Intelligence**: Click into **Stockout Intelligence** and select **Medicine X (Ceftriaxone 1g)** at **Facility A**:
   - Point out **5 usable units**, **1.25/day** weighted demand, **4 days of cover**, and the 30-day FEFO projection chart.
4. **Facility Network**: Open **Facility Network** to show the OpenStreetMap topology, Facility A (red shortage node), Facility B (teal donor node), and schematic transfer corridor.
5. **Smart Redistribution**: Open **Smart Redistribution**:
   - Show Facility B's match: it has **100 units**, skips the **3-day expiring batch** (`MX-B-TOO-SHORT`), allocates the **25-day near-expiry batch** (`MX-B-NEAR-EXP`) via FEFO, and protects Facility B's safety reserve.
   - Also scroll to **Rejected Donor Candidates** to show **Heparin** at Facility B being rejected because transferring would violate its safety-reserve floor.
   - Click **Submit for Approval** to create a `TransferProposal` (stock is not mutated yet).
6. **AI Decision Center**: Open **AI Decision Center** to show the deterministic `WHAT / WHY / IMPACT / ACTION / EVIDENCE` card and generate a grounded Gemini structured explanation.
7. **Approval Workspace & Audit**: Open **Approval Workspace**, click **Approve** (reserving donor batch stock atomically), then **Mark Fulfilled** (crediting Facility A), and inspect the immutable record in **Audit & Settings**.
