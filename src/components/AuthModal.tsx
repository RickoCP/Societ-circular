/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Phone,
  Recycle,
  ShieldCheck,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';

const ROLE_OPTIONS: { role: UserRole; label: string; short: string }[] = [
  { role: 'SUPER_ADMIN', label: 'Super Admin', short: 'SA' },
  { role: 'TPS_MANAGER', label: 'Manager TPS 3R', short: 'MG' },
  { role: 'FIELD_COORDINATOR', label: 'Koor Lapangan', short: 'KL' },
  { role: 'COLLECTOR', label: 'Petugas Pengangkut', short: 'PT' },
  { role: 'TPS_OPERATOR', label: 'Operator TPS', short: 'OP' },
  { role: 'WASTE_BANK_OPERATOR', label: 'Operator Bank Sampah', short: 'BS' },
  { role: 'TREASURER', label: 'Bendahara KSM', short: 'BK' },
  { role: 'VILLAGE_ADMIN', label: 'Admin Desa', short: 'AD' },
  { role: 'CITIZEN', label: 'Warga (Nasabah)', short: 'WG' },
  { role: 'BUSINESS_PARTNER', label: 'Mitra Usaha B2B', short: 'B2' },
];

const QUICK_LOGIN_ACCOUNTS = [
  {
    email: 'bambang.manager@tps3r.id',
    name: 'Bambang S.',
    role: 'Ketua / Manager TPS',
    initials: 'BS',
    accent: 'bg-emerald-50 text-emerald-700 border-emerald-200/80',
  },
  {
    email: 'budi.santoso@tps3r.id',
    name: 'Budi Santoso',
    role: 'Driver Armada 01',
    initials: 'BD',
    accent: 'bg-sky-50 text-sky-700 border-sky-200/80',
  },
  {
    email: 'siti.aminah@warga.id',
    name: 'Ibu Siti Aminah',
    role: 'Warga RT 02 (Nasabah)',
    initials: 'SA',
    accent: 'bg-amber-50 text-amber-700 border-amber-200/80',
  },
  {
    email: 'dewi.lestari@tps3r.id',
    name: 'Dewi Lestari',
    role: 'Bank Sampah & Point',
    initials: 'DL',
    accent: 'bg-teal-50 text-teal-700 border-teal-200/80',
  },
];

