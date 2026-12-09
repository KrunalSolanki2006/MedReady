import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BarChart3,
  Bell,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Pill,
  Plug,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ROLE_LABELS, type Permission } from '@medrelay/shared';
import { CommandPalette } from '../components/navigation/CommandPalette';
import { useAuth } from '../features/auth/AuthContext';
import { useDashboardSummary, useFacilities, useSystemHealth } from '../hooks/useMedRelayQueries';

export interface LayoutOutletContext {
  selectedFacilityId: string;
  setSelectedFacilityId: (id: string) => void;
}

interface NavItem {
  to: string;
  label: string;
  icon: typeof LayoutDashboard;
  end?: boolean;
  permission?: Permission;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Main Workspace',
    items: [
      { to: '/', label: 'Command Center', icon: LayoutDashboard, end: true },
      { to: '/facilities', label: 'Facility Network', icon: Building2 },
    ],
  },
  {
    title: 'Inventory',
    items: [
      { to: '/inventory', label: 'Medicine Inventory', icon: Pill },
      { to: '/stockout-intelligence', label: 'Stockout Intelligence', icon: AlertTriangle },
      { to: '/expiry-intelligence', label: 'Expiry Intelligence', icon: Clock },
    ],
  },
  {
    title: 'Supply Operations',
    items: [
      { to: '/redistribution', label: 'Smart Redistribution', icon: ArrowLeftRight },
      { to: '/procurement', label: 'Procurement Intelligence', icon: ShoppingCart },
      { to: '/approvals', label: 'Transfer Approvals', icon: CheckSquare },
    ],
  },
  {
    title: 'Intelligence',
    items: [
      { to: '/ai-decisions', label: 'AI Decision Center', icon: Sparkles },
      { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Administration',
    items: [
      { to: '/users', label: 'User Management', icon: Users, permission: 'user:manage' },
      { to: '/audit-logs', label: 'Audit Logs', icon: FileText, permission: 'audit:read' },
      { to: '/integrations', label: 'System Integrations', icon: Plug },
      { to: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const ROUTE_TITLES: Record<string, string> = {
  '/': 'Command Center',
  '/facilities': 'Facility Network',
  '/inventory': 'Medicine Inventory',
  '/stockout-intelligence': 'Stockout Intelligence',
  '/expiry-intelligence': 'Expiry Intelligence',
  '/redistribution': 'Smart Redistribution',
  '/procurement': 'Procurement Intelligence',
  '/approvals': 'Transfer Approvals',
  '/ai-decisions': 'AI Decision Center',
  '/reports': 'Reports & Analytics',
  '/users': 'User Management',
  '/audit-logs': 'Audit Logs',
  '/integrations': 'System Integrations',
  '/settings': 'Settings',
  '/profile': 'Profile & Sessions',
};

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedFacilityId, setSelectedFacilityId] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const { principal, logout, can } = useAuth();
  const healthQuery = useSystemHealth();
  const facilitiesQuery = useFacilities({ limit: 50 });
  const summaryQuery = useDashboardSummary(selectedFacilityId || undefined);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const apiOnline = healthQuery.isSuccess;
  const dbOnline = healthQuery.data?.database.connected ?? false;
  const criticalAlerts =
    summaryQuery.data?.topDecisions.filter((d) => d.priority === 'critical') ?? [];

  const currentTitle =
    ROUTE_TITLES[location.pathname] ??
    (location.pathname.startsWith('/facilities/')
      ? 'Facility Details'
      : location.pathname.startsWith('/inventory/medicine/')
        ? 'Medicine Details'
        : 'MedRelay');

  const renderNavGroups = (isCollapsed: boolean, onNavigate?: () => void) => (
    <nav className="flex-1 px-2.5 py-3 space-y-4 overflow-y-auto" aria-label="Primary">
      {NAV_GROUPS.map((group) => {
        const visibleItems = group.items.filter(
          (item) => !item.permission || can(item.permission)
        );
        if (visibleItems.length === 0) return null;

        return (
          <div key={group.title} className="space-y-1">
            {!isCollapsed && (
              <div className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-navy-600">
                {group.title}
              </div>
            )}
            <div className="space-y-0.5">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    title={isCollapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 px-2.5 py-2 rounded-md text-[13px] font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                        isActive
                          ? 'bg-teal-50 text-teal-700 border-l-2 border-teal-700'
                          : 'text-navy-700 hover:bg-subtle hover:text-navy-950 border-l-2 border-transparent'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </NavLink>
                );
              })}
            </div>
          </div>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-navy-900">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-surface border-r border-border transition-all duration-200 ${
          collapsed ? 'w-16' : 'w-64'
        }`}
      >
        <div className="h-14 px-3.5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-8 w-8 rounded-lg bg-teal-700 text-white flex items-center justify-center shrink-0">
              <Activity className="h-4 w-4" aria-hidden="true" />
            </div>
            {!collapsed && (
              <div className="min-w-0">
                <div className="text-sm font-semibold tracking-tight text-navy-950 truncate">
                  MedRelay
                </div>
                <div className="text-[11px] text-navy-600 truncate">
                  Predict. Prevent. Redistribute.
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1 rounded text-navy-600 hover:bg-subtle hover:text-navy-950 focus:outline-none focus:ring-2 focus:ring-teal-700"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        {renderNavGroups(collapsed)}

        <div className="p-3 border-t border-border bg-subtle/40 text-xs space-y-1.5">
          <div className="flex items-center justify-between">
            {!collapsed && <span className="text-navy-600">System</span>}
            <span
              className={`inline-flex items-center gap-1.5 font-medium ${
                apiOnline && dbOnline ? 'text-risk-healthy' : 'text-risk-moderate'
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiOnline && dbOnline ? 'bg-risk-healthy' : 'bg-risk-moderate'
                }`}
              />
              {!collapsed && (apiOnline && dbOnline ? 'Operational' : 'Degraded')}
            </span>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-navy-950/40"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-64 max-w-[80vw] bg-surface border-r border-border flex flex-col z-10">
            <div className="h-14 px-4 border-b border-border flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-7 w-7 rounded bg-teal-700 text-white flex items-center justify-center">
                  <Activity className="h-4 w-4" />
                </div>
                <span className="text-sm font-semibold text-navy-950">MedRelay</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation menu"
                className="p-1 rounded text-navy-600 hover:bg-subtle"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderNavGroups(false, () => setMobileNavOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-surface border-b border-border px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-1.5 rounded border border-border text-navy-700 hover:bg-subtle"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="hidden md:flex items-center gap-1.5 text-xs text-navy-600">
              <span>MedRelay</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="font-semibold text-navy-950">{currentTitle}</span>
            </div>

            <select
              id="facility-context"
              aria-label="Facility Context Filter"
              value={selectedFacilityId}
              onChange={(e) => setSelectedFacilityId(e.target.value)}
              className="text-xs border border-border rounded-md px-2.5 py-1.5 bg-canvas text-navy-900 focus:outline-none focus:ring-2 focus:ring-teal-700 max-w-[200px]"
            >
              <option value="">All Network Facilities</option>
              {facilitiesQuery.data?.items.map((fac) => (
                <option key={fac._id} value={fac._id}>
                  {fac.code} — {fac.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-md border border-border bg-canvas text-xs text-navy-600 hover:border-teal-700/40 hover:text-navy-950 focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              <Search className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Search…</span>
              <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-surface border border-border rounded">
                Ctrl+K
              </kbd>
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open global search"
              className="sm:hidden p-1.5 rounded-md border border-border bg-surface text-navy-700"
            >
              <Search className="h-4 w-4" />
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotificationsOpen((o) => !o);
                  setHelpOpen(false);
                  setProfileOpen(false);
                }}
                aria-label={`Notifications (${criticalAlerts.length} critical alerts)`}
                className="relative p-1.5 rounded-md border border-border bg-surface text-navy-700 hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <Bell className="h-4 w-4" />
                {criticalAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-risk-critical text-white text-[10px] font-semibold flex items-center justify-center">
                    {criticalAlerts.length}
                  </span>
                )}
              </button>

              {notificationsOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface border border-border rounded-lg shadow-lg z-40 p-3 space-y-2">
                  <div className="flex items-center justify-between border-b border-border pb-2">
                    <span className="text-xs font-semibold text-navy-950">
                      Critical Supply Alerts
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        navigate('/ai-decisions');
                      }}
                      className="text-xs font-medium text-teal-700 hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  {criticalAlerts.length === 0 ? (
                    <p className="text-xs text-navy-600 py-2">No critical alerts detected.</p>
                  ) : (
                    <ul className="divide-y divide-border max-h-60 overflow-y-auto">
                      {criticalAlerts.map((alert) => (
                        <li key={alert.id} className="py-2 text-xs">
                          <div className="font-medium text-navy-950">{alert.medicineName}</div>
                          <div className="text-navy-600 mt-0.5">{alert.what}</div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            {/* Help */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setHelpOpen((h) => !h);
                  setNotificationsOpen(false);
                  setProfileOpen(false);
                }}
                aria-label="Help and keyboard shortcuts"
                className="p-1.5 rounded-md border border-border bg-surface text-navy-700 hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <HelpCircle className="h-4 w-4" />
              </button>

              {helpOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-surface border border-border rounded-lg shadow-lg z-40 p-3 space-y-2 text-xs">
                  <div className="font-semibold text-navy-950 border-b border-border pb-1.5">
                    Shortcuts &amp; Guidance
                  </div>
                  <div className="flex justify-between text-navy-700">
                    <span>Global Search</span>
                    <kbd className="font-mono bg-canvas px-1.5 rounded border border-border">
                      Ctrl + K
                    </kbd>
                  </div>
                  <div className="flex justify-between text-navy-700">
                    <span>Close Dialog / Drawer</span>
                    <kbd className="font-mono bg-canvas px-1.5 rounded border border-border">
                      Esc
                    </kbd>
                  </div>
                  <p className="text-[11px] text-navy-600 pt-1 border-t border-border">
                    All transfer proposals require authorised approval before stock quantities change.
                  </p>
                </div>
              )}
            </div>

            {/* User Profile Dropdown */}
            {principal && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen((p) => !p);
                    setNotificationsOpen(false);
                    setHelpOpen(false);
                  }}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border bg-canvas text-xs text-navy-900 hover:bg-subtle focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                  <span className="hidden sm:inline font-medium max-w-[140px] truncate">
                    {principal.fullName}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-navy-600" />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-surface border border-border rounded-lg shadow-lg z-40 p-2 space-y-1 text-xs">
                    <div className="px-2.5 py-2 border-b border-border">
                      <div className="font-semibold text-navy-950 truncate">
                        {principal.fullName}
                      </div>
                      <div className="text-navy-600 truncate">{principal.email}</div>
                      <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 font-medium text-[11px]">
                        {ROLE_LABELS[principal.role]}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        navigate('/profile');
                      }}
                      className="w-full text-left px-2.5 py-2 rounded hover:bg-subtle flex items-center gap-2 text-navy-800"
                    >
                      <User className="h-3.5 w-3.5" /> Profile &amp; Sessions
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileOpen(false);
                        void logout();
                      }}
                      className="w-full text-left px-2.5 py-2 rounded hover:bg-risk-criticalBg flex items-center gap-2 text-risk-critical"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-y-auto">
          <Outlet
            context={{ selectedFacilityId, setSelectedFacilityId } satisfies LayoutOutletContext}
          />
        </main>
      </div>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}
