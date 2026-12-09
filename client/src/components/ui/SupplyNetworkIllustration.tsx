/**
 * Custom healthcare supply-network SVG illustration depicting multi-facility
 * surplus redistribution, cold-chain protection, and FEFO lot tracking.
 */
export function SupplyNetworkIllustration() {
  return (
    <div className="bg-surface border border-border rounded-lg p-5 shadow-sm">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-navy-700">
          Regional Supply Network
        </span>
      </div>

      <svg
        viewBox="0 0 520 220"
        className="w-full h-auto"
        role="img"
        aria-label="Diagram showing surplus medicine redistribution from Facility B to Facility A"
      >
        <defs>
          <linearGradient id="routeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0F766E" />
            <stop offset="100%" stopColor="#0284C7" />
          </linearGradient>
        </defs>

        {/* Subtle Grid */}
        <rect x="0" y="0" width="520" height="220" rx="8" fill="#F8F7F4" />
        <path d="M0 55 H520 M0 110 H520 M0 165 H520" stroke="#E8E6DF" strokeWidth="1" />
        <path d="M130 0 V220 M260 0 V220 M390 0 V220" stroke="#E8E6DF" strokeWidth="1" />

        {/* Transfer Corridor (Facility B -> Facility A) */}
        <path
          d="M 125 78 Q 260 22 395 78"
          fill="none"
          stroke="url(#routeGrad)"
          strokeWidth="3"
          strokeDasharray="6 5"
        />
        {/* Secondary Link (Facility B -> Facility C) */}
        <path
          d="M 125 92 Q 190 155 260 162"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.5"
          strokeDasharray="4 4"
        />

        {/* Transit Pill */}
        <rect x="205" y="31" width="110" height="24" rx="12" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
        <text x="260" y="47" textAnchor="middle" fontSize="11" fontWeight="600" fill="#0F766E">
          +30u · 24m Transit
        </text>

        {/* Node 1: Facility B (Surplus Donor) */}
        <g transform="translate(30, 52)">
          <rect width="145" height="68" rx="8" fill="#FFFFFF" stroke="#0F766E" strokeWidth="1.5" />
          <circle cx="20" cy="22" r="8" fill="#CCFBF1" />
          <circle cx="20" cy="22" r="4" fill="#0F766E" />
          <text x="35" y="26" fontSize="12" fontWeight="700" fill="#0F1F33">
            Facility B
          </text>
          <text x="14" y="44" fontSize="10.5" fill="#476180">
            Usable: 100 vials
          </text>
          <text x="14" y="58" fontSize="10.5" fontWeight="600" fill="#0F766E">
            Reserve Protected
          </text>
        </g>

        {/* Node 2: Facility A (Shortage Recipient) */}
        <g transform="translate(345, 52)">
          <rect width="145" height="68" rx="8" fill="#FFFFFF" stroke="#B91C1C" strokeWidth="1.5" />
          <circle cx="20" cy="22" r="8" fill="#FEE2E2" />
          <circle cx="20" cy="22" r="4" fill="#B91C1C" />
          <text x="35" y="26" fontSize="12" fontWeight="700" fill="#0F1F33">
            Facility A
          </text>
          <text x="14" y="44" fontSize="10.5" fill="#476180">
            Usable: 5 vials (4d)
          </text>
          <text x="14" y="58" fontSize="10.5" fontWeight="600" fill="#B91C1C">
            Critical Shortage
          </text>
        </g>

        {/* Node 3: Facility C (Balanced Clinic) */}
        <g transform="translate(195, 138)">
          <rect width="135" height="60" rx="8" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
          <circle cx="18" cy="20" r="7" fill="#E2E8F0" />
          <circle cx="18" cy="20" r="3.5" fill="#1A304D" />
          <text x="32" y="24" fontSize="11.5" fontWeight="700" fill="#0F1F33">
            Facility C
          </text>
          <text x="14" y="43" fontSize="10.5" fill="#476180">
            Cold Chain Verified
          </text>
        </g>
      </svg>
    </div>
  );
}
