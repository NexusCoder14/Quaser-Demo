import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutDashboard, FolderKanban, MapPin, ClipboardList, Search,
  Menu, X, PlayCircle, Info, Map as MapIcon, LogOut
} from 'lucide-react';
import { apiFetch } from './api';
import LoginView from './components/LoginView';
import BorrowerPortalView from './components/BorrowerPortalView';
import DashboardView from './components/DashboardView';
import CasesView from './components/CasesView';
import BorrowerDetailView from './components/BorrowerDetailView';
import FieldAgentView from './components/FieldAgentView';
import ManagerQueueView from './components/ManagerQueueView';
import LiveMapView from './components/LiveMapView';
import GatewayView from './components/GatewayView';
import WalkthroughPanel from './components/WalkthroughPanel';
import { Button, Card } from './components/ui';

export default function App() {
  const [screen, setScreen] = useState('login'); // login | app
  const [user, setUser] = useState(null);
  const [agents, setAgents] = useState([]);
  const [settings, setSettings] = useState({ default_missed_emis_limit: 3, default_dpd_limit: 90, simulated_ist_hour: 11 });
  const [nav, setNav] = useState('dashboard'); // dashboard | cases | field | queue | map
  const [borrowers, setBorrowers] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [gatewayId, setGatewayId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [csvResult, setCsvResult] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  useEffect(() => {
    const token = localStorage.getItem('recoveriq_token');
    if (token) {
      apiFetch('/api/auth/me')
        .then((u) => {
          setUser(u);
          setScreen('app');
          if (u.role === 'Field Agent') setNav('field');
          else if (u.role === 'Executive') setNav('dashboard');
          else if (u.role === 'L1 Manager' || u.role === 'L2 Manager') setNav('cases');
        })
        .catch(() => localStorage.removeItem('recoveriq_token'));
    }
  }, []);

  const role = user?.role || 'L1 Manager';
  const agentName = user?.agent_name || 'Rohan Kulkarni';

  useEffect(() => {
    if (!user) return;
    apiFetch('/api/agents', { role, agentName }).then(setAgents).catch(() => {});
    apiFetch('/api/settings', { role, agentName }).then(setSettings).catch(() => {});
  }, [user, refreshKey]);

  useEffect(() => {
    if (!user) return;
    setSelectedId(null);
    if (role === 'Executive' || role === 'Borrower') {
      setBorrowers([]);
      return;
    }
    apiFetch('/api/borrowers', { role, agentName })
      .then(setBorrowers)
      .catch((e) => showToast(e.message, 'error'));
  }, [user, role, agentName, refreshKey]);

  const handleLoginSuccess = (loggedInUser) => {
    setUser(loggedInUser);
    setScreen('app');
    setSelectedId(null);
    setGatewayId(null);
    if (loggedInUser.role === 'Field Agent') setNav('field');
    else if (loggedInUser.role === 'Executive') setNav('dashboard');
    else setNav('cases');
  };

  const handleLogout = () => {
    localStorage.removeItem('recoveriq_token');
    setUser(null);
    setScreen('login');
  };

  const handleResetDemo = async () => {
    await apiFetch('/api/reset-demo', { method: 'POST' });
    setSelectedId(null);
    setGatewayId(null);
    setCsvResult(null);
    showToast('Demo data reset to 60 synthetic borrowers.', 'success');
    setRefreshKey((k) => k + 1);
  };

  const handleSimulateTime = async (hour) => {
    const s = await apiFetch('/api/settings', {
      role,
      method: 'PUT',
      body: { simulated_ist_hour: Number(hour) },
    });
    setSettings(s);
    showToast(`Simulated IST time set to ${hour}:00`, 'info');
  };

  const handleSimulateNextDay = async () => {
    const res = await apiFetch('/api/simulate-next-day', { method: 'POST' });
    showToast(`Next day (${res.simulated_date}): ${res.promises_evaluated} promises evaluated.`, 'success');
    setRefreshKey((k) => k + 1);
  };

  const handleSaveLimits = async (missed, dpd) => {
    try {
      const s = await apiFetch('/api/settings', {
        role,
        method: 'PUT',
        body: { default_missed_emis_limit: Number(missed), default_dpd_limit: Number(dpd) },
      });
      setSettings(s);
      showToast('Default flag rules updated.', 'success');
      setRefreshKey((k) => k + 1);
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  const handleCsvUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      const res = await apiFetch('/api/borrowers/upload-csv', {
        role,
        method: 'POST',
        body: form,
        isForm: true,
      });
      setCsvResult(res);
      showToast(`CSV processed: ${res.created} added.`, 'success');
      setRefreshKey((k) => k + 1);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  if (screen === 'login' || !user) {
    return <LoginView onSuccess={handleLoginSuccess} />;
  }

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, show: role !== 'Borrower' && role !== 'Field Agent' },
    { id: 'cases', label: 'Cases', icon: FolderKanban, show: role !== 'Executive' && role !== 'Borrower' },
    { id: 'field', label: 'Field Agent', icon: MapPin, show: role === 'Field Agent' },
    { id: 'queue', label: 'Manager Queue', icon: ClipboardList, show: role === 'L1 Manager' || role === 'L2 Manager' },
    { id: 'map', label: 'Live Map', icon: MapIcon, show: role !== 'Executive' && role !== 'Borrower' },
  ].filter((i) => i.show);

  const pageTitle = gatewayId
    ? 'Payment Checkout'
    : role === 'Borrower'
      ? 'My Loan Portal'
      : selectedId
        ? 'Case Detail'
        : navItems.find((i) => i.id === nav)?.label || 'Dashboard';

  return (
    <div className="min-h-screen bg-[#F7F8FA] text-[#0F172A] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-[1050] bg-black/40 lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-[1100] w-60 bg-white border-r border-[#E5E7EB] flex flex-col justify-between transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="p-4 space-y-6">
          <div className="flex items-center justify-between">
            <button onClick={() => setScreen('landing')} className="flex items-center gap-2.5 cursor-pointer">
              <div className="w-8 h-8 rounded-[8px] bg-[#4F46E5] flex items-center justify-center text-white font-bold text-sm">
                RQ
              </div>
              <span className="text-lg font-bold tracking-tight">RecoverIQ</span>
            </button>
            <button onClick={() => setSidebarOpen(false)} className="lg:hidden text-[#64748B]">
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = nav === item.id && !selectedId && !gatewayId;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setNav(item.id);
                    setSelectedId(null);
                    setGatewayId(null);
                    setSidebarOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2 rounded-[8px] text-sm font-medium transition-colors cursor-pointer ${
                    active ? 'bg-[#4F46E5]/10 text-[#4F46E5]' : 'text-[#64748B] hover:bg-slate-100 hover:text-[#0F172A]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-4 border-t border-[#E5E7EB] space-y-2">
          <button
            onClick={() => setAboutOpen(true)}
            className="flex items-center gap-2 text-xs text-[#64748B] hover:text-[#0F172A] cursor-pointer"
          >
            <Info className="w-3.5 h-3.5" /> About this prototype
          </button>
          <button
            onClick={handleLogout}
            className="flex items-center gap-2 text-xs text-[#DC2626] hover:underline cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign out ({user.display_name})
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-white border-b border-[#E5E7EB] px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button onClick={() => setSidebarOpen(true)} className="lg:hidden text-[#64748B]">
                <Menu className="w-5 h-5" />
              </button>
              <h1 className="text-lg font-semibold text-[#0F172A]">{pageTitle}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {role !== 'Executive' && role !== 'Borrower' && (
                <div className="relative hidden sm:block">
                  <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search borrower or account..."
                    className="pl-9 pr-3 py-1.5 text-xs rounded-[8px] border border-[#E5E7EB] bg-[#F7F8FA] focus:bg-white focus:outline-none w-52"
                  />
                </div>
              )}

              {role !== 'Borrower' && (
                <Button size="sm" variant="secondary" onClick={() => setWalkthroughOpen(true)}>
                  <PlayCircle className="w-4 h-4 text-[#4F46E5]" /> Start walkthrough
                </Button>
              )}

              <div className="flex items-center gap-2 px-2.5 py-1 rounded-full bg-[#F7F8FA] border border-[#E5E7EB] text-xs">
                <div className="w-6 h-6 rounded-full bg-[#4F46E5] text-white text-[11px] font-bold flex items-center justify-center">
                  {user.display_name[0]}
                </div>
                <span className="font-medium text-[#0F172A] hidden sm:inline">{user.display_name}</span>
                <span className="text-[#64748B]">({role})</span>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {gatewayId ? (
            <GatewayView
              borrowerId={gatewayId}
              onBack={() => {
                setGatewayId(null);
                setRefreshKey((k) => k + 1);
              }}
            />
          ) : role === 'Borrower' ? (
            <BorrowerPortalView onOpenGateway={(id) => setGatewayId(id)} onToast={showToast} />
          ) : selectedId ? (
            <BorrowerDetailView
              borrowerId={selectedId}
              role={role}
              agentName={agentName}
              agents={agents}
              onBack={() => setSelectedId(null)}
              onOpenGateway={(id) => setGatewayId(id)}
              onUpdated={() => setRefreshKey((k) => k + 1)}
              onToast={showToast}
            />
          ) : nav === 'dashboard' ? (
            <DashboardView role={role} agentName={agentName} refreshKey={refreshKey} />
          ) : nav === 'field' ? (
            <FieldAgentView borrowers={borrowers} onSelect={setSelectedId} onToast={showToast} />
          ) : nav === 'queue' ? (
            <ManagerQueueView borrowers={borrowers} onSelect={setSelectedId} />
          ) : nav === 'map' ? (
            <LiveMapView
              role={role}
              agentName={agentName}
              agents={agents}
              borrowers={borrowers}
              onSelectCase={setSelectedId}
            />
          ) : (
            <CasesView
              borrowers={borrowers}
              search={search}
              role={role}
              settings={settings}
              onSelect={setSelectedId}
              onCsvUpload={handleCsvUpload}
              csvResult={csvResult}
              onSaveLimits={handleSaveLimits}
            />
          )}
        </main>
      </div>

      {/* Guided Walkthrough Panel */}
      <AnimatePresence>
        {walkthroughOpen && (
          <WalkthroughPanel
            settings={settings}
            onSimulateTime={handleSimulateTime}
            onSimulateNextDay={handleSimulateNextDay}
            onResetDemo={handleResetDemo}
            onClose={() => setWalkthroughOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* About Prototype Modal */}
      <AnimatePresence>
        {aboutOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
          >
            <Card className="max-w-md w-full p-6 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-semibold">About this prototype</h3>
                <button onClick={() => setAboutOpen(false)} className="text-[#64748B] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
              <ul className="text-xs text-[#64748B] space-y-1.5 list-disc pl-4">
                <li>60 synthetic borrowers & 6 agents in Mumbai & Pune loaded from <code>/demo_data</code>.</li>
                <li>JWT + PBKDF2 authentication with quick-login demo accounts.</li>
                <li>Sample Hindi & Marathi voice transcripts (no external speech-to-text API).</li>
                <li>Simulated SMS/WhatsApp/Email outbox and mock HMAC-SHA256 payment gateway.</li>
                <li>Assumed unit costs for Dashboard Cost per ₹100 Recovered (₹15/call, ₹250/visit, ₹2/msg).</li>
              </ul>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-[8px] text-xs font-medium text-white shadow-lg ${
              toast.type === 'error' ? 'bg-[#DC2626]' : toast.type === 'success' ? 'bg-[#059669]' : 'bg-[#0F172A]'
            }`}
          >
            {toast.message}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
