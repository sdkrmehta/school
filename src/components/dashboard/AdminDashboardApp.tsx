import React, { useEffect, useState, useCallback } from 'react';
import { startRegistration } from '@simplewebauthn/browser';
import {
  ADMISSION_STATUSES,
  CONTACT_STATUSES,
  FACILITY_STATUSES,
  DOCUMENT_CATEGORIES,
} from '../../lib/validation';
import { secureFetch, setCachedCsrfToken } from '../../lib/csrfClient';
import './AdminDashboardApp.css';

interface AdminUserSummary {
  id: string;
  email: string;
  fullName: string;
  role: string;
  mfaEnabled?: boolean;
  authLevel?: string;
  mfaEnrollmentRequired?: boolean;
  hasPasskeys?: boolean;
}

interface InitialStats {
  admissionsNew: number;
  contactsNew: number;
  facilitiesNew: number;
  activeRoutes: number;
}

interface Props {
  admin: AdminUserSummary;
  initialCsrfToken?: string;
  initialStats: InitialStats;
}

type TabKey =
  | 'admissions'
  | 'contacts'
  | 'facilities'
  | 'routes'
  | 'documents'
  | 'settings'
  | 'security'
  | 'users';

export default function AdminDashboardApp({ admin, initialCsrfToken, initialStats }: Props) {
  const canEditContent = admin.role === 'SUPER_ADMIN' || admin.role === 'ADMIN';
  const isSuperAdmin = admin.role === 'SUPER_ADMIN';

  const [activeTab, setActiveTab] = useState<TabKey>('admissions');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [securityState, setSecurityState] = useState({
    mfaEnabled: Boolean(admin.mfaEnabled),
    mfaEnrollmentRequired: Boolean(admin.mfaEnrollmentRequired),
    authLevel: admin.authLevel || 'PASSWORD',
    remainingRecoveryCodes: 0,
    passkeys: [] as Array<{
      id: string;
      friendlyName: string;
      deviceType?: string | null;
      lastUsedAt?: string | null;
      createdAt: string;
    }>,
  });

  useEffect(() => {
    if (initialCsrfToken) {
      setCachedCsrfToken(initialCsrfToken);
    }
  }, [initialCsrfToken]);

  // Enquiries state
  const [filterStatus, setFilterStatus] = useState<string>('ALL');
  const [facilityFilter, setFacilityFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [page, setPage] = useState<number>(1);
  const [admissions, setAdmissions] = useState<any[]>([]);
  const [contacts, setContacts] = useState<any[]>([]);
  const [facilities, setFacilities] = useState<any[]>([]);
  const [counts, setCounts] = useState({
    admissionsNew: initialStats.admissionsNew,
    contactsNew: initialStats.contactsNew,
    facilitiesNew: initialStats.facilitiesNew,
    admissionsFilteredTotal: 0,
    contactsFilteredTotal: 0,
    facilitiesFilteredTotal: 0,
  });
  const [loadingEnquiries, setLoadingEnquiries] = useState(false);

  // Selected detail modal for triage/notes
  const [selectedEnquiry, setSelectedEnquiry] = useState<{
    type: 'admission' | 'contact' | 'facility';
    record: any;
  } | null>(null);
  const [modalStatus, setModalStatus] = useState('');
  const [modalNotes, setModalNotes] = useState('');

  // Bus routes state
  const [routes, setRoutes] = useState<any[]>([]);
  const [routeForm, setRouteForm] = useState({
    id: '',
    routeNumber: '',
    routeName: '',
    description: '',
    driverName: '',
    driverPhone: '',
    vehicleNumber: '',
    capacity: 40,
    morningStartTime: '',
    eveningDropTime: '',
    isActive: true,
    stops: [{ stopName: '', pickupTime: '', dropTime: '', stopOrder: 0, monthlyFee: '', landmark: '' }],
  });
  const [editingRoute, setEditingRoute] = useState(false);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  // Public Documents state
  const [documents, setDocuments] = useState<any[]>([]);
  const [docForm, setDocForm] = useState({
    id: '',
    title: '',
    category: 'ACADEMIC',
    fileUrl: '',
    documentNumber: '',
    issuingAuthority: '',
    isVerified: false,
    isPublished: false,
  });

  // Settings state
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});

  // Security (change password, MFA & passkeys) state
  const [pwdForm, setPwdForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [totpSetupPassword, setTotpSetupPassword] = useState('');
  const [totpRotateOtp, setTotpRotateOtp] = useState('');
  const [totpSetupData, setTotpSetupData] = useState<{
    setupToken: string;
    secretBase32: string;
    otpauthUri: string;
  } | null>(null);
  const [totpConfirmCode, setTotpConfirmCode] = useState('');
  const [generatedRecoveryCodes, setGeneratedRecoveryCodes] = useState<string[]>([]);
  const [passkeyForm, setPasskeyForm] = useState({ currentPassword: '', friendlyName: 'Admin Passkey' });
  const [disableMfaForm, setDisableMfaForm] = useState({ currentPassword: '', totpCode: '' });

  // Users, Retention & Audit state (SUPER_ADMIN only)
  const [users, setUsers] = useState<any[]>([]);
  const [userForm, setUserForm] = useState({
    email: '',
    fullName: '',
    role: 'STAFF',
    password: '',
    currentPassword: '',
  });
  const [adminReauthPwd, setAdminReauthPwd] = useState('');
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [retentionPolicy, setRetentionPolicy] = useState<any>(null);
  const [confirmEraseModal, setConfirmEraseModal] = useState(false);

  const showSuccess = (text: string) => setFeedback({ type: 'success', text });
  const showError = (text: string) => setFeedback({ type: 'error', text });

  const loadEnquiries = useCallback(async () => {
    setLoadingEnquiries(true);
    try {
      const enquiryType =
        activeTab === 'admissions' ? 'admission' : activeTab === 'contacts' ? 'contact' : 'facility';
      const params = new URLSearchParams({
        type: enquiryType,
        status: filterStatus,
        page: String(page),
        pageSize: '20',
      });
      if (searchQuery.trim()) params.set('q', searchQuery.trim());
      if (enquiryType === 'facility' && facilityFilter !== 'ALL') {
        params.set('facilityType', facilityFilter);
      }

      const res = await secureFetch(`/api/admin/enquiries?${params.toString()}`);
      if (res.status === 401) {
        window.location.href = '/admin/login';
        return;
      }
      const data = await res.json();
      if (!res.ok || !data?.success) {
        showError(data?.error || 'Unable to load enquiries.');
        return;
      }
      setAdmissions(data.admissions || []);
      setContacts(data.contacts || []);
      setFacilities(data.facilities || []);
      if (data.counts) setCounts(data.counts);
    } catch {
      showError('Network error while loading enquiries.');
    } finally {
      setLoadingEnquiries(false);
    }
  }, [activeTab, filterStatus, facilityFilter, searchQuery, page]);

  const loadRoutes = useCallback(async () => {
    const res = await secureFetch('/api/admin/routes');
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) setRoutes(data.routes || []);
  }, []);

  const loadDocuments = useCallback(async () => {
    const res = await secureFetch('/api/admin/documents');
    const data = await res.json().catch(() => null);
    if (res.ok && data?.success) setDocuments(data.documents || []);
  }, []);

  const loadSettings = useCallback(async () => {
    if (!canEditContent) return;
    const res = await secureFetch('/api/admin/settings');
    const data = await res.json().catch(() => null);
    if (res.ok && data?.settings) {
      const normalized: Record<string, string> = {};
      for (const [k, v] of Object.entries(data.settings)) {
        normalized[k] = v === null || v === undefined ? '' : String(v);
      }
      setSettingsForm(normalized);
    }
  }, [canEditContent]);

  const loadSecurityProfile = useCallback(async () => {
    const res = await secureFetch('/api/auth/me');
    const data = await res.json().catch(() => null);
    if (res.ok && data?.user) {
      if (data.csrfToken) setCachedCsrfToken(data.csrfToken);
      setSecurityState({
        mfaEnabled: Boolean(data.user.mfaEnabled),
        mfaEnrollmentRequired: Boolean(data.user.mfaEnrollmentRequired),
        authLevel: data.user.authLevel || 'PASSWORD',
        remainingRecoveryCodes: Number(data.user.remainingRecoveryCodes || 0),
        passkeys: Array.isArray(data.user.passkeys) ? data.user.passkeys : [],
      });
    }
  }, []);

  const loadUsersAndAudit = useCallback(async () => {
    if (!isSuperAdmin) return;
    const [uRes, aRes, rRes] = await Promise.all([
      secureFetch('/api/admin/users'),
      secureFetch('/api/admin/audit-logs?page=1&pageSize=30'),
      secureFetch('/api/admin/retention'),
    ]);
    const uData = await uRes.json().catch(() => null);
    const aData = await aRes.json().catch(() => null);
    const rData = await rRes.json().catch(() => null);
    if (!uRes.ok && uData?.code === 'MFA_ENROLLMENT_REQUIRED') {
      showError(uData.error);
      return;
    }
    if (uRes.ok && uData?.success) setUsers(uData.data || []);
    if (aRes.ok && aData?.success) setAuditLogs(aData.data || []);
    if (rRes.ok && rData?.success) setRetentionPolicy(rData.policy || null);
  }, [isSuperAdmin]);

  useEffect(() => {
    loadSecurityProfile();
  }, [loadSecurityProfile]);

  useEffect(() => {
    if (activeTab === 'admissions' || activeTab === 'contacts' || activeTab === 'facilities') {
      loadEnquiries();
    } else if (activeTab === 'routes') {
      loadRoutes();
    } else if (activeTab === 'documents') {
      loadDocuments();
    } else if (activeTab === 'settings') {
      loadSettings();
    } else if (activeTab === 'security') {
      loadSecurityProfile();
    } else if (activeTab === 'users') {
      loadUsersAndAudit();
    }
  }, [activeTab, loadEnquiries, loadRoutes, loadDocuments, loadSettings, loadSecurityProfile, loadUsersAndAudit]);

  useEffect(() => {
    if (!selectedEnquiry) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') setSelectedEnquiry(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedEnquiry]);

  const handleTabSwitch = (nextTab: TabKey) => {
    setActiveTab(nextTab);
    setFilterStatus('ALL');
    setFacilityFilter('ALL');
    setSearchQuery('');
    setPage(1);
    setConfirmDeleteKey(null);
    setFeedback(null);
  };

  const handleLogout = async () => {
    await secureFetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    window.location.href = '/admin/login';
  };

  const handleRefreshSession = async () => {
    const res = await secureFetch('/api/auth/refresh', {
      method: 'POST',
      body: '{}',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Could not refresh session.');
      return;
    }
    if (data.csrfToken) setCachedCsrfToken(data.csrfToken);
    showSuccess('Session rotated and extended cleanly.');
  };

  const openEnquiryModal = async (type: 'admission' | 'contact' | 'facility', record: any) => {
    setConfirmEraseModal(false);
    setSelectedEnquiry({ type, record });
    setModalStatus(record.status || 'NEW');
    setModalNotes(type === 'contact' ? record.replyNotes || '' : record.notes || '');

    if (canEditContent) {
      const res = await secureFetch(
        `/api/admin/enquiries?id=${encodeURIComponent(record.id)}&type=${encodeURIComponent(type)}`
      );
      const data = await res.json().catch(() => null);
      if (res.ok && data?.record) {
        setSelectedEnquiry({ type, record: data.record });
        setModalStatus(data.record.status || 'NEW');
        setModalNotes(type === 'contact' ? data.record.replyNotes || '' : data.record.notes || '');
      } else if (res.status === 403 && data?.code === 'MFA_ENROLLMENT_REQUIRED') {
        showError(data.error);
      }
    }
  };

  const handleEraseEnquiry = async () => {
    if (!selectedEnquiry) return;
    const res = await secureFetch('/api/admin/enquiries', {
      method: 'DELETE',
      body: JSON.stringify({
        id: selectedEnquiry.record.id,
        type: selectedEnquiry.type,
        reason: 'ADMIN_DPDP_ERASURE',
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Unable to erase personal record.');
      return;
    }
    setSelectedEnquiry(null);
    setConfirmEraseModal(false);
    showSuccess('Enquiry record permanently erased and consent withdrawal recorded.');
    loadEnquiries();
  };

  const handleSaveEnquiryUpdate = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedEnquiry) return;
    const res = await secureFetch('/api/admin/enquiries', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: selectedEnquiry.record.id,
        type: selectedEnquiry.type,
        status: modalStatus,
        notes: modalNotes,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to update enquiry.');
      return;
    }
    setSelectedEnquiry(null);
    showSuccess('Enquiry status and notes saved.');
    loadEnquiries();
  };

  const handleQuickStatus = async (
    id: string,
    type: 'admission' | 'contact' | 'facility',
    status: string
  ) => {
    const res = await secureFetch('/api/admin/enquiries', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, type, status }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to update status.');
      return;
    }
    showSuccess('Status updated.');
    loadEnquiries();
  };

  const handleSaveRoute = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const cleanedStops = routeForm.stops
      .filter((s) => s.stopName.trim().length > 0)
      .map((s, idx) => ({
        stopName: s.stopName.trim(),
        pickupTime: s.pickupTime.trim() || null,
        dropTime: s.dropTime.trim() || null,
        stopOrder: idx,
        monthlyFee: s.monthlyFee.trim() || null,
        landmark: s.landmark.trim() || null,
      }));

    const payload = {
      ...(routeForm.id ? { id: routeForm.id } : {}),
      routeNumber: routeForm.routeNumber,
      routeName: routeForm.routeName,
      description: routeForm.description || null,
      driverName: routeForm.driverName || null,
      driverPhone: routeForm.driverPhone || null,
      vehicleNumber: routeForm.vehicleNumber || null,
      capacity: Number(routeForm.capacity) || 40,
      morningStartTime: routeForm.morningStartTime || null,
      eveningDropTime: routeForm.eveningDropTime || null,
      isActive: routeForm.isActive,
      stops: cleanedStops,
    };

    const res = await secureFetch('/api/admin/routes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to save bus route.');
      return;
    }
    showSuccess(`Saved bus route ${data.route?.routeNumber || ''}.`);
    setEditingRoute(false);
    setRouteForm({
      id: '',
      routeNumber: '',
      routeName: '',
      description: '',
      driverName: '',
      driverPhone: '',
      vehicleNumber: '',
      capacity: 40,
      morningStartTime: '',
      eveningDropTime: '',
      isActive: true,
      stops: [{ stopName: '', pickupTime: '', dropTime: '', stopOrder: 0, monthlyFee: '', landmark: '' }],
    });
    loadRoutes();
  };

  const handleDeleteRoute = async (id: string) => {
    const res = await secureFetch(`/api/admin/routes?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Unable to delete route.');
      return;
    }
    setConfirmDeleteKey(null);
    showSuccess('Bus route deleted.');
    loadRoutes();
  };

  const handleSaveDocument = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await secureFetch('/api/admin/documents', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(docForm.id ? { id: docForm.id } : {}),
        title: docForm.title,
        category: docForm.category,
        fileUrl: docForm.fileUrl || null,
        documentNumber: docForm.documentNumber || null,
        issuingAuthority: docForm.issuingAuthority || null,
        isVerified: docForm.isVerified,
        isPublished: docForm.isPublished,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to save public disclosure document.');
      return;
    }
    showSuccess('Mandatory disclosure document saved.');
    setDocForm({
      id: '',
      title: '',
      category: 'ACADEMIC',
      fileUrl: '',
      documentNumber: '',
      issuingAuthority: '',
      isVerified: false,
      isPublished: false,
    });
    loadDocuments();
  };

  const handleDeleteDocument = async (id: string) => {
    const res = await secureFetch(`/api/admin/documents?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to delete document.');
      return;
    }
    setConfirmDeleteKey(null);
    showSuccess('Public document removed.');
    loadDocuments();
  };

  const handleSaveSettings = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await secureFetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(settingsForm),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to update school settings.');
      return;
    }
    showSuccess('School settings saved successfully.');
  };

  const handleChangePassword = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (pwdForm.newPassword !== pwdForm.confirmPassword) {
      showError('New password and confirmation do not match.');
      return;
    }
    const res = await secureFetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Unable to change password.');
      return;
    }
    setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    showSuccess(data.message || 'Password updated. Redirecting to sign in...');
    setTimeout(() => {
      window.location.href = '/admin/login';
    }, 1500);
  };

  const handleStartTotpSetup = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await secureFetch('/api/auth/mfa/totp/setup', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: totpSetupPassword,
        ...(totpRotateOtp ? { totpCode: totpRotateOtp } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Unable to initiate authenticator setup.');
      return;
    }
    setTotpSetupPassword('');
    setTotpRotateOtp('');
    setTotpSetupData({
      setupToken: data.setupToken,
      secretBase32: data.secretBase32,
      otpauthUri: data.otpauthUri,
    });
    showSuccess('Scan/enter the setup key in your authenticator app and enter a 6-digit code below.');
  };

  const handleConfirmTotpSetup = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!totpSetupData) return;
    const res = await secureFetch('/api/auth/mfa/totp/confirm', {
      method: 'POST',
      body: JSON.stringify({
        setupToken: totpSetupData.setupToken,
        code: totpConfirmCode,
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to verify authenticator code.');
      return;
    }
    setTotpSetupData(null);
    setTotpConfirmCode('');
    if (Array.isArray(data.recoveryCodes)) {
      setGeneratedRecoveryCodes(data.recoveryCodes);
    }
    showSuccess(data.message || 'Authenticator MFA enabled.');
    await loadSecurityProfile();
  };

  const handleRotateRecoveryCodes = async () => {
    const res = await secureFetch('/api/auth/mfa/recovery-codes/rotate', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: disableMfaForm.currentPassword,
        ...(disableMfaForm.totpCode ? { totpCode: disableMfaForm.totpCode } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Could not rotate recovery codes.');
      return;
    }
    setDisableMfaForm({ currentPassword: '', totpCode: '' });
    if (Array.isArray(data.recoveryCodes)) {
      setGeneratedRecoveryCodes(data.recoveryCodes);
    }
    showSuccess(data.message || 'New recovery codes issued.');
    await loadSecurityProfile();
  };

  const handleDisableTotp = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await secureFetch('/api/auth/mfa/disable', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: disableMfaForm.currentPassword,
        ...(disableMfaForm.totpCode ? { totpCode: disableMfaForm.totpCode } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Unable to disable TOTP.');
      return;
    }
    setDisableMfaForm({ currentPassword: '', totpCode: '' });
    setGeneratedRecoveryCodes([]);
    showSuccess(data.message || 'TOTP MFA disabled.');
    await loadSecurityProfile();
  };

  const handleRegisterPasskey = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    try {
      const optRes = await secureFetch('/api/auth/passkey/register-options', {
        method: 'POST',
        body: JSON.stringify({ currentPassword: passkeyForm.currentPassword }),
      });
      const optData = await optRes.json().catch(() => null);
      if (!optRes.ok || !optData?.options || !optData?.challengeToken) {
        showError(optData?.error || 'Could not initiate passkey registration.');
        return;
      }
      const attestation = await startRegistration({ optionsJSON: optData.options });
      const verRes = await secureFetch('/api/auth/passkey/register-verify', {
        method: 'POST',
        body: JSON.stringify({
          challengeToken: optData.challengeToken,
          friendlyName: passkeyForm.friendlyName || 'Admin Passkey',
          response: attestation,
        }),
      });
      const verData = await verRes.json().catch(() => null);
      if (!verRes.ok || !verData?.success) {
        showError(verData?.error || 'Passkey registration verification failed.');
        return;
      }
      setPasskeyForm({ currentPassword: '', friendlyName: 'Admin Passkey' });
      if (Array.isArray(verData.recoveryCodes)) {
        setGeneratedRecoveryCodes(verData.recoveryCodes);
      }
      showSuccess(verData.message || 'Passkey registered.');
      await loadSecurityProfile();
    } catch {
      showError('Passkey ceremony cancelled or unsupported in this browser.');
    }
  };

  const handleDeletePasskey = async (id: string) => {
    const pwd = adminReauthPwd || passkeyForm.currentPassword || disableMfaForm.currentPassword;
    if (!pwd) {
      showError('Enter your current password in the reauthentication box before removing a passkey.');
      return;
    }
    const res = await secureFetch(`/api/auth/passkey/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      body: JSON.stringify({ currentPassword: pwd }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Unable to remove passkey.');
      return;
    }
    showSuccess('Passkey removed.');
    await loadSecurityProfile();
  };

  const handleCreateUser = async (e: React.SyntheticEvent<HTMLFormElement>) => {
    e.preventDefault();
    const res = await secureFetch('/api/admin/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...userForm,
        ...(userForm.currentPassword ? { currentPassword: userForm.currentPassword } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to create user.');
      return;
    }
    setUserForm({ email: '', fullName: '', role: 'STAFF', password: '', currentPassword: '' });
    showSuccess('New admin user provisioned.');
    loadUsersAndAudit();
  };

  const handleToggleUser = async (
    u: any,
    patch: { role?: string; isActive?: boolean; resetMfa?: boolean }
  ) => {
    const res = await secureFetch('/api/admin/users', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: u.id,
        ...patch,
        ...(adminReauthPwd ? { currentPassword: adminReauthPwd } : {}),
      }),
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Failed to update admin user.');
      return;
    }
    setAdminReauthPwd('');
    showSuccess(patch.resetMfa ? 'Administrator MFA reset and sessions revoked.' : 'Admin user permissions updated.');
    loadUsersAndAudit();
  };

  const handleRunRetentionPurge = async () => {
    const res = await secureFetch('/api/admin/retention', {
      method: 'POST',
      body: '{}',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      showError(data?.error || 'Retention cleanup failed.');
      return;
    }
    const s = data.summary || {};
    showSuccess(
      `Retention purge completed (Admissions: ${s.admissionsDeleted ?? 0}, Contacts: ${s.contactsDeleted ?? 0}, Facilities: ${s.facilitiesDeleted ?? 0}, Expired Tokens/Sessions cleared).`
    );
    loadUsersAndAudit();
  };

  const currentFilteredTotal =
    activeTab === 'admissions'
      ? counts.admissionsFilteredTotal
      : activeTab === 'contacts'
      ? counts.contactsFilteredTotal
      : counts.facilitiesFilteredTotal;
  const totalPages = Math.max(1, Math.ceil(currentFilteredTotal / 20));

  const tabs: { key: TabKey; label: string; show?: boolean }[] = [
    { key: 'admissions', label: `Admissions (${counts.admissionsNew})` },
    { key: 'contacts', label: `Messages (${counts.contactsNew})` },
    { key: 'facilities', label: `Hostel & Transport (${counts.facilitiesNew})` },
    { key: 'routes', label: 'Bus Routes' },
    { key: 'documents', label: 'Disclosures' },
    { key: 'settings', label: 'School Settings', show: canEditContent },
    { key: 'security', label: 'Security & MFA' },
    { key: 'users', label: 'Users & Audit', show: isSuperAdmin },
  ];

  return (
    <section className="admin-shell">
      <div className="container">
        <div className="admin-header-bar">
          <div>
            <h1>S.B. Public School — Administration Portal</h1>
            <p className="admin-header-meta">
              Signed in as <strong>{admin.fullName}</strong> ({admin.email})
              <span className="admin-role-pill">{admin.role}</span>
              <span className="admin-role-pill" style={{ marginLeft: '0.4rem' }}>
                {securityState.mfaEnabled ? `MFA: ${securityState.authLevel}` : 'MFA: Not Enrolled'}
              </span>
            </p>
          </div>
          <div className="admin-actions-row">
            <a href="/" className="btn btn-outline-light btn-sm">
              View Public Site
            </a>
            <button type="button" onClick={handleRefreshSession} className="btn btn-outline-light btn-sm">
              Refresh Session
            </button>
            <button type="button" onClick={handleLogout} className="btn btn-saffron btn-sm">
              Sign Out
            </button>
          </div>
        </div>

        {isSuperAdmin && securityState.mfaEnrollmentRequired && (
          <div className="admin-feedback error" role="alert" style={{ marginBottom: '1rem' }}>
            <strong>Super Admin MFA Required:</strong> Enroll an authenticator app (TOTP) or WebAuthn passkey under the{' '}
            <button
              type="button"
              className="admin-btn-sm primary"
              onClick={() => handleTabSwitch('security')}
              style={{ marginLeft: '0.35rem' }}
            >
              Security &amp; MFA
            </button>{' '}
            tab before accessing sensitive settings, user management, unmasked records, or audit logs.
          </div>
        )}

        <div className="admin-kpi-grid">
          <div className="admin-kpi-card">
            <span className="admin-kpi-label">New Admission Enquiries</span>
            <span className="admin-kpi-value">{counts.admissionsNew}</span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-label">Unread Contact Messages</span>
            <span className="admin-kpi-value">{counts.contactsNew}</span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-label">New Hostel / Bus Enquiries</span>
            <span className="admin-kpi-value">{counts.facilitiesNew}</span>
          </div>
          <div className="admin-kpi-card">
            <span className="admin-kpi-label">Active Bus Routes</span>
            <span className="admin-kpi-value">{routes.length || initialStats.activeRoutes}</span>
          </div>
        </div>

        <div className="admin-tablist" role="tablist" aria-label="Administration sections">
          {tabs
            .filter((t) => t.show !== false)
            .map((t) => (
              <button
                key={t.key}
                id={`tab-${t.key}`}
                type="button"
                role="tab"
                aria-selected={activeTab === t.key}
                aria-controls={`panel-${t.key}`}
                className="admin-tab"
                onClick={() => handleTabSwitch(t.key)}
              >
                {t.label}
              </button>
            ))}
        </div>

        <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="admin-panel">
          {feedback && (
            <div className={`admin-feedback ${feedback.type}`} role="alert">
              {feedback.text}
            </div>
          )}

          {/* ENQUIRIES TABS */}
          {(activeTab === 'admissions' || activeTab === 'contacts' || activeTab === 'facilities') && (
            <div>
              <div className="admin-toolbar">
                <div className="admin-toolbar-group">
                  <label htmlFor="enquirySearch" className="sr-only">
                    Search enquiries
                  </label>
                  <input
                    id="enquirySearch"
                    type="search"
                    className="form-input"
                    placeholder="Search name, phone, email..."
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                  <label htmlFor="enquiryStatusFilter" className="sr-only">
                    Filter by status
                  </label>
                  <select
                    id="enquiryStatusFilter"
                    className="form-select"
                    value={filterStatus}
                    onChange={(e) => {
                      setFilterStatus(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="ALL">All Statuses</option>
                    {(activeTab === 'admissions'
                      ? ADMISSION_STATUSES
                      : activeTab === 'contacts'
                      ? CONTACT_STATUSES
                      : FACILITY_STATUSES
                    ).map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  {activeTab === 'facilities' && (
                    <select
                      aria-label="Filter by facility type"
                      className="form-select"
                      value={facilityFilter}
                      onChange={(e) => {
                        setFacilityFilter(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="ALL">Hostel & Transport</option>
                      <option value="HOSTEL">Hostel Only</option>
                      <option value="TRANSPORT">Transport Only</option>
                    </select>
                  )}
                </div>
                <button type="button" className="admin-btn-sm" onClick={loadEnquiries}>
                  {loadingEnquiries ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>

              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    {activeTab === 'admissions' ? (
                      <tr>
                        <th>Student</th>
                        <th>Grade</th>
                        <th>Parent & Contact</th>
                        <th>Services</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    ) : activeTab === 'contacts' ? (
                      <tr>
                        <th>Sender</th>
                        <th>Subject</th>
                        <th>Message Preview</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    ) : (
                      <tr>
                        <th>Type</th>
                        <th>Student & Grade</th>
                        <th>Parent & Phone</th>
                        <th>Details</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    )}
                  </thead>
                  <tbody>
                    {activeTab === 'admissions' &&
                      (admissions.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="admin-muted">
                            No matching admission enquiries found.
                          </td>
                        </tr>
                      ) : (
                        admissions.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.studentName}</strong>
                              <div className="admin-muted">
                                {new Date(item.createdAt).toLocaleDateString('en-IN')}
                              </div>
                            </td>
                            <td>{item.applyingForGrade}</td>
                            <td>
                              <div>{item.parentName}</div>
                              <div className="admin-muted">{item.phone}</div>
                              <div className="admin-muted">{item.email}</div>
                            </td>
                            <td>
                              {item.isHostelRequired ? 'Hostel ' : ''}
                              {item.isTransportRequired ? 'Transport' : ''}
                              {!item.isHostelRequired && !item.isTransportRequired ? 'Day Scholar' : ''}
                            </td>
                            <td>
                              <select
                                aria-label={`Status for ${item.studentName}`}
                                className="form-select"
                                value={item.status}
                                onChange={(e) => handleQuickStatus(item.id, 'admission', e.target.value)}
                              >
                                {ADMISSION_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="admin-btn-sm primary"
                                onClick={() => openEnquiryModal('admission', item)}
                              >
                                Details & Notes
                              </button>
                            </td>
                          </tr>
                        ))
                      ))}

                    {activeTab === 'contacts' &&
                      (contacts.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="admin-muted">
                            No matching contact messages found.
                          </td>
                        </tr>
                      ) : (
                        contacts.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <strong>{item.fullName}</strong>
                              <div className="admin-muted">{item.phone}</div>
                              <div className="admin-muted">{item.email}</div>
                            </td>
                            <td>{item.subject}</td>
                            <td>{String(item.message || '').slice(0, 90)}</td>
                            <td>
                              <select
                                aria-label={`Status for ${item.fullName}`}
                                className="form-select"
                                value={item.status}
                                onChange={(e) => handleQuickStatus(item.id, 'contact', e.target.value)}
                              >
                                {CONTACT_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="admin-btn-sm primary"
                                onClick={() => openEnquiryModal('contact', item)}
                              >
                                View & Notes
                              </button>
                            </td>
                          </tr>
                        ))
                      ))}

                    {activeTab === 'facilities' &&
                      (facilities.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="admin-muted">
                            No matching hostel or transport enquiries found.
                          </td>
                        </tr>
                      ) : (
                        facilities.map((item) => (
                          <tr key={item.id}>
                            <td>
                              <span className="admin-status-badge">{item.facilityType}</span>
                            </td>
                            <td>
                              <strong>{item.studentName}</strong>
                              <div className="admin-muted">{item.grade}</div>
                            </td>
                            <td>
                              <div>{item.parentName}</div>
                              <div className="admin-muted">{item.phone}</div>
                            </td>
                            <td>{String(item.details || '').slice(0, 80)}</td>
                            <td>
                              <select
                                aria-label={`Status for ${item.studentName}`}
                                className="form-select"
                                value={item.status}
                                onChange={(e) => handleQuickStatus(item.id, 'facility', e.target.value)}
                              >
                                {FACILITY_STATUSES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="admin-btn-sm primary"
                                onClick={() => openEnquiryModal('facility', item)}
                              >
                                View & Notes
                              </button>
                            </td>
                          </tr>
                        ))
                      ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-pagination">
                <span>
                  Page {page} of {totalPages} ({currentFilteredTotal} records)
                </span>
                <div className="admin-actions-row">
                  <button
                    type="button"
                    className="admin-btn-sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    className="admin-btn-sm"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* BUS ROUTES TAB */}
          {activeTab === 'routes' && (
            <div>
              <div className="admin-toolbar">
                <h2>Transportation Routes & Bus Stops</h2>
                {canEditContent && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingRoute(!editingRoute);
                      if (editingRoute) {
                        setRouteForm({
                          id: '',
                          routeNumber: '',
                          routeName: '',
                          description: '',
                          driverName: '',
                          driverPhone: '',
                          vehicleNumber: '',
                          capacity: 40,
                          morningStartTime: '',
                          eveningDropTime: '',
                          isActive: true,
                          stops: [
                            { stopName: '', pickupTime: '', dropTime: '', stopOrder: 0, monthlyFee: '', landmark: '' },
                          ],
                        });
                      }
                    }}
                  >
                    {editingRoute ? 'Close Route Editor' : '+ Add New Route'}
                  </button>
                )}
              </div>

              {canEditContent && editingRoute && (
                <form className="admin-card-box" onSubmit={handleSaveRoute}>
                  <h3>{routeForm.id ? 'Edit Bus Route' : 'New Bus Route'}</h3>
                  <div className="admin-form-grid">
                    <div>
                      <label htmlFor="routeNumber" className="form-label">Route Number *</label>
                      <input
                        id="routeNumber"
                        className="form-input"
                        value={routeForm.routeNumber}
                        onChange={(e) => setRouteForm({ ...routeForm, routeNumber: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="routeName" className="form-label">Route Name *</label>
                      <input
                        id="routeName"
                        className="form-input"
                        value={routeForm.routeName}
                        onChange={(e) => setRouteForm({ ...routeForm, routeName: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="driverName" className="form-label">Driver Name</label>
                      <input
                        id="driverName"
                        className="form-input"
                        value={routeForm.driverName}
                        onChange={(e) => setRouteForm({ ...routeForm, driverName: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="driverPhone" className="form-label">Driver Phone</label>
                      <input
                        id="driverPhone"
                        className="form-input"
                        value={routeForm.driverPhone}
                        onChange={(e) => setRouteForm({ ...routeForm, driverPhone: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="vehicleNumber" className="form-label">Vehicle Number</label>
                      <input
                        id="vehicleNumber"
                        className="form-input"
                        value={routeForm.vehicleNumber}
                        onChange={(e) => setRouteForm({ ...routeForm, vehicleNumber: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="routeCapacity" className="form-label">Seating Capacity</label>
                      <input
                        id="routeCapacity"
                        type="number"
                        min={1}
                        max={120}
                        className="form-input"
                        value={routeForm.capacity}
                        onChange={(e) => setRouteForm({ ...routeForm, capacity: Number(e.target.value) })}
                      />
                    </div>
                    <div>
                      <label htmlFor="morningTime" className="form-label">Morning Start Time</label>
                      <input
                        id="morningTime"
                        className="form-input"
                        placeholder="07:00 AM"
                        value={routeForm.morningStartTime}
                        onChange={(e) => setRouteForm({ ...routeForm, morningStartTime: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="eveningTime" className="form-label">Evening Drop Time</label>
                      <input
                        id="eveningTime"
                        className="form-input"
                        placeholder="02:30 PM"
                        value={routeForm.eveningDropTime}
                        onChange={(e) => setRouteForm({ ...routeForm, eveningDropTime: e.target.value })}
                      />
                    </div>
                    <div className="admin-form-full">
                      <label>
                        <input
                          type="checkbox"
                          checked={routeForm.isActive}
                          onChange={(e) => setRouteForm({ ...routeForm, isActive: e.target.checked })}
                        />{' '}
                        Route Active & Visible to Parents
                      </label>
                    </div>
                  </div>

                  <h4>Stops ({routeForm.stops.length})</h4>
                  {routeForm.stops.map((stop, idx) => (
                    <div key={idx} className="admin-form-grid" style={{ marginBottom: '0.5rem' }}>
                      <input
                        aria-label={`Stop ${idx + 1} name`}
                        placeholder="Stop name *"
                        className="form-input"
                        value={stop.stopName}
                        onChange={(e) => {
                          const next = [...routeForm.stops];
                          next[idx] = { ...next[idx], stopName: e.target.value };
                          setRouteForm({ ...routeForm, stops: next });
                        }}
                      />
                      <div className="admin-actions-row">
                        <input
                          aria-label={`Stop ${idx + 1} pickup time`}
                          placeholder="Pickup (07:15 AM)"
                          className="form-input"
                          value={stop.pickupTime}
                          onChange={(e) => {
                            const next = [...routeForm.stops];
                            next[idx] = { ...next[idx], pickupTime: e.target.value };
                            setRouteForm({ ...routeForm, stops: next });
                          }}
                        />
                        <button
                          type="button"
                          className="admin-btn-sm danger"
                          onClick={() => {
                            const next = routeForm.stops.filter((_, i) => i !== idx);
                            setRouteForm({ ...routeForm, stops: next });
                          }}
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                  <div className="admin-actions-row">
                    <button
                      type="button"
                      className="admin-btn-sm"
                      onClick={() =>
                        setRouteForm({
                          ...routeForm,
                          stops: [
                            ...routeForm.stops,
                            {
                              stopName: '',
                              pickupTime: '',
                              dropTime: '',
                              stopOrder: routeForm.stops.length,
                              monthlyFee: '',
                              landmark: '',
                            },
                          ],
                        })
                      }
                    >
                      + Add Stop
                    </button>
                    <button type="submit" className="btn btn-primary btn-sm">
                      Save Route
                    </button>
                  </div>
                </form>
              )}

              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Route #</th>
                      <th>Name & Driver</th>
                      <th>Schedule & Capacity</th>
                      <th>Stops</th>
                      <th>Status</th>
                      {canEditContent && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {routes.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="admin-muted">No bus routes configured yet.</td>
                      </tr>
                    ) : (
                      routes.map((r) => (
                        <tr key={r.id}>
                          <td><strong>{r.routeNumber}</strong></td>
                          <td>
                            <div>{r.routeName}</div>
                            <div className="admin-muted">
                              {r.driverName || 'Unassigned'} {r.vehicleNumber ? `• ${r.vehicleNumber}` : ''}
                            </div>
                          </td>
                          <td>
                            <div>{r.morningStartTime || '—'} → {r.eveningDropTime || '—'}</div>
                            <div className="admin-muted">{r.capacity} seats</div>
                          </td>
                          <td>
                            {(r.stops || []).length === 0
                              ? 'No stops'
                              : (r.stops || []).map((s: any) => s.stopName).join(' → ')}
                          </td>
                          <td>
                            <span className={`admin-status-badge ${r.isActive ? 'published' : 'draft'}`}>
                              {r.isActive ? 'Active' : 'Inactive'}
                            </span>
                          </td>
                          {canEditContent && (
                            <td>
                              <div className="admin-actions-row">
                                <button
                                  type="button"
                                  className="admin-btn-sm"
                                  onClick={() => {
                                    setRouteForm({
                                      id: r.id,
                                      routeNumber: r.routeNumber,
                                      routeName: r.routeName,
                                      description: r.description || '',
                                      driverName: r.driverName || '',
                                      driverPhone: r.driverPhone || '',
                                      vehicleNumber: r.vehicleNumber || '',
                                      capacity: r.capacity || 40,
                                      morningStartTime: r.morningStartTime || '',
                                      eveningDropTime: r.eveningDropTime || '',
                                      isActive: Boolean(r.isActive),
                                      stops: (r.stops || []).map((s: any, idx: number) => ({
                                        stopName: s.stopName || '',
                                        pickupTime: s.pickupTime || '',
                                        dropTime: s.dropTime || '',
                                        stopOrder: s.stopOrder ?? idx,
                                        monthlyFee: s.monthlyFee || '',
                                        landmark: s.landmark || '',
                                      })),
                                    });
                                    setEditingRoute(true);
                                  }}
                                >
                                  Edit
                                </button>
                                {confirmDeleteKey === `route:${r.id}` ? (
                                  <button
                                    type="button"
                                    className="admin-btn-sm danger"
                                    onClick={() => handleDeleteRoute(r.id)}
                                  >
                                    Confirm Delete
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    className="admin-btn-sm danger"
                                    onClick={() => setConfirmDeleteKey(`route:${r.id}`)}
                                  >
                                    Delete
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PUBLIC DISCLOSURES TAB */}
          {activeTab === 'documents' && (
            <div>
              <h2>Statutory &amp; Compliance Documents</h2>
              <p className="admin-muted" style={{ marginBottom: '1rem' }}>
                Maintain statutory certificates, verification status, and compliance document references for school administration records.
              </p>

              {canEditContent && (
                <form className="admin-card-box" onSubmit={handleSaveDocument}>
                  <h3>{docForm.id ? 'Edit Disclosure Document' : 'Add Disclosure Document'}</h3>
                  <div className="admin-form-grid">
                    <div>
                      <label htmlFor="docTitle" className="form-label">Document Title *</label>
                      <input
                        id="docTitle"
                        className="form-input"
                        value={docForm.title}
                        onChange={(e) => setDocForm({ ...docForm, title: e.target.value })}
                        required
                      />
                    </div>
                    <div>
                      <label htmlFor="docCat" className="form-label">Category *</label>
                      <select
                        id="docCat"
                        className="form-select"
                        value={docForm.category}
                        onChange={(e) => setDocForm({ ...docForm, category: e.target.value })}
                      >
                        {DOCUMENT_CATEGORIES.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="docUrl" className="form-label">Document URL (/docs/... or https://...)</label>
                      <input
                        id="docUrl"
                        className="form-input"
                        placeholder="/docs/safety-certificate.pdf"
                        value={docForm.fileUrl}
                        onChange={(e) => setDocForm({ ...docForm, fileUrl: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="docNum" className="form-label">Certificate / Reference Number</label>
                      <input
                        id="docNum"
                        className="form-input"
                        value={docForm.documentNumber}
                        onChange={(e) => setDocForm({ ...docForm, documentNumber: e.target.value })}
                      />
                    </div>
                    <div>
                      <label htmlFor="docAuth" className="form-label">Issuing Authority</label>
                      <input
                        id="docAuth"
                        className="form-input"
                        value={docForm.issuingAuthority}
                        onChange={(e) => setDocForm({ ...docForm, issuingAuthority: e.target.value })}
                      />
                    </div>
                    <div className="admin-actions-row">
                      <label>
                        <input
                          type="checkbox"
                          checked={docForm.isVerified}
                          onChange={(e) => setDocForm({ ...docForm, isVerified: e.target.checked })}
                        />{' '}
                        Verified Official Copy
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={docForm.isPublished}
                          onChange={(e) => setDocForm({ ...docForm, isPublished: e.target.checked })}
                        />{' '}
                        Published on Website
                      </label>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    {docForm.id ? 'Update Document' : 'Save Document'}
                  </button>
                </form>
              )}

              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Document</th>
                      <th>Category & Ref #</th>
                      <th>Verification</th>
                      <th>Visibility</th>
                      {canEditContent && <th>Actions</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {documents.map((doc) => (
                      <tr key={doc.id}>
                        <td>
                          <strong>{doc.title}</strong>
                          <div className="admin-muted">{doc.fileUrl || 'No URL attached'}</div>
                        </td>
                        <td>
                          {doc.category}
                          <div className="admin-muted">{doc.documentNumber || 'Pending verification'}</div>
                        </td>
                        <td>{doc.isVerified ? 'Verified' : 'Unverified'}</td>
                        <td>
                          <span className={`admin-status-badge ${doc.isPublished ? 'published' : 'draft'}`}>
                            {doc.isPublished ? 'Published' : 'Hidden Draft'}
                          </span>
                        </td>
                        {canEditContent && (
                          <td>
                            <div className="admin-actions-row">
                              <button
                                type="button"
                                className="admin-btn-sm"
                                onClick={() =>
                                  setDocForm({
                                    id: doc.id,
                                    title: doc.title,
                                    category: doc.category,
                                    fileUrl: doc.fileUrl || '',
                                    documentNumber: doc.documentNumber || '',
                                    issuingAuthority: doc.issuingAuthority || '',
                                    isVerified: Boolean(doc.isVerified),
                                    isPublished: Boolean(doc.isPublished),
                                  })
                                }
                              >
                                Edit
                              </button>
                              {confirmDeleteKey === `doc:${doc.id}` ? (
                                <button
                                  type="button"
                                  className="admin-btn-sm danger"
                                  onClick={() => handleDeleteDocument(doc.id)}
                                >
                                  Confirm Delete
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  className="admin-btn-sm danger"
                                  onClick={() => setConfirmDeleteKey(`doc:${doc.id}`)}
                                >
                                  Delete
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* SCHOOL SETTINGS TAB */}
          {activeTab === 'settings' && canEditContent && (
            <form onSubmit={handleSaveSettings}>
              <h2>Global School Profile & Contact Settings</h2>
              <div className="admin-form-grid">
                {[
                  ['schoolName', 'School Name'],
                  ['hindiName', 'Hindi Name'],
                  ['tagLine', 'Tagline'],
                  ['affiliationStatus', 'Curriculum Status'],
                  ['addressLine1', 'Address Line 1'],
                  ['addressLine2', 'Address Line 2'],
                  ['city', 'City'],
                  ['district', 'District'],
                  ['state', 'State'],
                  ['pincode', 'Pincode (6 digits)'],
                  ['primaryPhone', 'Primary Phone'],
                  ['secondaryPhone', 'Secondary Phone'],
                  ['email', 'General Email'],
                  ['principalEmail', 'Principal Email'],
                  ['admissionsEmail', 'Admissions Email'],
                  ['officeHours', 'Office Hours'],
                  ['academicSession', 'Current Academic Session'],
                  ['activeGrades', 'Active Grades Span'],
                  ['whatsappNumber', 'WhatsApp Number'],
                  ['mapEmbedUrl', 'Google Maps Embed URL (https://...)'],
                  ['facebookUrl', 'Facebook URL'],
                  ['youtubeUrl', 'YouTube URL'],
                  ['instagramUrl', 'Instagram URL'],
                ].map(([fieldKey, label]) => (
                  <div key={fieldKey}>
                    <label htmlFor={`setting-${fieldKey}`} className="form-label">
                      {label}
                    </label>
                    <input
                      id={`setting-${fieldKey}`}
                      className="form-input"
                      value={settingsForm[fieldKey] || ''}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, [fieldKey]: e.target.value })
                      }
                    />
                  </div>
                ))}
              </div>
              <button type="submit" className="btn btn-primary btn-sm">
                Save School Settings
              </button>
            </form>
          )}

          {/* SECURITY & MFA TAB */}
          {activeTab === 'security' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              <div className="admin-card-box">
                <h2>Change Administrator Password</h2>
                <p className="admin-muted" style={{ marginBottom: '1rem' }}>
                  Updating your password revokes all active sessions across all devices and requires fresh sign-in.
                </p>
                <form onSubmit={handleChangePassword} style={{ maxWidth: '480px' }}>
                  <div className="form-group">
                    <label htmlFor="curPwd" className="form-label">Current Password</label>
                    <input
                      id="curPwd"
                      type="password"
                      className="form-input"
                      value={pwdForm.currentPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="newPwd" className="form-label">
                      New Password (min 12 chars, upper, lower, digit, symbol)
                    </label>
                    <input
                      id="newPwd"
                      type="password"
                      className="form-input"
                      value={pwdForm.newPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="confPwd" className="form-label">Confirm New Password</label>
                    <input
                      id="confPwd"
                      type="password"
                      className="form-input"
                      value={pwdForm.confirmPassword}
                      onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Update Password &amp; Revoke Sessions
                  </button>
                </form>
              </div>

              <div className="admin-card-box">
                <h2>Multi-Factor Authentication (Authenticator App &amp; Recovery Codes)</h2>
                <p className="admin-muted" style={{ marginBottom: '0.85rem' }}>
                  Status: <strong>{securityState.mfaEnabled ? 'Enabled' : 'Not Configured'}</strong>
                  {securityState.mfaEnabled && (
                    <span> • Unused Recovery Codes: <strong>{securityState.remainingRecoveryCodes}</strong></span>
                  )}
                </p>

                {generatedRecoveryCodes.length > 0 && (
                  <div
                    role="alert"
                    style={{
                      padding: '1rem',
                      marginBottom: '1rem',
                      borderRadius: '8px',
                      border: '1px solid #f59e0b',
                      background: '#fffbeb',
                      color: '#78350f',
                    }}
                  >
                    <strong>Save Your Single-Use Recovery Codes Securely (shown once):</strong>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))',
                        gap: '0.45rem',
                        marginTop: '0.65rem',
                        fontFamily: 'monospace',
                        fontWeight: 700,
                      }}
                    >
                      {generatedRecoveryCodes.map((code) => (
                        <code key={code}>{code}</code>
                      ))}
                    </div>
                  </div>
                )}

                {!totpSetupData ? (
                  <form onSubmit={handleStartTotpSetup} style={{ maxWidth: '480px', marginBottom: '1rem' }}>
                    <div className="form-group">
                      <label htmlFor="totpPwdReauth" className="form-label">
                        Current Password (Reauthentication Required)
                      </label>
                      <input
                        id="totpPwdReauth"
                        type="password"
                        className="form-input"
                        value={totpSetupPassword}
                        onChange={(e) => setTotpSetupPassword(e.target.value)}
                        required
                      />
                    </div>
                    {securityState.mfaEnabled && (
                      <div className="form-group">
                        <label htmlFor="totpRotateOtpInput" className="form-label">
                          Current 6-digit TOTP Code (required only if replacing existing authenticator)
                        </label>
                        <input
                          id="totpRotateOtpInput"
                          type="text"
                          className="form-input"
                          placeholder="123456"
                          value={totpRotateOtp}
                          onChange={(e) => setTotpRotateOtp(e.target.value)}
                        />
                      </div>
                    )}
                    <button type="submit" className="btn btn-primary btn-sm">
                      {securityState.mfaEnabled ? 'Rotate TOTP Secret' : 'Set Up Authenticator App (TOTP)'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleConfirmTotpSetup} style={{ maxWidth: '540px', marginBottom: '1rem' }}>
                    <p style={{ marginBottom: '0.5rem' }}>
                      Add this secret key manually in Google Authenticator, 1Password, Bitwarden, or Apple Passwords:
                    </p>
                    <div
                      style={{
                        padding: '0.75rem',
                        background: '#f8fafc',
                        border: '1px solid var(--color-border)',
                        borderRadius: '6px',
                        fontFamily: 'monospace',
                        wordBreak: 'break-all',
                        marginBottom: '0.75rem',
                      }}
                    >
                      <strong>Key:</strong> {totpSetupData.secretBase32}
                    </div>
                    <div className="form-group">
                      <label htmlFor="totpConfirmInput" className="form-label">
                        Enter 6-Digit Code from Authenticator App *
                      </label>
                      <input
                        id="totpConfirmInput"
                        type="text"
                        className="form-input"
                        placeholder="123456"
                        value={totpConfirmCode}
                        onChange={(e) => setTotpConfirmCode(e.target.value)}
                        required
                      />
                    </div>
                    <div className="admin-actions-row">
                      <button type="submit" className="btn btn-primary btn-sm">
                        Verify &amp; Activate TOTP
                      </button>
                      <button
                        type="button"
                        className="admin-btn-sm"
                        onClick={() => {
                          setTotpSetupData(null);
                          setTotpConfirmCode('');
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {securityState.mfaEnabled && (
                  <form onSubmit={handleDisableTotp} style={{ maxWidth: '480px', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--color-border)' }}>
                    <h3>Recovery Code Rotation &amp; MFA Controls</h3>
                    <div className="form-group">
                      <label htmlFor="mfaManagePwd" className="form-label">Current Password *</label>
                      <input
                        id="mfaManagePwd"
                        type="password"
                        className="form-input"
                        value={disableMfaForm.currentPassword}
                        onChange={(e) => setDisableMfaForm({ ...disableMfaForm, currentPassword: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="mfaManageOtp" className="form-label">Current 6-digit TOTP Code *</label>
                      <input
                        id="mfaManageOtp"
                        type="text"
                        className="form-input"
                        placeholder="123456"
                        value={disableMfaForm.totpCode}
                        onChange={(e) => setDisableMfaForm({ ...disableMfaForm, totpCode: e.target.value })}
                      />
                    </div>
                    <div className="admin-actions-row">
                      <button type="button" onClick={handleRotateRecoveryCodes} className="admin-btn-sm primary">
                        Rotate Recovery Codes
                      </button>
                      {!isSuperAdmin && (
                        <button type="submit" className="admin-btn-sm danger">
                          Disable TOTP
                        </button>
                      )}
                    </div>
                  </form>
                )}
              </div>

              <div className="admin-card-box">
                <h2>WebAuthn Passkeys</h2>
                <p className="admin-muted" style={{ marginBottom: '0.85rem' }}>
                  Register hardware security keys or platform biometrics (Windows Hello / Touch ID / Face ID) for phishing-resistant authentication.
                </p>
                {securityState.passkeys.length > 0 && (
                  <div className="admin-table-wrap" style={{ marginBottom: '1rem' }}>
                    <table className="admin-table">
                      <thead>
                        <tr>
                          <th>Passkey Name</th>
                          <th>Registered</th>
                          <th>Last Used</th>
                          <th>Action</th>
                        </tr>
                      </thead>
                      <tbody>
                        {securityState.passkeys.map((pk) => (
                          <tr key={pk.id}>
                            <td><strong>{pk.friendlyName}</strong></td>
                            <td>{new Date(pk.createdAt).toLocaleDateString('en-IN')}</td>
                            <td>{pk.lastUsedAt ? new Date(pk.lastUsedAt).toLocaleString('en-IN') : 'Never'}</td>
                            <td>
                              <button
                                type="button"
                                className="admin-btn-sm danger"
                                onClick={() => handleDeletePasskey(pk.id)}
                              >
                                Remove
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <form onSubmit={handleRegisterPasskey} style={{ maxWidth: '480px' }}>
                  <div className="form-group">
                    <label htmlFor="pkNameInput" className="form-label">Device Label</label>
                    <input
                      id="pkNameInput"
                      type="text"
                      className="form-input"
                      value={passkeyForm.friendlyName}
                      onChange={(e) => setPasskeyForm({ ...passkeyForm, friendlyName: e.target.value })}
                      required
                    />
                  </div>
                  <div className="form-group">
                    <label htmlFor="pkPwdInput" className="form-label">Current Password (Reauthentication)</label>
                    <input
                      id="pkPwdInput"
                      type="password"
                      className="form-input"
                      value={passkeyForm.currentPassword}
                      onChange={(e) => setPasskeyForm({ ...passkeyForm, currentPassword: e.target.value })}
                      required
                    />
                  </div>
                  <button type="submit" className="btn btn-primary btn-sm">
                    Register New Passkey
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* USERS & AUDIT LOGS TAB (SUPER_ADMIN ONLY) */}
          {activeTab === 'users' && isSuperAdmin && (
            <div>
              <h2>Administrator Accounts, Data Retention &amp; Security Audit Trail</h2>
              <form className="admin-card-box" onSubmit={handleCreateUser}>
                <h3>Provision New Staff / Admin Account</h3>
                <div className="admin-form-grid">
                  <div>
                    <label htmlFor="newUserFull" className="form-label">Full Name *</label>
                    <input
                      id="newUserFull"
                      className="form-input"
                      value={userForm.fullName}
                      onChange={(e) => setUserForm({ ...userForm, fullName: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="newUserEmail" className="form-label">Email *</label>
                    <input
                      id="newUserEmail"
                      type="email"
                      className="form-input"
                      value={userForm.email}
                      onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                      required
                    />
                  </div>
                  <div>
                    <label htmlFor="newUserRole" className="form-label">Role</label>
                    <select
                      id="newUserRole"
                      className="form-select"
                      value={userForm.role}
                      onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    >
                      <option value="STAFF">STAFF (Masked triage only)</option>
                      <option value="ADMIN">ADMIN (Enquiries &amp; CMS)</option>
                      <option value="SUPER_ADMIN">SUPER_ADMIN (Full control + mandatory MFA)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="newUserPwd" className="form-label">Initial Password (min 12 chars + symbol) *</label>
                    <input
                      id="newUserPwd"
                      type="password"
                      className="form-input"
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                      required
                    />
                  </div>
                  {userForm.role === 'SUPER_ADMIN' && (
                    <div>
                      <label htmlFor="newSuperReauth" className="form-label">Your Current Password *</label>
                      <input
                        id="newSuperReauth"
                        type="password"
                        className="form-input"
                        value={userForm.currentPassword}
                        onChange={(e) => setUserForm({ ...userForm, currentPassword: e.target.value })}
                        required
                      />
                    </div>
                  )}
                </div>
                <button type="submit" className="btn btn-primary btn-sm">
                  Create Account
                </button>
              </form>

              <div className="admin-card-box" style={{ marginBottom: '1rem' }}>
                <div className="admin-form-grid">
                  <div>
                    <label htmlFor="adminActionReauth" className="form-label">
                      Super Admin Reauthentication Password (required for Reset MFA or promoting SUPER_ADMIN)
                    </label>
                    <input
                      id="adminActionReauth"
                      type="password"
                      className="form-input"
                      placeholder="Enter your password before MFA resets"
                      value={adminReauthPwd}
                      onChange={(e) => setAdminReauthPwd(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="admin-table-wrap" style={{ marginBottom: '1.5rem' }}>
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>User</th>
                      <th>Role</th>
                      <th>MFA</th>
                      <th>Status</th>
                      <th>Last Login</th>
                      <th>Controls</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr key={u.id}>
                        <td>
                          <strong>{u.fullName}</strong>
                          <div className="admin-muted">{u.email}</div>
                        </td>
                        <td>
                          <select
                            aria-label={`Role for ${u.email}`}
                            className="form-select"
                            value={u.role}
                            disabled={u.id === admin.id}
                            onChange={(e) => handleToggleUser(u, { role: e.target.value })}
                          >
                            <option value="STAFF">STAFF</option>
                            <option value="ADMIN">ADMIN</option>
                            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                          </select>
                        </td>
                        <td>{u.mfaEnabled || (u._count?.passkeys ?? 0) > 0 ? 'Enabled' : 'Not Set'}</td>
                        <td>{u.isActive ? 'Active' : 'Disabled'}</td>
                        <td>{u.lastLogin ? new Date(u.lastLogin).toLocaleString('en-IN') : 'Never'}</td>
                        <td>
                          {u.id !== admin.id && (
                            <div className="admin-actions-row">
                              <button
                                type="button"
                                className={`admin-btn-sm ${u.isActive ? 'danger' : 'primary'}`}
                                onClick={() => handleToggleUser(u, { isActive: !u.isActive })}
                              >
                                {u.isActive ? 'Deactivate' : 'Reactivate'}
                              </button>
                              {(u.mfaEnabled || (u._count?.passkeys ?? 0) > 0) && (
                                <button
                                  type="button"
                                  className="admin-btn-sm danger"
                                  onClick={() => handleToggleUser(u, { resetMfa: true })}
                                >
                                  Reset MFA
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {retentionPolicy && (
                <div className="admin-card-box" style={{ marginBottom: '1.5rem' }}>
                  <h3>DPDP Data Retention &amp; Scheduled Erasure</h3>
                  <p className="admin-muted">
                    Notice Version: <strong>{retentionPolicy.privacyNoticeVersion}</strong> • Admission
                    Retention: <strong>{retentionPolicy.admissionRetentionDays} days</strong> • Contact/Facility:{' '}
                    <strong>{retentionPolicy.contactRetentionDays} days</strong>
                  </p>
                  <button
                    type="button"
                    className="admin-btn-sm primary"
                    onClick={handleRunRetentionPurge}
                  >
                    Purge Expired Records &amp; Sessions Now
                  </button>
                </div>
              )}

              <h3>Recent Security Audit Logs</h3>
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>Timestamp</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Outcome</th>
                      <th>Severity</th>
                      <th>Entity</th>
                      <th>Details</th>
                      <th>IP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{new Date(log.createdAt).toLocaleString('en-IN')}</td>
                        <td>{log.adminUser?.email || 'Public / System'}</td>
                        <td><strong>{log.action}</strong></td>
                        <td>{log.outcome || 'SUCCESS'}</td>
                        <td>{log.severity || 'INFO'}</td>
                        <td>{log.entity}</td>
                        <td>{log.details || '—'}</td>
                        <td>{log.ipAddress || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ENQUIRY DETAILS & TRIAGE MODAL */}
      {selectedEnquiry && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="enquiryModalTitle"
        >
          <div className="admin-modal">
            <div className="admin-modal-header">
              <h2 id="enquiryModalTitle" style={{ margin: 0, fontSize: '1.2rem' }}>
                {selectedEnquiry.type === 'admission'
                  ? 'Admission Enquiry Details'
                  : selectedEnquiry.type === 'contact'
                  ? 'Contact Message Details'
                  : 'Facility Enquiry Details'}
              </h2>
              <button
                type="button"
                className="admin-btn-sm"
                onClick={() => setSelectedEnquiry(null)}
              >
                Close
              </button>
            </div>

            <div className="admin-detail-list">
              {Object.entries(selectedEnquiry.record)
                .filter(([k]) => !['id', 'updatedAt', 'emailHash', 'phoneHash', 'isMasked'].includes(k))
                .map(([key, val]) => (
                  <div key={key}>
                    <span className="admin-detail-label">{key}</span>
                    <span>
                      {val === null || val === undefined || val === ''
                        ? '—'
                        : typeof val === 'boolean'
                        ? val
                          ? 'Yes'
                          : 'No'
                        : String(val)}
                    </span>
                  </div>
                ))}
            </div>

            <form onSubmit={handleSaveEnquiryUpdate}>
              <div className="form-group">
                <label htmlFor="modalStatusSelect" className="form-label">Status</label>
                <select
                  id="modalStatusSelect"
                  className="form-select"
                  value={modalStatus}
                  onChange={(e) => setModalStatus(e.target.value)}
                >
                  {(selectedEnquiry.type === 'admission'
                    ? ADMISSION_STATUSES
                    : selectedEnquiry.type === 'contact'
                    ? CONTACT_STATUSES
                    : FACILITY_STATUSES
                  ).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label htmlFor="modalNotesInput" className="form-label">
                  {selectedEnquiry.type === 'contact' ? 'Reply / Follow-Up Notes' : 'Office Follow-Up Notes'}
                </label>
                <textarea
                  id="modalNotesInput"
                  rows={3}
                  className="form-textarea"
                  value={modalNotes}
                  onChange={(e) => setModalNotes(e.target.value)}
                />
              </div>
              <div className="admin-actions-row">
                <button type="submit" className="btn btn-primary btn-sm">
                  Save Changes
                </button>
                <button
                  type="button"
                  className="admin-btn-sm"
                  onClick={() => setSelectedEnquiry(null)}
                >
                  Cancel
                </button>
                {canEditContent && !confirmEraseModal && (
                  <button
                    type="button"
                    className="admin-btn-sm danger"
                    onClick={() => setConfirmEraseModal(true)}
                  >
                    Erase Personal Data
                  </button>
                )}
                {canEditContent && confirmEraseModal && (
                  <button
                    type="button"
                    className="admin-btn-sm danger"
                    onClick={handleEraseEnquiry}
                  >
                    Confirm Permanent Erasure
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