export const AuthModal: React.FC = () => {
  const {
    currentUser,
    isAuthenticated,
    registeredUsers,
    showAuthModal,
    setShowAuthModal,
    authMode,
    setAuthMode,
    login,
    register,
    logout,
    switchRole,
    updateProfile,
    changePassword,
    updateUserRole,
    deleteUser,
  } = useApp();

  const [accountTab, setAccountTab] = useState<'OVERVIEW' | 'EDIT_PROFILE' | 'USERS'>('OVERVIEW');

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPwd, setShowLoginPwd] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
  const [showRegPwd, setShowRegPwd] = useState(false);
  const [regRole, setRegRole] = useState<UserRole>('CITIZEN');
  const [regAddress, setRegAddress] = useState('');
  const [regRt, setRegRt] = useState('01');
  const [regRw, setRegRw] = useState('01');
  const [regAgree, setRegAgree] = useState(true);
  const [regError, setRegError] = useState<string | null>(null);

  // Profile & password edit state
  const [profName, setProfName] = useState(currentUser.name);
  const [profPhone, setProfPhone] = useState(currentUser.phone);
  const [profAddress, setProfAddress] = useState(currentUser.address || '');
  const [oldPwd, setOldPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [profileError, setProfileError] = useState<string | null>(null);

  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    setProfName(currentUser.name);
    setProfPhone(currentUser.phone);
    setProfAddress(currentUser.address || '');
    if (currentUser.role !== 'SUPER_ADMIN' && accountTab === 'USERS') {
      setAccountTab('OVERVIEW');
    }
  }, [currentUser, accountTab]);

  useEffect(() => {
    if (!showAuthModal) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowAuthModal(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [showAuthModal, setShowAuthModal]);

  if (!showAuthModal) return null;

  const notifySuccess = (msg: string) => {
    setProfileError(null);
    setSuccessNotice(msg);
    setTimeout(() => setSuccessNotice(null), 3500);
  };

  const handleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!loginEmail.trim()) {
      setLoginError('Silakan masukkan alamat email Anda.');
      return;
    }

    const res = login(loginEmail, loginPassword);
    if (!res.success) {
      setLoginError(res.error || 'Login gagal.');
    } else {
      setSuccessNotice('Login berhasil! Selamat datang.');
      setTimeout(() => {
        setSuccessNotice(null);
        setShowAuthModal(false);
      }, 750);
    }
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);

    if (!regName.trim() || !regEmail.trim() || !regPassword.trim()) {
      setRegError('Mohon isi nama lengkap, email, dan kata sandi.');
      return;
    }

    if (regPassword.length < 6) {
      setRegError('Kata sandi minimal 6 karakter.');
      return;
    }

    if (regPassword !== regPasswordConfirm) {
      setRegError('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    if (!regAgree) {
      setRegError('Anda harus menyetujui komitmen pemilahan sampah.');
      return;
    }

    const res = register({
      name: regName,
      email: regEmail,
      phone: regPhone || '0812-3456-7890',
      password: regPassword,
      role: regRole,
      address: regAddress,
      rt: regRt,
      rw: regRw,
    });

    if (!res.success) {
      setRegError(res.error || 'Registrasi gagal.');
    } else {
      setSuccessNotice('Akun berhasil dibuat dan otomatis masuk!');
      setTimeout(() => {
        setSuccessNotice(null);
        setShowAuthModal(false);
      }, 900);
    }
  };

  const handleQuickLogin = (email: string) => {
    setLoginError(null);
    login(email, 'password123');
    setSuccessNotice('Login cepat berhasil!');
    setTimeout(() => {
      setSuccessNotice(null);
      setShowAuthModal(false);
    }, 550);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    const res = updateProfile({ name: profName, phone: profPhone, address: profAddress });
    if (!res.success) {
      setProfileError(res.error || 'Gagal memperbarui profil.');
      return;
    }
    notifySuccess('Profil pengguna berhasil diperbarui.');
  };

  const handleChangePassword = (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    if (newPwd !== confirmNewPwd) {
      setProfileError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }
    const res = changePassword(oldPwd, newPwd);
    if (!res.success) {
      setProfileError(res.error || 'Gagal mengganti kata sandi.');
      return;
    }
    setOldPwd('');
    setNewPwd('');
    setConfirmNewPwd('');
    notifySuccess('Kata sandi berhasil diubah.');
  };

  const isCompactLogin = !isAuthenticated && authMode === 'LOGIN';
  const modalWidthClass = isCompactLogin ? 'max-w-[430px]' : 'max-w-[500px]';

  const inputBaseClass =
    'w-full h-11 bg-slate-50/90 border border-slate-200/90 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-emerald-600 focus:ring-3 focus:ring-emerald-500/15 transition';

  return (
    <div
      className="fixed inset-0 z-[100] bg-slate-950/65 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6 animate-fadeIn"
      onClick={() => setShowAuthModal(false)}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Akun pengguna"
        onClick={(e) => e.stopPropagation()}
        className={`auth-modal-surface bg-white rounded-[24px] ${modalWidthClass} w-full shadow-[0_24px_64px_-12px_rgba(2,24,18,0.45)] max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200/80`}
      >
        {/* Cohesive Dark-Emerald Brand Header */}
        <div className="bg-gradient-to-r from-[#043627] via-[#032B20] to-[#041D19] px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#00DF82] flex items-center justify-center text-[#03241A] shrink-0 shadow-[0_6px_16px_rgba(0,223,130,0.28)]">
              <Recycle className="w-5 h-5 stroke-[2.3]" />
            </div>
            <div className="min-w-0">
              <h3 className="font-bold text-white text-base leading-tight truncate">
                {isAuthenticated
                  ? 'Profil & Akun Pengguna'
                  : authMode === 'LOGIN'
                  ? 'Masuk ke SocieT Circular'
                  : 'Daftar Akun Baru'}
              </h3>
              <p className="text-xs text-[#9CD3C0] leading-snug mt-0.5 truncate">
                TPS 3R • Sukamaju Mandiri
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAuthModal(false)}
            aria-label="Tutup dialog akun"
            className="w-9 h-9 rounded-xl bg-white/8 hover:bg-white/15 text-[#BCE5D6] hover:text-white flex items-center justify-center cursor-pointer transition shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 overflow-y-auto custom-scroll px-5 py-5 sm:px-6">
          {/* Success Alert */}
          {successNotice && (
            <div className="mb-4 bg-emerald-50 border border-emerald-200 text-emerald-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 font-semibold">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>{successNotice}</span>
            </div>
          )}

          {/* Authenticated User View */}
          {isAuthenticated ? (
            <div className="space-y-5">
              {/* Authenticated Account Sub-tabs */}
              <div className="grid grid-cols-2 sm:flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setAccountTab('OVERVIEW')}
                  className={`flex-1 py-2 px-2.5 rounded-lg cursor-pointer transition text-center whitespace-nowrap ${
                    accountTab === 'OVERVIEW'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Profil & Peran
                </button>
                <button
                  type="button"
                  onClick={() => setAccountTab('EDIT_PROFILE')}
                  className={`flex-1 py-2 px-2.5 rounded-lg cursor-pointer transition text-center whitespace-nowrap ${
                    accountTab === 'EDIT_PROFILE'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Edit & Sandi
                </button>
                {currentUser.role === 'SUPER_ADMIN' && (
                  <button
                    type="button"
                    onClick={() => setAccountTab('USERS')}
                    className={`col-span-2 sm:col-span-1 flex-1 py-2 px-2.5 rounded-lg cursor-pointer transition flex items-center justify-center gap-1.5 whitespace-nowrap ${
                      accountTab === 'USERS'
                        ? 'bg-white text-slate-900 font-bold shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5 shrink-0" />
                    <span>Pengguna ({registeredUsers.length})</span>
                  </button>
                )}
              </div>

              {accountTab === 'OVERVIEW' && (
                <div className="space-y-5">
                  {/* Profile Summary */}
                  <div className="bg-slate-50/90 rounded-2xl p-4 border border-slate-200/80 flex items-center gap-3.5">
                    <img
                      src={currentUser.avatar}
                      alt={currentUser.name}
                      referrerPolicy="no-referrer"
                      className="w-13 h-13 rounded-full border-2 border-emerald-500 object-cover shrink-0 shadow-xs"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-emerald-700 leading-tight">
                        {currentUser.roleLabel}
                      </p>
                      <h4 className="font-bold text-slate-900 text-base leading-snug truncate mt-0.5">
                        {currentUser.name}
                      </h4>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500 mt-1">
                        <span className="inline-flex items-center gap-1 truncate max-w-full">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{currentUser.email}</span>
                        </span>
                        {currentUser.phone && (
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{currentUser.phone}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Quick Role Switcher */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-800">Pindah Peran Cepat</span>
                      <span className="text-[11px] text-slate-400 font-medium">Simulasi RBAC</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {ROLE_OPTIONS.map((item) => {
                        const active = currentUser.role === item.role;
                        return (
                          <button
                            key={item.role}
                            type="button"
                            onClick={() => {
                              switchRole(item.role);
                              setShowAuthModal(false);
                            }}
                            className={`px-3 py-2.5 rounded-xl border text-left cursor-pointer transition flex items-center justify-between gap-2 min-h-[42px] ${
                              active
                                ? 'border-emerald-500 bg-emerald-50/90 font-bold text-emerald-950 shadow-2xs'
                                : 'border-slate-200/90 bg-white hover:bg-slate-50 hover:border-slate-300 text-slate-700 font-medium'
                            }`}
                          >
                            <span className="text-xs truncate">{item.label}</span>
                            {active && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {accountTab === 'EDIT_PROFILE' && (
                <div className="space-y-5">
                  {profileError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{profileError}</span>
                    </div>
                  )}

                  <form onSubmit={handleSaveProfile} className="space-y-3.5">
                    <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <User className="w-4 h-4 text-emerald-600" />
                      <span>Informasi Profil</span>
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        required
                        value={profName}
                        onChange={(e) => setProfName(e.target.value)}
                        className={`${inputBaseClass} px-3.5`}
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Nomor WhatsApp / HP
                        </label>
                        <input
                          type="text"
                          value={profPhone}
                          onChange={(e) => setProfPhone(e.target.value)}
                          className={`${inputBaseClass} px-3.5`}
                        />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Alamat
                        </label>
                        <input
                          type="text"
                          value={profAddress}
                          onChange={(e) => setProfAddress(e.target.value)}
                          placeholder="Alamat tempat tinggal"
                          className={`${inputBaseClass} px-3.5`}
                        />
                      </div>
                    </div>
                    <button
                      type="submit"
                      className="px-4 py-2.5 bg-[#047857] hover:bg-[#065f46] text-white font-bold rounded-xl text-xs cursor-pointer transition shadow-xs"
                    >
                      Simpan Perubahan Profil
                    </button>
                  </form>

                  <div className="border-t border-slate-200/80 pt-5">
                    <form onSubmit={handleChangePassword} className="space-y-3.5">
                      <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                        <KeyRound className="w-4 h-4 text-amber-600" />
                        <span>Ubah Kata Sandi</span>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                          Kata Sandi Saat Ini
                        </label>
                        <input
                          type="password"
                          required
                          value={oldPwd}
                          onChange={(e) => setOldPwd(e.target.value)}
                          placeholder="Default demo: password123"
                          className={`${inputBaseClass} px-3.5`}
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                            Kata Sandi Baru
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={newPwd}
                            onChange={(e) => setNewPwd(e.target.value)}
                            placeholder="Min. 6 karakter"
                            className={`${inputBaseClass} px-3.5`}
                          />
                        </div>
                        <div>
                          <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                            Ulangi Kata Sandi Baru
                          </label>
                          <input
                            type="password"
                            required
                            minLength={6}
                            value={confirmNewPwd}
                            onChange={(e) => setConfirmNewPwd(e.target.value)}
                            className={`${inputBaseClass} px-3.5`}
                          />
                        </div>
                      </div>
                      <button
                        type="submit"
                        className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer transition shadow-xs"
                      >
                        Perbarui Kata Sandi
                      </button>
                    </form>
                  </div>
                </div>
              )}

              {accountTab === 'USERS' && currentUser.role === 'SUPER_ADMIN' && (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-slate-800 font-bold text-xs">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    <span>Manajemen Pengguna & Hak Akses</span>
                  </div>

                  <div className="space-y-2 max-h-72 overflow-y-auto custom-scroll pr-1">
                    {registeredUsers.map((u) => {
                      const isSelf = u.id === currentUser.id;
                      return (
                        <div
                          key={u.id}
                          className="p-3 rounded-xl bg-slate-50/90 border border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 text-xs truncate">
                              {u.name}{' '}
                              {isSelf && (
                                <span className="text-[11px] font-semibold text-emerald-600">(Anda)</span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate mt-0.5">{u.email}</div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <select
                              value={u.role}
                              onChange={(e) => {
                                const res = updateUserRole(u.id, e.target.value as UserRole);
                                if (res.success) notifySuccess(`Peran ${u.name} berhasil diubah.`);
                              }}
                              className="bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 focus:outline-none focus:border-emerald-600"
                            >
                              {ROLE_OPTIONS.map((opt) => (
                                <option key={opt.role} value={opt.role}>
                                  {opt.role}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => {
                                const res = deleteUser(u.id);
                                if (res.success) notifySuccess(`Pengguna ${u.name} telah dihapus.`);
                              }}
                              className="w-9 h-9 flex items-center justify-center text-rose-600 hover:bg-rose-50 disabled:opacity-30 rounded-lg cursor-pointer disabled:cursor-not-allowed transition"
                              title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus Pengguna'}
                              aria-label={`Hapus ${u.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Clean Segmented Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('LOGIN');
                    setLoginError(null);
                    setRegError(null);
                  }}
                  className={`py-2 text-center rounded-lg cursor-pointer transition ${
                    authMode === 'LOGIN'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Masuk
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAuthMode('REGISTER');
                    setLoginError(null);
                    setRegError(null);
                  }}
                  className={`py-2 text-center rounded-lg cursor-pointer transition ${
                    authMode === 'REGISTER'
                      ? 'bg-white text-slate-900 font-bold shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Daftar Akun Baru
                </button>
              </div>

              {authMode === 'LOGIN' && (
                <div className="space-y-5">
                  {loginError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{loginError}</span>
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="auth-login-email" className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Alamat Email
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                          <Mail className="w-4 h-4" />
                        </span>
                        <input
                          id="auth-login-email"
                          type="email"
                          required
                          autoComplete="email"
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="nama@tps3r.id"
                          className={`${inputBaseClass} pl-10 pr-3.5`}
                        />
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor="auth-login-password" className="text-xs font-semibold text-slate-700">
                          Kata Sandi
                        </label>
                        <span className="text-[11px] text-slate-400">Demo: password123</span>
                      </div>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                          <Lock className="w-4 h-4" />
                        </span>
                        <input
                          id="auth-login-password"
                          type={showLoginPwd ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Masukkan kata sandi"
                          className={`${inputBaseClass} pl-10 pr-11`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPwd((prev) => !prev)}
                          aria-label={showLoginPwd ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                          className="absolute inset-y-0 right-1.5 px-2 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer transition"
                        >
                          {showLoginPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full h-12 bg-[#047857] hover:bg-[#065f46] active:scale-[0.99] text-white font-bold rounded-xl text-sm cursor-pointer shadow-md shadow-emerald-900/15 transition"
                    >
                      Masuk ke Sistem
                    </button>
                  </form>

                  {/* Divider */}
                  <div className="relative flex items-center py-0.5">
                    <div className="flex-1 border-t border-slate-200" />
                    <span className="px-3 text-[11px] font-semibold text-slate-400">
                      Masuk cepat akun demo
                    </span>
                    <div className="flex-1 border-t border-slate-200" />
                  </div>

                  {/* Proportional 2x2 Quick Login Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    {QUICK_LOGIN_ACCOUNTS.map((acc) => (
                      <button
                        key={acc.email}
                        type="button"
                        onClick={() => handleQuickLogin(acc.email)}
                        className="p-2.5 bg-slate-50/80 hover:bg-emerald-50/70 border border-slate-200/90 hover:border-emerald-300 rounded-xl text-left cursor-pointer transition flex items-center gap-2.5 min-w-0 group"
                      >
                        <div
                          className={`w-8 h-8 rounded-lg border text-[11px] font-extrabold flex items-center justify-center shrink-0 ${acc.accent}`}
                        >
                          {acc.initials}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 group-hover:text-emerald-900 truncate leading-tight">
                            {acc.name}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate mt-0.5 leading-tight">
                            {acc.role}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {authMode === 'REGISTER' && (
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  {regError && (
                    <div className="bg-rose-50 border border-rose-200 text-rose-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center gap-2 font-medium">
                      <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      <span>{regError}</span>
                    </div>
                  )}

                  <div>
                    <label htmlFor="auth-reg-name" className="text-xs font-semibold text-slate-700 block mb-1.5">
                      Nama Lengkap
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                        <User className="w-4 h-4" />
                      </span>
                      <input
                        id="auth-reg-name"
                        type="text"
                        required
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Contoh: Budi Prasetyo"
                        className={`${inputBaseClass} pl-10 pr-3.5`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="auth-reg-email" className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Alamat Email
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                          <Mail className="w-4 h-4" />
                        </span>
                        <input
                          id="auth-reg-email"
                          type="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="nama@email.com"
                          className={`${inputBaseClass} pl-10 pr-3.5`}
                        />
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-reg-phone" className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Nomor WhatsApp
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                          <Phone className="w-4 h-4" />
                        </span>
                        <input
                          id="auth-reg-phone"
                          type="tel"
                          value={regPhone}
                          onChange={(e) => setRegPhone(e.target.value)}
                          placeholder="0812-xxxx-xxxx"
                          className={`${inputBaseClass} pl-10 pr-3.5`}
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label htmlFor="auth-reg-role" className="text-xs font-semibold text-slate-700 block mb-1.5">
                      Peran Akun
                    </label>
                    <select
                      id="auth-reg-role"
                      value={regRole}
                      onChange={(e) => setRegRole(e.target.value as UserRole)}
                      className={`${inputBaseClass} px-3.5 font-medium`}
                    >
                      <option value="CITIZEN">Warga / Rumah Tangga (Iuran & Bank Sampah)</option>
                      <option value="BUSINESS_PARTNER">Mitra Usaha Komersial (Resto / Toko)</option>
                      <option value="COLLECTOR">Petugas Pengangkut / Driver Armada</option>
                      <option value="WASTE_BANK_OPERATOR">Operator Kasir Bank Sampah</option>
                      <option value="TPS_OPERATOR">Operator Mesin & Timbang TPS</option>
                      <option value="TREASURER">Bendahara KSM TPS 3R</option>
                      <option value="VILLAGE_ADMIN">Perangkat Desa Sukamaju</option>
                    </select>
                  </div>

                  {(regRole === 'CITIZEN' || regRole === 'BUSINESS_PARTNER') && (
                    <div className="bg-slate-50/90 p-3.5 rounded-2xl border border-slate-200/80 space-y-2.5">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Alamat Penjemputan Sampah</span>
                      </div>
                      <input
                        type="text"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        placeholder="Contoh: Jl. Mawar No. 14"
                        className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-emerald-600"
                      />
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="text-[11px] text-slate-500 font-semibold block mb-1">RT</label>
                          <select
                            value={regRt}
                            onChange={(e) => setRegRt(e.target.value)}
                            className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-800"
                          >
                            <option value="01">RT 01</option>
                            <option value="02">RT 02</option>
                            <option value="03">RT 03</option>
                            <option value="04">RT 04</option>
                            <option value="05">RT 05</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[11px] text-slate-500 font-semibold block mb-1">RW</label>
                          <select
                            value={regRw}
                            onChange={(e) => setRegRw(e.target.value)}
                            className="w-full h-10 bg-white border border-slate-200 rounded-xl px-3 text-xs font-semibold text-slate-800"
                          >
                            <option value="01">RW 01</option>
                            <option value="02">RW 02</option>
                            <option value="03">RW 03</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="auth-reg-pwd" className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Kata Sandi
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                          <Lock className="w-4 h-4" />
                        </span>
                        <input
                          id="auth-reg-pwd"
                          type={showRegPwd ? 'text' : 'password'}
                          required
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Min. 6 karakter"
                          className={`${inputBaseClass} pl-10 pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowRegPwd((prev) => !prev)}
                          aria-label={showRegPwd ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                          className="absolute inset-y-0 right-1.5 px-2 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showRegPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="auth-reg-pwd2" className="text-xs font-semibold text-slate-700 block mb-1.5">
                        Ulangi Kata Sandi
                      </label>
                      <div className="relative">
                        <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-slate-400">
                          <Lock className="w-4 h-4" />
                        </span>
                        <input
                          id="auth-reg-pwd2"
                          type={showRegPwd ? 'text' : 'password'}
                          required
                          value={regPasswordConfirm}
                          onChange={(e) => setRegPasswordConfirm(e.target.value)}
                          placeholder="Konfirmasi sandi"
                          className={`${inputBaseClass} pl-10 pr-3.5`}
                        />
                      </div>
                    </div>
                  </div>

                  <label htmlFor="regAgree" className="flex items-start gap-2.5 pt-1 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      id="regAgree"
                      checked={regAgree}
                      onChange={(e) => setRegAgree(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                    />
                    <span className="text-xs text-slate-600 leading-relaxed">
                      Saya berkomitmen memilah sampah organik dan anorganik dari sumber sesuai Peraturan Desa Sukamaju.
                    </span>
                  </label>

                  <button
                    type="submit"
                    className="w-full h-12 bg-[#047857] hover:bg-[#065f46] active:scale-[0.99] text-white font-bold rounded-xl text-sm cursor-pointer shadow-md shadow-emerald-900/15 transition"
                  >
                    Daftar & Masuk Sekarang
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        {/* Clean Anchored Footer for Authenticated State */}
        {isAuthenticated && (
          <div className="px-5 py-3.5 sm:px-6 bg-slate-50/90 border-t border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                logout();
                setAuthMode('LOGIN');
              }}
              className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs cursor-pointer inline-flex items-center gap-1.5 border border-rose-200/80 transition"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAuthModal(false)}
              className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs transition"
            >
              Tutup
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
