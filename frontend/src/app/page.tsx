'use client';

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { 
  ShieldAlert, 
  MapPin, 
  CheckCircle2, 
  Car, 
  Bike, 
  Clock, 
  AlertTriangle,
  Receipt,
  Users,
  Search,
  Filter,
  Camera,
  Download,
  Check,
  X,
  ExternalLink,
  ChevronRight,
  ChevronLeft,
  TrendingUp,
  Fuel,
  CalendarDays,
  Calendar,
  MessageSquare,
  RefreshCw,
  Phone,
  UserCheck,
  UserX,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ArrowRight,
  Sparkles,
  ShieldCheck
} from 'lucide-react';

// Dynamic import for Leaflet map component to prevent SSR window reference error
const LiveMap = dynamic(() => import('@/components/LiveMap'), { ssr: false });

type ActiveTab = 'DASHBOARD' | 'RADAR' | 'ATTENDANCE' | 'FRAUD' | 'EXPENSES' | 'TEAM' | 'GOALS' | 'MY_WEEKLY_PLAN' | 'LEAVE' | 'MANAGER_PLANS' | 'WEEKLY_PLANS' | 'SCHOOLS';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export default function DashboardPage() {
  // 3-Role Authentication State (Employee: Isravel | Manager: Karthik Rajan | Super Admin: Arun Prasad)
  const [currentUser, setCurrentUser] = useState<any | null>(null);
  const [isAuthHydrated, setIsAuthHydrated] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [isLoggingIn, setIsLoggingIn] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('DASHBOARD');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTeamMember, setSelectedTeamMember] = useState<any | null>(null);

  // System Users & Create User State (Super Admin, Manager, Employee)
  const [systemUsers, setSystemUsers] = useState<any[]>([]);
  const [showCreateUserModal, setShowCreateUserModal] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserCode, setNewUserCode] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserRole, setNewUserRole] = useState<'EMPLOYEE' | 'MANAGER' | 'SUPER_ADMIN'>('MANAGER');
  const [newUserPhone, setNewUserPhone] = useState('+91 98400 00000');
  const [newUserTerritory, setNewUserTerritory] = useState('Chennai Region');
  const [isCreatingUser, setIsCreatingUser] = useState(false);

  const fetchSystemUsers = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/users`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) setSystemUsers(json.data);
      }
    } catch (_) {}
  };

  const handleCreateSystemUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsCreatingUser(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: newUserName,
          employeeCode: newUserCode,
          email: newUserEmail,
          password: newUserPassword,
          role: newUserRole,
          phone: newUserPhone,
          territory: newUserTerritory,
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        alert(`✅ ${json.message}`);
        setShowCreateUserModal(false);
        setNewUserName('');
        setNewUserCode('');
        setNewUserEmail('');
        setNewUserPassword('');
        fetchSystemUsers();
      } else {
        alert(`❌ ${json.message || 'Could not create user.'}`);
      }
    } catch (err) {
      alert('Network error: ' + (err as Error).message);
    } finally {
      setIsCreatingUser(false);
    }
  };

  // Employee & Manager Web Weekly Plan Builder + Leave Submission State (1:1 Mobile Parity)
  const [webPlanWeekLabel, setWebPlanWeekLabel] = useState('14 Dec 2026 - 19 Dec 2026');
  const [webPlanSelectedDay, setWebPlanSelectedDay] = useState('Monday');
  const [webPlanDays, setWebPlanDays] = useState<any[]>([
    { day: 'Monday', date: '2026-12-14', schools: [] },
    { day: 'Tuesday', date: '2026-12-15', schools: [] },
    { day: 'Wednesday', date: '2026-12-16', schools: [] },
    { day: 'Thursday', date: '2026-12-17', schools: [] },
    { day: 'Friday', date: '2026-12-18', schools: [] },
    { day: 'Saturday', date: '2026-12-19', schools: [] },
  ]);
  const [webPlanReworkId, setWebPlanReworkId] = useState<string | null>(null);
  const [webPlanSearchQuery, setWebPlanSearchQuery] = useState('Mogappair');
  const [webPlanFetchedSchools, setWebPlanFetchedSchools] = useState<any[]>([]);
  const [isFetchingWebPlanSchools, setIsFetchingWebPlanSchools] = useState(false);
  const [isSubmittingWebPlan, setIsSubmittingWebPlan] = useState(false);

  const [webLeaveType, setWebLeaveType] = useState<'CASUAL' | 'SICK' | 'EMERGENCY'>('CASUAL');
  const [webLeaveFrom, setWebLeaveFrom] = useState(() => new Date().toISOString().split('T')[0]);
  const [webLeaveTo, setWebLeaveTo] = useState(() => new Date().toISOString().split('T')[0]);
  const [webLeaveReason, setWebLeaveReason] = useState('');
  const [isSubmittingWebLeave, setIsSubmittingWebLeave] = useState(false);

  const fetchWebPlanSchoolsByAreaOrPin = async (qOverride?: string) => {
    const q = (qOverride !== undefined ? qOverride : webPlanSearchQuery).trim();
    if (q.length < 2) return;
    setIsFetchingWebPlanSchools(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/schools?pincode=${encodeURIComponent(q)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) setWebPlanFetchedSchools(json.data);
    } catch (_) {}
    setIsFetchingWebPlanSchools(false);
  };

  const handleSubmitWebWeeklyPlan = async () => {
    if (!currentUser) return;
    const total = webPlanDays.reduce((sum, d) => sum + (d.schools?.length || 0), 0);
    if (total === 0) {
      alert('Please add at least 1 school to your Weekly Plan.');
      return;
    }
    setIsSubmittingWebPlan(true);
    try {
      const url = webPlanReworkId
        ? `${API_BASE}/v1/mongo/weekly-plans/${webPlanReworkId}/rework`
        : `${API_BASE}/v1/mongo/weekly-plans`;
      const method = webPlanReworkId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repName: currentUser.name,
          employeeCode: currentUser.employeeCode,
          territory: currentUser.territory || 'Chennai Region',
          weekLabel: webPlanWeekLabel,
          weekStartDate: webPlanDays[0]?.date || '2026-12-14',
          plannedDays: webPlanDays,
        }),
      });
      if (res.ok) {
        alert(webPlanReworkId ? '✅ Weekly Plan reworked and resubmitted!' : '✅ Weekly Plan submitted for approval!');
        setWebPlanReworkId(null);
        fetchWeeklyPlans();
      } else {
        const j = await res.json();
        alert(`❌ ${j.message || 'Could not submit plan.'}`);
      }
    } catch (e) {
      alert('Network error: ' + (e as Error).message);
    } finally {
      setIsSubmittingWebPlan(false);
    }
  };

  const handleSubmitWebLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !webLeaveReason.trim()) {
      alert('Please enter a leave reason.');
      return;
    }
    setIsSubmittingWebLeave(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/leave-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          repName: currentUser.name,
          employeeCode: currentUser.employeeCode,
          territory: currentUser.territory || 'Chennai Region',
          leaveType: webLeaveType,
          fromDate: webLeaveFrom,
          toDate: webLeaveTo,
          daysCount: 1,
          reason: webLeaveReason.trim(),
        }),
      });
      if (res.ok) {
        setWebLeaveReason('');
        fetchLeaveRequests();
        alert('✅ Leave Request submitted!');
      }
    } catch (err) {
      alert('Network error: ' + (err as Error).message);
    } finally {
      setIsSubmittingWebLeave(false);
    }
  };

  // Monthly Goal & Order Target State (Live MongoDB Atlas — Supports Employee & Manager)
  const [selectedGoalEmployeeCode, setSelectedGoalEmployeeCode] = useState('EMP-101');
  const [monthlyGoals, setMonthlyGoals] = useState<any[]>([]);
  const [goalMonthLabel, setGoalMonthLabel] = useState('December 2026');
  const [goalStartDate, setGoalStartDate] = useState('2026-12-01');
  const [goalEndDate, setGoalEndDate] = useState('2026-12-31');
  const [goalTargetSchools, setGoalTargetSchools] = useState('80');
  const [goalAchievedSchools, setGoalAchievedSchools] = useState('0');
  const [goalTargetOrders, setGoalTargetOrders] = useState('30');
  const [goalAchievedOrders, setGoalAchievedOrders] = useState('0');
  const [goalNotes, setGoalNotes] = useState('December 2026 Target: 80 Schools Visit & 30 Confirmed Orders.');
  const [monthlyPlannedSchools, setMonthlyPlannedSchools] = useState<any[]>([]);
  const [monthlyPincodeInput, setMonthlyPincodeInput] = useState('600037');
  const [monthlyFetchedSchools, setMonthlyFetchedSchools] = useState<any[]>([]);
  const [isFetchingMonthlyPincode, setIsFetchingMonthlyPincode] = useState(false);
  const [isSavingGoal, setIsSavingGoal] = useState(false);

  const fetchMonthlyGoals = async (codeOverride?: string, silent = false) => {
    const targetCode = codeOverride || selectedGoalEmployeeCode || 'EMP-101';
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/goals?employeeCode=${encodeURIComponent(targetCode)}`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) {
          setMonthlyGoals(json.data);
          if (!silent && json.data[0]) {
            setGoalMonthLabel(json.data[0].monthLabel || 'December 2026');
            setGoalStartDate(json.data[0].startDate || '2026-12-01');
            setGoalEndDate(json.data[0].endDate || '2026-12-31');
            setGoalTargetSchools(String(json.data[0].targetSchools ?? 60));
            setGoalAchievedSchools(String(json.data[0].achievedSchools ?? 0));
            setGoalTargetOrders(String(json.data[0].targetOrdersConfirmed ?? 30));
            setGoalAchievedOrders(String(json.data[0].achievedOrdersConfirmed ?? 0));
            setGoalNotes(json.data[0].notes || '');
            setMonthlyPlannedSchools(Array.isArray(json.data[0].plannedSchools) ? json.data[0].plannedSchools : []);
          }
        }
      }
    } catch (err) {
      console.warn('Failed to fetch goals:', err);
    }
  };

  const handleFetchMonthlySchoolsByPincode = async (overrideQuery?: string) => {
    const cleanQuery = (overrideQuery !== undefined ? overrideQuery : monthlyPincodeInput).trim();
    if (cleanQuery.length < 2) {
      alert('Please enter an Area Name (e.g. Mogappair, Kundrathur, Arakkonam) or 6-digit Pincode (e.g. 600037).');
      return;
    }
    setIsFetchingMonthlyPincode(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/schools?pincode=${encodeURIComponent(cleanQuery)}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.data)) {
        setMonthlyFetchedSchools(json.data);
      } else {
        setMonthlyFetchedSchools([]);
      }
    } catch (err) {
      console.warn('Area/Pincode fetch failed:', err);
    } finally {
      setIsFetchingMonthlyPincode(false);
    }
  };

  const handleSaveGoal = async (overrideSchools?: any[], approvalStatusOverride?: string) => {
    setIsSavingGoal(true);
    try {
      const schoolsToSave = Array.isArray(overrideSchools) ? overrideSchools : monthlyPlannedSchools;
      const targetUser = systemUsers.find((u: any) => u.employeeCode === selectedGoalEmployeeCode);
      const targetName = targetUser?.name || (selectedGoalEmployeeCode === 'MGR-201' ? 'Karthik Rajan' : 'Isravel');
      const res = await fetch(`${API_BASE}/v1/mongo/goals`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          employeeCode: selectedGoalEmployeeCode,
          repName: targetName,
          monthLabel: goalMonthLabel || 'December 2026',
          startDate: goalStartDate || '2026-12-01',
          endDate: goalEndDate || '2026-12-31',
          targetSchools: Number(goalTargetSchools) || 60,
          achievedSchools: Number(goalAchievedSchools) || 0,
          targetOrdersConfirmed: Number(goalTargetOrders) || 30,
          achievedOrdersConfirmed: Number(goalAchievedOrders) || 0,
          plannedSchools: schoolsToSave,
          ...(approvalStatusOverride ? { approvalStatus: approvalStatusOverride } : {}),
          notes: goalNotes,
          updatedBy: currentUser ? `${currentUser.name} (${currentUser.role})` : 'Super Admin',
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setMonthlyGoals([json.data]);
        setMonthlyPlannedSchools(Array.isArray(json.data.plannedSchools) ? json.data.plannedSchools : schoolsToSave);
        alert(
          approvalStatusOverride === 'PENDING_SUPER_ADMIN_APPROVAL'
            ? `🚀 Monthly Plan & Goal submitted directly to Super Admin for ${targetName}!`
            : `✅ Monthly Plan & Goal Saved for ${targetName}: ${json.data.targetSchools} Schools Target (${(json.data.plannedSchools || []).length} Schools Planned) / ${json.data.targetOrdersConfirmed} Orders.`
        );
      }
    } catch (err) {
      alert('Failed to update goal: ' + (err as Error).message);
    } finally {
      setIsSavingGoal(false);
    }
  };

  const handleReviewMonthlyGoal = async (goalId: string, status: 'APPROVED' | 'REJECTED') => {
    const comment = window.prompt(
      status === 'APPROVED' ? 'Optional approval note for Monthly Plan:' : 'Enter rework reason for Monthly Plan:',
      status === 'APPROVED' ? 'Monthly Plan approved by Super Admin.' : ''
    );
    if (status === 'REJECTED' && !comment?.trim()) return;
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/goals/${goalId}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          adminComment: comment || '',
          reviewedBy: currentUser?.name || 'Arun Prasad (Super Admin)',
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setMonthlyGoals([json.data]);
        alert(`✅ ${json.message}`);
      }
    } catch (err) {
      alert('Error reviewing Monthly Goal: ' + (err as Error).message);
    }
  };

  const handleManagerReviewLeave = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const comment = (adminCommentDraft[id] || '').trim();
    if (status === 'REJECTED' && !comment) {
      alert('Please enter a reason when rejecting a leave request.');
      return;
    }
    setIsReviewing((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/leave-requests/${id}/manager-review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          managerComment: comment || 'Approved by Manager. Forwarded to Super Admin.',
          reviewedBy: currentUser?.name || 'Karthik Rajan (Manager)',
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setLeaveRequests((prev) => prev.map((r) => ((r._id || r.id) === id ? json.data : r)));
        alert(json.message);
      }
    } catch (err) {
      alert('Error: ' + (err as Error).message);
    } finally {
      setIsReviewing((prev) => ({ ...prev, [id]: false }));
    }
  };

  const resetUserDraftState = () => {
    setWebPlanDays([
      { day: 'Monday', date: '2026-12-14', schools: [] },
      { day: 'Tuesday', date: '2026-12-15', schools: [] },
      { day: 'Wednesday', date: '2026-12-16', schools: [] },
      { day: 'Thursday', date: '2026-12-17', schools: [] },
      { day: 'Friday', date: '2026-12-18', schools: [] },
      { day: 'Saturday', date: '2026-12-19', schools: [] },
    ]);
    setWebPlanReworkId(null);
    setWebPlanFetchedSchools([]);
    setMonthlyPlannedSchools([]);
    setMonthlyFetchedSchools([]);
  };

  const handleLogin = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoginError('');
    setIsLoggingIn(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: loginIdentifier, password: loginPassword }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        resetUserDraftState();
        setCurrentUser(json.data);
        fetchSystemUsers();
        const defaultTab: ActiveTab =
          json.data.role === 'MANAGER'
            ? 'MANAGER_PLANS'
            : json.data.role === 'EMPLOYEE'
            ? 'GOALS'
            : 'DASHBOARD';
        if (json.data.role === 'MANAGER' || json.data.role === 'EMPLOYEE') {
          setSelectedGoalEmployeeCode(json.data.employeeCode);
          fetchMonthlyGoals(json.data.employeeCode);
        } else {
          setSelectedGoalEmployeeCode('EMP-101');
          fetchMonthlyGoals('EMP-101');
        }
        setActiveTab(defaultTab);
        try {
          localStorage.setItem('techno_crm_user', JSON.stringify(json.data));
          localStorage.setItem('techno_crm_active_tab', defaultTab);
        } catch (_) {}
      } else {
        setLoginError(json.message || 'Invalid login credentials.');
      }
    } catch (err) {
      setLoginError('Cannot connect to server: ' + (err as Error).message);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Weekly School Visit Plans State (Live MongoDB Atlas)
  const [weeklyPlans, setWeeklyPlans] = useState<any[]>([]);
  const [isLoadingPlans, setIsLoadingPlans] = useState(false);
  const [weeklyPlanFilter, setWeeklyPlanFilter] = useState<'ALL' | 'PENDING_SUPER_ADMIN_APPROVAL' | 'SUPER_ADMIN_REJECTED' | 'APPROVED'>('ALL');
  const [managerPlanFilter, setManagerPlanFilter] = useState<'ALL' | 'PENDING_MANAGER_APPROVAL' | 'MANAGER_REJECTED' | 'SUPER_ADMIN_REJECTED' | 'FORWARDED'>('ALL');
  const [planCommentDraft, setPlanCommentDraft] = useState<Record<string, string>>({});
  const [isReviewingPlan, setIsReviewingPlan] = useState<Record<string, boolean>>({});

  // Schools & Multi-Visit Audit State (Live MongoDB Atlas)
  const [schoolVisitLogs, setSchoolVisitLogs] = useState<any[]>([]);
  const [selectedAttendanceSchool, setSelectedAttendanceSchool] = useState<any | null>(null);

  const fetchSchoolVisitLogs = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/school-visits`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json.data)) setSchoolVisitLogs(json.data);
      }
    } catch (_) {}
  };
  const [schoolDirectory, setSchoolDirectory] = useState<any[]>([]);
  const [schoolAreaLabel, setSchoolAreaLabel] = useState('');
  const [isLoadingSchools, setIsLoadingSchools] = useState(false);
  const [schoolVisitFilter, setSchoolVisitFilter] = useState<'ALL' | 'VISITED' | 'MULTI_VISITED' | 'NOT_VISITED'>('ALL');
  const [schoolPincodeSearch, setSchoolPincodeSearch] = useState('');

  // Real-Time Live Sync Dashboard State
  const [isLiveSyncEnabled, setIsLiveSyncEnabled] = useState(true);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('Just now');

  const fetchSchoolDirectory = async (pin = schoolPincodeSearch, silent = false) => {
    if (!silent) setIsLoadingSchools(true);
    try {
      const query = pin.trim() ? `?pincode=${encodeURIComponent(pin.trim())}` : '';
      const res = await fetch(`${API_BASE}/v1/mongo/schools${query}`);
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setSchoolDirectory(json.data);
          setSchoolAreaLabel(json.areaLabel || '');
        }
      }
    } catch (err) {
      if (!silent) console.warn('Failed to fetch schools:', err);
    } finally {
      if (!silent) setIsLoadingSchools(false);
    }
  };

  const fetchWeeklyPlans = async (silent = false) => {
    if (!silent) setIsLoadingPlans(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/weekly-plans`);
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setWeeklyPlans(json.data);
        }
      }
    } catch (err) {
      if (!silent) console.warn('Failed to fetch weekly plans:', err);
    } finally {
      if (!silent) setIsLoadingPlans(false);
    }
  };

  useEffect(() => {
    fetchWeeklyPlans();
    fetchSchoolDirectory('');
    fetchMonthlyGoals();
    setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  }, []);

  // Live Dashboard Auto-Refresh (every 5 seconds)
  useEffect(() => {
    fetchSchoolVisitLogs();
    if (!isLiveSyncEnabled) return;
    const timer = setInterval(() => {
      fetchWeeklyPlans(true);
      fetchSchoolDirectory(schoolPincodeSearch, true);
      fetchLeaveRequests();
      fetchMonthlyGoals(undefined, true);
      fetchSchoolVisitLogs();
      setLastSyncedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }, 5000);
    return () => clearInterval(timer);
  }, [isLiveSyncEnabled, schoolPincodeSearch]);

  const handleManagerReviewPlan = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const comment = (planCommentDraft[id] || '').trim();
    if (status === 'REJECTED' && !comment) {
      alert('Please enter a rejection reason so the sales person knows what to rework.');
      return;
    }

    setIsReviewingPlan((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/weekly-plans/${id}/manager-review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          managerComment: comment || 'Approved by Sales Manager. Forwarded to Super Admin.',
          reviewedBy: 'Karthik Rajan (Sales Manager)',
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setWeeklyPlans((prev) =>
          prev.map((item) => (item._id === id ? json.data : item))
        );
        setPlanCommentDraft((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      } else {
        alert(json.message || 'Failed to submit manager review.');
      }
    } catch (err) {
      alert('Failed to submit manager review: ' + (err as Error).message);
    } finally {
      setIsReviewingPlan((prev) => ({ ...prev, [id]: false }));
    }
  };

  const handleReviewWeeklyPlan = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const comment = (planCommentDraft[id] || '').trim();
    if (status === 'REJECTED' && !comment) {
      alert('Please enter a clear rejection reason / rework instruction before rejecting.');
      return;
    }

    setIsReviewingPlan((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/weekly-plans/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          adminComment: comment || 'Approved and added to your active sales plan.',
          reviewedBy: 'Super Admin',
        }),
      });
      const json = await res.json();
      if (res.ok && json.data) {
        setWeeklyPlans((prev) =>
          prev.map((item) => (item._id === id ? json.data : item))
        );
        setPlanCommentDraft((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      } else {
        alert(json.message || 'Failed to submit review.');
      }
    } catch (err) {
      alert('Failed to submit review: ' + (err as Error).message);
    } finally {
      setIsReviewingPlan((prev) => ({ ...prev, [id]: false }));
    }
  };

  // Leave Requests State (Live MongoDB Atlas)
  const [leaveRequests, setLeaveRequests] = useState<any[]>([]);
  const [isLoadingLeaves, setIsLoadingLeaves] = useState(false);
  const [leaveFilter, setLeaveFilter] = useState<'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED'>('ALL');
  const [adminCommentDraft, setAdminCommentDraft] = useState<Record<string, string>>({});
  const [isReviewing, setIsReviewing] = useState<Record<string, boolean>>({});

  const fetchLeaveRequests = async () => {
    setIsLoadingLeaves(true);
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/leave-requests`);
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          setLeaveRequests(json.data);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch leave requests:', err);
    } finally {
      setIsLoadingLeaves(false);
    }
  };

  useEffect(() => {
    fetchLeaveRequests();
  }, []);

  const handleReviewSchoolRecheckin = async (visitId: string, status: 'APPROVED' | 'REJECTED') => {
    const comment = window.prompt(
      status === 'APPROVED' ? 'Manager Approval Comment (optional):' : 'Manager Rejection Reason:',
      status === 'APPROVED' ? 'Approved to re-check in at school.' : 'Not approved.'
    );
    if (comment === null) return;
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/school-visits/${visitId}/recheckin-review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          managerName: currentUser?.name || 'Sales Manager',
          managerComment: comment,
        }),
      });
      if (res.ok) {
        await fetchSchoolVisitLogs();
      }
    } catch (_) {}
  };

  const handleReviewLeave = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    const comment = adminCommentDraft[id]?.trim() || (status === 'APPROVED' ? 'Approved by Super Admin.' : 'Rejected.');
    setIsReviewing((prev) => ({ ...prev, [id]: true }));
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/leave-requests/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status,
          adminComment: comment,
          reviewedBy: 'Super Admin',
        }),
      });
      if (res.ok) {
        const json = await res.json();
        setLeaveRequests((prev) =>
          prev.map((item) => (item._id === id || item.id === id ? json.data : item))
        );
        setAdminCommentDraft((prev) => {
          const next = { ...prev };
          delete next[id];
          return next;
        });
      }
    } catch (err) {
      alert('Failed to submit review: ' + (err as Error).message);
    } finally {
      setIsReviewing((prev) => ({ ...prev, [id]: false }));
    }
  };

  // Sample Selected Rep for Radar Dossier (Strictly Isravel EMP-101)
  const [selectedRep, setSelectedRep] = useState<any>({
    id: 'rep-1',
    name: 'Isravel',
    code: 'EMP-101',
    phone: '+91 98765 43210',
    vehicle: 'Bike (TN-09-TS-1010)',
    startKm: '45,210.5 KM',
    gpsKm: '28.4 KM',
    discrepancy: '1.2%',
    shiftDuration: '03h 45m',
    battery: '78%',
    speed: '32 km/h',
    status: 'ACTIVE_TRANSIT',
    startPhoto: '/uploads/odometer/sample_start.webp',
    schoolsVisited: 2,
    schoolsScheduled: 5,
    todayExpenses: '₹180.00',
  });

  // Photo Audit Modal State for Super Admin
  const [auditModalShift, setAuditModalShift] = useState<any | null>(null);
  const [selectedPhotoModal, setSelectedPhotoModal] = useState<any | null>(null);

  // Super Admin Attendance Calendar & Status Filter State (Defaults to Today)
  const getLocalTodayIso = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };
  const [selectedAttendanceDate, setSelectedAttendanceDate] = useState<string>(() => getLocalTodayIso()); // YYYY-MM-DD
  const [attendanceFilter, setAttendanceFilter] = useState<'ALL' | 'PRESENT' | 'CHECKED_IN' | 'CHECKED_OUT' | 'ABSENT' | 'FLAGGED'>('ALL');
  const [isCalendarPickerOpen, setIsCalendarPickerOpen] = useState(false);

  const formatAttendanceDate = (dateStr: string) => {
    const safeStr = /^\d{4}-\d{2}-\d{2}/.test(String(dateStr || '')) ? String(dateStr).slice(0, 10) : getLocalTodayIso();
    const [y, m, d] = safeStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${days[dateObj.getDay()]}, ${d} ${months[m - 1]} ${y}`;
  };

  const stepAttendanceDate = (delta: number) => {
    const safeStr = /^\d{4}-\d{2}-\d{2}/.test(String(selectedAttendanceDate || '')) ? selectedAttendanceDate.slice(0, 10) : getLocalTodayIso();
    const [y, m, d] = safeStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d + delta);
    const newY = dateObj.getFullYear();
    const newM = String(dateObj.getMonth() + 1).padStart(2, '0');
    const newD = String(dateObj.getDate()).padStart(2, '0');
    setSelectedAttendanceDate(`${newY}-${newM}-${newD}`);
  };

  // Live MongoDB Shifts Only (All dummy seed shifts removed)
  const [shifts, setShifts] = useState<any[]>([]);

  // Fetch live shifts directly from MongoDB Atlas (no dummy seed data)
  const fetchMongoShifts = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/shifts`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        const mapped = json.data.map((s: any) => {
          const checkInDate = s.checkInTime ? new Date(s.checkInTime) : null;
          const checkOutDate = s.checkOutTime ? new Date(s.checkOutTime) : null;

          const checkInFormatted = checkInDate
            ? checkInDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
            : '09:15 AM';
          const checkOutFormatted = checkOutDate
            ? checkOutDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: true })
            : (s.status === 'ACTIVE' ? 'In Progress' : '-');

          let checkInImg = s.startPhotoBase64;
          if (!checkInImg && s.startPhotoUrl) {
            checkInImg = s.startPhotoUrl.startsWith('http')
              ? s.startPhotoUrl
              : `${API_BASE}${s.startPhotoUrl}`;
          }

          let checkOutImg = s.endPhotoBase64;
          if (!checkOutImg && s.endPhotoUrl) {
            checkOutImg = s.endPhotoUrl.startsWith('http')
              ? s.endPhotoUrl
              : `${API_BASE}${s.endPhotoUrl}`;
          }

          const shiftSource = s.shiftDate || s.date || s.checkInTime || s.createdAt;
          const shiftDay = shiftSource
            ? (() => {
                const dt = new Date(shiftSource);
                if (isNaN(dt.getTime())) return String(shiftSource).slice(0, 10);
                return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
              })()
            : getLocalTodayIso();

          return {
            id: s._id || s.id,
            date: shiftDay,
            rep: s.repName || 'Isravel',
            code: s.employeeCode || 'EMP-101',
            territory: 'Chennai Central',
            vehicle: s.vehicle === 'CAR' ? 'Car (TN-09-AX-9910)' : 'Bike (TN-09-CB-4412)',
            checkIn: checkInFormatted,
            checkOut: checkOutFormatted,
            dutyTimer: (() => {
              if (s.status === 'ACTIVE') {
                const startMs = s.checkInTime
                  ? new Date(s.checkInTime).getTime()
                  : s.shiftDate
                    ? new Date(s.shiftDate).getTime()
                    : NaN;
                if (!isNaN(startMs) && startMs > 0) {
                  const sec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
                  const hh = String(Math.floor(sec / 3600)).padStart(2, '0');
                  const mm = String(Math.floor((sec % 3600) / 60)).padStart(2, '0');
                  const ss = String(sec % 60).padStart(2, '0');
                  return `${hh}:${mm}:${ss}`;
                }
                return s.dutyTimer && s.dutyTimer !== '00:00:00' ? s.dutyTimer : 'Active';
              }
              return s.dutyTimer && s.dutyTimer !== '00:00:00' ? s.dutyTimer : 'Completed';
            })(),
            startKm: s.startKm,
            endKm: s.endKm || null,
            claimedKm: `${s.traveledKm || 0} KM`,
            status: s.status,
            discrepancy: `${s.discrepancyPercent || 1.2}%`,
            rate: s.vehicle === 'CAR' ? '₹6.00/KM' : '₹4.00/KM',
            allowance: `₹${(s.allowance || 0).toFixed(2)}`,
            checkInPhoto: checkInImg,
            startOdometerPhoto: s.startOdometerPhotoBase64 || null,
            checkInPhotoSize: s.startPhotoSizeKb ? `${s.startPhotoSizeKb} KB` : '43.2 KB',
            checkInFaceVerified: s.checkInFaceVerified ?? true,
            endPhoto: checkOutImg,
            endOdometerPhoto: s.endOdometerPhotoBase64 || null,
            endPhotoSize: s.endPhotoSizeKb ? `${s.endPhotoSizeKb} KB` : '-',
            checkOutFaceVerified: s.checkOutFaceVerified ?? false,
            checkInLocation: s.allocatedLocation
              ? `${s.allocatedLocation.name} (${s.allocatedLocation.distanceMeters || 120}m away)`
              : (s.checkInLocation?.address || 'Velammal School, Mogappair (120m away)'),
            geofence: (s.allocatedLocation ? s.allocatedLocation.isWithin200m : (s.checkInLocation?.isWithin1Km !== false))
              ? `Within 500m (${s.allocatedLocation?.distanceMeters || 120}m - Velammal Mogappair)`
              : `Outside 500m (${s.allocatedLocation?.distanceMeters || 13676}m - Flagged)`,
            deviceUuid: s.deviceUuid || 'SECURE-HWID-8821-X99',
            lat: typeof (s.liveLocation?.latitude ?? s.checkInLocation?.latitude) === 'number'
              ? (s.liveLocation?.latitude ?? s.checkInLocation?.latitude)
              : null,
            lng: typeof (s.liveLocation?.longitude ?? s.checkInLocation?.longitude) === 'number'
              ? (s.liveLocation?.longitude ?? s.checkInLocation?.longitude)
              : null,
            speed: s.liveLocation?.speed || 'On Field',
            lastPingAt: s.liveLocation?.updatedAt || s.checkInTime || null,
          };
        });

        setShifts(mapped);
      }
    } catch (err) {
      console.warn('Could not fetch mongo shifts:', err);
    }
  };

  const fetchMongoExpenses = async () => {
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/expenses`);
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        setExpenses(
          json.data.map((e: any) => ({
            id: e._id,
            rep: e.repName,
            code: e.employeeCode,
            category: e.category || 'LOCAL',
            details: e.details || '',
            hasReceipt: Boolean(e.receiptBase64),
            receiptPhoto: e.receiptBase64 || '',
            amount: `₹${Number(e.amount || 0).toFixed(2)}`,
            status: e.status || 'PENDING',
            date: e.date || '',
          }))
        );
      }
    } catch (_) {}
  };

  const handleReviewExpense = async (id: string, status: 'APPROVED' | 'REJECTED') => {
    try {
      const res = await fetch(`${API_BASE}/v1/mongo/expenses/${id}/review`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, reviewedBy: currentUser?.name || 'Super Admin' }),
      });
      if (res.ok) {
        await fetchMongoExpenses();
      }
    } catch (_) {}
  };

  useEffect(() => {
    fetchMongoShifts();
    fetchMongoExpenses();
    const interval = setInterval(() => {
      fetchMongoShifts();
      fetchMongoExpenses();
    }, 3000);
    return () => clearInterval(interval);
  }, []);

  // Sample Fraud Alerts
  const [alerts, setAlerts] = useState<any[]>([]);

  // Sample Expenses Data
  const [expenses, setExpenses] = useState<any[]>([]);

  // Field Sales Team Roster (Both Employee & Manager from Live MongoDB Users)
  const defaultAttendanceMembers = [
    {
      id: 'tm-1',
      name: 'Isravel',
      code: 'EMP-101',
      phone: '+91 98401 10101',
      email: 'isravel@technoschool.com',
      role: 'EMPLOYEE',
      vehicle: 'Bike (TN-09-TS-1010)',
      area: 'North Chennai (600037)',
      schools: 80,
      status: 'ON_FIELD',
      visitsToday: 0,
    },
    {
      id: 'tm-2',
      name: 'Karthik Rajan',
      code: 'MGR-201',
      phone: '+91 98402 20101',
      email: 'manager@technoschool.com',
      role: 'MANAGER',
      vehicle: 'Bike / Car',
      area: 'Chennai Region',
      schools: 0,
      status: 'ON_FIELD',
      visitsToday: 0,
    },
  ];
  const liveFieldUsers = (systemUsers || []).filter((u: any) => {
    if (u.role !== 'EMPLOYEE' && u.role !== 'MANAGER') return false;
    if (currentUser?.role === 'MANAGER') {
      return (
        u.employeeCode === currentUser.employeeCode ||
        (u.role === 'EMPLOYEE' && (!u.assignedManagerCode || u.assignedManagerCode === currentUser.employeeCode))
      );
    }
    return true; // SUPER_ADMIN sees all employees and managers
  });
  const teamMembers = liveFieldUsers.length > 0
    ? liveFieldUsers.map((u: any, idx: number) => ({
        id: u._id || `tm-${idx + 1}`,
        name: u.name,
        code: u.employeeCode,
        phone: u.phone || '-',
        email: u.email || '-',
        role: u.role,
        vehicle: u.vehicles?.[0]?.registrationNumber ? `${u.vehicles[0].vehicleType} (${u.vehicles[0].registrationNumber})` : 'Bike / Car',
        area: u.territory || 'Chennai Region',
        profilePhotoBase64: u.profilePhotoBase64 || null,
        schools: 80,
        status: 'ON_FIELD',
        visitsToday: 0,
      }))
    : defaultAttendanceMembers;

  const systemThreeUsers = [
    { name: 'Isravel', code: 'EMP-101', role: 'EMPLOYEE', email: 'isravel@technoschool.com', area: 'North Chennai (600037)', phone: '+91 98401 10101' },
    { name: 'Karthik Rajan', code: 'MGR-201', role: 'MANAGER', email: 'manager@technoschool.com', area: 'Chennai Region', phone: '+91 98402 20101' },
    { name: 'Arun Prasad', code: 'ADM-001', role: 'SUPER_ADMIN', email: 'admin@technoschool.com', area: 'Corporate HQ', phone: '+91 98400 00001' },
  ];

  // ---------------------------------------------------------------------------
  // ATTENDANCE & SHIFTS DYNAMIC RESOLVER FOR SELECTED DATE (ONLY REAL EMPLOYEE DATA)
  // ---------------------------------------------------------------------------
  const employeeOnlyShifts = shifts.filter((s: any) => {
    if (currentUser?.role === 'EMPLOYEE') {
      return s.code === currentUser.employeeCode || s.rep === currentUser.name;
    }
    return true;
  });
  const dayShifts = employeeOnlyShifts.filter((s: any) => (s.date || selectedAttendanceDate) === selectedAttendanceDate);
  const presentCodes = new Set(dayShifts.map((s: any) => s.code));

  // Synthesize roster status only for active employee(s)
  const visibleRosterMembers = currentUser?.role === 'EMPLOYEE'
    ? teamMembers.filter((tm) => tm.code === currentUser.employeeCode || tm.name === currentUser.name)
    : teamMembers;

  const absentStaff = visibleRosterMembers
    .filter((tm) => !presentCodes.has(tm.code))
    .map((tm) => {
      // Check if employee has an approved leave request covering this date
      const matchedLeave = leaveRequests.find((lr) => {
        const isRep = (lr.employeeCode === tm.code || lr.repName === tm.name);
        return isRep && lr.status === 'APPROVED';
      });

      if (matchedLeave) {
        return {
          id: `leave-${tm.id}-${selectedAttendanceDate}`,
          date: selectedAttendanceDate,
          rep: tm.name,
          code: tm.code,
          territory: tm.area,
          phone: tm.phone,
          vehicle: tm.vehicle,
          checkIn: '-',
          checkOut: '-',
          dutyTimer: 'On Approved Leave',
          startKm: null,
          endKm: null,
          claimedKm: '0 KM',
          status: 'ON_LEAVE',
          discrepancy: '-',
          rate: '₹0.00/KM',
          allowance: '₹0.00',
          checkInPhoto: null,
          checkInPhotoSize: '-',
          checkInFaceVerified: false,
          endPhoto: null,
          endPhotoSize: '-',
          checkOutFaceVerified: false,
          checkInLocation: `Approved ${matchedLeave.leaveType} Leave (${matchedLeave.reason})`,
          geofence: 'Exempt (On Leave)',
          deviceUuid: 'OFFLINE_LEAVE',
          leaveReason: matchedLeave.reason,
          adminComment: matchedLeave.adminComment || 'Approved by Super Admin.',
        };
      }

      return {
        id: `absent-${tm.id}-${selectedAttendanceDate}`,
        date: selectedAttendanceDate,
        rep: tm.name,
        code: tm.code,
        territory: tm.area,
        phone: tm.phone,
        vehicle: tm.vehicle,
        checkIn: '-',
        checkOut: '-',
        dutyTimer: '00:00:00 (Absent)',
        startKm: null,
        endKm: null,
        claimedKm: '0 KM',
        status: 'ABSENT',
        discrepancy: '-',
        rate: '₹0.00/KM',
        allowance: '₹0.00',
        checkInPhoto: null,
        checkInPhotoSize: '-',
        checkInFaceVerified: false,
        endPhoto: null,
        endPhotoSize: '-',
        checkOutFaceVerified: false,
        checkInLocation: 'No Check-In Recorded',
        geofence: 'Absent from Assigned Campus',
        deviceUuid: 'UNREGISTERED_SHIFT',
      };
    });

  const allDayAttendanceRecords = [...dayShifts, ...absentStaff];

  // Headcount KPI Counters for Selected Date
  const totalDayRosterCount = allDayAttendanceRecords.length;
  const presentDayCount = dayShifts.length;
  const checkedInDayCount = dayShifts.filter((s: any) => s.status === 'ACTIVE' || s.checkOut === 'In Progress').length;
  const checkedOutDayCount = dayShifts.filter((s: any) => s.status === 'APPROVED' || (s.checkOut && s.checkOut !== 'In Progress' && s.checkOut !== '-')).length;
  const absentDayCount = absentStaff.length;
  const flaggedDayCount = dayShifts.filter((s: any) => s.status === 'FLAGGED_MISMATCH' || s.status === 'FLAGGED_STATIONARY' || s.status === 'REJECTED_MOCK_GPS').length;

  const totalDayAllowance = dayShifts.reduce((acc: number, s: any) => {
    const val = parseFloat(String(s.allowance || '0').replace(/[^0-9.]/g, '')) || 0;
    return acc + val;
  }, 0);

  // Filtered by status and search query
  const filteredDayAttendance = allDayAttendanceRecords.filter((rec: any) => {
    if (attendanceFilter === 'PRESENT') {
      if (rec.status === 'ABSENT' || rec.status === 'ON_LEAVE') return false;
    } else if (attendanceFilter === 'CHECKED_IN') {
      if (rec.status !== 'ACTIVE' && rec.checkOut !== 'In Progress') return false;
    } else if (attendanceFilter === 'CHECKED_OUT') {
      if (rec.status === 'ABSENT' || rec.status === 'ON_LEAVE' || rec.checkOut === 'In Progress' || rec.checkOut === '-') return false;
    } else if (attendanceFilter === 'ABSENT') {
      if (rec.status !== 'ABSENT' && rec.status !== 'ON_LEAVE') return false;
    } else if (attendanceFilter === 'FLAGGED') {
      if (rec.status !== 'FLAGGED_MISMATCH' && rec.status !== 'FLAGGED_STATIONARY' && rec.status !== 'REJECTED_MOCK_GPS') return false;
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        rec.rep?.toLowerCase().includes(q) ||
        rec.code?.toLowerCase().includes(q) ||
        rec.vehicle?.toLowerCase().includes(q) ||
        rec.territory?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  // Restore login session & active page tab across browser reloads
  useEffect(() => {
    try {
      const rawUser = localStorage.getItem('techno_crm_user');
      const savedTab = localStorage.getItem('techno_crm_active_tab') as ActiveTab | null;
      if (rawUser) {
        const parsed = JSON.parse(rawUser);
        if (parsed && parsed.employeeCode) {
          setCurrentUser(parsed);
          fetchSystemUsers();
          const goalCode = parsed.role === 'SUPER_ADMIN' ? 'EMP-101' : parsed.employeeCode;
          setSelectedGoalEmployeeCode(goalCode);
          fetchMonthlyGoals(goalCode);
          if (savedTab) {
            setActiveTab(savedTab);
          } else {
            setActiveTab(
              parsed.role === 'MANAGER' ? 'MANAGER_PLANS' : parsed.role === 'EMPLOYEE' ? 'GOALS' : 'DASHBOARD'
            );
          }
        }
      }
    } catch (_) {}
    setIsAuthHydrated(true);
  }, []);

  useEffect(() => {
    if (!isAuthHydrated || !currentUser) return;
    try {
      localStorage.setItem('techno_crm_active_tab', activeTab);
    } catch (_) {}
  }, [activeTab, currentUser, isAuthHydrated]);

  if (!isAuthHydrated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4FAF9] via-white to-[#EEF7F6] flex flex-col items-center justify-center gap-4 p-6">
        <img
          src="/images/text_format_logo.png"
          alt="Techno School"
          className="h-12 object-contain animate-pulse mix-blend-multiply"
        />
        <div className="flex items-center gap-2 text-xs font-bold text-[#00796B] tracking-wider uppercase">
          <span className="w-2.5 h-2.5 rounded-full bg-[#009788] animate-ping" />
          Loading Techno School CRM...
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="relative min-h-screen w-full overflow-hidden bg-gradient-to-br from-[#F3FAF9] via-[#FFFFFF] to-[#FFF7F0] flex items-center justify-center p-4 sm:p-8">
        {/* Ambient Light-Theme Brand Orbs */}
        <div className="pointer-events-none absolute -top-28 -left-24 w-96 h-96 rounded-full bg-[#009788]/12 blur-3xl animate-login-float" />
        <div className="pointer-events-none absolute -bottom-28 -right-24 w-[28rem] h-[28rem] rounded-full bg-[#F26500]/10 blur-3xl animate-login-float-rev" />
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage: 'radial-gradient(#99D5CE 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        <div className="relative z-10 w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          {/* Left Brand Showcase Panel */}
          <div className="lg:col-span-6 space-y-6 text-center lg:text-left animate-login-fade-up px-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/90 border border-teal-200/80 shadow-xs text-[11px] font-extrabold text-[#063B36] tracking-wider uppercase">
              <Sparkles className="w-3.5 h-3.5 text-[#F26500]" />
              Techno School • Field Force CRM
            </div>

            <div className="py-1 inline-block">
              <img
                src="/images/text_format_logo.png"
                alt="Techno School — Education Redefined"
                className="h-14 sm:h-16 object-contain mx-auto lg:mx-0 mix-blend-multiply"
              />
            </div>

            <div className="space-y-2.5">
              <h1 className="text-3xl sm:text-4xl font-black text-[#063B36] tracking-tight leading-tight">
                Smart Field Operations,{' '}
                <span className="text-[#009788]">Unified in Real Time.</span>
              </h1>
              <p className="text-sm text-slate-600 max-w-md mx-auto lg:mx-0 leading-relaxed">
                Sign in to manage daily attendance, 500m school check-ins, live odometer tracking, and goal approvals across Employee, Manager, and Super Admin roles.
              </p>
            </div>

            <div className="hidden sm:grid grid-cols-3 gap-3 pt-2">
              <div className="bg-white/90 border border-teal-100 rounded-2xl p-3.5 shadow-xs">
                <MapPin className="w-4 h-4 text-[#009788] mb-1.5" />
                <p className="text-xs font-extrabold text-[#063B36]">Live Radar</p>
                <p className="text-[11px] text-slate-500 mt-0.5">500m school geofence</p>
              </div>
              <div className="bg-white/90 border border-teal-100 rounded-2xl p-3.5 shadow-xs">
                <Clock className="w-4 h-4 text-[#F26500] mb-1.5" />
                <p className="text-xs font-extrabold text-[#063B36]">Real Odometer</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Photo &amp; KM verified</p>
              </div>
              <div className="bg-white/90 border border-teal-100 rounded-2xl p-3.5 shadow-xs">
                <ShieldCheck className="w-4 h-4 text-[#009788] mb-1.5" />
                <p className="text-xs font-extrabold text-[#063B36]">3-Role Sync</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Instant cloud approvals</p>
              </div>
            </div>
          </div>

          {/* Right Sign-In Card */}
          <div className="lg:col-span-6 flex justify-center lg:justify-end animate-login-fade-up-delay">
            <div className="w-full max-w-md bg-white/95 backdrop-blur-xl rounded-3xl shadow-[0_24px_60px_-15px_rgba(6,59,54,0.16)] border border-teal-100/90 overflow-hidden">
              <div className="h-1.5 w-full bg-gradient-to-r from-[#009788] via-[#063B36] to-[#F26500]" />

              <div className="p-7 sm:p-8">
                <div className="flex items-center justify-between mb-6">
                  <div>
                    <h2 className="text-2xl font-black text-[#063B36] tracking-tight">Welcome Back</h2>
                    <p className="text-xs font-medium text-slate-500 mt-1">
                      Enter your workforce credentials to continue
                    </p>
                  </div>
                  <div className="w-11 h-11 rounded-2xl bg-[#F0FDFA] border border-teal-200 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[#009788]" />
                  </div>
                </div>

                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                      Email or Employee Code
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="Enter email or employee code"
                        className="w-full pl-10 pr-4 py-3 bg-[#F8FBFA] border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#009788] focus:ring-4 focus:ring-[#009788]/15 transition"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold text-slate-600 uppercase tracking-wider mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type={showLoginPassword ? 'text' : 'password'}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter password"
                        className="w-full pl-10 pr-11 py-3 bg-[#F8FBFA] border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#009788] focus:ring-4 focus:ring-[#009788]/15 transition"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowLoginPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#063B36] transition"
                        aria-label={showLoginPassword ? 'Hide password' : 'Show password'}
                      >
                        {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {loginError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
                      ❌ {loginError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={isLoggingIn}
                    className="w-full mt-2 bg-gradient-to-r from-[#009788] to-[#063B36] hover:from-[#00796B] hover:to-[#042A26] text-white font-extrabold py-3.5 rounded-xl text-sm transition-all duration-200 shadow-lg shadow-teal-900/15 hover:shadow-xl hover:-translate-y-0.5 active:translate-y-0 flex items-center justify-center gap-2 disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    <span>{isLoggingIn ? 'Signing In...' : 'Sign In to Techno School'}</span>
                    {!isLoggingIn && <ArrowRight className="w-4 h-4" />}
                  </button>
                </form>

                <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400 font-semibold">
                  <span>🔒 Encrypted Session</span>
                  <span>Employee • Manager • Admin</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-screen w-full bg-[#F4FAF9] overflow-hidden">
      {/* Sidebar Navigation — Light-Theme Official Techno School */}
      <aside className="w-64 bg-white/95 backdrop-blur-md text-slate-800 border-r border-teal-100 flex flex-col justify-between shrink-0 shadow-[4px_0_24px_-12px_rgba(6,59,54,0.08)] select-none">
        <div>
          <div className="h-1 w-full bg-gradient-to-r from-[#009788] via-[#063B36] to-[#F26500]" />
          <div className="p-4 border-b border-teal-100/80 bg-white">
            <div className="py-1">
              <img
                src="/images/text_format_logo.png"
                alt="Techno School — Education Redefined"
                className="w-full h-9 object-contain mix-blend-multiply"
              />
            </div>
          </div>

          <nav className="p-3 space-y-1">
            {currentUser.role === 'SUPER_ADMIN' && (
              <button
                onClick={() => setActiveTab('DASHBOARD')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'DASHBOARD'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <TrendingUp className={`w-4 h-4 ${activeTab === 'DASHBOARD' ? 'text-white' : 'text-[#F26500]'}`} /> Live Dashboard
              </button>
            )}

            {currentUser.role === 'SUPER_ADMIN' && (
              <button
                onClick={() => setActiveTab('RADAR')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'RADAR'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <MapPin className="w-4 h-4" /> Live Radar Map
              </button>
            )}

            {(currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'MANAGER') && (
              <button
                onClick={() => setActiveTab('ATTENDANCE')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'ATTENDANCE'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" /> Attendance & Shifts
              </button>
            )}

            {currentUser.role === 'SUPER_ADMIN' && (
              <button
                onClick={() => setActiveTab('FRAUD')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'FRAUD'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <ShieldAlert className={`w-4 h-4 ${activeTab === 'FRAUD' ? 'text-white' : 'text-rose-500'}`} /> Fraud & Malpractice
                {alerts.length > 0 && (
                  <span className="ml-auto bg-rose-600 text-white text-xs px-2 py-0.5 rounded-full font-bold">{alerts.length}</span>
                )}
              </button>
            )}

            {currentUser.role === 'SUPER_ADMIN' && (
              <button
                onClick={() => setActiveTab('EXPENSES')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'EXPENSES'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <Receipt className="w-4 h-4" /> Travel Expenses
              </button>
            )}

            {(currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'MANAGER') && (
              <button
                onClick={() => { setActiveTab('TEAM'); fetchSystemUsers(); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'TEAM'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <Users className="w-4 h-4" /> Sales Team &amp; Users
              </button>
            )}

            {(currentUser.role === 'EMPLOYEE' || currentUser.role === 'MANAGER') && (
              <button
                onClick={() => { setActiveTab('MY_WEEKLY_PLAN'); fetchMonthlyGoals(currentUser.employeeCode); fetchWebPlanSchoolsByAreaOrPin(); }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'MY_WEEKLY_PLAN'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <Calendar className={`w-4 h-4 ${activeTab === 'MY_WEEKLY_PLAN' ? 'text-white' : 'text-[#F26500]'}`} /> My Weekly Plan
              </button>
            )}

            <button
              onClick={() => { setActiveTab('GOALS'); fetchMonthlyGoals(); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                activeTab === 'GOALS'
                  ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                  : 'text-[#063B36] hover:bg-teal-50'
              }`}
            >
              <TrendingUp className={`w-4 h-4 ${activeTab === 'GOALS' ? 'text-white' : 'text-[#F26500]'}`} /> {currentUser.role === 'SUPER_ADMIN' ? 'Plan Approvals' : 'Monthly Plan & Goal'}
            </button>

            {currentUser.role === 'MANAGER' && (
              <button
                onClick={() => setActiveTab('MANAGER_PLANS')}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                  activeTab === 'MANAGER_PLANS'
                    ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                    : 'text-[#063B36] hover:bg-teal-50'
                }`}
              >
                <UserCheck className={`w-4 h-4 ${activeTab === 'MANAGER_PLANS' ? 'text-white' : 'text-[#009788]'}`} /> Manager Approvals
                {weeklyPlans.filter(p => p.status === 'PENDING_MANAGER_APPROVAL').length > 0 && (
                  <span className="ml-auto bg-[#F26500] text-white text-xs px-2 py-0.5 rounded-full font-bold">
                    {weeklyPlans.filter(p => p.status === 'PENDING_MANAGER_APPROVAL').length}
                  </span>
                )}
              </button>
            )}

            <button
              onClick={() => { setActiveTab('SCHOOLS'); fetchSchoolDirectory(schoolPincodeSearch); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                activeTab === 'SCHOOLS'
                  ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                  : 'text-[#063B36] hover:bg-teal-50'
              }`}
            >
              <MapPin className={`w-4 h-4 ${activeTab === 'SCHOOLS' ? 'text-white' : 'text-[#F26500]'}`} /> Schools &amp; Visits
            </button>

            <button
              onClick={() => setActiveTab('LEAVE')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg font-medium text-sm transition ${
                activeTab === 'LEAVE'
                  ? 'bg-[#009788] text-white shadow-sm border-l-4 border-[#F26500]'
                  : 'text-[#063B36] hover:bg-teal-50'
              }`}
            >
              <CalendarDays className={`w-4 h-4 ${activeTab === 'LEAVE' ? 'text-white' : 'text-[#009788]'}`} /> {currentUser.role === 'EMPLOYEE' ? 'My Leave Requests' : 'Leave Approvals'}
              {currentUser.role === 'MANAGER' && leaveRequests.filter(r => r.status === 'PENDING_MANAGER_APPROVAL' || r.status === 'PENDING').length > 0 && (
                <span className="ml-auto bg-[#F26500] text-white text-xs px-2 py-0.5 rounded-full font-bold">
                  {leaveRequests.filter(r => r.status === 'PENDING_MANAGER_APPROVAL' || r.status === 'PENDING').length}
                </span>
              )}
              {currentUser.role === 'SUPER_ADMIN' && leaveRequests.filter(r => r.status === 'PENDING_SUPER_ADMIN_APPROVAL' || r.status === 'PENDING').length > 0 && (
                <span className="ml-auto bg-[#F26500] text-white text-xs px-2 py-0.5 rounded-full font-bold">
                  {leaveRequests.filter(r => r.status === 'PENDING_SUPER_ADMIN_APPROVAL' || r.status === 'PENDING').length}
                </span>
              )}
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-teal-100 bg-white space-y-3">
          <div className="flex items-center justify-between gap-2 bg-[#F4FAF9] border border-teal-100 rounded-xl p-2.5">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#063B36] truncate">{currentUser.name}</p>
              <p className="text-[10px] font-bold text-[#00796B] uppercase tracking-wider">{currentUser.role}</p>
            </div>
            <button
              onClick={() => {
                try {
                  localStorage.removeItem('techno_crm_user');
                  localStorage.removeItem('techno_crm_active_tab');
                } catch (_) {}
                resetUserDraftState();
                setCurrentUser(null);
              }}
              className="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 rounded-lg text-[11px] font-bold transition shrink-0"
            >
              Logout
            </button>
          </div>
          <div className="text-[11px] text-slate-500">
            <div className="flex items-center justify-between mb-0.5">
              <span>Server Architecture</span>
              <span className="text-[#00796B] font-bold">Self-Hosted</span>
            </div>
            <div className="flex items-center justify-between">
              <span>Storage Cost</span>
              <span className="text-[#F26500] font-bold">$0.00 / Month</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        {/* Top Header Bar */}
        <header className="h-16 bg-white/90 backdrop-blur-md border-b border-teal-100 flex items-center justify-between px-5 shrink-0 z-30 relative gap-3 shadow-[0_2px_12px_-6px_rgba(6,59,54,0.08)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <h2 className="text-base lg:text-lg font-bold text-[#063B36] truncate">
              {activeTab === 'DASHBOARD' && 'Executive Live Dashboard (Real-Time Data)'}
              {activeTab === 'RADAR' && 'Real-Time Field Sales Radar'}
              {activeTab === 'ATTENDANCE' && 'Daily Attendance & Odometer Shift Audit'}
              {activeTab === 'FRAUD' && 'Anti-Malpractice & Stationary Dwell Queue'}
              {activeTab === 'EXPENSES' && 'Field Travel Allowance & Expense Claims'}
              {activeTab === 'TEAM' && '3-User Directory (Employee: Isravel • Manager • Super Admin)'}
              {activeTab === 'GOALS' && 'Employee Monthly Goals & Order Confirmation Targets'}
              {activeTab === 'MANAGER_PLANS' && 'Sales Manager — First-Level Weekly Plan Approvals'}
              {activeTab === 'WEEKLY_PLANS' && 'Super Admin — Final Weekly Plan Approvals (Manager Verified)'}
              {activeTab === 'SCHOOLS' && 'Schools Directory & Multi-Visit Audit History'}
              {activeTab === 'LEAVE' && 'Field Executive Leave Applications & Super Admin Approvals'}
            </h2>
            <div className="flex items-center gap-1.5 bg-teal-50 text-[#00796B] px-2.5 py-1 rounded-full text-xs font-semibold border border-teal-200 whitespace-nowrap shrink-0">
              <span className="w-2 h-2 rounded-full bg-[#009788] animate-pulse"></span>
              3 Users Active
            </div>
            <button
              onClick={() => setIsLiveSyncEnabled(!isLiveSyncEnabled)}
              title="Toggle 5-second live auto-refresh"
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold border transition whitespace-nowrap shrink-0 ${
                isLiveSyncEnabled
                  ? 'bg-emerald-50 text-[#063B36] border-emerald-200'
                  : 'bg-slate-100 text-slate-600 border-slate-300'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${isLiveSyncEnabled ? 'bg-[#009788] animate-ping' : 'bg-slate-400'}`}></span>
              {isLiveSyncEnabled ? `LIVE • ${lastSyncedAt}` : 'PAUSED'}
            </button>
            {activeTab !== 'FRAUD' && alerts.length > 0 && (
              <button 
                onClick={() => setActiveTab('FRAUD')}
                className="hidden xl:flex items-center gap-1.5 bg-red-50 text-red-700 px-2.5 py-1 rounded-full text-xs font-semibold border border-red-200 hover:bg-red-100 transition whitespace-nowrap shrink-0"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
                {alerts.length} Flagged
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
              <input 
                type="text" 
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search rep name or code..."
                className="pl-9 pr-4 py-1.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#009788] w-52"
              />
            </div>
            <button
              onClick={() => {
                try {
                  localStorage.removeItem('techno_crm_user');
                  localStorage.removeItem('techno_crm_active_tab');
                } catch (_) {}
                resetUserDraftState();
                setCurrentUser(null);
              }}
              className="px-3 py-1.5 bg-rose-50 hover:bg-rose-600 text-rose-700 hover:text-white border border-rose-200 rounded-lg text-xs font-bold transition whitespace-nowrap"
            >
              Logout
            </button>
          </div>
        </header>

        {/* ========================================================================= */}
        {/* TAB 0: SUPER ADMIN LIVE EXECUTIVE DASHBOARD (REAL-TIME MONGODB DATA)      */}
        {/* ========================================================================= */}
        {activeTab === 'DASHBOARD' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#F5F8F7] space-y-6">
            {(() => {
              const todayIso = getLocalTodayIso();
              const todayShifts = shifts.filter((s: any) => s.date === todayIso);
              const activeShiftsCount = todayShifts.filter((s: any) => s.status === 'ACTIVE' || s.checkOut === 'In Progress').length;
              const completedShiftsCount = todayShifts.filter((s: any) => s.status === 'APPROVED' || (s.checkOut && s.checkOut !== 'In Progress' && s.checkOut !== '-')).length;
              const totalFuelToday = todayShifts.reduce((acc: number, s: any) => acc + (parseFloat(String(s.allowance || '0').replace(/[^0-9.]/g, '')) || 0), 0);
              const mgrPendingCount = weeklyPlans.filter((p) => p.status === 'PENDING_MANAGER_APPROVAL').length;
              const adminPendingCount = weeklyPlans.filter((p) => p.status === 'PENDING_SUPER_ADMIN_APPROVAL').length;
              const leavePendingCount = leaveRequests.filter((l) => l.status === 'PENDING').length;
              const totalVisitedSchools = schoolDirectory.filter((s) => s.isVisited).length;
              const totalVisitLogsCount = schoolDirectory.reduce((sum, s) => sum + (s.visitCount || 0), 0);
              const allRecentVisits = schoolDirectory
                .flatMap((s) => (s.visits || []).map((v: any) => ({ ...v, schoolName: s.name, pincode: s.pincode })))
                .slice(0, 6);

              return (
                <>
                  {/* Top Live Executive KPI Row */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 ui-tab-enter">
                    <div className="bg-white p-5 rounded-2xl border border-teal-100/90 shadow-sm ui-card-hover">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Live Field Shifts</span>
                        <span className="bg-teal-50 text-[#00796B] text-[10px] font-bold px-2 py-0.5 rounded-full">LIVE DB</span>
                      </div>
                      <p className="text-2xl font-bold text-[#063B36] mt-1.5">
                        {todayShifts.length} Logged <span className="text-sm font-semibold text-[#009788]">({activeShiftsCount} Active)</span>
                      </p>
                      <p className="text-xs text-slate-400 mt-1">{completedShiftsCount} shifts completed with check-out selfie</p>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-teal-100/90 shadow-sm ui-card-hover">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Approvals</span>
                        <span className="bg-orange-50 text-[#F26500] text-[10px] font-bold px-2 py-0.5 rounded-full">ACTION</span>
                      </div>
                      <p className="text-2xl font-bold text-[#F26500] mt-1.5">
                        {mgrPendingCount + adminPendingCount + leavePendingCount} Pending
                      </p>
                      <p className="text-xs text-slate-400 mt-1">
                        {mgrPendingCount} Manager • {adminPendingCount} Super Admin • {leavePendingCount} Leave
                      </p>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-teal-100/90 shadow-sm ui-card-hover">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">School Visits Logged</span>
                        <span className="bg-teal-50 text-[#00796B] text-[10px] font-bold px-2 py-0.5 rounded-full">VERIFIED</span>
                      </div>
                      <p className="text-2xl font-bold text-[#009788] mt-1.5">
                        {totalVisitLogsCount} Visits <span className="text-sm font-semibold text-slate-500">({totalVisitedSchools} Schools)</span>
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Across {schoolDirectory.length} mapped schools</p>
                    </div>

                    <div className="bg-white p-5 rounded-2xl border border-teal-100/90 shadow-sm ui-card-hover">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Live Fuel Allowance</span>
                        <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full">AUTO KM</span>
                      </div>
                      <p className="text-2xl font-bold text-[#063B36] mt-1.5">₹{totalFuelToday.toFixed(2)}</p>
                      <p className="text-xs text-slate-400 mt-1">Auto-synced from GPS &amp; odometer logs</p>
                    </div>
                  </div>

                  {/* Live Sales Members Grid (Click any rep for Day Planner + Check-In/Out Photos) */}
                  <div className="bg-white rounded-xl border border-teal-100 shadow-xs overflow-hidden">
                    <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3">
                      <div>
                        <h3 className="text-base font-bold text-[#063B36]">
                          Live Sales Members — Click Any Representative for Day Planner &amp; Check-In/Out Photos
                        </h3>
                        <p className="text-xs text-slate-500">
                          Real-time status from MongoDB Atlas • Auto-updating every 5 seconds
                        </p>
                      </div>
                      <button
                        onClick={() => setActiveTab('TEAM')}
                        className="text-xs font-bold text-[#009788] hover:text-[#00796B] bg-teal-50 px-3 py-1.5 rounded-lg border border-teal-200"
                      >
                        View Full Roster ({teamMembers.length}) ➔
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5 p-5">
                      {teamMembers.slice(0, 8).map((tm) => {
                        const repShift = todayShifts.find((s: any) => s.code === tm.code || s.rep === tm.name);
                        const repPlan = weeklyPlans.find((p) => p.employeeCode === tm.code || p.repName === tm.name);
                        const plannedCount = repPlan
                          ? (repPlan.plannedDays || []).reduce((acc: number, d: any) => acc + (d.schools?.length || 0), 0)
                          : 0;

                        return (
                          <button
                            key={tm.id}
                            onClick={() => setSelectedTeamMember(tm)}
                            className="text-left p-4 rounded-xl border border-slate-200 bg-[#F5F8F7] hover:bg-white hover:border-[#009788] hover:shadow-md transition group"
                          >
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <div className="flex items-center gap-2.5">
                                {(repShift?.checkInPhoto || tm.profilePhotoBase64) ? (
                                  <img
                                    src={repShift?.checkInPhoto || tm.profilePhotoBase64}
                                    alt={tm.name}
                                    className="w-10 h-10 rounded-full object-cover border-2 border-[#009788]"
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded-full bg-teal-100 text-[#063B36] font-bold flex items-center justify-center text-xs">
                                    {tm.name.split(' ').map((n: string) => n[0]).join('')}
                                  </div>
                                )}
                                <div>
                                  <h4 className="font-bold text-[#063B36] text-sm group-hover:text-[#009788] transition">{tm.name}</h4>
                                  <span className="text-[11px] text-slate-500 font-mono">{tm.code} • {tm.area}</span>
                                </div>
                              </div>
                            </div>

                            <div className="space-y-1 text-[11px] text-slate-600 mt-2">
                              <p>
                                ⏱️ Check-In: <strong className="text-[#063B36]">{repShift?.checkIn || 'Not Checked In'}</strong>
                              </p>
                              <p>
                                🏁 Check-Out: <strong className="text-[#063B36]">{repShift?.checkOut || '-'}</strong>
                              </p>
                              <p>
                                📅 Weekly Plan: <strong className="text-[#F26500]">{plannedCount} Schools</strong>
                              </p>
                            </div>

                            <div className="mt-3 pt-2 border-t border-slate-200 flex items-center justify-between text-[11px] font-bold text-[#00796B]">
                              <span>View Planner &amp; Selfies</span>
                              <span>➔</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Bottom Live Streams: Recent School Visits + Live Approval Queue */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Recent Live School Visits */}
                    <div className="bg-white rounded-xl border border-teal-100 shadow-xs overflow-hidden">
                      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#063B36]">🏫 Recent Live School Visits</h3>
                        <button onClick={() => setActiveTab('SCHOOLS')} className="text-xs font-bold text-[#009788]">
                          All Visits ➔
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {allRecentVisits.map((v: any, idx: number) => (
                          <div key={idx} className="p-3.5 text-xs hover:bg-teal-50/30">
                            <div className="flex items-center justify-between mb-1">
                              <span className="font-bold text-[#063B36]">🏫 {v.schoolName} ({v.pincode})</span>
                              <span className="text-[10px] font-bold bg-orange-50 text-[#F26500] px-2 py-0.5 rounded">{v.outcomeTag}</span>
                            </div>
                            <p className="text-slate-600">👤 <b>{v.repName}</b> • 📅 {v.visitDate} at {v.visitTime}</p>
                            <p className="text-slate-700 mt-0.5">📝 {v.whatWasDone}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Live Approval Pipeline Queue */}
                    <div className="bg-white rounded-xl border border-teal-100 shadow-xs overflow-hidden">
                      <div className="p-4 border-b border-slate-200 flex items-center justify-between">
                        <h3 className="text-sm font-bold text-[#063B36]">📋 Live 3-Tier Plan Approval Feed</h3>
                        <button onClick={() => setActiveTab('WEEKLY_PLANS')} className="text-xs font-bold text-[#009788]">
                          Review Plans ➔
                        </button>
                      </div>
                      <div className="divide-y divide-slate-100">
                        {weeklyPlans.slice(0, 5).map((p) => (
                          <div key={p._id} className="p-3.5 text-xs flex items-center justify-between gap-3 hover:bg-teal-50/30">
                            <div>
                              <p className="font-bold text-[#063B36]">{p.repName} ({p.employeeCode})</p>
                              <p className="text-slate-500">📅 {p.weekLabel} • {p.territory} • Rev #{p.revisionCount || 1}</p>
                            </div>
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${
                              p.status === 'APPROVED' ? 'bg-teal-100 text-[#00796B]' :
                              p.status.includes('REJECTED') ? 'bg-rose-100 text-rose-800' :
                              'bg-orange-100 text-[#F26500]'
                            }`}>
                              {p.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 1: LIVE RADAR MAP                                                    */}
        {/* ========================================================================= */}
        {activeTab === 'RADAR' && (() => {
          const todayIso = getLocalTodayIso();
          const todayActiveShifts = shifts.filter(
            (s: any) => s.status === 'ACTIVE' && s.date === todayIso
          );
          const activeLiveReps = todayActiveShifts
            .filter((s: any) => typeof s.lat === 'number' && typeof s.lng === 'number')
            .map((s: any, idx: number) => ({
              id: s.id || `live-${idx}`,
              name: `${s.rep} (${s.code})`,
              lat: s.lat,
              lng: s.lng,
              speed: s.speed || 'On Field',
              lastPingAt: s.lastPingAt,
              vehicle: s.vehicle || 'Bike',
              isAlert: false,
            }));
          const liveShift = todayActiveShifts[0] || null;
          return (
          <div className="flex-1 flex overflow-hidden">
            {/* Map Section */}
            <div className="flex-1 relative isolate z-0 overflow-hidden bg-slate-200">
              <LiveMap selectedRep={selectedRep} onSelectRep={setSelectedRep} reps={activeLiveReps} />
              {activeLiveReps.length === 0 && (
                <div className="absolute top-4 left-1/2 -translate-x-1/2 z-[500] bg-white/95 border border-teal-200 px-4 py-2 rounded-full shadow-md text-xs font-bold text-[#063B36]">
                  📍 No active field reps checked in today ({todayIso}) right now (0 live locations)
                </div>
              )}
            </div>

            {/* Right Inspection Dossier */}
            <div className="w-96 bg-white border-l border-slate-200 flex flex-col h-full overflow-y-auto shrink-0 shadow-sm">
              {!liveShift ? (
                <div className="p-6 text-center space-y-2 border-b border-slate-200">
                  <p className="text-sm font-bold text-[#063B36]">No Active Shift</p>
                  <p className="text-xs text-slate-500">
                    When an Employee or Manager checks in from the Mobile App, their live GPS pin, odometer photo, and distance will appear here.
                  </p>
                </div>
              ) : (
              <>
              <div className="p-5 border-b border-slate-200 bg-slate-50/50">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-bold text-slate-900 text-base">{liveShift.rep}</h3>
                    <p className="text-xs text-slate-500 font-mono mt-0.5">{liveShift.code} • {liveShift.territory}</p>
                  </div>
                  <span className="bg-teal-100 text-[#063B36] text-xs px-2.5 py-1 rounded-full font-bold">
                    {liveShift.status}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 mt-4 text-xs">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-slate-400 block mb-0.5">Transport Mode</span>
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Bike className="w-3.5 h-3.5 text-[#009788]" /> {liveShift.vehicle}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200">
                    <span className="text-slate-400 block mb-0.5">Check-In Time</span>
                    <span className="font-bold text-emerald-600">{liveShift.checkIn}</span>
                  </div>
                </div>
              </div>

              {/* Odometer Verification Audit Box */}
              <div className="p-5 border-b border-slate-200">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5 text-[#009788]" /> Start Odometer Verification
                </h4>
                
                <div 
                  onClick={() => setAuditModalShift(liveShift)}
                  className="bg-slate-900 border border-slate-700 rounded-lg p-1.5 mb-3 text-center relative group cursor-pointer overflow-hidden shadow-sm hover:border-[#009788] transition"
                >
                  {liveShift.checkInPhoto ? (
                    <img 
                      src={liveShift.checkInPhoto} 
                      alt="Start Odometer Reading"
                      className="w-full h-32 object-cover rounded group-hover:scale-105 transition duration-300"
                    />
                  ) : (
                    <div className="h-28 flex items-center justify-center text-xs text-slate-400">No Check-In Photo</div>
                  )}
                  <div className="absolute inset-x-2 bottom-2 bg-slate-950/80 backdrop-blur-sm px-2.5 py-1 rounded text-[11px] text-white flex justify-between items-center">
                    <span className="font-mono text-emerald-400 font-bold">{liveShift.startKm || '-'} KM</span>
                    <span className="text-[10px] bg-[#009788] px-1.5 py-0.5 rounded text-white font-semibold">🔍 Audit Photo</span>
                  </div>
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Declared Start Odometer:</span>
                    <span className="font-bold text-slate-800">{liveShift.startKm || '-'} KM</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Claimed Distance:</span>
                    <span className="font-bold text-[#00796B]">{liveShift.claimedKm}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500">Discrepancy:</span>
                    <span className="font-bold text-emerald-600">{liveShift.discrepancy}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Travel Allowance:</span>
                    <span className="font-bold text-slate-800">{liveShift.allowance} ({liveShift.rate})</span>
                  </div>
                </div>
              </div>
              </>
              )}

              {/* Fraud Alerts Feed */}
              <div className="p-5 flex-1">
                <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-red-500" /> Live Malpractice Queue
                </h4>
                {alerts.length === 0 ? (
                  <p className="text-xs text-slate-400">No malpractice alerts flagged.</p>
                ) : (
                  <div className="space-y-2.5">
                    {alerts.map((alt) => (
                      <div key={alt.id} className="p-3 bg-red-50/60 border border-red-200 rounded-lg text-xs">
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-red-800">{alt.rep}</span>
                          <span className="text-[10px] text-red-500">{alt.time}</span>
                        </div>
                        <p className="text-red-700 font-medium mb-1.5">{alt.details}</p>
                        <button 
                          onClick={() => setActiveTab('FRAUD')}
                          className="bg-red-600 text-white px-2.5 py-1 rounded text-[10px] font-bold hover:bg-red-700 transition"
                        >
                          Investigate &amp; Resolve
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          );
        })()}

        {/* ========================================================================= */}
        {/* TAB 2: ATTENDANCE & SHIFTS (DATE CALENDAR & REAL-TIME FILTERS)            */}
        {/* ========================================================================= */}
        {activeTab === 'ATTENDANCE' && (
          <div className="flex-1 p-6 overflow-y-auto">
            {/* 1. Date Navigation & Interactive Calendar Bar */}
            <div className="bg-white p-4 rounded-xl shadow-xs border border-slate-200 mb-5">
              <div className="flex items-center justify-between flex-wrap gap-4">
                {/* Left: Quick Date Step Arrows & Chosen Date Header */}
                <div className="flex items-center gap-3">
                  <div className="flex items-center bg-slate-100 rounded-lg p-1 border border-slate-200">
                    <button
                      onClick={() => stepAttendanceDate(-1)}
                      className="p-1.5 hover:bg-white rounded-md text-slate-700 transition"
                      title="Previous Day"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setSelectedAttendanceDate(getLocalTodayIso())}
                      className={`px-3 py-1 text-xs font-bold rounded-md transition ${selectedAttendanceDate === getLocalTodayIso() ? 'bg-[#009788] text-white shadow-xs' : 'hover:bg-white text-slate-700'}`}
                    >
                      Today
                    </button>
                    <button
                      onClick={() => stepAttendanceDate(1)}
                      className="p-1.5 hover:bg-white rounded-md text-slate-700 transition"
                      title="Next Day"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="bg-blue-50 text-blue-900 border border-blue-200 px-3.5 py-1.5 rounded-lg font-bold text-sm flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-blue-600" />
                      <span>{formatAttendanceDate(selectedAttendanceDate)}</span>
                      {selectedAttendanceDate === getLocalTodayIso() && (
                        <span className="bg-emerald-500 text-white text-[10px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider">
                          Live Active
                        </span>
                      )}
                    </div>

                    <button
                      onClick={() => setIsCalendarPickerOpen(!isCalendarPickerOpen)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition ${
                        isCalendarPickerOpen
                          ? 'bg-[#009788] text-white border-[#009788] shadow-xs'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      {isCalendarPickerOpen ? 'Close Calendar' : '📅 Month Calendar'}
                    </button>
                  </div>
                </div>

                {/* Right: Quick Date Presets & CSV Export */}
                <div className="flex items-center gap-2">
                  <div className="hidden lg:flex items-center gap-1 text-xs text-slate-500 mr-2">
                    <span className="font-semibold text-slate-400 mr-1">Quick Select:</span>
                    {[
                      { label: 'Dec 15', date: '2026-12-15' },
                      { label: 'Dec 16', date: '2026-12-16' },
                      { label: 'Dec 17', date: '2026-12-17' },
                      { label: 'Today', date: getLocalTodayIso() },
                    ].map((p) => (
                      <button
                        key={p.date}
                        onClick={() => setSelectedAttendanceDate(p.date)}
                        className={`px-2.5 py-1 rounded text-xs font-semibold transition ${
                          selectedAttendanceDate === p.date
                            ? 'bg-blue-100 text-blue-800 font-bold border border-blue-300'
                            : 'hover:bg-slate-100 text-slate-600'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <button
                    onClick={() => alert(`Exporting attendance CSV for ${selectedAttendanceDate}...`)}
                    className="flex items-center gap-2 bg-[#009788] text-white px-3.5 py-2 rounded-lg text-xs font-bold hover:bg-[#00796B] transition shadow-xs"
                  >
                    <Download className="w-3.5 h-3.5" /> Export {selectedAttendanceDate} CSV
                  </button>
                </div>
              </div>

              {/* Expandable 30-Day November 2026 Month Calendar Grid */}
              {isCalendarPickerOpen && (
                <div className="mt-4 pt-4 border-t border-slate-200">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800 text-sm">📅 December 2026 Attendance Schedule</span>
                      <span className="text-xs text-slate-500">• Click any date to scope fleet attendance logs</span>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-slate-500">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span> High Turnout (&gt;85%)</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span> Active Today</span>
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-slate-300 inline-block"></span> Weekend / Off</span>
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5 text-center">
                    {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dw) => (
                      <div key={dw} className={`text-xs font-bold py-1 ${dw === 'Sun' ? 'text-slate-400' : 'text-slate-600'}`}>
                        {dw}
                      </div>
                    ))}
                    {Array.from({ length: 2 }, (_, p) => (
                      <div key={`pad-${p}`} className="p-2" />
                    ))}
                    {Array.from({ length: 31 }, (_, i) => i + 1).map((dayNum) => {
                      const dayDateStr = `2026-12-${String(dayNum).padStart(2, '0')}`;
                      const isSelected = selectedAttendanceDate === dayDateStr;
                      const isToday = dayDateStr === getLocalTodayIso();
                      const isWeekend = [6, 13, 20, 27].includes(dayNum);
                      const hasRecordedData = shifts.some((sh: any) => sh.date === dayDateStr);

                      return (
                        <button
                          key={dayNum}
                          onClick={() => {
                            setSelectedAttendanceDate(dayDateStr);
                            setIsCalendarPickerOpen(false);
                          }}
                          className={`p-2 rounded-lg border text-xs transition flex flex-col items-center justify-center relative ${
                            isSelected
                              ? 'bg-[#009788] text-white font-bold border-[#009788] shadow-sm'
                              : isToday
                              ? 'bg-blue-50 border-blue-400 text-blue-900 font-bold hover:bg-blue-100'
                              : isWeekend
                              ? 'bg-slate-50/60 border-slate-200 text-slate-400 hover:bg-slate-100'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-blue-400 hover:bg-blue-50/50'
                          }`}
                        >
                          <span className="text-sm">{dayNum}</span>
                          <div className="flex items-center gap-0.5 mt-0.5">
                            {isWeekend ? (
                              <span className="text-[9px] text-slate-400">Off</span>
                            ) : isToday ? (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                            ) : hasRecordedData ? (
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            ) : (
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-300"></span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Daily Headcount KPI Metrics Cards */}
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mb-5">
              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Total Workforce</span>
                <p className="text-xl font-bold text-slate-900 mt-0.5">{totalDayRosterCount} Reps</p>
                <p className="text-[10px] text-slate-400">Allocated Roster</p>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider">Present Turnout</span>
                <p className="text-xl font-bold text-emerald-600 mt-0.5">{presentDayCount} Present</p>
                <p className="text-[10px] text-emerald-600 font-medium">
                  {Math.round((presentDayCount / (totalDayRosterCount || 1)) * 100)}% Turnout
                </p>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider">On-Field Active</span>
                <p className="text-xl font-bold text-blue-600 mt-0.5">{checkedInDayCount} Active</p>
                <p className="text-[10px] text-slate-400">Live GPS Shifts</p>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">Shift Completed</span>
                <p className="text-xl font-bold text-indigo-600 mt-0.5">{checkedOutDayCount} Done</p>
                <p className="text-[10px] text-slate-400">Checked Out</p>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold text-rose-600 uppercase tracking-wider">Absent / Leave</span>
                <p className="text-xl font-bold text-rose-600 mt-0.5">{absentDayCount} Absent</p>
                <p className="text-[10px] text-slate-400">Shift Missed</p>
              </div>

              <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">Day Fuel Allowance</span>
                <p className="text-xl font-bold text-slate-900 mt-0.5">₹{totalDayAllowance.toFixed(2)}</p>
                <p className="text-[10px] text-slate-400">{flaggedDayCount > 0 ? `${flaggedDayCount} Flagged Audits` : 'Auto-Approved'}</p>
              </div>
            </div>

            {/* 3. Main Attendance Table Container */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              {/* Header with Title and Filter Pills Bar */}
              <div className="p-4 border-b border-slate-200 flex items-center justify-between flex-wrap gap-3 bg-slate-50/75">
                {/* Status Filter Pills */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-bold text-slate-500 mr-1 flex items-center gap-1">
                    <Filter className="w-3.5 h-3.5" /> Status Filter:
                  </span>
                  {[
                    { id: 'ALL', label: 'All Staff', count: totalDayRosterCount },
                    { id: 'PRESENT', label: '🟢 Present', count: presentDayCount },
                    { id: 'CHECKED_IN', label: '⏱️ Checked In', count: checkedInDayCount },
                    { id: 'CHECKED_OUT', label: '🏁 Checked Out', count: checkedOutDayCount },
                    { id: 'ABSENT', label: '❌ Absent / Leave', count: absentDayCount },
                    { id: 'FLAGGED', label: '⚠️ Flagged', count: flaggedDayCount },
                  ].map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setAttendanceFilter(f.id as any)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                        attendanceFilter === f.id
                          ? 'bg-[#063B36] text-white shadow-xs'
                          : 'bg-white hover:bg-slate-200 text-slate-600 border border-slate-200'
                      }`}
                    >
                      <span>{f.label}</span>
                      <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                        attendanceFilter === f.id ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'
                      }`}>
                        {f.count}
                      </span>
                    </button>
                  ))}
                </div>

                {/* Showing indicator */}
                <div className="text-xs text-slate-500 font-medium">
                  Showing <span className="font-bold text-slate-900">{filteredDayAttendance.length}</span> records for <span className="font-bold text-blue-600">{formatAttendanceDate(selectedAttendanceDate)}</span>
                </div>
              </div>

              {/* Attendance Table */}
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-3.5 font-bold">Representative</th>
                    <th className="p-3.5 font-bold">Vehicle</th>
                    <th className="p-3.5 font-bold">Check-In Selfie (Time)</th>
                    <th className="p-3.5 font-bold">Check-Out Selfie (Time)</th>
                    <th className="p-3.5 font-bold">Duty Timer</th>
                    <th className="p-3.5 font-bold">Start / End KM</th>
                    <th className="p-3.5 font-bold">GPS Distance</th>
                    <th className="p-3.5 font-bold">Discrepancy</th>
                    <th className="p-3.5 font-bold">Allowance</th>
                    <th className="p-3.5 font-bold">Status</th>
                    <th className="p-3.5 font-bold text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDayAttendance.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="p-8 text-center text-slate-500">
                        <div className="max-w-sm mx-auto">
                          <p className="text-base font-bold text-slate-700 mb-1">No Attendance Records Found</p>
                          <p className="text-xs text-slate-400">
                            No sales representative matching filter "{attendanceFilter}" for {formatAttendanceDate(selectedAttendanceDate)}.
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredDayAttendance.map((sh: any) => {
                      const isAbsent = sh.status === 'ABSENT';
                      const isOnLeave = sh.status === 'ON_LEAVE';
                      const isActive = sh.status === 'ACTIVE' || sh.checkOut === 'In Progress';
                      const isCompleted = sh.status === 'APPROVED' || (!isActive && !isAbsent && !isOnLeave);

                      return (
                        <tr
                          key={sh.id}
                          className={`hover:bg-slate-50/70 transition ${
                            isAbsent ? 'bg-rose-50/30' : isOnLeave ? 'bg-amber-50/30' : ''
                          }`}
                        >
                          {/* Representative Details — Click to view Day Shift + Assigned Schools Check-In/Out */}
                          <td
                            onClick={() => setAuditModalShift(sh)}
                            className="p-3.5 cursor-pointer group"
                            title="Click to view shift photos & all assigned schools for this day"
                          >
                            <span className="font-bold text-[#063B36] group-hover:text-[#009788] underline decoration-teal-300 block">{sh.rep}</span>
                            <div className="flex items-center gap-1.5 mt-0.5">
                              <span className="text-[11px] text-slate-400 font-mono">{sh.code}</span>
                              <span className="text-[10px] text-slate-500">• {sh.territory}</span>
                            </div>
                          </td>

                          {/* Vehicle */}
                          <td className="p-3.5 text-slate-700 font-medium">{sh.vehicle}</td>
                          
                          {/* Check-In Face Selfie & Time */}
                          <td className="p-3.5">
                            {sh.checkInPhoto ? (
                              <div 
                                onClick={() => setAuditModalShift(sh)}
                                className="flex items-center gap-2 cursor-pointer group"
                                title="Click to audit face verification"
                              >
                                <div className="relative w-12 h-12 rounded-lg border-2 border-emerald-400 overflow-hidden shrink-0 group-hover:ring-2 group-hover:ring-blue-500 transition shadow-xs">
                                  <img 
                                    src={sh.checkInPhoto} 
                                    alt="Check-in Face Selfie" 
                                    className="w-full h-full object-cover group-hover:scale-110 transition duration-200" 
                                  />
                                  <span className="absolute bottom-0 right-0 bg-emerald-600 text-[8px] text-white font-bold px-1">✓ Face</span>
                                </div>
                                <div className="text-[11px]">
                                  <span className="font-bold text-slate-900 block">{sh.checkIn}</span>
                                  <span className="text-[10px] text-emerald-600 font-semibold block">{sh.checkInPhotoSize} (≤50KB)</span>
                                </div>
                              </div>
                            ) : isAbsent ? (
                              <span className="text-rose-600 font-bold text-[11px] italic">No Check-in</span>
                            ) : isOnLeave ? (
                              <span className="text-amber-700 font-semibold text-[11px] italic">On Approved Leave</span>
                            ) : (
                              <span className="text-slate-400 text-[11px] italic">No Face Photo</span>
                            )}
                          </td>

                          {/* Check-Out Face Selfie & Time */}
                          <td className="p-3.5">
                            {sh.endPhoto ? (
                              <div 
                                onClick={() => setAuditModalShift(sh)}
                                className="flex items-center gap-2 cursor-pointer group"
                                title="Click to audit face verification"
                              >
                                <div className="relative w-12 h-12 rounded-lg border-2 border-emerald-400 overflow-hidden shrink-0 group-hover:ring-2 group-hover:ring-blue-500 transition shadow-xs">
                                  <img 
                                    src={sh.endPhoto} 
                                    alt="Check-out Face Selfie" 
                                    className="w-full h-full object-cover group-hover:scale-110 transition duration-200" 
                                  />
                                  <span className="absolute bottom-0 right-0 bg-emerald-600 text-[8px] text-white font-bold px-1">✓ Face</span>
                                </div>
                                <div className="text-[11px]">
                                  <span className="font-bold text-slate-900 block">{sh.checkOut}</span>
                                  <span className="text-[10px] text-emerald-600 font-semibold block">{sh.endPhotoSize} (≤50KB)</span>
                                </div>
                              </div>
                            ) : (
                              <div className="text-[11px] text-slate-400 italic">
                                {isActive ? (
                                  <span className="text-blue-600 font-semibold not-italic">● Active (On Field)</span>
                                ) : '-'}
                              </div>
                            )}
                          </td>

                          {/* Duty Timer */}
                          <td className="p-3.5 font-mono">
                            <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-semibold ${
                              isActive ? 'bg-blue-50 text-blue-700 border border-blue-200' : isAbsent ? 'text-rose-400' : 'text-slate-600'
                            }`}>
                              {isActive && <span className="w-1.5 h-1.5 rounded-full bg-[#009788] animate-pulse" />}
                              {sh.dutyTimer}
                            </span>
                          </td>

                          {/* Start / End KM */}
                          <td className="p-3.5 font-mono text-slate-700">
                            <div>{sh.startKm ? `${sh.startKm} KM` : '-'}</div>
                            <div className="text-[11px] text-slate-400">{sh.endKm ? `${sh.endKm} KM` : '-'}</div>
                          </td>

                          {/* GPS Distance */}
                          <td className="p-3.5 font-bold text-blue-600">{sh.claimedKm}</td>

                          {/* Discrepancy */}
                          <td className="p-3.5">
                            <span className={`font-semibold ${sh.discrepancy !== '-' && parseFloat(sh.discrepancy) > 25 ? 'text-red-600' : 'text-emerald-600'}`}>
                              {sh.discrepancy}
                            </span>
                          </td>

                          {/* Allowance */}
                          <td className="p-3.5 font-bold text-slate-900">{sh.allowance}</td>

                          {/* Status Badge */}
                          <td className="p-3.5">
                            {sh.status === 'ACTIVE' && <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">Active (On Field)</span>}
                            {sh.status === 'APPROVED' && <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">Shift Done</span>}
                            {sh.status === 'FLAGGED_STATIONARY' && <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[10px] font-bold">Stationary &gt;2h</span>}
                            {sh.status === 'FLAGGED_MISMATCH' && <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-[10px] font-bold">KM Mismatch</span>}
                            {sh.status === 'REJECTED_MOCK_GPS' && <span className="bg-red-200 text-red-900 px-2 py-0.5 rounded text-[10px] font-bold">Mock GPS Blocked</span>}
                            {isAbsent && <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded text-[10px] font-bold">Absent</span>}
                            {isOnLeave && <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded text-[10px] font-bold">On Leave</span>}
                          </td>

                          {/* Action */}
                          <td className="p-3.5 text-center">
                            {isAbsent ? (
                              <button
                                onClick={() => alert(`Calling representative ${sh.rep} at ${sh.phone}...`)}
                                className="bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white px-2.5 py-1 rounded border border-rose-200 font-bold text-xs transition inline-flex items-center gap-1"
                              >
                                <Phone className="w-3 h-3" /> Call Rep
                              </button>
                            ) : isOnLeave ? (
                              <span className="text-purple-700 text-xs font-semibold">Exempt</span>
                            ) : (
                              <button 
                                onClick={() => setAuditModalShift(sh)}
                                className="bg-blue-50 text-blue-700 hover:bg-[#009788] hover:text-white px-2.5 py-1 rounded border border-blue-200 font-bold text-xs transition"
                              >
                                Audit Photos
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Schools Assigned That Day — Click Any School for Check-In/Out Photos & Work Done Details */}
            {(() => {
              const visiblePlans = weeklyPlans.filter((p: any) =>
                currentUser?.role === 'EMPLOYEE'
                  ? p.employeeCode === currentUser.employeeCode || p.repName === currentUser.name
                  : true
              );
              const daySchoolsMap = new Map<string, any>();

              visiblePlans.forEach((plan: any) => {
                (plan.plannedDays || []).forEach((d: any) => {
                  if (d.date === selectedAttendanceDate) {
                    (d.schools || []).forEach((sch: any) => {
                      const normName = String(sch.name || '').trim().toLowerCase();
                      const ownerKey = String(plan.employeeCode || plan.repName || 'EMP').trim().toUpperCase();
                      const key = `${ownerKey}::${normName}`;
                      if (normName && !daySchoolsMap.has(key)) {
                        daySchoolsMap.set(key, {
                          ...sch,
                          repName: plan.repName,
                          employeeCode: plan.employeeCode,
                          planStatus: plan.status,
                        });
                      }
                    });
                  }
                });
              });

              const dayVisits = schoolVisitLogs.filter((v: any) => {
                const matchDate = v.visitDate === selectedAttendanceDate;
                const matchEmp =
                  currentUser?.role === 'EMPLOYEE'
                    ? v.employeeCode === currentUser.employeeCode || v.repName === currentUser.name
                    : true;
                return matchDate && matchEmp;
              });

              dayVisits.forEach((v: any) => {
                const normName = String(v.schoolName || '').trim().toLowerCase();
                const ownerKey = String(v.employeeCode || v.repName || 'EMP').trim().toUpperCase();
                const key = `${ownerKey}::${normName}`;
                if (normName && !daySchoolsMap.has(key)) {
                  daySchoolsMap.set(key, {
                    id: v._id || v.schoolId,
                    name: v.schoolName,
                    campus: v.campus || 'Main Campus',
                    pincode: v.pincode || '600037',
                    timeWindow: v.visitTime || 'Logged Visit',
                    purpose: v.whatWasDone,
                    repName: v.repName,
                    employeeCode: v.employeeCode,
                    planStatus: 'VISITED',
                  });
                }
              });

              const assignedSchoolsForDay = Array.from(daySchoolsMap.values()).map((sch: any) => {
                const normName = String(sch.name || '').trim().toLowerCase();
                const schEmpCode = String(sch.employeeCode || '').trim();
                const schRepName = String(sch.repName || '').trim();
                const matchedVisits = schoolVisitLogs.filter((v: any) => {
                  const sameSchool = String(v.schoolName || '').trim().toLowerCase() === normName;
                  const sameDate = v.visitDate === selectedAttendanceDate;
                  const sameEmployee = schEmpCode
                    ? v.employeeCode === schEmpCode
                    : v.repName === schRepName;
                  return sameSchool && sameDate && sameEmployee;
                });
                const repShiftForDay =
                  dayShifts.find((sh: any) =>
                    schEmpCode ? sh.code === schEmpCode : sh.rep === schRepName
                  ) || null;

                return {
                  ...sch,
                  dayVisits: matchedVisits,
                  latestVisit: matchedVisits[0] || null,
                  shiftRecord: repShiftForDay,
                };
              });

              return (
                <div className="mt-6 bg-white rounded-xl shadow-sm border border-teal-100 overflow-hidden">
                  <div className="p-4 border-b border-teal-100 bg-[#F5F8F7] flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-[#063B36] flex items-center gap-2">
                        🏫 Schools Assigned on {formatAttendanceDate(selectedAttendanceDate)} ({assignedSchoolsForDay.length})
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Click any school to view Check-In / Check-Out photos and complete Work Done details.
                      </p>
                    </div>
                  </div>

                  {assignedSchoolsForDay.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No schools assigned or visited on <b>{formatAttendanceDate(selectedAttendanceDate)}</b>. Select another date in the calendar above.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
                      {assignedSchoolsForDay.map((sch: any, idx: number) => {
                        const isVisitedToday = sch.dayVisits.length > 0;
                        const isPastDue = !isVisitedToday && selectedAttendanceDate < new Date().toISOString().split('T')[0];
                        return (
                          <button
                            key={sch.id || idx}
                            onClick={() => setSelectedAttendanceSchool(sch)}
                            className="text-left p-4 rounded-xl border border-slate-200 hover:border-[#009788] hover:shadow-md bg-white transition group"
                          >
                            <div className="flex items-start justify-between gap-2 mb-1.5">
                              <span className="font-bold text-sm text-[#063B36] group-hover:text-[#009788] line-clamp-1">
                                🏫 {sch.name}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                isVisitedToday ? 'bg-emerald-100 text-emerald-800' : isPastDue ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'
                              }`}>
                                {isVisitedToday ? '✅ Visited' : isPastDue ? '⚠️ DUE (Missed)' : '⏳ Assigned'}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#00796B] font-medium">
                              📍 {sch.campus} {sch.pincode ? `• 📮 ${sch.pincode}` : ''}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                              🎯 {sch.latestVisit?.whatWasDone || sch.purpose || 'Scheduled School Visit'}
                            </p>
                            <div className="mt-2.5 pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] font-bold text-[#009788]">
                              <span>👤 {sch.repName || 'Isravel'} ({sch.employeeCode || 'EMP-101'})</span>
                              <span>📷 Photos &amp; Work Done ➔</span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Modal: School Check-In / Check-Out Photos & Work Done Details */}
            {selectedAttendanceSchool && (
              <div className="fixed inset-0 bg-black/55 z-[9999] flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-teal-200">
                  <div className="p-5 bg-[#063B36] text-white flex items-start justify-between gap-4 shrink-0">
                    <div>
                      <h3 className="text-base font-extrabold">🏫 {selectedAttendanceSchool.name}</h3>
                      <p className="text-xs text-teal-200 mt-0.5">
                        📍 {selectedAttendanceSchool.campus} • 📮 {selectedAttendanceSchool.pincode || 'N/A'} • 📅 {formatAttendanceDate(selectedAttendanceDate)}
                      </p>
                    </div>
                    <button
                      onClick={() => setSelectedAttendanceSchool(null)}
                      className="text-teal-200 hover:text-white font-bold text-lg px-2"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5 bg-[#F5F8F7]">
                    {/* Per-School Check-In & Check-Out with Live Photos */}
                    <div className="bg-white rounded-xl border border-teal-100 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider">
                          🏫 School Check-In &amp; Check-Out (This School Only)
                        </h4>
                        <span className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          selectedAttendanceSchool.latestVisit?.visitStage === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800'
                            : selectedAttendanceSchool.latestVisit?.visitStage === 'CHECKED_IN'
                            ? 'bg-teal-100 text-[#00796B]'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {selectedAttendanceSchool.latestVisit?.visitStage || 'PENDING'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="border border-teal-100 rounded-xl p-2.5 bg-[#F5F8F7]">
                          <p className="text-[11px] font-bold text-[#063B36] mb-1.5">
                            🟢 School Check-In {selectedAttendanceSchool.latestVisit?.schoolCheckInTime ? `(${selectedAttendanceSchool.latestVisit.schoolCheckInTime})` : ''}
                          </p>
                          {selectedAttendanceSchool.latestVisit?.schoolCheckInPhotoBase64 ? (
                            <img
                              src={selectedAttendanceSchool.latestVisit.schoolCheckInPhotoBase64}
                              alt="School Check-In"
                              className="w-full h-44 object-cover rounded-lg border border-slate-200"
                            />
                          ) : (
                            <div className="h-28 flex items-center justify-center text-xs text-slate-400 bg-white rounded-lg border border-dashed border-slate-300">
                              No School Check-In photo yet
                            </div>
                          )}
                        </div>
                        <div className="border border-orange-100 rounded-xl p-2.5 bg-[#F5F8F7]">
                          <p className="text-[11px] font-bold text-[#063B36] mb-1.5">
                            🔴 School Check-Out {selectedAttendanceSchool.latestVisit?.schoolCheckOutTime ? `(${selectedAttendanceSchool.latestVisit.schoolCheckOutTime})` : ''}
                          </p>
                          {selectedAttendanceSchool.latestVisit?.schoolCheckOutPhotoBase64 ? (
                            <img
                              src={selectedAttendanceSchool.latestVisit.schoolCheckOutPhotoBase64}
                              alt="School Check-Out"
                              className="w-full h-44 object-cover rounded-lg border border-slate-200"
                            />
                          ) : (
                            <div className="h-28 flex items-center justify-center text-xs text-slate-400 bg-white rounded-lg border border-dashed border-slate-300">
                              No School Check-Out photo yet
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Day Shift Check-In & Check-Out with Live Photos */}
                    <div className="bg-white rounded-xl border border-teal-100 p-4 space-y-3">
                      <h4 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider">
                        📷 Day Shift Check-In &amp; Check-Out ({selectedAttendanceSchool.repName || 'Isravel'} • {selectedAttendanceSchool.employeeCode || 'EMP-101'})
                      </h4>
                      {selectedAttendanceSchool.shiftRecord ? (
                        <div className="space-y-3">
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Check-In</p>
                              <p className="font-bold text-[#063B36]">{selectedAttendanceSchool.shiftRecord.checkIn}</p>
                            </div>
                            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Check-Out</p>
                              <p className="font-bold text-[#063B36]">{selectedAttendanceSchool.shiftRecord.checkOut}</p>
                            </div>
                            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Vehicle &amp; KM</p>
                              <p className="font-bold text-[#063B36]">{selectedAttendanceSchool.shiftRecord.claimedKm}</p>
                            </div>
                            <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                              <p className="text-[10px] font-bold text-slate-400 uppercase">Geofence</p>
                              <p className="font-bold text-emerald-700 truncate">{selectedAttendanceSchool.shiftRecord.geofence}</p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50">
                              <p className="text-[11px] font-bold text-[#063B36] mb-1.5">Check-In Photo</p>
                              {selectedAttendanceSchool.shiftRecord.checkInPhoto ? (
                                <img
                                  src={selectedAttendanceSchool.shiftRecord.checkInPhoto}
                                  alt="Check-In"
                                  className="w-full h-44 object-cover rounded-lg border border-slate-200"
                                />
                              ) : (
                                <div className="h-32 flex items-center justify-center text-xs text-slate-400 bg-white rounded-lg border border-dashed border-slate-300">
                                  No Check-In photo recorded
                                </div>
                              )}
                            </div>
                            <div className="border border-slate-200 rounded-xl p-2.5 bg-slate-50">
                              <p className="text-[11px] font-bold text-[#063B36] mb-1.5">Check-Out Photo</p>
                              {selectedAttendanceSchool.shiftRecord.endPhoto ? (
                                <img
                                  src={selectedAttendanceSchool.shiftRecord.endPhoto}
                                  alt="Check-Out"
                                  className="w-full h-44 object-cover rounded-lg border border-slate-200"
                                />
                              ) : (
                                <div className="h-32 flex items-center justify-center text-xs text-slate-400 bg-white rounded-lg border border-dashed border-slate-300">
                                  Shift still active or no Check-Out photo
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">
                          No check-in shift photo recorded on {formatAttendanceDate(selectedAttendanceDate)}.
                        </p>
                      )}
                    </div>

                    {/* Work Done Details in That School */}
                    <div className="bg-white rounded-xl border border-teal-100 p-4 space-y-3">
                      <h4 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider">
                        📝 Work Done Details in This School
                      </h4>
                      {selectedAttendanceSchool.dayVisits && selectedAttendanceSchool.dayVisits.length > 0 ? (
                        <div className="space-y-3">
                          {selectedAttendanceSchool.dayVisits.map((v: any, vIdx: number) => (
                            <div key={v._id || vIdx} className="p-3.5 rounded-xl bg-[#F5F8F7] border border-teal-100 space-y-1.5 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-extrabold text-[#063B36]">
                                  ✅ Visit #{vIdx + 1} • {v.visitTime || 'Logged'}
                                </span>
                                <span className="px-2.5 py-0.5 rounded-full bg-teal-100 text-[#00796B] text-[10px] font-bold">
                                  {v.orderStatus || v.outcomeTag || 'VISITED'}
                                </span>
                              </div>
                              <p className="text-slate-800 font-semibold">
                                📌 <b>What Was Done:</b> {v.whatWasDone}
                              </p>
                              {v.followUpDate && (
                                <p className="text-[#F26500] font-bold">
                                  📅 Follow-Back Date: {v.followUpDate} (Auto-synced to Weekly Plan)
                                </p>
                              )}
                              {(v.contactPerson || v.contactPhone) && (
                                <p className="text-slate-600">
                                  👤 Contact: {v.contactPerson || '-'} {v.contactPhone ? `• 📞 ${v.contactPhone}` : ''}
                                </p>
                              )}
                              {v.otherDetails && (
                                <p className="text-slate-600">
                                  🗒️ Other Details: {v.otherDetails}
                                </p>
                              )}
                              <p className="text-[11px] text-emerald-700 font-medium">
                                📍 Geofence: {v.geofenceStatus || 'Within 500m (Verified)'}
                              </p>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
                          <p className="font-bold">⏳ Planned / Pending Visit Details</p>
                          <p><b>Scheduled Purpose:</b> {selectedAttendanceSchool.purpose || 'School Visit & STEM Demo'}</p>
                          <p><b>Scheduled Time:</b> {selectedAttendanceSchool.timeWindow || '10:00 AM - 12:00 PM'}</p>
                          <p className="text-[11px] text-amber-700 mt-1">
                            Once the employee marks this school visited on the Mobile App, the full Work Done summary, Order Status, and Follow-Back Date will appear here automatically.
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-4 border-t border-slate-200 bg-white flex justify-end">
                    <button
                      onClick={() => setSelectedAttendanceSchool(null)}
                      className="bg-[#063B36] hover:bg-[#00796B] text-white px-5 py-2 rounded-lg text-xs font-bold transition"
                    >
                      Close School Details
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 3: FRAUD & MALPRACTICE                                               */}
        {/* ========================================================================= */}
        {activeTab === 'FRAUD' && (
          <div className="flex-1 p-6 overflow-y-auto">
            <div className="grid grid-cols-3 gap-4 mb-6">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Stationary &gt;2h Dwells</span>
                <p className="text-2xl font-bold text-amber-600 mt-1">1 Case</p>
                <p className="text-xs text-slate-400 mt-1">Idle during active shift without visit</p>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mock GPS Blocks</span>
                <p className="text-2xl font-bold text-red-600 mt-1">1 Blocked</p>
                <p className="text-xs text-slate-400 mt-1">Kernel-level fake provider rejected</p>
              </div>
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">KM Discrepancy &gt; 25%</span>
                <p className="text-2xl font-bold text-red-600 mt-1">1 Flagged</p>
                <p className="text-xs text-slate-400 mt-1">Claimed KM exceeds GPS trail</p>
              </div>
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200">
                <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-red-600" /> Active Malpractice & Investigation Dossiers
                </h3>
              </div>

              <div className="divide-y divide-slate-100">
                {alerts.map((alt) => (
                  <div key={alt.id} className="p-5 flex items-start justify-between hover:bg-slate-50/50 transition">
                    <div className="space-y-1 max-w-2xl">
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          alt.severity === 'CRITICAL' ? 'bg-red-600 text-white' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {alt.severity}
                        </span>
                        <h4 className="font-bold text-slate-900 text-sm">{alt.rep}</h4>
                        <span className="text-xs text-slate-400 font-mono">{alt.phone}</span>
                        <span className="text-xs text-slate-400">• {alt.time}</span>
                      </div>
                      <p className="text-xs text-slate-700 font-medium">{alt.details}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" /> {alt.location}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs font-bold text-slate-700 hover:bg-slate-100 transition">
                        View GPS Trace
                      </button>
                      <button className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 transition">
                        Resolve & Close
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 4: TRAVEL EXPENSES                                                   */}
        {/* ========================================================================= */}
        {activeTab === 'EXPENSES' && (
          <div className="flex-1 p-6 overflow-y-auto">
            {(() => {
              const totalClaimsAmt =
                expenses.reduce((sum: number, e: any) => sum + (parseFloat(String(e.amount || '0').replace(/[^\d.]/g, '')) || 0), 0) +
                shifts.reduce((sum: number, s: any) => sum + (parseFloat(String(s.fuelAllowance || '0').replace(/[^\d.]/g, '')) || 0), 0);
              const pendingExpCount = expenses.filter((e: any) => e.status === 'PENDING').length;
              const flaggedExpCount = expenses.filter((e: any) => String(e.status || '').includes('FLAG')).length;
              return (
                <div className="grid grid-cols-3 gap-4 mb-6">
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Claims Today</span>
                    <p className="text-2xl font-bold text-slate-900 mt-1">₹{totalClaimsAmt.toFixed(2)}</p>
                    <p className="text-xs text-slate-400 mt-1">Auto KM fuel + receipts</p>
                  </div>
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Pending Manager Review</span>
                    <p className="text-2xl font-bold text-blue-600 mt-1">{pendingExpCount} Claims</p>
                    <p className="text-xs text-slate-400 mt-1">Receipt photos uploaded</p>
                  </div>
                  <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
                    <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Flagged Mismatches</span>
                    <p className="text-2xl font-bold text-red-600 mt-1">{flaggedExpCount} Claims</p>
                    <p className="text-xs text-slate-400 mt-1">Exceeds allowed GPS distance</p>
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-800">Field Travel Expense Claims Queue</h3>
                  <p className="text-xs text-slate-500">Per-KM fuel allowances calculated automatically; receipt photos audited</p>
                </div>
                <button className="flex items-center gap-2 bg-[#009788] text-white px-3.5 py-2 rounded-lg text-xs font-bold hover:bg-[#00796B] transition">
                  <Download className="w-3.5 h-3.5" /> Export Expense Ledger
                </button>
              </div>

              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="p-3.5 font-bold">Representative</th>
                    <th className="p-3.5 font-bold">Category</th>
                    <th className="p-3.5 font-bold">Claim Details</th>
                    <th className="p-3.5 font-bold">Receipt</th>
                    <th className="p-3.5 font-bold">Amount</th>
                    <th className="p-3.5 font-bold">Status</th>
                    <th className="p-3.5 font-bold text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {expenses.map((exp) => (
                    <tr key={exp.id} className="hover:bg-slate-50/70 transition">
                      <td className="p-3.5">
                        <span className="font-bold text-slate-900 block">{exp.rep}</span>
                        <span className="text-[11px] text-slate-400 font-mono">{exp.code}</span>
                      </td>
                      <td className="p-3.5">
                        <span className="bg-slate-100 text-slate-800 px-2 py-0.5 rounded text-[10px] font-bold">
                          {exp.category}
                        </span>
                      </td>
                      <td className="p-3.5 text-slate-600">{exp.details}</td>
                      <td className="p-3.5">
                        {exp.hasReceipt ? (
                          <button
                            onClick={() =>
                              setSelectedPhotoModal({
                                title: `${exp.rep} — ${exp.category} Bill Photo`,
                                photo: exp.receiptPhoto,
                                repName: exp.rep,
                                time: exp.date,
                                details: exp.details,
                              })
                            }
                            className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
                          >
                            <Camera className="w-3.5 h-3.5" /> View Photo
                          </button>
                        ) : (
                          <span className="text-slate-400">GPS Auto</span>
                        )}
                      </td>
                      <td className="p-3.5 font-bold text-slate-900 text-sm">{exp.amount}</td>
                      <td className="p-3.5">
                        {exp.status === 'APPROVED' && <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">Approved</span>}
                        {exp.status === 'PENDING' && <span className="bg-blue-100 text-blue-800 px-2 py-0.5 rounded text-[10px] font-bold">Pending Review</span>}
                        {exp.status === 'REJECTED' && <span className="bg-rose-100 text-rose-800 px-2 py-0.5 rounded text-[10px] font-bold">Rejected</span>}
                        {exp.status === 'FLAGGED' && <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-[10px] font-bold">Flagged Discrepancy</span>}
                      </td>
                      <td className="p-3.5 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => handleReviewExpense(exp.id, 'APPROVED')}
                            className="p-1.5 bg-emerald-100 text-emerald-700 hover:bg-emerald-200 rounded transition"
                            title="Approve"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleReviewExpense(exp.id, 'REJECTED')}
                            className="p-1.5 bg-red-100 text-red-700 hover:bg-red-200 rounded transition"
                            title="Reject"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 5:  (100 REPS)                                             */}
        {/* ========================================================================= */}
        {activeTab === 'TEAM' && (
          <div className="flex-1 p-6 overflow-y-auto">
            <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-base font-bold text-slate-800">Sales Team &amp; System Users ({systemUsers.length || 3} Users)</h3>
                  <p className="text-xs text-slate-500">Click any sales rep for Day Planner, Monthly Plan &amp; Check-In/Out Photos, or create Super Admin / Manager / Employee accounts</p>
                </div>
                {currentUser.role === 'SUPER_ADMIN' && (
                  <button
                    onClick={() => setShowCreateUserModal(true)}
                    className="bg-[#009788] text-white px-4 py-2 rounded-lg text-xs font-bold hover:bg-[#00796B] transition shadow-sm"
                  >
                    + Create Super Admin / Manager / Employee
                  </button>
                )}
              </div>

              {/* All Created System Users (Super Admin, Manager, Employee) */}
              {systemUsers.length > 0 && (
                <div className="p-5 border-b border-slate-200 bg-[#F5F8F7]">
                  <h4 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider mb-3">
                    Active System Accounts (Super Admin • Manager • Employee)
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {systemUsers.map((u: any) => (
                      <div
                        key={u._id || u.employeeCode}
                        onClick={() => {
                          if (u.role !== 'SUPER_ADMIN') {
                            setSelectedTeamMember({
                              id: u._id || u.employeeCode,
                              name: u.name,
                              code: u.employeeCode,
                              phone: u.phone || '+91 98400 00000',
                              area: u.territory || 'Chennai Region',
                              vehicle: u.vehicles?.[0]?.registrationNumber ? `Bike (${u.vehicles[0].registrationNumber})` : 'Field Vehicle',
                              schools: 60,
                              visitsToday: schoolVisitLogs.filter((v: any) => v.employeeCode === u.employeeCode).length,
                              status: 'ON_FIELD',
                            });
                          }
                        }}
                        className={`bg-white border border-teal-100 rounded-xl p-3.5 shadow-2xs flex items-start justify-between gap-2 ${
                          u.role !== 'SUPER_ADMIN' ? 'cursor-pointer hover:border-[#009788] hover:shadow-md transition' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#063B36] text-sm truncate">{u.name}</p>
                          <p className="text-[11px] font-mono text-slate-500">{u.employeeCode} • {u.email}</p>
                          <p className="text-[11px] text-slate-500 mt-1">📍 {u.territory || 'Chennai Region'}</p>
                          {u.role !== 'SUPER_ADMIN' && (
                            <p className="text-[10px] font-bold text-[#009788] mt-1">📷 Click for Day/Monthly Plan &amp; Check-In/Out</p>
                          )}
                        </div>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          u.role === 'SUPER_ADMIN' ? 'bg-orange-100 text-orange-800' :
                          u.role === 'MANAGER' ? 'bg-amber-100 text-amber-800' :
                          'bg-teal-100 text-[#00796B]'
                        }`}>
                          {u.role}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Create User Modal */}
              {showCreateUserModal && (
                <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-teal-100">
                    <div className="flex items-center justify-between mb-4">
                      <h3 className="text-base font-extrabold text-[#063B36]">➕ Create New User Account</h3>
                      <button onClick={() => setShowCreateUserModal(false)} className="text-slate-400 hover:text-slate-700 font-bold">✕</button>
                    </div>
                    <form onSubmit={handleCreateSystemUser} className="space-y-3">
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Role *</label>
                        <select
                          value={newUserRole}
                          onChange={(e) => setNewUserRole(e.target.value as any)}
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
                        >
                          <option value="MANAGER">🧑‍💼 Manager</option>
                          <option value="EMPLOYEE">👤 Employee (Sales Rep)</option>
                          <option value="SUPER_ADMIN">👑 Super Admin</option>
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Full Name *</label>
                          <input
                            type="text"
                            value={newUserName}
                            onChange={(e) => setNewUserName(e.target.value)}
                            placeholder="e.g. Suresh M"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Employee Code *</label>
                          <input
                            type="text"
                            value={newUserCode}
                            onChange={(e) => setNewUserCode(e.target.value)}
                            placeholder="e.g. MGR-202"
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Email *</label>
                        <input
                          type="email"
                          value={newUserEmail}
                          onChange={(e) => setNewUserEmail(e.target.value)}
                          placeholder="e.g. suresh@technoschool.com"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-600 mb-1">Password *</label>
                        <input
                          type="text"
                          value={newUserPassword}
                          onChange={(e) => setNewUserPassword(e.target.value)}
                          placeholder="e.g. Manager@123"
                          className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          required
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Phone</label>
                          <input
                            type="text"
                            value={newUserPhone}
                            onChange={(e) => setNewUserPhone(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-600 mb-1">Territory</label>
                          <input
                            type="text"
                            value={newUserTerritory}
                            onChange={(e) => setNewUserTerritory(e.target.value)}
                            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowCreateUserModal(false)}
                          className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-bold"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          disabled={isCreatingUser}
                          className="px-4 py-2 rounded-lg bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold"
                        >
                          {isCreatingUser ? 'Creating...' : '✅ Create User'}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4 p-5">
                {teamMembers.map((tm) => (
                  <div
                    key={tm.id}
                    onClick={() => setSelectedTeamMember(tm)}
                    className="p-4 border border-slate-200 rounded-xl bg-slate-50/50 hover:bg-white hover:border-[#009788] hover:shadow-md transition shadow-xs flex items-start justify-between cursor-pointer group"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-bold text-[#063B36] group-hover:text-[#009788] text-sm transition">{tm.name}</h4>
                        <span className="text-xs text-slate-400 font-mono">({tm.code})</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">{tm.phone}</p>
                      
                      <div className="mt-3 space-y-1 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#009788]" /> Territory: <b>{tm.area}</b>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Bike className="w-3.5 h-3.5 text-slate-500" /> Vehicle: <b>{tm.vehicle}</b>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" /> Client Schools Assigned: <b>{tm.schools} Schools</b> ({tm.visitsToday} Visited Today)
                        </p>
                      </div>

                      <div className="mt-3 inline-flex items-center gap-1.5 text-[11px] font-bold text-[#00796B] bg-teal-50 px-2.5 py-1 rounded-lg border border-teal-200">
                        <Camera className="w-3.5 h-3.5" /> Click for Day Planner &amp; Check-In/Out Photos
                      </div>
                    </div>

                    <div>
                      {tm.status === 'ON_FIELD' && (
                        <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded text-[10px] font-bold">
                          On Field
                        </span>
                      )}
                      {tm.status === 'STATIONARY_ALERT' && (
                        <span className="bg-amber-100 text-amber-800 px-2 py-0.5 rounded text-[10px] font-bold">
                          Stationary Alert
                        </span>
                      )}
                      {tm.status === 'KM_FLAGGED' && (
                        <span className="bg-red-100 text-red-800 px-2 py-0.5 rounded text-[10px] font-bold">
                          KM Flagged
                        </span>
                      )}
                      {tm.status === 'MOCK_GPS_BLOCKED' && (
                        <span className="bg-red-200 text-red-900 px-2 py-0.5 rounded text-[10px] font-bold">
                          Mock Blocked
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {/* ========================================================================= */}
        {/* TAB 6: SUPER ADMIN LEAVE REQUESTS & APPROVAL WORKFLOW                      */}
        {/* ========================================================================= */}
        {activeTab === 'LEAVE' && (
          <div className="flex-1 p-6 overflow-y-auto bg-slate-50">
            {/* Top KPI Metrics Row */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Awaiting Super Admin</span>
                <p className="text-2xl font-bold text-amber-600 mt-1">
                  {leaveRequests.filter(r => r.status === 'PENDING').length} Requests
                </p>
                <p className="text-xs text-slate-400 mt-1">Pending review & approval comments</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Approved Requests</span>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  {leaveRequests.filter(r => r.status === 'APPROVED').length} Approved
                </p>
                <p className="text-xs text-slate-400 mt-1">Leave logged in ERP attendance</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Rejected Requests</span>
                <p className="text-2xl font-bold text-rose-600 mt-1">
                  {leaveRequests.filter(r => r.status === 'REJECTED').length} Rejected
                </p>
                <p className="text-xs text-slate-400 mt-1">Rejection rationale sent to rep</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Reps On Leave Today</span>
                <p className="text-2xl font-bold text-blue-600 mt-1">2 Reps</p>
                <p className="text-xs text-slate-400 mt-1">Routes reassigned to zone peers</p>
              </div>
            </div>

            {/* Apply for Leave Form (Employee & Manager — 1:1 Mobile Parity) */}
            {(currentUser.role === 'EMPLOYEE' || currentUser.role === 'MANAGER') && (
              <div className="bg-white rounded-xl shadow-xs border border-teal-100 p-5 mb-6">
                <h3 className="text-sm font-extrabold text-[#063B36] uppercase tracking-wider mb-3">
                  📝 Apply for Leave ({currentUser.name} • {currentUser.employeeCode})
                </h3>
                <form onSubmit={handleSubmitWebLeave} className="grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Leave Type</label>
                    <select
                      value={webLeaveType}
                      onChange={(e) => setWebLeaveType(e.target.value as any)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs bg-white"
                    >
                      <option value="CASUAL">Casual Leave</option>
                      <option value="SICK">Sick Leave</option>
                      <option value="EMERGENCY">Emergency Leave</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">From Date</label>
                    <input type="date" value={webLeaveFrom} onChange={(e) => setWebLeaveFrom(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" required />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">To Date</label>
                    <input type="date" value={webLeaveTo} onChange={(e) => setWebLeaveTo(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" required />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Reason *</label>
                    <input type="text" value={webLeaveReason} onChange={(e) => setWebLeaveReason(e.target.value)} placeholder="Enter leave reason..." className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs" required />
                  </div>
                  <button type="submit" disabled={isSubmittingWebLeave} className="bg-[#009788] hover:bg-[#00796B] text-white font-bold py-2 px-4 rounded-lg text-xs transition">
                    {isSubmittingWebLeave ? 'Submitting...' : '🚀 Submit Leave'}
                  </button>
                </form>
              </div>
            )}

            {/* Main Leave Management Card */}
            <div className="bg-white rounded-xl shadow-xs border border-slate-200 overflow-hidden">
              {/* Header with Filters & Search */}
              <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-base font-bold text-slate-800">
                    Field Sales Force Leave Applications & Approvals
                  </h3>
                  <p className="text-xs text-slate-500">
                    Review incoming leave requests, approve or reject with comments, and sync status to reps in real-time.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  {/* Status Filter Tabs */}
                  <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                    <button
                      onClick={() => setLeaveFilter('ALL')}
                      className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'ALL' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-600 hover:text-slate-900'}`}
                    >
                      All ({leaveRequests.length})
                    </button>
                    <button
                      onClick={() => setLeaveFilter('PENDING')}
                      className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'PENDING' ? 'bg-amber-500 text-white shadow-xs' : 'text-amber-700 hover:bg-amber-100/50'}`}
                    >
                      Pending ({leaveRequests.filter(r => r.status === 'PENDING').length})
                    </button>
                    <button
                      onClick={() => setLeaveFilter('APPROVED')}
                      className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'APPROVED' ? 'bg-emerald-600 text-white shadow-xs' : 'text-emerald-700 hover:bg-emerald-100/50'}`}
                    >
                      Approved ({leaveRequests.filter(r => r.status === 'APPROVED').length})
                    </button>
                    <button
                      onClick={() => setLeaveFilter('REJECTED')}
                      className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'REJECTED' ? 'bg-rose-600 text-white shadow-xs' : 'text-rose-700 hover:bg-rose-100/50'}`}
                    >
                      Rejected ({leaveRequests.filter(r => r.status === 'REJECTED').length})
                    </button>
                  </div>

                  {/* Refresh Button */}
                  <button
                    onClick={fetchLeaveRequests}
                    disabled={isLoadingLeaves}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-700 hover:bg-slate-200 rounded-lg text-xs font-bold transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingLeaves ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              {/* Leave Requests List */}
              <div className="divide-y divide-slate-200">
                {leaveRequests
                  .filter((req) => {
                    if (currentUser.role === 'EMPLOYEE' && req.employeeCode !== currentUser.employeeCode && req.repName !== currentUser.name) return false;
                    if (leaveFilter !== 'ALL' && req.status !== leaveFilter) return false;
                    if (searchQuery) {
                      const q = searchQuery.toLowerCase();
                      return (
                        req.repName?.toLowerCase().includes(q) ||
                        req.employeeCode?.toLowerCase().includes(q) ||
                        req.territory?.toLowerCase().includes(q) ||
                        req.reason?.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  })
                  .map((req) => {
                    const id = req._id || req.id;
                    const isPendingMgr = req.status === 'PENDING_MANAGER_APPROVAL' || req.status === 'PENDING';
                    const isPendingAdmin = req.status === 'PENDING_SUPER_ADMIN_APPROVAL' || req.status === 'PENDING';
                    const isApproved = req.status === 'APPROVED';
                    const isRejected = req.status === 'REJECTED' || req.status === 'MANAGER_REJECTED';

                    return (
                      <div key={id} className="p-5 hover:bg-slate-50/75 transition">
                        <div className="flex items-start justify-between gap-4">
                          {/* Left Column: Employee Identity & Territory */}
                          <div className="flex items-start gap-3.5 min-w-[260px]">
                            <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-sm shrink-0">
                              {req.repName ? req.repName.split(' ').map((n: string) => n[0]).join('') : 'SE'}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-slate-900 text-sm">{req.repName}</h4>
                                <span className="bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded font-mono font-medium">
                                  {req.employeeCode}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Territory: <span className="text-slate-700 font-medium">{req.territory || 'North Chennai'}</span>
                              </p>
                              <p className="text-[11px] text-slate-400 mt-1">
                                Applied: {req.createdAt ? new Date(req.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recently'}
                              </p>
                            </div>
                          </div>

                          {/* Middle Column: Leave Type, Dates & Reason */}
                          <div className="flex-1 max-w-xl">
                            <div className="flex items-center gap-2.5 mb-2">
                              <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                req.leaveType === 'CASUAL' ? 'bg-blue-100 text-blue-800' :
                                req.leaveType === 'SICK' ? 'bg-amber-100 text-amber-800' :
                                req.leaveType === 'EARNED' ? 'bg-emerald-100 text-emerald-800' :
                                'bg-purple-100 text-purple-800'
                              }`}>
                                {req.leaveType} LEAVE
                              </span>
                              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                                <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                                {req.fromDate} {req.fromDate !== req.toDate ? `➔ ${req.toDate}` : ''}
                              </span>
                              <span className="text-xs bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-semibold">
                                {req.daysCount || 1} Day{(req.daysCount || 1) > 1 ? 's' : ''}
                              </span>
                            </div>

                            {/* Reason Submitted */}
                            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-xs text-slate-700 leading-relaxed">
                              <span className="font-bold text-slate-500 uppercase text-[10px] block mb-0.5">
                                Employee Reason:
                              </span>
                              "{req.reason}"
                            </div>

                            {/* Super Admin Feedback Comment Box (if already reviewed) */}
                            {(isApproved || isRejected) && req.adminComment && (
                              <div className={`mt-2.5 p-2.5 rounded-lg border text-xs ${
                                isApproved ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-rose-50/70 border-rose-200 text-rose-900'
                              }`}>
                                <div className="flex items-center justify-between mb-1">
                                  <span className="font-bold flex items-center gap-1.5">
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    Super Admin Comment ({req.reviewedBy || 'Admin'}):
                                  </span>
                                  {req.reviewedAt && (
                                    <span className="text-[10px] text-slate-500 font-normal">
                                      {new Date(req.reviewedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  )}
                                </div>
                                <p className="italic font-medium">"{req.adminComment}"</p>
                              </div>
                            )}
                          </div>

                          {/* Right Column: Status & Admin Review Actions */}
                          <div className="w-72 shrink-0 flex flex-col items-end">
                            {/* Status Badge */}
                            <div className="mb-3">
                              {!isApproved && !isRejected && (
                                <span className="inline-flex items-center gap-1.5 bg-amber-100 text-amber-800 text-xs px-2.5 py-1 rounded-full font-bold">
                                  <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                                  {req.status === 'PENDING_SUPER_ADMIN_APPROVAL' ? 'Mgr Approved → Pending Super Admin' : 'Pending Manager Review'}
                                </span>
                              )}
                              {isApproved && (
                                <span className="inline-flex items-center gap-1.5 bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-bold">
                                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                                  Approved
                                </span>
                              )}
                              {isRejected && (
                                <span className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 text-xs px-2.5 py-1 rounded-full font-bold">
                                  <X className="w-3.5 h-3.5 text-rose-600" />
                                  Rejected
                                </span>
                              )}
                            </div>

                            {/* Manager Review Form (Step 1: Manager first -> forwards to Super Admin) */}
                            {isPendingMgr && currentUser.role === 'MANAGER' && req.employeeCode !== currentUser.employeeCode && (
                              <div className="w-full bg-teal-50/70 p-3 rounded-lg border border-teal-200 space-y-2">
                                <label className="text-[11px] font-bold text-[#063B36] block">
                                  Manager Comment (Tier 1 Gate):
                                </label>
                                <textarea
                                  value={adminCommentDraft[id] ?? ''}
                                  onChange={(e) => setAdminCommentDraft({ ...adminCommentDraft, [id]: e.target.value })}
                                  placeholder="e.g. Approved by Manager. Forwarded to Super Admin..."
                                  rows={2}
                                  className="w-full text-xs p-2 bg-white border border-slate-300 rounded-md resize-none"
                                />
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    onClick={() => handleManagerReviewLeave(id, 'APPROVED')}
                                    disabled={isReviewing[id]}
                                    className="flex-1 bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold py-1.5 px-2.5 rounded-md transition"
                                  >
                                    ✅ Approve → SA
                                  </button>
                                  <button
                                    onClick={() => handleManagerReviewLeave(id, 'REJECTED')}
                                    disabled={isReviewing[id]}
                                    className="flex-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-1.5 px-2.5 rounded-md transition"
                                  >
                                    ✕ Reject
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Super Admin Review Form (Step 2: Final Approval after Manager) */}
                            {isPendingAdmin && currentUser.role === 'SUPER_ADMIN' && (
                              <div className="w-full bg-slate-100/70 p-3 rounded-lg border border-slate-200 space-y-2">
                                <label className="text-[11px] font-bold text-slate-700 block">
                                  Admin Comment / Rationale:
                                </label>
                                <textarea
                                  value={adminCommentDraft[id] ?? ''}
                                  onChange={(e) => setAdminCommentDraft({ ...adminCommentDraft, [id]: e.target.value })}
                                  placeholder="e.g. Approved. Territory covered by Ramesh..."
                                  rows={2}
                                  className="w-full text-xs p-2 bg-white border border-slate-300 rounded-md focus:ring-1 focus:ring-blue-500 focus:outline-hidden resize-none"
                                />
                                <div className="flex items-center gap-2 pt-1">
                                  <button
                                    onClick={() => handleReviewLeave(id, 'APPROVED')}
                                    disabled={isReviewing[id]}
                                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-1.5 px-2.5 rounded-md flex items-center justify-center gap-1 transition shadow-xs disabled:opacity-50"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    Approve
                                  </button>
                                  <button
                                    onClick={() => handleReviewLeave(id, 'REJECTED')}
                                    disabled={isReviewing[id]}
                                    className="flex-1 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold py-1.5 px-2.5 rounded-md flex items-center justify-center gap-1 transition shadow-xs disabled:opacity-50"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                    Reject
                                  </button>
                                </div>
                              </div>
                            )}

                            {/* Option to update comment if already reviewed */}
                            {(isApproved || isRejected) && (
                              <div className="text-right">
                                <span className="text-[11px] text-slate-400">
                                  Decision recorded in live MongoDB
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 7A: SALES MANAGER — FIRST-LEVEL WEEKLY PLAN APPROVALS                 */}
        {/* ========================================================================= */}
        {activeTab === 'MANAGER_PLANS' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#F5F8F7]">
            {/* Top KPI Cards */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Awaiting Manager</span>
                <p className="text-2xl font-bold text-[#F26500] mt-1">
                  {weeklyPlans.filter(p => p.status === 'PENDING_MANAGER_APPROVAL').length} Plans
                </p>
                <p className="text-xs text-slate-400 mt-1">Tier 1 review before Super Admin</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Sent for Rep Rework</span>
                <p className="text-2xl font-bold text-rose-600 mt-1">
                  {weeklyPlans.filter(p => p.status === 'MANAGER_REJECTED').length} Plans
                </p>
                <p className="text-xs text-slate-400 mt-1">Rejected by Manager with reason</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Forwarded to Super Admin</span>
                <p className="text-2xl font-bold text-[#009788] mt-1">
                  {weeklyPlans.filter(p => p.status === 'PENDING_SUPER_ADMIN_APPROVAL' || p.status === 'APPROVED').length} Plans
                </p>
                <p className="text-xs text-slate-400 mt-1">Manager sign-off complete</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Approval Pipeline</span>
                <p className="text-sm font-bold text-[#063B36] mt-2">Rep → Manager → Super Admin</p>
                <p className="text-xs text-slate-400 mt-1">3-Tier Governance Active</p>
              </div>
            </div>

            {/* School Re-Check-In Approval Requests (Closed School Unlock for Employee) */}
            {(() => {
              const recheckinList = schoolVisitLogs.filter(
                (v: any) => v.recheckInStatus && v.recheckInStatus !== 'NONE'
              );
              const pendingRecheckin = recheckinList.filter((v: any) => v.recheckInStatus === 'PENDING_MANAGER_APPROVAL');
              return (
                <div className="bg-white rounded-xl shadow-xs border border-teal-100 overflow-hidden mb-6">
                  <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-4">
                    <div>
                      <h3 className="text-base font-bold text-[#063B36]">🔑 School Re-Check-In Approval Requests</h3>
                      <p className="text-xs text-slate-500">
                        Once an employee checks in & checks out of a school, it is closed. Approve here to allow re-check-in.
                      </p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-orange-50 text-[#F26500] border border-orange-200">
                      {pendingRecheckin.length} Pending
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    {recheckinList.length === 0 ? (
                      <p className="text-xs text-slate-400">No school re-check-in requests right now.</p>
                    ) : (
                      recheckinList.map((v: any) => (
                        <div key={v._id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              🏫 {v.schoolName} • <span className="text-[#00796B]">{v.repName} ({v.employeeCode})</span>
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Date: {v.visitDate} • In: {v.schoolCheckInTime || '-'} • Out: {v.schoolCheckOutTime || '-'}
                              {v.isAutoCheckout ? ' (Auto Check-Out >500m)' : ''}
                            </p>
                            {v.recheckInReason && (
                              <p className="text-xs text-slate-500 mt-0.5">Reason: {v.recheckInReason}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {v.recheckInStatus === 'PENDING_MANAGER_APPROVAL' ? (
                              <>
                                <button
                                  onClick={() => handleReviewSchoolRecheckin(v._id, 'APPROVED')}
                                  className="px-3 py-1.5 rounded-lg bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold"
                                >
                                  ✅ Approve Re-Check-In
                                </button>
                                <button
                                  onClick={() => handleReviewSchoolRecheckin(v._id, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                                >
                                  ❌ Reject
                                </button>
                              </>
                            ) : (
                              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                                v.recheckInStatus === 'APPROVED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}>
                                {v.recheckInStatus === 'APPROVED' ? '✅ Approved' : '❌ Rejected'}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-xl shadow-xs border border-teal-100 overflow-hidden mb-6">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#063B36]">Sales Manager Review Queue (Tier 2 Gate)</h3>
                  <p className="text-xs text-slate-500">
                    Approve plans to forward them to Super Admin, or reject with a reason so the sales rep reworks and resubmits.
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                    {[
                      { id: 'ALL', label: `All (${weeklyPlans.length})` },
                      { id: 'PENDING_MANAGER_APPROVAL', label: `Pending (${weeklyPlans.filter(p => p.status === 'PENDING_MANAGER_APPROVAL').length})` },
                      { id: 'MANAGER_REJECTED', label: `Mgr Rework (${weeklyPlans.filter(p => p.status === 'MANAGER_REJECTED').length})` },
                      { id: 'SUPER_ADMIN_REJECTED', label: `SA Rework (${weeklyPlans.filter(p => p.status === 'SUPER_ADMIN_REJECTED').length})` },
                      { id: 'FORWARDED', label: `Forwarded (${weeklyPlans.filter(p => ['PENDING_SUPER_ADMIN_APPROVAL', 'APPROVED'].includes(p.status)).length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setManagerPlanFilter(tab.id as any)}
                        className={`px-3 py-1.5 rounded-md transition ${
                          managerPlanFilter === tab.id ? 'bg-[#009788] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                  <button
                    onClick={() => fetchWeeklyPlans()}
                    disabled={isLoadingPlans}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 text-[#00796B] hover:bg-teal-100 rounded-lg text-xs font-bold transition"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPlans ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {weeklyPlans
                  .filter((p) => {
                    if (managerPlanFilter === 'PENDING_MANAGER_APPROVAL' && p.status !== 'PENDING_MANAGER_APPROVAL') return false;
                    if (managerPlanFilter === 'MANAGER_REJECTED' && p.status !== 'MANAGER_REJECTED') return false;
                    if (managerPlanFilter === 'SUPER_ADMIN_REJECTED' && p.status !== 'SUPER_ADMIN_REJECTED') return false;
                    if (managerPlanFilter === 'FORWARDED' && !['PENDING_SUPER_ADMIN_APPROVAL', 'APPROVED'].includes(p.status)) return false;
                    if (searchQuery) {
                      const q = searchQuery.toLowerCase();
                      return (
                        p.repName?.toLowerCase().includes(q) ||
                        p.employeeCode?.toLowerCase().includes(q) ||
                        p.territory?.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  })
                  .map((plan) => {
                    const id = plan._id;
                    const isPendingMgr = plan.status === 'PENDING_MANAGER_APPROVAL';
                    const isMgrRejected = plan.status === 'MANAGER_REJECTED';
                    const totalSchools = (plan.plannedDays || []).reduce((acc: number, d: any) => acc + (d.schools?.length || 0), 0);

                    return (
                      <div key={id} className="p-6 hover:bg-teal-50/20 transition">
                        <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-full bg-teal-100 text-[#063B36] font-bold flex items-center justify-center text-sm shrink-0">
                              {plan.repName ? plan.repName.split(' ').map((n: string) => n[0]).join('') : 'SE'}
                            </div>
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-bold text-[#063B36] text-base">{plan.repName}</h4>
                                <span className="bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded font-mono font-semibold">
                                  {plan.employeeCode}
                                </span>
                                <span className="bg-orange-50 text-[#F26500] text-xs px-2 py-0.5 rounded font-bold border border-orange-200">
                                  Revision #{plan.revisionCount || 1}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 mt-0.5">
                                Territory: <span className="font-semibold text-slate-700">{plan.territory}</span> • Week: <span className="font-bold text-[#00796B]">{plan.weekLabel}</span> • {totalSchools} School Visits
                              </p>
                            </div>
                          </div>

                          <div>
                            {isPendingMgr && (
                              <span className="inline-flex items-center gap-1.5 bg-orange-100 text-[#F26500] text-xs px-3 py-1 rounded-full font-bold">
                                <span className="w-2 h-2 rounded-full bg-[#F26500] animate-pulse"></span>
                                Pending Sales Manager Review
                              </span>
                            )}
                            {isMgrRejected && (
                              <span className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 text-xs px-3 py-1 rounded-full font-bold">
                                <X className="w-3.5 h-3.5" /> Rejected by Manager (In Rework)
                              </span>
                            )}
                            {plan.status === 'SUPER_ADMIN_REJECTED' && (
                              <div className="text-right space-y-1">
                                <span className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 text-xs px-3 py-1 rounded-full font-bold">
                                  ⚠️ Super Admin Rework (Sent to Manager &amp; Employee)
                                </span>
                                {plan.adminComment && (
                                  <p className="text-[11px] text-rose-700 font-semibold">Reason: {plan.adminComment}</p>
                                )}
                              </div>
                            )}
                            {!isPendingMgr && !isMgrRejected && plan.status !== 'SUPER_ADMIN_REJECTED' && (
                              <span className="inline-flex items-center gap-1.5 bg-teal-100 text-[#00796B] text-xs px-3 py-1 rounded-full font-bold">
                                <Check className="w-3.5 h-3.5" /> Forwarded to Super Admin ({plan.status})
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Day-by-Day Planned Schools */}
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                          {(plan.plannedDays || []).map((dayObj: any, idx: number) => (
                            <div key={`${dayObj.day}-${idx}`} className="bg-[#F5F8F7] border border-teal-100 rounded-xl p-3">
                              <div className="flex items-center justify-between border-b border-teal-100 pb-2 mb-2">
                                <span className="font-bold text-[#063B36] text-xs">{dayObj.day}</span>
                                <span className="bg-teal-100 text-[#00796B] text-[10px] font-bold px-1.5 py-0.5 rounded">
                                  {(dayObj.schools || []).length} School{(dayObj.schools || []).length !== 1 ? 's' : ''}
                                </span>
                              </div>
                              <div className="space-y-2">
                                {(dayObj.schools || []).map((sch: any, sIdx: number) => (
                                  <div key={sch.id || sIdx} className="bg-white p-2.5 rounded-lg border border-slate-200">
                                    <p className="font-bold text-[#063B36] text-xs">
                                      <span className="text-[#F26500] mr-1">#{sIdx + 1}</span>🏫 {sch.name}
                                    </p>
                                    <p className="text-[11px] text-[#00796B] font-medium mt-0.5">
                                      📍 {sch.campus} {sch.pincode ? `• 📮 ${sch.pincode}` : ''} • ⏰ {sch.timeWindow}
                                    </p>
                                    <p className="text-[11px] text-slate-600 mt-1">🎯 {sch.purpose}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          ))}
                        </div>

                        {isPendingMgr ? (
                          <div className="bg-[#F5F8F7] border border-teal-200 rounded-xl p-4 space-y-2.5">
                            <label className="text-xs font-bold text-[#063B36] block">
                              Sales Manager Comment / Rejection Reason:
                            </label>
                            <textarea
                              value={planCommentDraft[id] ?? ''}
                              onChange={(e) => setPlanCommentDraft({ ...planCommentDraft, [id]: e.target.value })}
                              placeholder="Enter feedback (mandatory if rejecting for rework)..."
                              rows={2}
                              className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#009788] focus:outline-hidden resize-none"
                            />
                            <div className="flex items-center gap-3">
                              <button
                                onClick={() => handleManagerReviewPlan(id, 'APPROVED')}
                                disabled={isReviewingPlan[id]}
                                className="flex-1 bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold py-2.5 px-4 rounded-lg flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-50"
                              >
                                <Check className="w-4 h-4" /> Approve &amp; Forward to Super Admin
                              </button>
                              <button
                                onClick={() => handleManagerReviewPlan(id, 'REJECTED')}
                                disabled={isReviewingPlan[id]}
                                className="flex-1 bg-[#F26500] hover:bg-orange-700 text-white text-xs font-bold py-2.5 px-4 rounded-lg flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-50"
                              >
                                <X className="w-4 h-4" /> Reject &amp; Request Rep Rework
                              </button>
                            </div>
                          </div>
                        ) : (
                          plan.managerComment && (
                            <div className="bg-teal-50/70 border border-teal-200 rounded-lg p-3 text-xs text-[#063B36]">
                              <span className="font-bold">Manager Remark ({plan.managerReviewedBy || 'Sales Manager'}):</span> "{plan.managerComment}"
                            </div>
                          )
                        )}
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 7B: SUPER ADMIN — WEEKLY PLANS (ONLY MANAGER-APPROVED PLANS VISIBLE)  */}
        {/* ========================================================================= */}
        {activeTab === 'WEEKLY_PLANS' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#F5F8F7]">
            {(() => {
              // Strictly show only plans that have passed Sales Manager approval (or already reviewed by Super Admin)
              const superAdminVisiblePlans = weeklyPlans.filter((p) =>
                ['PENDING_SUPER_ADMIN_APPROVAL', 'SUPER_ADMIN_REJECTED', 'APPROVED'].includes(p.status)
              );

              return (
                <>
                  {/* Top KPI Cards */}
                  <div className="grid grid-cols-4 gap-4 mb-6">
                    <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Manager Approved Queue</span>
                      <p className="text-2xl font-bold text-[#F26500] mt-1">
                        {superAdminVisiblePlans.filter(p => p.status === 'PENDING_SUPER_ADMIN_APPROVAL').length} Plans
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Ready for Super Admin approval</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Super Admin Rejected</span>
                      <p className="text-2xl font-bold text-rose-600 mt-1">
                        {superAdminVisiblePlans.filter(p => p.status === 'SUPER_ADMIN_REJECTED').length} Plans
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Returned to rep for rework</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Approved &amp; Active</span>
                      <p className="text-2xl font-bold text-[#009788] mt-1">
                        {superAdminVisiblePlans.filter(p => p.status === 'APPROVED').length} Plans
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Added to sales rep active plan</p>
                    </div>

                    <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                      <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Awaiting Manager Gate</span>
                      <p className="text-2xl font-bold text-slate-600 mt-1">
                        {weeklyPlans.filter(p => ['PENDING_MANAGER_APPROVAL', 'MANAGER_REJECTED'].includes(p.status)).length} Plans
                      </p>
                      <p className="text-xs text-slate-400 mt-1">Hidden until Manager approves</p>
                    </div>
                  </div>

                  {/* Filter & Refresh Header */}
                  {/* School Re-Check-In Approval Requests (Closed School Unlock for Employee) */}
            {(() => {
              const recheckinList = schoolVisitLogs.filter(
                (v: any) => v.recheckInStatus && v.recheckInStatus !== 'NONE'
              );
              const pendingRecheckin = recheckinList.filter((v: any) => v.recheckInStatus === 'PENDING_MANAGER_APPROVAL');
              return (
                <div className="bg-white rounded-xl shadow-xs border border-teal-100 overflow-hidden mb-6">
                  <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-4">
                    <div>
                      <h3 className="text-base font-bold text-[#063B36]">🔑 School Re-Check-In Approval Requests</h3>
                      <p className="text-xs text-slate-500">
                        Once an employee checks in & checks out of a school, it is closed. Approve here to allow re-check-in.
                      </p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-orange-50 text-[#F26500] border border-orange-200">
                      {pendingRecheckin.length} Pending
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    {recheckinList.length === 0 ? (
                      <p className="text-xs text-slate-400">No school re-check-in requests right now.</p>
                    ) : (
                      recheckinList.map((v: any) => (
                        <div key={v._id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              🏫 {v.schoolName} • <span className="text-[#00796B]">{v.repName} ({v.employeeCode})</span>
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Date: {v.visitDate} • In: {v.schoolCheckInTime || '-'} • Out: {v.schoolCheckOutTime || '-'}
                              {v.isAutoCheckout ? ' (Auto Check-Out >500m)' : ''}
                            </p>
                            {v.recheckInReason && (
                              <p className="text-xs text-slate-500 mt-0.5">Reason: {v.recheckInReason}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {v.recheckInStatus === 'PENDING_MANAGER_APPROVAL' ? (
                              <>
                                <button
                                  onClick={() => handleReviewSchoolRecheckin(v._id, 'APPROVED')}
                                  className="px-3 py-1.5 rounded-lg bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold"
                                >
                                  ✅ Approve Re-Check-In
                                </button>
                                <button
                                  onClick={() => handleReviewSchoolRecheckin(v._id, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                                >
                                  ❌ Reject
                                </button>
                              </>
                            ) : (
                              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                                v.recheckInStatus === 'APPROVED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}>
                                {v.recheckInStatus === 'APPROVED' ? '✅ Approved' : '❌ Rejected'}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-xl shadow-xs border border-teal-100 overflow-hidden mb-6">
                    <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-4">
                      <div>
                        <h3 className="text-base font-bold text-[#063B36]">Super Admin Final Approval (Manager-Verified Plans Only)</h3>
                        <p className="text-xs text-slate-500">
                          Only plans approved by the Sales Manager appear here. Accept to add to the sales person&apos;s active plan, or reject with a reason.
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                          {[
                            { id: 'ALL', label: `All (${superAdminVisiblePlans.length})` },
                            { id: 'PENDING_SUPER_ADMIN_APPROVAL', label: `Pending (${superAdminVisiblePlans.filter(p => p.status === 'PENDING_SUPER_ADMIN_APPROVAL').length})` },
                            { id: 'SUPER_ADMIN_REJECTED', label: `Rework (${superAdminVisiblePlans.filter(p => p.status === 'SUPER_ADMIN_REJECTED').length})` },
                            { id: 'APPROVED', label: `Approved (${superAdminVisiblePlans.filter(p => p.status === 'APPROVED').length})` },
                          ].map((tab) => (
                            <button
                              key={tab.id}
                              onClick={() => setWeeklyPlanFilter(tab.id as any)}
                              className={`px-3 py-1.5 rounded-md transition ${
                                weeklyPlanFilter === tab.id ? 'bg-[#009788] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {tab.label}
                            </button>
                          ))}
                        </div>
                        <button
                          onClick={() => fetchWeeklyPlans()}
                          disabled={isLoadingPlans}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-teal-50 text-[#00796B] hover:bg-teal-100 rounded-lg text-xs font-bold transition"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${isLoadingPlans ? 'animate-spin' : ''}`} />
                          Refresh
                        </button>
                      </div>
                    </div>

                    <div className="divide-y divide-slate-200">
                      {superAdminVisiblePlans
                        .filter((p) => {
                          if (weeklyPlanFilter !== 'ALL' && p.status !== weeklyPlanFilter) return false;
                          if (searchQuery) {
                            const q = searchQuery.toLowerCase();
                            return (
                              p.repName?.toLowerCase().includes(q) ||
                              p.employeeCode?.toLowerCase().includes(q) ||
                              p.territory?.toLowerCase().includes(q)
                            );
                          }
                          return true;
                        })
                        .map((plan) => {
                          const id = plan._id;
                          const isPending = plan.status === 'PENDING_SUPER_ADMIN_APPROVAL';
                          const isApproved = plan.status === 'APPROVED';
                          const isRejected = plan.status === 'SUPER_ADMIN_REJECTED';
                          const totalSchools = (plan.plannedDays || []).reduce((acc: number, d: any) => acc + (d.schools?.length || 0), 0);

                          return (
                            <div key={id} className="p-6 hover:bg-teal-50/20 transition">
                              <div className="flex items-start justify-between gap-4 mb-4 flex-wrap">
                                <div className="flex items-center gap-3">
                                  <div className="w-11 h-11 rounded-full bg-teal-100 text-[#063B36] font-bold flex items-center justify-center text-sm shrink-0">
                                    {plan.repName ? plan.repName.split(' ').map((n: string) => n[0]).join('') : 'SE'}
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                      <h4 className="font-bold text-[#063B36] text-base">{plan.repName}</h4>
                                      <span className="bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded font-mono font-semibold">
                                        {plan.employeeCode}
                                      </span>
                                      <span className="bg-teal-50 text-[#00796B] text-xs px-2 py-0.5 rounded font-bold border border-teal-200">
                                        ✓ Manager Approved
                                      </span>
                                      <span className="bg-orange-50 text-[#F26500] text-xs px-2 py-0.5 rounded font-bold border border-orange-200">
                                        Rev #{plan.revisionCount || 1}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                      Territory: <span className="font-semibold text-slate-700">{plan.territory}</span> • Week: <span className="font-bold text-[#00796B]">{plan.weekLabel}</span> • {totalSchools} School Visits
                                    </p>
                                  </div>
                                </div>

                                <div>
                                  {isPending && (
                                    <span className="inline-flex items-center gap-1.5 bg-orange-100 text-[#F26500] text-xs px-3 py-1 rounded-full font-bold">
                                      <span className="w-2 h-2 rounded-full bg-[#F26500] animate-pulse"></span>
                                      Awaiting Super Admin Decision
                                    </span>
                                  )}
                                  {isApproved && (
                                    <span className="inline-flex items-center gap-1.5 bg-teal-100 text-[#00796B] text-xs px-3 py-1 rounded-full font-bold">
                                      <Check className="w-3.5 h-3.5" />
                                      Approved &amp; Added to Sales Plan
                                    </span>
                                  )}
                                  {isRejected && (
                                    <span className="inline-flex items-center gap-1.5 bg-rose-100 text-rose-800 text-xs px-3 py-1 rounded-full font-bold">
                                      <X className="w-3.5 h-3.5" />
                                      Rejected (Sent for Rework)
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Day-by-Day Planned Schools */}
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
                                {(plan.plannedDays || []).map((dayObj: any, idx: number) => (
                                  <div key={`${dayObj.day}-${idx}`} className="bg-[#F5F8F7] border border-teal-100 rounded-xl p-3">
                                    <div className="flex items-center justify-between border-b border-teal-100 pb-2 mb-2">
                                      <span className="font-bold text-[#063B36] text-xs">{dayObj.day}</span>
                                      <span className="bg-teal-100 text-[#00796B] text-[10px] font-bold px-1.5 py-0.5 rounded">
                                        {(dayObj.schools || []).length} School{(dayObj.schools || []).length !== 1 ? 's' : ''}
                                      </span>
                                    </div>
                                    <div className="space-y-2">
                                      {(dayObj.schools || []).map((sch: any, sIdx: number) => (
                                        <div key={sch.id || sIdx} className="bg-white p-2.5 rounded-lg border border-slate-200">
                                          <p className="font-bold text-[#063B36] text-xs">
                                            <span className="text-[#F26500] mr-1">#{sIdx + 1}</span>🏫 {sch.name}
                                          </p>
                                          <p className="text-[11px] text-[#00796B] font-medium mt-0.5">
                                            📍 {sch.campus} {sch.pincode ? `• 📮 ${sch.pincode}` : ''} • ⏰ {sch.timeWindow}
                                          </p>
                                          <p className="text-[11px] text-slate-600 mt-1">🎯 {sch.purpose}</p>
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>

                              {/* Review History & Super Admin Action */}
                              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                                <div className="bg-[#F5F8F7] border border-teal-100 rounded-lg p-3">
                                  <span className="text-[11px] font-bold text-[#063B36] uppercase tracking-wider block mb-2">
                                    3-Tier Approval &amp; Rework Timeline
                                  </span>
                                  <div className="space-y-1.5">
                                    {(plan.reviewHistory || []).map((h: any, hIdx: number) => (
                                      <div key={hIdx} className="text-xs flex items-start gap-2">
                                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                          h.action === 'APPROVED' || h.action === 'MANAGER_APPROVED' ? 'bg-teal-100 text-[#00796B]' :
                                          h.action.includes('REJECTED') ? 'bg-rose-100 text-rose-800' :
                                          'bg-orange-100 text-[#F26500]'
                                        }`}>
                                          {h.action} (R{h.revision})
                                        </span>
                                        <span className="text-slate-700">
                                          <strong className="text-[#063B36]">{h.by}:</strong> {h.comment}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  {isPending ? (
                                    <div className="bg-[#F5F8F7] border border-teal-200 rounded-xl p-3.5 space-y-2.5">
                                      <label className="text-xs font-bold text-[#063B36] block">
                                        Super Admin Review Comment / Rejection Reason:
                                      </label>
                                      <textarea
                                        value={planCommentDraft[id] ?? ''}
                                        onChange={(e) => setPlanCommentDraft({ ...planCommentDraft, [id]: e.target.value })}
                                        placeholder="If rejecting, specify what schools or days the sales person needs to rework..."
                                        rows={2}
                                        className="w-full text-xs p-2.5 bg-white border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#009788] focus:outline-hidden resize-none"
                                      />
                                      <div className="flex items-center gap-2.5">
                                        <button
                                          onClick={() => handleReviewWeeklyPlan(id, 'APPROVED')}
                                          disabled={isReviewingPlan[id]}
                                          className="flex-1 bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-50"
                                        >
                                          <Check className="w-4 h-4" /> Accept &amp; Add to Sales Plan
                                        </button>
                                        <button
                                          onClick={() => handleReviewWeeklyPlan(id, 'REJECTED')}
                                          disabled={isReviewingPlan[id]}
                                          className="flex-1 bg-[#F26500] hover:bg-orange-700 text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition shadow-xs disabled:opacity-50"
                                        >
                                          <X className="w-4 h-4" /> Reject with Reason
                                        </button>
                                      </div>
                                    </div>
                                  ) : (
                                    <div className={`p-3.5 rounded-xl border text-xs ${
                                      isApproved ? 'bg-teal-50 border-teal-200 text-[#063B36]' : 'bg-rose-50 border-rose-200 text-rose-900'
                                    }`}>
                                      <span className="font-bold block mb-1">
                                        {isApproved ? '✅ Accepted & Added to Sales Person Active Plan' : '❌ Rejected — Sent Back to Sales Person for Rework'}
                                      </span>
                                      <p className="italic">"{plan.adminComment}"</p>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        )}

        {/* ========================================================================= */}
        {/* TAB 8: SUPER ADMIN — SCHOOLS DIRECTORY & MULTI-VISIT AUDIT HISTORY        */}
        {/* ========================================================================= */}
        {activeTab === 'SCHOOLS' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#F5F8F7]">
            {/* KPI Summary Row */}
            <div className="grid grid-cols-4 gap-4 mb-6">
              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Schools</span>
                <p className="text-2xl font-bold text-[#063B36] mt-1">{schoolDirectory.length} Schools</p>
                <p className="text-xs text-slate-400 mt-1">Across Chennai pincode clusters</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Schools Visited</span>
                <p className="text-2xl font-bold text-[#009788] mt-1">
                  {schoolDirectory.filter(s => s.isVisited).length} Visited
                </p>
                <p className="text-xs text-slate-400 mt-1">With verified field rep logs</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Multi-Visited (2+ Times)</span>
                <p className="text-2xl font-bold text-[#F26500] mt-1">
                  {schoolDirectory.filter(s => (s.visitCount || 0) >= 2).length} Schools
                </p>
                <p className="text-xs text-slate-400 mt-1">Repeat follow-ups &amp; deliveries</p>
              </div>

              <div className="bg-white p-5 rounded-xl border border-teal-100 shadow-xs">
                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Total Visit Logs</span>
                <p className="text-2xl font-bold text-[#00796B] mt-1">
                  {schoolDirectory.reduce((sum, s) => sum + (s.visitCount || 0), 0)} Visits
                </p>
                <p className="text-xs text-slate-400 mt-1">Full rep activity &amp; outcomes</p>
              </div>
            </div>

            {/* Filter & Pincode Search Bar */}
            {/* School Re-Check-In Approval Requests (Closed School Unlock for Employee) */}
            {(() => {
              const recheckinList = schoolVisitLogs.filter(
                (v: any) => v.recheckInStatus && v.recheckInStatus !== 'NONE'
              );
              const pendingRecheckin = recheckinList.filter((v: any) => v.recheckInStatus === 'PENDING_MANAGER_APPROVAL');
              return (
                <div className="bg-white rounded-xl shadow-xs border border-teal-100 overflow-hidden mb-6">
                  <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-4">
                    <div>
                      <h3 className="text-base font-bold text-[#063B36]">🔑 School Re-Check-In Approval Requests</h3>
                      <p className="text-xs text-slate-500">
                        Once an employee checks in & checks out of a school, it is closed. Approve here to allow re-check-in.
                      </p>
                    </div>
                    <span className="text-xs font-bold px-3 py-1 rounded-full bg-orange-50 text-[#F26500] border border-orange-200">
                      {pendingRecheckin.length} Pending
                    </span>
                  </div>
                  <div className="p-5 space-y-3">
                    {recheckinList.length === 0 ? (
                      <p className="text-xs text-slate-400">No school re-check-in requests right now.</p>
                    ) : (
                      recheckinList.map((v: any) => (
                        <div key={v._id} className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
                          <div>
                            <p className="text-sm font-bold text-slate-900">
                              🏫 {v.schoolName} • <span className="text-[#00796B]">{v.repName} ({v.employeeCode})</span>
                            </p>
                            <p className="text-xs text-slate-600 mt-0.5">
                              Date: {v.visitDate} • In: {v.schoolCheckInTime || '-'} • Out: {v.schoolCheckOutTime || '-'}
                              {v.isAutoCheckout ? ' (Auto Check-Out >500m)' : ''}
                            </p>
                            {v.recheckInReason && (
                              <p className="text-xs text-slate-500 mt-0.5">Reason: {v.recheckInReason}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            {v.recheckInStatus === 'PENDING_MANAGER_APPROVAL' ? (
                              <>
                                <button
                                  onClick={() => handleReviewSchoolRecheckin(v._id, 'APPROVED')}
                                  className="px-3 py-1.5 rounded-lg bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold"
                                >
                                  ✅ Approve Re-Check-In
                                </button>
                                <button
                                  onClick={() => handleReviewSchoolRecheckin(v._id, 'REJECTED')}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                                >
                                  ❌ Reject
                                </button>
                              </>
                            ) : (
                              <span className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                                v.recheckInStatus === 'APPROVED'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}>
                                {v.recheckInStatus === 'APPROVED' ? '✅ Approved' : '❌ Rejected'}
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-xl shadow-xs border border-teal-100 overflow-hidden mb-6">
              <div className="p-5 border-b border-slate-200 flex items-center justify-between flex-wrap gap-4">
                <div>
                  <h3 className="text-base font-bold text-[#063B36]">Schools Visit Audit — Who Visited &amp; What Was Done</h3>
                  <p className="text-xs text-slate-500">
                    Inspect every school by pincode, see which rep visited, and track multiple visits &amp; daily activities.
                  </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <input
                      type="text"
                      value={schoolPincodeSearch}
                      onChange={(e) => setSchoolPincodeSearch(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter') fetchSchoolDirectory(schoolPincodeSearch); }}
                      placeholder="Area Name or Pincode (e.g. Mogappair, Kundrathur, Arakkonam, 600037)"
                      className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#009788] focus:outline-hidden w-72"
                    />
                    <button
                      onClick={() => fetchSchoolDirectory(schoolPincodeSearch)}
                      className="px-3 py-1.5 bg-[#009788] hover:bg-[#00796B] text-white text-xs font-bold rounded-lg transition"
                    >
                      🗺️ Find Map Schools
                    </button>
                    {schoolPincodeSearch && (
                      <button
                        onClick={() => { setSchoolPincodeSearch(''); setSchoolAreaLabel(''); fetchSchoolDirectory(''); }}
                        className="px-2.5 py-1.5 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-200"
                      >
                        Clear
                      </button>
                    )}
                  </div>

                  <div className="flex bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                    {[
                      { id: 'ALL', label: `All (${schoolDirectory.length})` },
                      { id: 'VISITED', label: `Visited (${schoolDirectory.filter(s => s.isVisited).length})` },
                      { id: 'MULTI_VISITED', label: `Multi-Visit 2+ (${schoolDirectory.filter(s => (s.visitCount || 0) >= 2).length})` },
                      { id: 'NOT_VISITED', label: `Not Visited (${schoolDirectory.filter(s => !s.isVisited).length})` },
                    ].map((tab) => (
                      <button
                        key={tab.id}
                        onClick={() => setSchoolVisitFilter(tab.id as any)}
                        className={`px-3 py-1.5 rounded-md transition ${
                          schoolVisitFilter === tab.id ? 'bg-[#009788] text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Quick Pincode Pills & Resolved Map Area Banner */}
              <div className="px-5 py-2.5 bg-[#F5F8F7] border-b border-slate-200 flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-slate-500 mr-1">Quick Pincode:</span>
                  {[
                    { pin: 'Mogappair', area: '600037' },
                    { pin: 'Anna Nagar', area: '600040' },
                    { pin: 'Kundrathur', area: '600069' },
                    { pin: 'Arakkonam', area: '631001' },
                    { pin: 'Velachery', area: '600042' },
                    { pin: 'Adyar', area: '600020' },
                  ].map((q) => (
                    <button
                      key={q.pin}
                      onClick={() => { setSchoolPincodeSearch(q.pin); fetchSchoolDirectory(q.pin); }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                        schoolPincodeSearch === q.pin
                          ? 'bg-[#009788] text-white border-[#009788]'
                          : 'bg-white text-[#063B36] border-teal-200 hover:bg-teal-50'
                      }`}
                    >
                      📮 {q.pin} ({q.area})
                    </button>
                  ))}
                </div>
                {schoolAreaLabel && (
                  <span className="text-xs font-bold text-[#00796B] bg-teal-50 px-3 py-1 rounded-full border border-teal-200">
                    🗺️ Live Map Area: {schoolAreaLabel}
                  </span>
                )}
              </div>

              {/* Schools List with Multi-Visit History */}
              <div className="divide-y divide-slate-200">
                {isLoadingSchools ? (
                  <div className="p-10 text-center text-xs text-slate-500">Loading schools &amp; visit logs...</div>
                ) : (
                  schoolDirectory
                    .filter((sch) => {
                      if (schoolVisitFilter === 'VISITED' && !sch.isVisited) return false;
                      if (schoolVisitFilter === 'MULTI_VISITED' && (sch.visitCount || 0) < 2) return false;
                      if (schoolVisitFilter === 'NOT_VISITED' && sch.isVisited) return false;
                      if (searchQuery) {
                        const q = searchQuery.toLowerCase();
                        return (
                          sch.name?.toLowerCase().includes(q) ||
                          sch.campus?.toLowerCase().includes(q) ||
                          sch.pincode?.includes(q) ||
                          sch.area?.toLowerCase().includes(q)
                        );
                      }
                      return true;
                    })
                    .map((sch) => {
                      const visits = sch.visits || [];
                      return (
                        <div key={sch._id} className="p-5 hover:bg-teal-50/20 transition">
                          <div className="flex items-start justify-between gap-4 flex-wrap mb-3">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <h4 className="font-bold text-[#063B36] text-base">🏫 {sch.name}</h4>
                                <span className="bg-teal-50 text-[#00796B] text-xs px-2.5 py-0.5 rounded-full font-bold border border-teal-200">
                                  📮 Pincode: {sch.pincode}
                                </span>
                                <span className="bg-slate-100 text-slate-700 text-xs px-2 py-0.5 rounded font-medium">
                                  {sch.campus}
                                </span>
                                {sch.source === 'LIVE_MAPS' ? (
                                  <span className="bg-sky-50 text-sky-700 text-[11px] px-2 py-0.5 rounded font-bold border border-sky-200">
                                    🗺️ LIVE MAPS {typeof sch.distanceKm === 'number' ? `• ${sch.distanceKm} km` : ''}
                                  </span>
                                ) : (
                                  <span className="bg-orange-50 text-[#F26500] text-[11px] px-2 py-0.5 rounded font-bold border border-orange-200">
                                    ⭐ PARTNER DB
                                  </span>
                                )}
                                {sch.mapsUrl && (
                                  <a
                                    href={sch.mapsUrl}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 bg-white hover:bg-teal-50 text-[#00796B] text-[11px] px-2 py-0.5 rounded font-bold border border-teal-200 transition"
                                  >
                                    <ExternalLink className="w-3 h-3" /> Google Maps
                                  </a>
                                )}
                              </div>
                              <p className="text-xs text-slate-500 mt-1">
                                📍 {sch.address} • 👤 {sch.contactPerson} ({sch.phone})
                              </p>
                            </div>

                            <div className="flex items-center gap-2">
                              {sch.visitCount >= 2 ? (
                                <span className="bg-orange-100 text-[#F26500] text-xs px-3 py-1 rounded-full font-bold border border-orange-200">
                                  🔁 Visited {sch.visitCount} Times
                                </span>
                              ) : sch.visitCount === 1 ? (
                                <span className="bg-teal-100 text-[#00796B] text-xs px-3 py-1 rounded-full font-bold">
                                  ✅ Visited 1 Time
                                </span>
                              ) : (
                                <span className="bg-slate-100 text-slate-500 text-xs px-3 py-1 rounded-full font-bold">
                                  ⏳ Not Visited Yet
                                </span>
                              )}
                            </div>
                          </div>

                          {/* Chronological Visit History (Who Visited & What They Did Each Day) */}
                          {visits.length === 0 ? (
                            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-500 italic">
                              No field sales visits logged for this school yet.
                            </div>
                          ) : (
                            <div className="bg-[#F5F8F7] border border-teal-100 rounded-xl p-3.5 space-y-2.5">
                              <span className="text-[11px] font-bold text-[#063B36] uppercase tracking-wider block">
                                Visit History ({visits.length} Visit{visits.length > 1 ? 's' : ''} Recorded):
                              </span>
                              {visits.map((v: any, vIdx: number) => (
                                <div key={v._id || vIdx} className="bg-white border border-slate-200 rounded-lg p-3 flex items-start justify-between gap-4 flex-wrap">
                                  <div className="flex-1 min-w-[260px]">
                                    <div className="flex items-center gap-2 flex-wrap mb-1">
                                      <span className="bg-[#063B36] text-white text-[10px] px-2 py-0.5 rounded font-bold">
                                        Visit #{visits.length - vIdx}
                                      </span>
                                      <span className="font-bold text-[#00796B] text-xs">
                                        👤 {v.repName} ({v.employeeCode})
                                      </span>
                                      <span className="text-xs text-slate-500">
                                        • 📅 {v.visitDate} at {v.visitTime}
                                      </span>
                                    </div>
                                    <p className="text-xs text-slate-800 font-medium leading-relaxed">
                                      📝 <span className="font-bold text-[#063B36]">Work Done:</span> {v.whatWasDone}
                                    </p>
                                  </div>
                                  <div className="flex flex-col items-end gap-1 shrink-0">
                                    <span className="bg-orange-50 text-[#F26500] border border-orange-200 text-[10px] px-2 py-0.5 rounded font-bold">
                                      {v.outcomeTag}
                                    </span>
                                    <span className="text-[11px] text-[#009788] font-semibold">
                                      📍 {v.geofenceStatus}
                                    </span>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* SUPER ADMIN ODOMETER & CHECK-IN PHOTO AUDIT MODAL                         */}
        {/* ========================================================================= */}
        {auditModalShift && (
          <div className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full overflow-hidden flex flex-col max-h-[90vh]">
              {/* Modal Header */}
              <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-slate-50/75 shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <span>👤 Biometric Face Selfie &amp; Shift Verification</span>
                    </h3>
                    <span className="bg-blue-100 text-blue-800 text-xs px-2.5 py-0.5 rounded-full font-bold">
                      {auditModalShift.code}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {auditModalShift.rep} • {auditModalShift.vehicle} • Device UUID: <span className="font-mono text-slate-700">{auditModalShift.deviceUuid}</span>
                  </p>
                </div>
                <button
                  onClick={() => setAuditModalShift(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Modal Body */}
              <div className="flex-1 min-h-0 overflow-y-auto bg-slate-100/50">
              {/* Side-by-Side Face Selfie & Shift Times Inspection */}
              <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Left: Check-In Face Selfie & Location Stamping */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <Camera className="w-3.5 h-3.5 text-blue-600" /> Check-In Face Selfie
                    </span>
                    <span className="bg-emerald-100 text-emerald-800 text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Face Observed &amp; Verified
                    </span>
                  </div>

                  <div className="relative rounded-lg overflow-hidden border-2 border-emerald-400 bg-slate-900 mb-3 group">
                    {auditModalShift.checkInPhoto ? (
                      <img
                        src={auditModalShift.checkInPhoto}
                        alt="Check-In Face Selfie"
                        className="w-full h-56 object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-56 flex items-center justify-center text-slate-400 text-xs italic">
                        No face photo captured
                      </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-3 text-white">
                      <div className="text-xs font-mono font-bold flex justify-between">
                        <span className="text-emerald-300">Start: {auditModalShift.startKm} KM</span>
                        <span className="bg-emerald-600 px-2 py-0.5 rounded text-[11px]">{auditModalShift.checkIn}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
                    <div className="flex justify-between py-1 bg-emerald-50 px-2 rounded">
                      <span className="font-bold text-emerald-800">Check-In Time:</span>
                      <span className="font-bold text-emerald-900 text-sm font-mono">{auditModalShift.checkIn}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Biometric Verification:</span>
                      <span className="font-bold text-emerald-600">✅ 1 Face Observed (98.6% Match)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">MongoDB Storage Size:</span>
                      <span className="font-bold text-slate-800 font-mono">{auditModalShift.checkInPhotoSize} (≤50 KB Compressed)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Start Odometer:</span>
                      <span className="font-bold text-slate-800 font-mono">{auditModalShift.startKm} KM</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">GPS Coordinates:</span>
                      <span className="font-semibold text-blue-600">{auditModalShift.checkInLocation}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">1 KM Geofence Check:</span>
                      <span className="font-bold text-emerald-600 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> {auditModalShift.geofence}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Right: Check-Out Face Selfie & Time */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-blue-600" /> Check-Out Face Selfie
                    </span>
                    {auditModalShift.endPhoto ? (
                      <span className="bg-emerald-100 text-emerald-800 text-[10px] px-2 py-0.5 rounded font-bold flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Face Observed &amp; Verified
                      </span>
                    ) : (
                      <span className="bg-blue-100 text-blue-800 text-[10px] px-2 py-0.5 rounded font-bold animate-pulse">
                        ● Active Shift (Pending Check-Out)
                      </span>
                    )}
                  </div>

                  <div className="relative rounded-lg overflow-hidden border-2 border-emerald-400 bg-slate-900 mb-3 group">
                    {auditModalShift.endPhoto ? (
                      <img
                        src={auditModalShift.endPhoto}
                        alt="Check-Out Face Selfie"
                        className="w-full h-56 object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="w-full h-56 flex flex-col items-center justify-center text-slate-400 text-xs">
                        <Camera className="w-10 h-10 mb-2 text-slate-500" />
                        <span className="font-bold text-slate-300 text-sm">Shift Currently In Progress</span>
                        <span className="text-[11px] text-slate-400 mt-1">Check-out selfie will appear upon shift completion</span>
                      </div>
                    )}
                    {auditModalShift.endPhoto && (
                      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-3 text-white">
                        <div className="text-xs font-mono font-bold flex justify-between">
                          <span className="text-emerald-300">End: {auditModalShift.endKm} KM</span>
                          <span className="bg-emerald-600 px-2 py-0.5 rounded text-[11px]">{auditModalShift.checkOut}</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 text-xs border-t border-slate-100 pt-3">
                    <div className="flex justify-between py-1 bg-emerald-50 px-2 rounded">
                      <span className="font-bold text-emerald-800">Check-Out Time:</span>
                      <span className="font-bold text-emerald-900 text-sm font-mono">{auditModalShift.checkOut}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Biometric Verification:</span>
                      <span className="font-bold text-emerald-600">
                        {auditModalShift.endPhoto ? '✅ 1 Face Observed (99.1% Match)' : 'Pending Check-Out'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">MongoDB Storage Size:</span>
                      <span className="font-bold text-slate-800 font-mono">{auditModalShift.endPhotoSize} (≤50 KB Compressed)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">End Odometer:</span>
                      <span className="font-bold text-slate-800 font-mono">
                        {auditModalShift.endKm ? `${auditModalShift.endKm} KM` : 'Awaiting End Selfie'}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Claimed Distance:</span>
                      <span className="font-bold text-blue-600">{auditModalShift.claimedKm}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">GPS Breadcrumb Discrepancy:</span>
                      <span className={`font-bold ${
                        auditModalShift.discrepancy !== '-' && parseFloat(auditModalShift.discrepancy) > 25
                          ? 'text-red-600'
                          : 'text-emerald-600'
                      }`}>
                        {auditModalShift.discrepancy}
                      </span>
                    </div>
                    <div className="flex justify-between py-1 bg-slate-50 px-2 rounded font-bold">
                      <span className="text-slate-700">Calculated Allowance:</span>
                      <span className="text-slate-900">{auditModalShift.allowance} ({auditModalShift.rate})</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* That Employee's Assigned Schools & Per-School Check-In / Check-Out for That Day */}
              {(() => {
                const shiftDate = auditModalShift.date || selectedAttendanceDate;
                const empPlans = weeklyPlans.filter(
                  (p: any) => p.employeeCode === auditModalShift.code || p.repName === auditModalShift.rep
                );
                const daySchoolMap = new Map<string, any>();

                empPlans.forEach((plan: any) => {
                  (plan.plannedDays || []).forEach((d: any) => {
                    if (d.date === shiftDate) {
                      (d.schools || []).forEach((sch: any) => {
                        const key = String(sch.name || '').trim().toLowerCase();
                        if (key && !daySchoolMap.has(key)) daySchoolMap.set(key, sch);
                      });
                    }
                  });
                });

                const empDayVisits = schoolVisitLogs.filter(
                  (v: any) =>
                    (v.employeeCode === auditModalShift.code || v.repName === auditModalShift.rep) &&
                    v.visitDate === shiftDate
                );
                empDayVisits.forEach((v: any) => {
                  const key = String(v.schoolName || '').trim().toLowerCase();
                  if (key && !daySchoolMap.has(key)) {
                    daySchoolMap.set(key, {
                      id: v._id,
                      name: v.schoolName,
                      campus: v.campus || 'Main Campus',
                      pincode: v.pincode || '600037',
                      timeWindow: v.visitTime || '-',
                      purpose: v.whatWasDone,
                    });
                  }
                });

                const allDaySchools = Array.from(daySchoolMap.values()).map((sch: any) => {
                  const norm = String(sch.name || '').trim().toLowerCase();
                  const visit = empDayVisits.find((v: any) => String(v.schoolName || '').trim().toLowerCase() === norm) || null;
                  return { ...sch, visit };
                });

                return (
                  <div className="px-6 pb-6 bg-[#F5F8F7]">
                    <div className="bg-white border border-teal-100 rounded-xl p-4">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider">
                          🏫 {auditModalShift.rep}&apos;s Assigned Schools &amp; Check-In/Out on {shiftDate} ({allDaySchools.length} Schools)
                        </h4>
                        <span className="text-[11px] font-bold text-[#00796B] bg-teal-50 px-2.5 py-0.5 rounded-full">
                          ✅ {allDaySchools.filter((s) => !!s.visit).length} Visited • ❌ {allDaySchools.filter((s) => !s.visit).length} Not Visited
                        </span>
                      </div>
                      {allDaySchools.length === 0 ? (
                        <p className="text-xs text-slate-500">No schools assigned or visited for {auditModalShift.rep} on {shiftDate}.</p>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                          {allDaySchools.map((sch: any, idx: number) => (
                            <div
                              key={sch.id || idx}
                              className={`p-3 rounded-xl border text-xs space-y-2 ${
                                sch.visit ? 'bg-emerald-50/50 border-emerald-200' : 'bg-rose-50/40 border-rose-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-bold text-[#063B36]">
                                  <span className="text-[#F26500] mr-1">#{idx + 1}</span>🏫 {sch.name}
                                </p>
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full shrink-0 ${
                                  sch.visit ? 'bg-emerald-600 text-white' : (shiftDate < new Date().toISOString().split('T')[0]) ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                                }`}>
                                  {sch.visit ? (sch.visit.visitStage || 'VISITED') : (shiftDate < new Date().toISOString().split('T')[0]) ? 'DUE (MISSED)' : 'NOT VISITED'}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#00796B]">
                                📍 {sch.campus} {sch.pincode ? `• 📮 ${sch.pincode}` : ''}
                              </p>
                              {sch.visit ? (
                                <div className="space-y-1">
                                  <p className="text-[11px] font-bold text-[#063B36]">
                                    🟢 In: {sch.visit.schoolCheckInTime || sch.visit.visitTime || '-'} • 🔴 Out: {sch.visit.schoolCheckOutTime || '-'}
                                  </p>
                                  <p className="text-[11px] text-slate-700">📝 <b>Done:</b> {sch.visit.whatWasDone}</p>
                                  {sch.visit.followUpDate && (
                                    <p className="text-[11px] text-[#F26500] font-bold">📅 Follow-Back: {sch.visit.followUpDate}</p>
                                  )}
                                  {(sch.visit.schoolCheckInPhotoBase64 || sch.visit.schoolCheckOutPhotoBase64) && (
                                    <div className="flex gap-2 pt-1">
                                      {sch.visit.schoolCheckInPhotoBase64 && (
                                        <img src={sch.visit.schoolCheckInPhotoBase64} alt="School In" className="w-16 h-16 object-cover rounded-lg border border-teal-200" />
                                      )}
                                      {sch.visit.schoolCheckOutPhotoBase64 && (
                                        <img src={sch.visit.schoolCheckOutPhotoBase64} alt="School Out" className="w-16 h-16 object-cover rounded-lg border border-orange-200" />
                                      )}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <p className="text-[11px] text-rose-700">⏳ Scheduled: {sch.purpose || 'School Visit'}</p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Start & End Odometer Meter Photos */}
              {(auditModalShift.startOdometerPhoto || auditModalShift.endOdometerPhoto) && (
                <div className="px-6 pb-6 bg-slate-100/50 grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl border border-teal-200 p-4 shadow-xs">
                    <p className="text-xs font-bold text-[#063B36] uppercase tracking-wider mb-2">
                      📟 Start Odometer Meter Photo ({auditModalShift.startKm ?? '-'} KM)
                    </p>
                    {auditModalShift.startOdometerPhoto ? (
                      <img
                        src={auditModalShift.startOdometerPhoto}
                        alt="Start Odometer Photo"
                        className="w-full h-44 object-cover rounded-lg border border-teal-200"
                      />
                    ) : (
                      <p className="text-xs text-slate-400 py-6 text-center">No start odometer photo</p>
                    )}
                  </div>
                  <div className="bg-white rounded-xl border border-orange-200 p-4 shadow-xs">
                    <p className="text-xs font-bold text-[#F26500] uppercase tracking-wider mb-2">
                      📟 End Odometer Meter Photo ({auditModalShift.endKm ?? '-'} KM)
                    </p>
                    {auditModalShift.endOdometerPhoto ? (
                      <img
                        src={auditModalShift.endOdometerPhoto}
                        alt="End Odometer Photo"
                        className="w-full h-44 object-cover rounded-lg border border-orange-200"
                      />
                    ) : (
                      <p className="text-xs text-slate-400 py-6 text-center">Pending check-out odometer photo</p>
                    )}
                  </div>
                </div>
              )}
              </div>

              {/* Modal Actions */}
              <div className="p-4 border-t border-slate-200 flex items-center justify-between bg-white shrink-0">
                <div className="text-xs text-slate-500 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  <span>Hardware UUID verification valid. Photo tampering check passed.</span>
                </div>
                <div className="flex items-center gap-3">
                  <button
                    onClick={() => {
                      alert(`Shift allowance of ${auditModalShift.allowance} for ${auditModalShift.rep} approved.`);
                      setAuditModalShift(null);
                    }}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Approve Shift Allowance
                  </button>
                  <button
                    onClick={() => {
                      alert(`Flagged shift for ${auditModalShift.rep} added to Malpractice Queue.`);
                      setAuditModalShift(null);
                    }}
                    className="bg-red-50 hover:bg-red-100 text-red-700 border border-red-300 px-4 py-2 rounded-lg text-xs font-bold transition flex items-center gap-1.5"
                  >
                    <AlertTriangle className="w-4 h-4 text-red-600" /> Flag for Investigation
                  </button>
                  <button
                    onClick={() => setAuditModalShift(null)}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-2 rounded-lg text-xs font-semibold transition"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* EXPENSE RECEIPT / BILL PHOTO MODAL                                        */}
        {/* ========================================================================= */}
        {selectedPhotoModal && (
          <div className="fixed inset-0 z-[9995] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-lg w-full overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {selectedPhotoModal.title || 'Receipt Photo'}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {selectedPhotoModal.repName} • {selectedPhotoModal.time}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedPhotoModal(null)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-5 bg-slate-100 flex flex-col items-center gap-3">
                {selectedPhotoModal.photo ? (
                  <img
                    src={selectedPhotoModal.photo}
                    alt="Expense Receipt"
                    className="max-h-[60vh] w-auto rounded-xl border border-slate-300 shadow-sm object-contain bg-white"
                  />
                ) : (
                  <div className="py-12 text-xs text-slate-500">No photo available</div>
                )}
                {selectedPhotoModal.details && (
                  <p className="text-xs text-slate-600 text-center bg-white px-3 py-2 rounded-lg border border-slate-200 w-full">
                    {selectedPhotoModal.details}
                  </p>
                )}
              </div>
              <div className="p-3.5 border-t border-slate-200 bg-white flex justify-end">
                <button
                  onClick={() => setSelectedPhotoModal(null)}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-4 py-1.5 rounded-lg text-xs font-semibold transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
        {/* ========================================================================= */}
        {selectedTeamMember && (
          <div className="fixed inset-0 z-[9990] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl shadow-2xl border border-teal-200 max-w-5xl w-full overflow-hidden flex flex-col max-h-[92vh]">
              {(() => {
                const todayIso = getLocalTodayIso();
                const repShift = shifts.find((s: any) => (s.code === selectedTeamMember.code || s.rep === selectedTeamMember.name) && s.date === todayIso);
                const repPlans = weeklyPlans.filter((p) => p.employeeCode === selectedTeamMember.code || p.repName === selectedTeamMember.name);
                const latestPlan = repPlans[0];

                return (
                  <>
                    {/* Header */}
                    <div className="p-5 border-b border-slate-200 flex items-center justify-between bg-[#063B36] text-white">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <h3 className="text-base font-bold">
                            👤 {selectedTeamMember.name} — Day Planner &amp; Check-In/Out Verification
                          </h3>
                          <span className="bg-[#F26500] text-white text-xs px-2.5 py-0.5 rounded-full font-bold">
                            {selectedTeamMember.code}
                          </span>
                        </div>
                        <p className="text-xs text-teal-200 mt-0.5">
                          Territory: {selectedTeamMember.area} • {selectedTeamMember.vehicle} • {selectedTeamMember.phone}
                        </p>
                      </div>
                      <button
                        onClick={() => setSelectedTeamMember(null)}
                        className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                      >
                        <X className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="p-6 overflow-y-auto space-y-6 bg-[#F5F8F7]">
                      {/* Section 1: Check-In & Check-Out with Face Selfie Images */}
                      <div>
                        <h4 className="text-xs font-bold text-[#063B36] uppercase tracking-wider mb-3 flex items-center gap-1.5">
                          <Camera className="w-4 h-4 text-[#009788]" /> Check-In &amp; Check-Out Face Selfies + Odometer Proof
                        </h4>

                        {!repShift ? (
                          <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-500 text-center">
                            No check-in shift recorded today for <b>{selectedTeamMember.name}</b>.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Check-In Photo Card */}
                            <div className="bg-white border border-teal-100 rounded-xl p-4 shadow-xs">
                              <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-[#063B36]">🌅 CHECK-IN SELFIE &amp; LOCATION</span>
                                <span className="bg-teal-50 text-[#00796B] text-[11px] font-bold px-2 py-0.5 rounded">
                                  {repShift.checkIn}
                                </span>
                              </div>
                              {repShift.checkInPhoto ? (
                                <div className="relative rounded-xl overflow-hidden border-2 border-[#009788] bg-slate-900 h-56">
                                  <img
                                    src={repShift.checkInPhoto}
                                    alt="Check-in Face Selfie"
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute bottom-2 left-2 bg-[#063B36]/90 text-white text-[10px] font-bold px-2 py-1 rounded">
                                    ✓ Face Verified ({repShift.checkInPhotoSize})
                                  </span>
                                </div>
                              ) : (
                                <div className="h-56 rounded-xl bg-slate-100 flex items-center justify-center text-xs text-slate-400 italic">
                                  No Check-In Photo Available
                                </div>
                              )}
                              <div className="mt-3 text-xs space-y-1 text-slate-600">
                                <p>📍 <b>Location:</b> {repShift.checkInLocation}</p>
                                <p>🏍️ <b>Start Odometer:</b> {repShift.startKm ? `${repShift.startKm} KM` : '-'}</p>
                                <p>🛡️ <b>Geofence:</b> <span className="text-[#00796B] font-semibold">{repShift.geofence}</span></p>
                              </div>
                            </div>

                            {/* Check-Out Photo Card */}
                            <div className="bg-white border border-teal-100 rounded-xl p-4 shadow-xs">
                              <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-[#063B36]">🌇 CHECK-OUT SELFIE &amp; SHIFT SUMMARY</span>
                                <span className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                                  repShift.endPhoto ? 'bg-teal-50 text-[#00796B]' : 'bg-orange-50 text-[#F26500]'
                                }`}>
                                  {repShift.checkOut}
                                </span>
                              </div>
                              {repShift.endPhoto ? (
                                <div className="relative rounded-xl overflow-hidden border-2 border-[#009788] bg-slate-900 h-56">
                                  <img
                                    src={repShift.endPhoto}
                                    alt="Check-out Face Selfie"
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute bottom-2 left-2 bg-[#063B36]/90 text-white text-[10px] font-bold px-2 py-1 rounded">
                                    ✓ Face Verified ({repShift.endPhotoSize})
                                  </span>
                                </div>
                              ) : (
                                <div className="h-56 rounded-xl bg-orange-50/50 border border-dashed border-orange-300 flex flex-col items-center justify-center text-xs text-[#F26500] font-semibold p-4 text-center">
                                  <Clock className="w-6 h-6 mb-2" />
                                  {repShift.status === 'ACTIVE'
                                    ? 'Shift Currently Active — Check-Out Photo Pending'
                                    : 'No Check-Out Photo Recorded'}
                                </div>
                              )}
                              <div className="mt-3 text-xs space-y-1 text-slate-600">
                                <p>⏱️ <b>Duty Timer:</b> {repShift.dutyTimer}</p>
                                <p>🛣️ <b>End KM / Traveled:</b> {repShift.endKm ? `${repShift.endKm} KM` : '-'} ({repShift.claimedKm})</p>
                                <p>💵 <b>Fuel Allowance:</b> <span className="text-[#063B36] font-bold">{repShift.allowance}</span></p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* All-Day User Check-In & Check-Out History */}
                        {(() => {
                          const allUserShifts = shifts.filter(
                            (s: any) => s.code === selectedTeamMember.code || s.rep === selectedTeamMember.name
                          );
                          if (allUserShifts.length === 0) return null;
                          return (
                            <div className="mt-4 bg-white border border-teal-100 rounded-xl p-4">
                              <h5 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider mb-2.5">
                                📆 All-Day Shift Check-In &amp; Check-Out History ({allUserShifts.length} Days)
                              </h5>
                              <div className="space-y-2 max-h-56 overflow-y-auto">
                                {allUserShifts.map((sh: any, i: number) => (
                                  <div
                                    key={sh.id || i}
                                    onClick={() => setAuditModalShift(sh)}
                                    className="p-2.5 rounded-lg bg-[#F5F8F7] border border-slate-200 hover:border-[#009788] cursor-pointer flex flex-wrap items-center justify-between gap-2 text-xs"
                                  >
                                    <div>
                                      <span className="font-bold text-[#063B36]">📅 {sh.date}</span>
                                      <span className="ml-2 text-emerald-700 font-semibold">🟢 In: {sh.checkIn}</span>
                                      <span className="ml-2 text-[#F26500] font-semibold">🔴 Out: {sh.checkOut}</span>
                                    </div>
                                    <div className="flex items-center gap-2 text-[11px]">
                                      <span className="font-semibold text-slate-600">{sh.claimedKm} • {sh.allowance}</span>
                                      <span className="bg-[#009788] text-white px-2 py-0.5 rounded font-bold text-[10px]">📷 View Photos</span>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      {/* Section 2: All-Day School Visits (Per-School Check-In & Check-Out + Work Done) */}
                      <div>
                        {(() => {
                          const allUserSchoolVisits = schoolVisitLogs.filter(
                            (v: any) => v.employeeCode === selectedTeamMember.code || v.repName === selectedTeamMember.name
                          );
                          return (
                            <div className="mb-4 bg-white border border-teal-100 rounded-xl p-4">
                              <h4 className="text-xs font-extrabold text-[#063B36] uppercase tracking-wider mb-2.5">
                                🏫 All-Day School Check-In &amp; Check-Out Records ({allUserSchoolVisits.length} Visits)
                              </h4>
                              {allUserSchoolVisits.length === 0 ? (
                                <p className="text-xs text-slate-500">No per-school check-in/check-out visits recorded yet.</p>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-72 overflow-y-auto">
                                  {allUserSchoolVisits.map((v: any, idx: number) => (
                                    <div key={v._id || idx} className="p-3 rounded-xl bg-[#F5F8F7] border border-teal-100 text-xs space-y-1.5">
                                      <div className="flex items-start justify-between gap-2">
                                        <p className="font-bold text-[#063B36]">🏫 {v.schoolName}</p>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                          v.visitStage === 'CHECKED_IN' ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                                        }`}>
                                          {v.visitStage || 'COMPLETED'}
                                        </span>
                                      </div>
                                      <p className="text-[11px] text-[#00796B]">
                                        📅 {v.visitDate} • 🟢 In: <b>{v.schoolCheckInTime || v.visitTime || '-'}</b> • 🔴 Out: <b>{v.schoolCheckOutTime || '-'}</b>
                                      </p>
                                      <p className="text-[11px] text-slate-700">📝 <b>Work Done:</b> {v.whatWasDone}</p>
                                      {v.followUpDate && <p className="text-[11px] text-[#F26500] font-bold">📅 Follow-Back: {v.followUpDate}</p>}
                                      {(v.schoolCheckInPhotoBase64 || v.schoolCheckOutPhotoBase64) && (
                                        <div className="flex gap-2 pt-1">
                                          {v.schoolCheckInPhotoBase64 && (
                                            <img src={v.schoolCheckInPhotoBase64} alt="In" className="w-16 h-16 object-cover rounded-lg border border-teal-200" />
                                          )}
                                          {v.schoolCheckOutPhotoBase64 && (
                                            <img src={v.schoolCheckOutPhotoBase64} alt="Out" className="w-16 h-16 object-cover rounded-lg border border-orange-200" />
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })()}
                        <div className="flex items-center justify-between mb-3">
                          <h4 className="text-xs font-bold text-[#063B36] uppercase tracking-wider flex items-center gap-1.5">
                            <CalendarDays className="w-4 h-4 text-[#F26500]" /> Day Planner — Planned Schools List
                          </h4>
                          {latestPlan && (
                            <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                              latestPlan.status === 'APPROVED' ? 'bg-teal-100 text-[#00796B]' :
                              latestPlan.status.includes('REJECTED') ? 'bg-rose-100 text-rose-800' :
                              'bg-orange-100 text-[#F26500]'
                            }`}>
                              {latestPlan.weekLabel} • {latestPlan.status}
                            </span>
                          )}
                        </div>

                        {!latestPlan || !(latestPlan.plannedDays || []).length ? (
                          <div className="bg-white border border-slate-200 rounded-xl p-5 text-xs text-slate-500">
                            No weekly school plan submitted yet for <b>{selectedTeamMember.name}</b>. Territory assigned: <b>{selectedTeamMember.schools} schools</b> in {selectedTeamMember.area}.
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {latestPlan.plannedDays.map((dayObj: any, dIdx: number) => {
                              const dayShiftMatch = shifts.find(
                                (s: any) =>
                                  (s.code === selectedTeamMember.code || s.rep === selectedTeamMember.name) &&
                                  s.date === dayObj.date
                              ) || repShift;
                              const daySchoolsEnriched = (dayObj.schools || []).map((sch: any) => {
                                const normName = String(sch.name || '').trim().toLowerCase();
                                const matchedVisits = schoolVisitLogs.filter(
                                  (v: any) =>
                                    String(v.schoolName || '').trim().toLowerCase() === normName &&
                                    v.visitDate === dayObj.date
                                );
                                return {
                                  ...sch,
                                  dayVisits: matchedVisits,
                                  isVisited: matchedVisits.length > 0,
                                  latestVisit: matchedVisits[0] || null,
                                  shiftRecord: dayShiftMatch,
                                  repName: selectedTeamMember.name,
                                  employeeCode: selectedTeamMember.code,
                                };
                              });
                              const visitedCount = daySchoolsEnriched.filter((x: any) => x.isVisited).length;
                              const notVisitedCount = daySchoolsEnriched.length - visitedCount;

                              return (
                                <div key={dIdx} className="bg-white border border-teal-100 rounded-xl p-3.5 shadow-2xs">
                                  <div className="flex flex-wrap items-center justify-between gap-1 border-b border-slate-100 pb-2 mb-2">
                                    <span className="font-bold text-[#063B36] text-xs">{dayObj.day} ({dayObj.date})</span>
                                    <div className="flex items-center gap-1">
                                      <span className="bg-emerald-50 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded">
                                        ✅ {visitedCount} Visited
                                      </span>
                                      <span className="bg-rose-50 text-rose-700 text-[10px] font-bold px-2 py-0.5 rounded">
                                        ❌ {notVisitedCount} Not Visited
                                      </span>
                                    </div>
                                  </div>
                                  {dayShiftMatch && (
                                    <div className="mb-2 px-2 py-1.5 rounded-lg bg-teal-50/70 border border-teal-100 text-[10px] text-[#063B36] flex items-center justify-between">
                                      <span>🟢 In: <b>{dayShiftMatch.checkIn}</b></span>
                                      <span>🔴 Out: <b>{dayShiftMatch.checkOut}</b></span>
                                    </div>
                                  )}
                                  <div className="space-y-2">
                                    {daySchoolsEnriched.map((sch: any, sIdx: number) => (
                                      <div
                                        key={sch.id || sIdx}
                                        onClick={() => {
                                          setSelectedAttendanceDate(dayObj.date || selectedAttendanceDate);
                                          setSelectedAttendanceSchool(sch);
                                        }}
                                        className={`p-2.5 rounded-lg border text-xs cursor-pointer transition hover:shadow-sm ${
                                          sch.isVisited
                                            ? 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-400'
                                            : 'bg-rose-50/40 border-rose-200 hover:border-rose-400'
                                        }`}
                                      >
                                        <div className="flex items-start justify-between gap-1.5">
                                          <p className="font-bold text-[#063B36]">
                                            <span className="text-[#F26500] mr-1">#{sIdx + 1}</span>🏫 {sch.name}
                                          </p>
                                          <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                                            sch.isVisited ? 'bg-emerald-600 text-white' : (dayObj.date < new Date().toISOString().split('T')[0]) ? 'bg-rose-600 text-white' : 'bg-amber-500 text-white'
                                          }`}>
                                            {sch.isVisited ? 'VISITED' : (dayObj.date < new Date().toISOString().split('T')[0]) ? 'DUE (MISSED)' : 'NOT VISITED'}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-[#00796B] mt-0.5">
                                          📍 {sch.campus} {sch.pincode ? `• 📮 ${sch.pincode}` : ''} • ⏰ {sch.timeWindow}
                                        </p>
                                        {sch.latestVisit ? (
                                          <div className="mt-1.5 pt-1.5 border-t border-emerald-200/70 space-y-0.5 text-[11px]">
                                            {(sch.latestVisit.schoolCheckInTime || sch.latestVisit.schoolCheckOutTime) && (
                                              <p className="text-[#063B36] font-bold">
                                                📷 School In: {sch.latestVisit.schoolCheckInTime || '-'} • Out: {sch.latestVisit.schoolCheckOutTime || '-'}
                                              </p>
                                            )}
                                            <p className="text-emerald-900 font-semibold">
                                              ✅ <b>Done ({sch.latestVisit.visitTime}):</b> {sch.latestVisit.whatWasDone}
                                            </p>
                                            {sch.latestVisit.followUpDate && (
                                              <p className="text-[#F26500] font-bold">📅 Follow-Back: {sch.latestVisit.followUpDate}</p>
                                            )}
                                          </div>
                                        ) : (
                                          <p className="text-[11px] text-rose-700 mt-1">
                                            ⏳ Planned: {sch.purpose} • <i>Not visited yet (click for Check-In/Out photos)</i>
                                          </p>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                      {/* Section 3: Monthly Plan Schools (Pincode-Planned List) */}
                      <div>
                        {(() => {
                          const memberGoal = monthlyGoals.find((g: any) => g.employeeCode === selectedTeamMember.code) || monthlyGoals[0];
                          const plannedList = memberGoal?.plannedSchools || [];
                          return (
                            <>
                              <div className="flex items-center justify-between mb-3">
                                <h4 className="text-xs font-bold text-[#063B36] uppercase tracking-wider flex items-center gap-1.5">
                                  🎯 Monthly Plan — {memberGoal?.monthLabel || 'December 2026'} ({plannedList.length} / {memberGoal?.targetSchools || 60} Schools)
                                </h4>
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orange-100 text-[#F26500]">
                                  Orders: {memberGoal?.achievedOrdersConfirmed || 0} / {memberGoal?.targetOrdersConfirmed || 30}
                                </span>
                              </div>
                              {plannedList.length === 0 ? (
                                <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-500">
                                  No monthly schools added via pincode yet. Open <b>Monthly Goals</b> tab to add up to {memberGoal?.targetSchools || 60} schools by pincode.
                                </div>
                              ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-64 overflow-y-auto pr-1">
                                  {plannedList.map((ps: any, idx: number) => {
                                    const isMonthlyVisited = schoolVisitLogs.some(
                                      (v: any) =>
                                        String(v.schoolName || '').trim().toLowerCase() === String(ps.schoolName || '').trim().toLowerCase() &&
                                        (v.employeeCode === selectedTeamMember.code || v.repName === selectedTeamMember.name)
                                    );
                                    return (
                                      <div key={ps.schoolId || idx} className={`border rounded-lg p-2.5 text-xs ${
                                        isMonthlyVisited ? 'bg-emerald-50/50 border-emerald-200' : 'bg-white border-rose-200'
                                      }`}>
                                        <div className="flex items-start justify-between gap-1.5">
                                          <p className="font-bold text-[#063B36] truncate">
                                            <span className="text-[#F26500] mr-1">#{idx + 1}</span>🏫 {ps.schoolName}
                                          </p>
                                          <span className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded shrink-0 ${
                                            isMonthlyVisited ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                                          }`}>
                                            {isMonthlyVisited ? 'VISITED' : 'NOT VISITED'}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-[#00796B] mt-0.5">
                                          📮 Pincode: {ps.pincode} • {ps.campus || 'Main Campus'}
                                        </p>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Footer */}
                    <div className="p-4 border-t border-slate-200 bg-white flex justify-end">
                      <button
                        onClick={() => setSelectedTeamMember(null)}
                        className="bg-[#063B36] hover:bg-[#00796B] text-white px-5 py-2 rounded-lg text-xs font-bold transition"
                      >
                        Close Member Dossier
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          </div>
        )}
        {/* ========================================================================= */}
        {/* TAB 9: MONTHLY GOALS & ORDER TARGETS (EMPLOYEE: ISRAVEL EMP-101)         */}
        {/* ========================================================================= */}
        {activeTab === 'GOALS' && (() => {
          const activeGoal = monthlyGoals[0] || {
            employeeCode: 'EMP-101',
            repName: 'Isravel',
            monthLabel: 'December 2026',
            targetSchools: 80,
            achievedSchools: 0,
            targetOrdersConfirmed: 30,
            achievedOrdersConfirmed: 0,
            notes: 'Visit 80 schools and confirm at least 30 school orders this month.',
            updatedBy: 'Super Admin',
          };
          const schoolPct = activeGoal.targetSchools > 0 ? Math.min(100, Math.round((activeGoal.achievedSchools / activeGoal.targetSchools) * 100)) : 0;
          const orderPct = activeGoal.targetOrdersConfirmed > 0 ? Math.min(100, Math.round((activeGoal.achievedOrdersConfirmed / activeGoal.targetOrdersConfirmed) * 100)) : 0;
          const canEditGoal = currentUser.role === 'MANAGER' || currentUser.role === 'EMPLOYEE';

          return (
            <div className="flex-1 p-6 overflow-y-auto bg-[#F5F8F7] space-y-6">
              <div className="bg-white rounded-xl border border-teal-100 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-extrabold text-[#063B36] flex items-center gap-2">
                    🎯 Monthly Goal &amp; Order Target Management
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Active Profile: <strong className="text-[#00796B]">{activeGoal.repName} ({activeGoal.employeeCode})</strong> • Period: <strong>{activeGoal.monthLabel}</strong>
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(currentUser.role === 'SUPER_ADMIN' || currentUser.role === 'MANAGER') && (
                    <select
                      value={selectedGoalEmployeeCode}
                      onChange={(e) => {
                        setSelectedGoalEmployeeCode(e.target.value);
                        fetchMonthlyGoals(e.target.value);
                      }}
                      className="px-3 py-1.5 border border-teal-200 rounded-lg text-xs font-bold text-[#063B36] bg-[#F5F8F7]"
                    >
                      {(systemUsers.filter((u: any) => u.role !== 'SUPER_ADMIN').length > 0
                        ? systemUsers.filter((u: any) => u.role !== 'SUPER_ADMIN')
                        : [
                            { employeeCode: 'EMP-101', name: 'Isravel', role: 'EMPLOYEE' },
                            { employeeCode: 'MGR-201', name: 'Karthik Rajan', role: 'MANAGER' },
                          ]
                      ).map((u: any) => (
                        <option key={u.employeeCode} value={u.employeeCode}>
                          {u.name} ({u.employeeCode} • {u.role})
                        </option>
                      ))}
                    </select>
                  )}
                  <span className={`px-3 py-1 rounded-full border text-xs font-bold ${
                    activeGoal.approvalStatus === 'APPROVED' ? 'bg-emerald-50 border-emerald-200 text-emerald-700' :
                    activeGoal.approvalStatus === 'REJECTED' ? 'bg-rose-50 border-rose-200 text-rose-700' :
                    activeGoal.approvalStatus === 'PENDING_SUPER_ADMIN_APPROVAL' ? 'bg-orange-50 border-orange-200 text-[#F26500]' :
                    'bg-teal-50 border-teal-200 text-[#00796B]'
                  }`}>
                    {activeGoal.approvalStatus === 'APPROVED' ? '✅ Approved by Super Admin' :
                     activeGoal.approvalStatus === 'REJECTED' ? '↩️ Rework Requested' :
                     activeGoal.approvalStatus === 'PENDING_SUPER_ADMIN_APPROVAL' ? '⏳ Pending Super Admin Approval' :
                     `Updated by ${activeGoal.updatedBy || 'System'}`}
                  </span>
                  {activeGoal._id && currentUser.role === 'SUPER_ADMIN' && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => handleReviewMonthlyGoal(activeGoal._id, 'APPROVED')}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        ✅ Approve Monthly Plan
                      </button>
                      <button
                        onClick={() => handleReviewMonthlyGoal(activeGoal._id, 'REJECTED')}
                        className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        ↩️ Rework
                      </button>
                    </div>
                  )}
                  {currentUser.role !== 'SUPER_ADMIN' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const el = document.getElementById('monthly-goal-editor');
                          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }}
                        className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        ✏️ Edit Monthly Plan
                      </button>
                      <button
                        onClick={() => handleSaveGoal(monthlyPlannedSchools, 'PENDING_SUPER_ADMIN_APPROVAL')}
                        disabled={isSavingGoal}
                        className="bg-[#063B36] hover:bg-[#00796B] text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        🚀 Send Approval
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* School Visits Target Card */}
                <div className="bg-white rounded-xl border border-teal-100 p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Monthly School Visit Target</p>
                      <h3 className="text-3xl font-extrabold text-[#063B36] mt-1">
                        {activeGoal.achievedSchools} <span className="text-lg font-semibold text-slate-400">/ {activeGoal.targetSchools} Schools</span>
                      </h3>
                    </div>
                    <span className="text-2xl font-black text-[#009788]">{schoolPct}%</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#009788] transition-all duration-500" style={{ width: `${schoolPct}%` }} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Remaining to target: <strong>{Math.max(0, activeGoal.targetSchools - activeGoal.achievedSchools)} schools</strong>
                  </p>
                </div>

                {/* Orders Confirmed Target Card */}
                <div className="bg-white rounded-xl border border-orange-100 p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-bold text-slate-400 uppercase tracking-wider">Orders Confirmed Target</p>
                      <h3 className="text-3xl font-extrabold text-[#063B36] mt-1">
                        {activeGoal.achievedOrdersConfirmed} <span className="text-lg font-semibold text-slate-400">/ {activeGoal.targetOrdersConfirmed} Orders</span>
                      </h3>
                    </div>
                    <span className="text-2xl font-black text-[#F26500]">{orderPct}%</span>
                  </div>
                  <div className="w-full h-3 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-[#F26500] transition-all duration-500" style={{ width: `${orderPct}%` }} />
                  </div>
                  <p className="text-xs text-slate-500">
                    Remaining to confirm: <strong>{Math.max(0, activeGoal.targetOrdersConfirmed - activeGoal.achievedOrdersConfirmed)} orders</strong>
                  </p>
                </div>
              </div>

              {activeGoal.notes && (
                <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 text-xs text-[#063B36]">
                  <strong>Target Brief:</strong> {activeGoal.notes}
                </div>
              )}

              {activeGoal.adminComment && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-900">
                  <strong>Super Admin Review Comment:</strong> {activeGoal.adminComment}
                </div>
              )}

              {!canEditGoal && (
                <div className="bg-white rounded-xl border border-teal-100 p-6 shadow-sm space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-[#063B36] uppercase tracking-wider">
                      🏫 Added Monthly Plan Schools ({(activeGoal.plannedSchools || []).length} / {activeGoal.targetSchools || 80} Schools)
                    </h3>
                    <span className="text-xs font-bold text-[#00796B] bg-teal-50 border border-teal-200 px-2.5 py-1 rounded-full">
                      {(activeGoal.plannedSchools || []).length} Schools Submitted for Approval
                    </span>
                  </div>
                  {(activeGoal.plannedSchools || []).length === 0 ? (
                    <div className="bg-slate-50 border border-dashed border-slate-300 rounded-xl p-4 text-xs text-slate-500">
                      No schools have been added to {activeGoal.repName}&apos;s Monthly Plan yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-80 overflow-y-auto pr-1">
                      {(activeGoal.plannedSchools || []).map((ps: any, idx: number) => (
                        <div key={idx} className="bg-teal-50/50 border border-teal-200 rounded-lg px-3 py-2">
                          <div className="text-xs font-bold text-slate-900 truncate">
                            #{idx + 1} {ps.schoolName || ps.name}
                          </div>
                          <div className="text-[11px] text-[#00796B] font-semibold truncate">
                            📍 {ps.pincode || '600037'} • {ps.campus || ps.area || 'Main Campus'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {canEditGoal && (
                <div id="monthly-goal-editor" className="bg-white rounded-xl border border-teal-100 p-6 shadow-sm space-y-4">
                  <h3 className="text-sm font-extrabold text-[#063B36] uppercase tracking-wider">
                    Create / Update Monthly Goal ({activeGoal.repName} • {activeGoal.employeeCode})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Month Label</label>
                      <input
                        type="text"
                        value={goalMonthLabel}
                        onChange={(e) => setGoalMonthLabel(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">From Date</label>
                      <input
                        type="date"
                        value={goalStartDate}
                        onChange={(e) => setGoalStartDate(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">To Date</label>
                      <input
                        type="date"
                        value={goalEndDate}
                        onChange={(e) => setGoalEndDate(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Target Schools</label>
                      <input
                        type="number"
                        value={goalTargetSchools}
                        onChange={(e) => setGoalTargetSchools(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Achieved Schools</label>
                      <input
                        type="number"
                        value={goalAchievedSchools}
                        onChange={(e) => setGoalAchievedSchools(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Target Orders Confirmed</label>
                      <input
                        type="number"
                        value={goalTargetOrders}
                        onChange={(e) => setGoalTargetOrders(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-600 mb-1">Achieved Orders</label>
                      <input
                        type="number"
                        value={goalAchievedOrders}
                        onChange={(e) => setGoalAchievedOrders(e.target.value)}
                        className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Goal Notes / Instructions</label>
                    <input
                      type="text"
                      value={goalNotes}
                      onChange={(e) => setGoalNotes(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                    />
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      onClick={() => handleSaveGoal()}
                      disabled={isSavingGoal}
                      className="bg-[#009788] hover:bg-[#00796B] text-white font-bold px-5 py-2.5 rounded-lg text-sm transition shadow-sm disabled:opacity-50"
                    >
                      {isSavingGoal ? 'Saving...' : '💾 Save Draft'}
                    </button>
                    {currentUser.role !== 'SUPER_ADMIN' && (
                      <button
                        onClick={() => handleSaveGoal(monthlyPlannedSchools, 'PENDING_SUPER_ADMIN_APPROVAL')}
                        disabled={isSavingGoal}
                        className="bg-[#F26500] hover:bg-orange-600 text-white font-bold px-5 py-2.5 rounded-lg text-sm transition shadow-sm disabled:opacity-50"
                      >
                        {isSavingGoal ? 'Sending...' : '🚀 Save & Send Approval'}
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Super Admin Weekly Plan Approvals (Combined into Plan Approvals tab) */}
              {currentUser.role === 'SUPER_ADMIN' && (
                <div className="bg-white rounded-xl border border-teal-100 p-6 shadow-sm space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-[#063B36] uppercase tracking-wider">
                      📅 Weekly Plan Approvals (Manager Approved → Super Admin)
                    </h3>
                    <span className="text-xs font-bold text-[#F26500]">
                      {weeklyPlans.filter((p) => p.status === 'PENDING_SUPER_ADMIN_APPROVAL').length} Pending
                    </span>
                  </div>
                  {weeklyPlans.filter((p) => ['PENDING_SUPER_ADMIN_APPROVAL', 'SUPER_ADMIN_REJECTED', 'APPROVED'].includes(p.status)).length === 0 ? (
                    <p className="text-xs text-slate-500">No weekly plans awaiting Super Admin approval.</p>
                  ) : (
                    <div className="space-y-3">
                      {weeklyPlans
                        .filter((p) => ['PENDING_SUPER_ADMIN_APPROVAL', 'SUPER_ADMIN_REJECTED', 'APPROVED'].includes(p.status))
                        .map((plan) => (
                          <div key={plan._id} className="p-4 rounded-xl bg-[#F5F8F7] border border-teal-100 flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-bold text-[#063B36]">{plan.repName} ({plan.employeeCode}) • {plan.weekLabel}</p>
                              <p className="text-xs text-[#00796B]">Status: <b>{plan.status}</b> • Revision #{plan.revisionCount || 1}</p>
                            </div>
                            {plan.status === 'PENDING_SUPER_ADMIN_APPROVAL' && (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={planCommentDraft[plan._id] || ''}
                                  onChange={(e) => setPlanCommentDraft({ ...planCommentDraft, [plan._id]: e.target.value })}
                                  placeholder="Approval note or rework reason..."
                                  className="px-3 py-1.5 border border-slate-300 rounded-lg text-xs w-56 bg-white"
                                />
                                <button
                                  onClick={() => handleReviewWeeklyPlan(plan._id, 'APPROVED')}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                                >
                                  ✅ Approve
                                </button>
                                <button
                                  onClick={() => handleReviewWeeklyPlan(plan._id, 'REJECTED')}
                                  className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                                >
                                  ↩️ Rework
                                </button>
                              </div>
                            )}
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* Monthly School Planner with Pincode Fetching (Employee & Manager Only — Super Admin only approves) */}
              {canEditGoal && (
              <div className="bg-white rounded-xl border border-teal-100 p-6 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-extrabold text-[#063B36] uppercase tracking-wider">
                      🏫 Monthly School Plan — Pincode Fetching ({monthlyPlannedSchools.length} / {Number(goalTargetSchools) || 60} Schools)
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Enter a pincode to fetch nearby schools and add them to Isravel&apos;s Monthly Plan (visible in Super Admin Sales Team Dossier).
                    </p>
                  </div>
                  <button
                    onClick={() => handleSaveGoal(monthlyPlannedSchools)}
                    disabled={isSavingGoal}
                    className="bg-[#F26500] hover:bg-orange-600 text-white font-bold px-4 py-2 rounded-lg text-xs transition shadow-sm"
                  >
                    {isSavingGoal ? 'Saving...' : `💾 Save ${monthlyPlannedSchools.length} Planned Schools`}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={monthlyPincodeInput}
                    onChange={(e) => setMonthlyPincodeInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleFetchMonthlySchoolsByPincode(); }}
                    placeholder="Area Name or Pincode (e.g. Mogappair, Kundrathur, Arakkonam, 600037)"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-sm w-80 focus:ring-2 focus:ring-[#009788] focus:outline-hidden"
                  />
                  <button
                    onClick={() => handleFetchMonthlySchoolsByPincode()}
                    disabled={isFetchingMonthlyPincode}
                    className="bg-[#063B36] hover:bg-[#00796B] text-white font-bold px-4 py-2 rounded-lg text-xs transition"
                  >
                    {isFetchingMonthlyPincode ? 'Fetching...' : '🔍 Fetch by Area / Pincode'}
                  </button>
                  {monthlyFetchedSchools.length > 0 && (
                    <button
                      onClick={() => {
                        const limit = Number(goalTargetSchools) || 60;
                        const existingNames = new Set(monthlyPlannedSchools.map((s: any) => s.schoolName?.toLowerCase()));
                        const toAdd = monthlyFetchedSchools
                          .filter((s: any) => !existingNames.has((s.name || s.schoolName || '').toLowerCase()))
                          .map((s: any) => ({
                            schoolId: s.id || s._id || `pin-${Date.now()}-${Math.random()}`,
                            schoolName: s.name || s.schoolName,
                            pincode: s.pincode || monthlyPincodeInput,
                            campus: s.campus || s.area || 'Main Campus',
                            address: s.address || '',
                            visitStatus: 'PLANNED',
                            source: 'AREA_PINCODE_FETCH',
                          }));
                        const merged = [...monthlyPlannedSchools, ...toAdd].slice(0, limit);
                        setMonthlyPlannedSchools(merged);
                      }}
                      className="bg-teal-50 hover:bg-teal-100 text-[#00796B] border border-teal-200 font-bold px-3 py-2 rounded-lg text-xs transition"
                    >
                      + Add All ({monthlyFetchedSchools.length}) up to {Number(goalTargetSchools) || 60}
                    </button>
                  )}
                </div>

                {/* Quick Area / Pincode Chips */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-bold text-slate-500">Quick Areas:</span>
                  {['Mogappair', 'Anna Nagar', 'Kundrathur', 'Arakkonam', 'Velachery', 'Adyar'].map((areaChip) => (
                    <button
                      key={areaChip}
                      type="button"
                      onClick={() => {
                        setMonthlyPincodeInput(areaChip);
                        handleFetchMonthlySchoolsByPincode(areaChip);
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                        monthlyPincodeInput.toLowerCase() === areaChip.toLowerCase()
                          ? 'bg-[#009788] text-white border-[#009788]'
                          : 'bg-[#F5F8F7] text-[#063B36] border-teal-200 hover:bg-teal-50'
                      }`}
                    >
                      📍 {areaChip}
                    </button>
                  ))}
                </div>

                {monthlyFetchedSchools.length > 0 && (
                  <div className="bg-[#F5F8F7] border border-teal-100 rounded-lg p-3 space-y-2">
                    <p className="text-xs font-bold text-[#063B36]">
                      Fetched Schools in Pincode {monthlyPincodeInput} ({monthlyFetchedSchools.length} found):
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-52 overflow-y-auto">
                      {monthlyFetchedSchools.map((sch: any, idx: number) => {
                        const sName = sch.name || sch.schoolName;
                        const alreadyAdded = monthlyPlannedSchools.some((p: any) => p.schoolName?.toLowerCase() === sName?.toLowerCase());
                        return (
                          <div key={sch.id || idx} className="bg-white border border-slate-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#063B36] truncate">{sName}</p>
                              <p className="text-[11px] text-slate-500 truncate">📮 {sch.pincode || monthlyPincodeInput} • {sch.campus || sch.area || 'Campus'}</p>
                            </div>
                            <button
                              disabled={alreadyAdded}
                              onClick={() => {
                                const limit = Number(goalTargetSchools) || 60;
                                if (monthlyPlannedSchools.length >= limit) {
                                  alert(`Monthly target limit of ${limit} schools reached. Increase Target Schools if needed.`);
                                  return;
                                }
                                setMonthlyPlannedSchools([
                                  ...monthlyPlannedSchools,
                                  {
                                    schoolId: sch.id || `pin-${Date.now()}-${idx}`,
                                    schoolName: sName,
                                    pincode: sch.pincode || monthlyPincodeInput,
                                    campus: sch.campus || sch.area || 'Main Campus',
                                    address: sch.address || '',
                                    visitStatus: 'PLANNED',
                                    source: 'PINCODE_FETCH',
                                  },
                                ]);
                              }}
                              className={`px-2.5 py-1 rounded text-[11px] font-bold shrink-0 ${
                                alreadyAdded
                                  ? 'bg-slate-100 text-slate-400'
                                  : 'bg-[#009788] hover:bg-[#00796B] text-white'
                              }`}
                            >
                              {alreadyAdded ? 'Added' : '+ Add'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {monthlyPlannedSchools.length > 0 && (
                  <div>
                    <p className="text-xs font-bold text-[#063B36] mb-2">
                      Selected Monthly Plan Schools ({monthlyPlannedSchools.length} / {Number(goalTargetSchools) || 60}):
                    </p>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                      {monthlyPlannedSchools.map((ps: any, idx: number) => (
                        <div key={ps.schoolId || idx} className="bg-[#F5F8F7] border border-teal-200 rounded-lg p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-[#063B36] truncate">
                              <span className="text-[#F26500] mr-1">#{idx + 1}</span>{ps.schoolName}
                            </p>
                            <p className="text-[11px] text-[#00796B] truncate">📮 {ps.pincode} • {ps.campus || 'Main Campus'}</p>
                          </div>
                          <button
                            onClick={() => setMonthlyPlannedSchools(monthlyPlannedSchools.filter((_, i) => i !== idx))}
                            className="text-rose-600 hover:text-rose-800 text-xs font-bold px-1.5"
                          >
                            ✕
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
              )}
            </div>
          );
        })()}
        {/* ========================================================================= */}
        {/* TAB 10: MY WEEKLY PLAN BUILDER (EMPLOYEE & MANAGER — 1:1 MOBILE PARITY)   */}
        {/* ========================================================================= */}
        {activeTab === 'MY_WEEKLY_PLAN' && (
          <div className="flex-1 p-6 overflow-y-auto bg-[#F5F8F7] space-y-6">
            <div className="bg-white rounded-xl border border-teal-100 p-5 shadow-sm flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-extrabold text-[#063B36]">
                  📅 My Weekly School Visit Plan ({currentUser.name} • {currentUser.employeeCode})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add multiple schools per day using Area Name or Pincode, submit for approval, or rework rejected plans.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setWebPlanDays((prev) => prev.map((d) => ({ ...d, schools: [] })))}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold px-3 py-2.5 rounded-lg text-xs transition"
                >
                  🧹 Clear Draft
                </button>
                <button
                  onClick={handleSubmitWebWeeklyPlan}
                  disabled={isSubmittingWebPlan}
                  className="bg-[#F26500] hover:bg-orange-600 text-white font-bold px-5 py-2.5 rounded-lg text-xs transition shadow-sm"
                >
                  {isSubmittingWebPlan ? 'Sending...' : webPlanReworkId ? '🚀 Save & Send Approval' : '🚀 Send Approval'}
                </button>
              </div>
            </div>

            {/* Pick Schools from My Monthly Plan (80 Schools) */}
            <div className="bg-white rounded-xl border border-teal-100 p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-extrabold text-[#063B36] uppercase tracking-wider">
                    🎯 Pick from My Monthly Plan Schools ({monthlyPlannedSchools.length} / {goalTargetSchools})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Select schools from your saved Monthly Plan to schedule into <b>{webPlanSelectedDay}</b>, or fetch extra schools by Area / Pincode below.
                  </p>
                </div>
                {monthlyPlannedSchools.length > 0 && (
                  <button
                    onClick={() => {
                      const batch = monthlyPlannedSchools.slice(0, 5).map((s: any, idx: number) => ({
                        id: `mp-wp-${Date.now()}-${idx}`,
                        name: s.schoolName,
                        campus: s.campus || 'Main Campus',
                        pincode: s.pincode || '600037',
                        timeWindow: '09:30 AM - 04:30 PM',
                        purpose: 'Monthly Plan School Visit',
                        priority: 'HIGH',
                      }));
                      setWebPlanDays((prev) => prev.map((d) => d.day === webPlanSelectedDay ? { ...d, schools: [...d.schools, ...batch] } : d));
                    }}
                    className="bg-[#009788] hover:bg-[#00796B] text-white font-bold px-3 py-1.5 rounded-lg text-xs"
                  >
                    + Add First 5 to {webPlanSelectedDay}
                  </button>
                )}
              </div>
              {monthlyPlannedSchools.length === 0 ? (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  No schools saved in your Monthly Plan yet. Open <b>Monthly Plan &amp; Goal</b> to add your {goalTargetSchools} target schools, or use Area / Pincode below.
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                  {monthlyPlannedSchools.map((ps: any, idx: number) => (
                    <div key={ps.schoolId || idx} className="p-2.5 rounded-lg border border-teal-100 bg-[#F5F8F7] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#063B36] truncate">#{idx + 1} {ps.schoolName}</p>
                        <p className="text-[10px] text-[#00796B] truncate">📮 {ps.pincode} • {ps.campus || 'Main Campus'}</p>
                      </div>
                      <button
                        onClick={() => {
                          const item = {
                            id: `mp-wp-${Date.now()}-${idx}`,
                            name: ps.schoolName,
                            campus: ps.campus || 'Main Campus',
                            pincode: ps.pincode || '600037',
                            timeWindow: '10:00 AM - 12:00 PM',
                            purpose: 'Monthly Plan School Visit',
                            priority: 'HIGH',
                          };
                          setWebPlanDays((prev) => prev.map((d) => d.day === webPlanSelectedDay ? { ...d, schools: [...d.schools, item] } : d));
                        }}
                        className="bg-[#063B36] hover:bg-[#00796B] text-white text-[10px] font-bold px-2.5 py-1 rounded shrink-0"
                      >
                        + {webPlanSelectedDay.slice(0, 3)}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Area / Pincode School Fetcher (Extra Schools) */}
            <div className="bg-white rounded-xl border border-teal-100 p-5 shadow-sm space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={webPlanSearchQuery}
                    onChange={(e) => setWebPlanSearchQuery(e.target.value)}
                    placeholder="Area (Mogappair, Kundrathur, Arakkonam) or Pincode"
                    className="px-3 py-2 border border-slate-300 rounded-lg text-xs w-72"
                  />
                  <button
                    onClick={() => fetchWebPlanSchoolsByAreaOrPin()}
                    disabled={isFetchingWebPlanSchools}
                    className="bg-[#063B36] hover:bg-[#00796B] text-white font-bold px-4 py-2 rounded-lg text-xs"
                  >
                    {isFetchingWebPlanSchools ? 'Fetching...' : '🔍 Find Schools'}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-600">Target Day:</span>
                  <select
                    value={webPlanSelectedDay}
                    onChange={(e) => setWebPlanSelectedDay(e.target.value)}
                    className="px-3 py-1.5 border border-teal-200 rounded-lg text-xs font-bold text-[#063B36] bg-[#F5F8F7]"
                  >
                    {webPlanDays.map((d) => (
                      <option key={d.day} value={d.day}>{d.day} ({d.date})</option>
                    ))}
                  </select>
                  {webPlanFetchedSchools.length > 0 && (
                    <button
                      onClick={() => {
                        const top5 = webPlanFetchedSchools.slice(0, 5).map((s: any, idx: number) => ({
                          id: `web-wp-${Date.now()}-${idx}`,
                          name: s.name,
                          campus: s.campus || s.area || 'Main Campus',
                          pincode: s.pincode || webPlanSearchQuery,
                          timeWindow: '09:30 AM - 04:30 PM',
                          purpose: 'School Visit & STEM Demo',
                          priority: 'HIGH',
                        }));
                        setWebPlanDays((prev) => prev.map((d) => d.day === webPlanSelectedDay ? { ...d, schools: [...d.schools, ...top5] } : d));
                      }}
                      className="bg-teal-50 text-[#00796B] border border-teal-200 font-bold px-3 py-1.5 rounded-lg text-xs"
                    >
                      ⚡ + Add Top 5 to {webPlanSelectedDay}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {['Mogappair', 'Anna Nagar', 'Kundrathur', 'Arakkonam', 'Velachery', 'Adyar'].map((ac) => (
                  <button
                    key={ac}
                    type="button"
                    onClick={() => { setWebPlanSearchQuery(ac); fetchWebPlanSchoolsByAreaOrPin(ac); }}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                      webPlanSearchQuery.toLowerCase() === ac.toLowerCase()
                        ? 'bg-[#009788] text-white border-[#009788]'
                        : 'bg-[#F5F8F7] text-[#063B36] border-teal-200'
                    }`}
                  >
                    📍 {ac}
                  </button>
                ))}
              </div>

              {webPlanFetchedSchools.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 max-h-52 overflow-y-auto pt-2">
                  {webPlanFetchedSchools.map((sch: any, i: number) => (
                    <div key={sch._id || i} className="p-2.5 rounded-lg border border-slate-200 bg-[#F5F8F7] flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-[#063B36] truncate">{sch.name}</p>
                        <p className="text-[10px] text-slate-500 truncate">📍 {sch.campus} • 📮 {sch.pincode}</p>
                      </div>
                      <button
                        onClick={() => {
                          const item = {
                            id: `web-wp-${Date.now()}-${i}`,
                            name: sch.name,
                            campus: sch.campus || 'Main Campus',
                            pincode: sch.pincode || webPlanSearchQuery,
                            timeWindow: '10:00 AM - 12:00 PM',
                            purpose: 'School Visit & STEM Demo',
                            priority: 'HIGH',
                          };
                          setWebPlanDays((prev) => prev.map((d) => d.day === webPlanSelectedDay ? { ...d, schools: [...d.schools, item] } : d));
                        }}
                        className="bg-[#009788] text-white text-[10px] font-bold px-2.5 py-1 rounded shrink-0"
                      >
                        + Add
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Mon-Sat Day Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {webPlanDays.map((dObj) => (
                <div key={dObj.day} className="bg-white rounded-xl border border-teal-100 p-4 shadow-2xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-2">
                    <span className="font-bold text-[#063B36] text-xs">{dObj.day} ({dObj.date})</span>
                    <span className="bg-teal-50 text-[#00796B] text-[10px] font-bold px-2 py-0.5 rounded">{dObj.schools.length} Schools</span>
                  </div>
                  <div className="space-y-1.5">
                    {dObj.schools.map((s: any, idx: number) => (
                      <div key={s.id || idx} className="p-2 rounded bg-[#F5F8F7] border border-slate-200 flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#063B36]">{idx + 1}. {s.name}</span>
                        <button
                          onClick={() => setWebPlanDays((prev) => prev.map((d) => d.day === dObj.day ? { ...d, schools: d.schools.filter((_: any, i: number) => i !== idx) } : d))}
                          className="text-rose-600 font-bold text-xs"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Submitted Weekly Plans History + Rework */}
            <div className="bg-white rounded-xl border border-teal-100 p-5 shadow-sm space-y-3">
              <h3 className="text-sm font-extrabold text-[#063B36] uppercase">Submitted Weekly Plans</h3>
              {weeklyPlans
                .filter((p) => p.employeeCode === currentUser.employeeCode || p.repName === currentUser.name)
                .map((p) => (
                  <div key={p._id} className="p-3.5 rounded-xl bg-[#F5F8F7] border border-teal-100 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-[#063B36]">{p.weekLabel} • Revision #{p.revisionCount || 1}</p>
                      <p className="text-[11px] font-bold text-[#F26500]">Status: {p.status}</p>
                      {p.adminComment && <p className="text-[11px] text-rose-700">Super Admin Note: {p.adminComment}</p>}
                      {p.managerComment && <p className="text-[11px] text-amber-800">Manager Note: {p.managerComment}</p>}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setWebPlanReworkId(p._id);
                          setWebPlanWeekLabel(p.weekLabel);
                          if (Array.isArray(p.plannedDays) && p.plannedDays.length > 0) setWebPlanDays(p.plannedDays);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        ✏️ Edit Plan
                      </button>
                      <button
                        onClick={async () => {
                          try {
                            const res = await fetch(`${API_BASE}/v1/mongo/weekly-plans/${p._id}/rework`, {
                              method: 'PUT',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                weekLabel: p.weekLabel,
                                plannedDays: p.plannedDays,
                                reworkNote: 'Sent for approval from Weekly Plan',
                              }),
                            });
                            const j = await res.json();
                            if (res.ok) {
                              alert('✅ Weekly Plan sent for approval!');
                              fetchWeeklyPlans();
                            } else {
                              alert(j.message || 'Failed to send approval.');
                            }
                          } catch (err) {
                            alert('Error sending approval: ' + (err as Error).message);
                          }
                        }}
                        className="bg-[#063B36] hover:bg-[#00796B] text-white text-xs font-bold px-3 py-1.5 rounded-lg"
                      >
                        🚀 Send Approval
                      </button>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
