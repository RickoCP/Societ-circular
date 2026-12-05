/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext';
import { UserRole } from '../types';
import {
  AlertCircle,
  CheckCircle,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  Users,
  X,
} from 'lucide-react';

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
  const [loginError, setLoginError] = useState<string | null>(null);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPasswordConfirm, setRegPasswordConfirm] = useState('');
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
      }, 800);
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
      }, 1000);
    }
  };

  const handleQuickLogin = (email: string) => {
    setLoginError(null);
    login(email, 'password123');
    setSuccessNotice('Login cepat berhasil!');
    setTimeout(() => {
      setSuccessNotice(null);
      setShowAuthModal(false);
    }, 600);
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

  return (
    <div className="fixed inset-0 z-[100] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fadeIn">
      <div role="dialog" aria-modal="true" aria-label="Akun pengguna" className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto custom-scroll border border-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white shadow-md shadow-emerald-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-base">
                {isAuthenticated ? 'Profil Pengguna & Akun' : authMode === 'LOGIN' ? 'Masuk ke Sistem' : 'Daftar Akun Baru'}
              </h3>
              <p className="text-[11px] text-slate-500">SocieT Circular — TPS 3R Management System</p>
            </div>
          </div>
          <button
            onClick={() => setShowAuthModal(false)}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 cursor-pointer transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Success Alert */}
        {successNotice && (
          <div className="mt-3 bg-emerald-50 border border-emerald-300 text-emerald-800 p-3 rounded-2xl text-xs flex items-center gap-2 font-semibold">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{successNotice}</span>
          </div>
        )}

        {/* Authenticated User View */}
        {isAuthenticated ? (
          <div className="mt-4 space-y-4">
            {/* Authenticated Account Sub-tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAccountTab('OVERVIEW')}
                className={`flex-1 py-1.5 rounded-xl cursor-pointer transition ${
                  accountTab === 'OVERVIEW' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Profil & Peran
              </button>
              <button
                type="button"
                onClick={() => setAccountTab('EDIT_PROFILE')}
                className={`flex-1 py-1.5 rounded-xl cursor-pointer transition ${
                  accountTab === 'EDIT_PROFILE' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Edit Profil & Sandi
              </button>
              {currentUser.role === 'SUPER_ADMIN' && (
                <button
                  type="button"
                  onClick={() => setAccountTab('USERS')}
                  className={`flex-1 py-1.5 rounded-xl cursor-pointer transition flex items-center justify-center gap-1 ${
                    accountTab === 'USERS' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>Pengguna ({registeredUsers.length})</span>
                </button>
              )}
            </div>

            {accountTab === 'OVERVIEW' && (
              <>
                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 flex items-center gap-4">
                  <img
                    src={currentUser.avatar}
                    alt={currentUser.name}
                    className="w-14 h-14 rounded-full border-2 border-emerald-500 object-cover shrink-0 shadow-sm"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="text-[10px] uppercase tracking-wider font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full inline-block mb-1">
                      {currentUser.roleLabel}
                    </span>
                    <h4 className="font-bold text-slate-900 text-sm truncate">{currentUser.name}</h4>
                    <div className="text-xs text-slate-500 truncate flex items-center gap-1.5 mt-0.5">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{currentUser.email}</span>
                    </div>
                    {currentUser.phone && (
                      <div className="text-xs text-slate-500 truncate flex items-center gap-1.5 mt-0.5">
                        <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{currentUser.phone}</span>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-xs font-bold text-slate-700 block">Pindah Peran Cepat (Simulasi RBAC):</label>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {[
                      { role: 'SUPER_ADMIN' as UserRole, label: 'Super Admin' },
                      { role: 'TPS_MANAGER' as UserRole, label: 'Manager TPS 3R' },
                      { role: 'FIELD_COORDINATOR' as UserRole, label: 'Koor Lapangan' },
                      { role: 'COLLECTOR' as UserRole, label: 'Petugas Pengangkut' },
                      { role: 'TPS_OPERATOR' as UserRole, label: 'Operator TPS' },
                      { role: 'WASTE_BANK_OPERATOR' as UserRole, label: 'Operator Bank Sampah' },
                      { role: 'TREASURER' as UserRole, label: 'Bendahara KSM' },
                      { role: 'VILLAGE_ADMIN' as UserRole, label: 'Admin Desa' },
                      { role: 'CITIZEN' as UserRole, label: 'Warga (Nasabah)' },
                      { role: 'BUSINESS_PARTNER' as UserRole, label: 'Mitra Usaha B2B' },
                    ].map((item) => (
                      <button
                        key={item.role}
                        type="button"
                        onClick={() => {
                          switchRole(item.role);
                          setShowAuthModal(false);
                        }}
                        className={`p-2 rounded-xl border text-left cursor-pointer transition flex items-center justify-between ${
                          currentUser.role === item.role
                            ? 'border-emerald-500 bg-emerald-50/80 font-bold text-emerald-900 shadow-sm'
                            : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {currentUser.role === item.role && <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}

            {accountTab === 'EDIT_PROFILE' && (
              <div className="space-y-4 text-xs">
                {profileError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-2xl flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{profileError}</span>
                  </div>
                )}

                <form onSubmit={handleSaveProfile} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <User className="w-4 h-4 text-emerald-600" />
                    <span>Perbarui Informasi Profil</span>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Nama Lengkap:</label>
                    <input
                      type="text"
                      required
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl p-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Nomor HP / WhatsApp:</label>
                      <input
                        type="text"
                        value={profPhone}
                        onChange={(e) => setProfPhone(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Alamat:</label>
                      <input
                        type="text"
                        value={profAddress}
                        onChange={(e) => setProfAddress(e.target.value)}
                        placeholder="Alamat tempat tinggal"
                        className="w-full bg-white border border-slate-300 rounded-xl p-2"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer"
                  >
                    Simpan Profil
                  </button>
                </form>

                <form onSubmit={handleChangePassword} className="bg-slate-50 p-4 rounded-2xl border border-slate-200 space-y-3">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-amber-600" />
                    <span>Ubah Kata Sandi Akun</span>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 block mb-1">Kata Sandi Saat Ini:</label>
                    <input
                      type="password"
                      required
                      value={oldPwd}
                      onChange={(e) => setOldPwd(e.target.value)}
                      placeholder="Default demo: password123"
                      className="w-full bg-white border border-slate-300 rounded-xl p-2"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Kata Sandi Baru:</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPwd}
                        onChange={(e) => setNewPwd(e.target.value)}
                        placeholder="Min. 6 karakter"
                        className="w-full bg-white border border-slate-300 rounded-xl p-2"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 block mb-1">Ulangi Kata Sandi Baru:</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmNewPwd}
                        onChange={(e) => setConfirmNewPwd(e.target.value)}
                        className="w-full bg-white border border-slate-300 rounded-xl p-2"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl cursor-pointer"
                  >
                    Perbarui Kata Sandi
                  </button>
                </form>
              </div>
            )}

            {accountTab === 'USERS' && currentUser.role === 'SUPER_ADMIN' && (
              <div className="space-y-3 text-xs">
                <div className="flex items-center gap-2 text-slate-700 font-bold">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  <span>Manajemen Daftar Pengguna & Peran (Super Admin)</span>
                </div>

                <div className="space-y-2 max-h-72 overflow-y-auto custom-scroll pr-1">
                  {registeredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    return (
                      <div
                        key={u.id}
                        className="p-3 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {u.name} {isSelf && <span className="text-[10px] text-emerald-600">(Anda)</span>}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <select
                            value={u.role}
                            onChange={(e) => {
                              const res = updateUserRole(u.id, e.target.value as UserRole);
                              if (res.success) notifySuccess(`Peran ${u.name} berhasil diubah.`);
                            }}
                            className="bg-white border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-semibold"
                          >
                            <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                            <option value="TPS_MANAGER">TPS_MANAGER</option>
                            <option value="FIELD_COORDINATOR">FIELD_COORDINATOR</option>
                            <option value="COLLECTOR">COLLECTOR</option>
                            <option value="TPS_OPERATOR">TPS_OPERATOR</option>
                            <option value="WASTE_BANK_OPERATOR">WASTE_BANK_OPERATOR</option>
                            <option value="TREASURER">TREASURER</option>
                            <option value="VILLAGE_ADMIN">VILLAGE_ADMIN</option>
                            <option value="CITIZEN">CITIZEN</option>
                            <option value="BUSINESS_PARTNER">BUSINESS_PARTNER</option>
                          </select>

                          <button
                            type="button"
                            disabled={isSelf}
                            onClick={() => {
                              const res = deleteUser(u.id);
                              if (res.success) notifySuccess(`Pengguna ${u.name} telah dihapus.`);
                            }}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-30 rounded-lg cursor-pointer disabled:cursor-not-allowed"
                            title={isSelf ? 'Tidak dapat menghapus akun sendiri' : 'Hapus Pengguna'}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="pt-2 flex items-center justify-between border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  logout();
                  setAuthMode('LOGIN');
                }}
                className="px-4 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1.5 border border-rose-200 transition"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar (Logout)</span>
              </button>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer shadow-sm transition"
              >
                Tutup
              </button>
            </div>
          </div>
        ) : (
          <div>
            {/* Mode Switcher Tabs */}
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200 my-4 text-xs font-semibold">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('LOGIN');
                  setLoginError(null);
                  setRegError(null);
                }}
                className={`flex-1 py-2 text-center rounded-xl cursor-pointer transition ${
                  authMode === 'LOGIN' ? 'bg-white text-slate-900 font-bold shadow-sm' : 'text-slate-600'
                }`}
              >
                Masuk (Login)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('REGISTER');
                  setLoginError(null);
                  setRegError(null);
                }}
                className={`flex-1 py-2 text-center rounded-xl cursor-pointer transition ${
                  authMode === 'REGISTER' ? 'bg-white text-slate-900 font-bold shadow-sm' : 'text-slate-600'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            {authMode === 'LOGIN' && (
              <div className="space-y-4">
                {loginError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-2xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{loginError}</span>
                  </div>
                )}

                <form onSubmit={handleLoginSubmit} className="space-y-3 text-xs">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Alamat Email:</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="email"
                        required
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="Contoh: bambang.manager@tps3r.id"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Kata Sandi:</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Masukkan kata sandi (demo: password123)"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2.5 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs cursor-pointer shadow-md transition text-center mt-2"
                  >
                    Masuk ke Sistem
                  </button>
                </form>

                <div className="pt-3 border-t border-slate-200">
                  <span className="text-[11px] font-bold text-slate-500 block mb-2">
                    Atau Masuk Cepat Sebagai Akun Contoh:
                  </span>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => handleQuickLogin('bambang.manager@tps3r.id')}
                      className="p-2 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl text-left cursor-pointer transition"
                    >
                      <strong className="block text-slate-900">Bambang S.</strong>
                      <span className="text-[10px] text-slate-500">Ketua / Manager TPS</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogin('budi.santoso@tps3r.id')}
                      className="p-2 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl text-left cursor-pointer transition"
                    >
                      <strong className="block text-slate-900">Budi Santoso</strong>
                      <span className="text-[10px] text-slate-500">Driver Viar (Armada 01)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogin('siti.aminah@warga.id')}
                      className="p-2 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl text-left cursor-pointer transition"
                    >
                      <strong className="block text-slate-900">Ibu Siti Aminah</strong>
                      <span className="text-[10px] text-slate-500">Warga RT 02 (Nasabah)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickLogin('dewi.lestari@tps3r.id')}
                      className="p-2 bg-slate-50 hover:bg-emerald-50 border border-slate-200 hover:border-emerald-300 rounded-xl text-left cursor-pointer transition"
                    >
                      <strong className="block text-slate-900">Dewi Lestari</strong>
                      <span className="text-[10px] text-slate-500">Bank Sampah & Point</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {authMode === 'REGISTER' && (
              <form onSubmit={handleRegisterSubmit} className="space-y-3 text-xs">
                {regError && (
                  <div className="bg-rose-50 border border-rose-200 text-rose-800 p-3 rounded-2xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                    <span>{regError}</span>
                  </div>
                )}

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Nama Lengkap:</label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                    <input
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Contoh: Budi Prasetyo / Siti Rohmah"
                      className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs font-medium focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Alamat Email:</label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="email"
                        required
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="nama@email.com"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Nomor WhatsApp / HP:</label>
                    <div className="relative">
                      <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="tel"
                        value={regPhone}
                        onChange={(e) => setRegPhone(e.target.value)}
                        placeholder="0812-xxxx-xxxx"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Peran Akun (Role):</label>
                  <select
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as UserRole)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl p-2.5 text-xs font-semibold"
                  >
                    <option value="CITIZEN">Warga / Rumah Tangga (Pelanggan Iuran & Nasabah Bank Sampah)</option>
                    <option value="BUSINESS_PARTNER">Mitra Usaha Komersial (Resto / Cafe / Toko)</option>
                    <option value="COLLECTOR">Petugas Pengangkut / Driver Armada Viar</option>
                    <option value="WASTE_BANK_OPERATOR">Operator Kasir Bank Sampah</option>
                    <option value="TPS_OPERATOR">Operator Mesin & Timbang TPS</option>
                    <option value="TREASURER">Bendahara KSM TPS 3R</option>
                    <option value="VILLAGE_ADMIN">Perangkat Desa Sukamaju</option>
                  </select>
                </div>

                {(regRole === 'CITIZEN' || regRole === 'BUSINESS_PARTNER') && (
                  <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 text-[11px] block">
                      Data Alamat Penjemputan Sampah:
                    </span>
                    <input
                      type="text"
                      value={regAddress}
                      onChange={(e) => setRegAddress(e.target.value)}
                      placeholder="Alamat Rumah / Usaha (Contoh: Jl. Mawar No. 14)"
                      className="w-full bg-white border border-slate-300 rounded-xl p-2 text-xs font-medium"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[10px] text-slate-500 font-semibold block">RT:</label>
                        <select
                          value={regRt}
                          onChange={(e) => setRegRt(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-1.5 text-xs font-semibold"
                        >
                          <option value="01">RT 01</option>
                          <option value="02">RT 02</option>
                          <option value="03">RT 03</option>
                          <option value="04">RT 04</option>
                          <option value="05">RT 05</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-slate-500 font-semibold block">RW:</label>
                        <select
                          value={regRw}
                          onChange={(e) => setRegRw(e.target.value)}
                          className="w-full bg-white border border-slate-300 rounded-xl p-1.5 text-xs font-semibold"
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
                    <label className="font-bold text-slate-700 block mb-1">Kata Sandi:</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="password"
                        required
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Minimal 6 karakter"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs font-medium"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Ulangi Kata Sandi:</label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
                      <input
                        type="password"
                        required
                        value={regPasswordConfirm}
                        onChange={(e) => setRegPasswordConfirm(e.target.value)}
                        placeholder="Konfirmasi sandi"
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl pl-9 pr-3 py-2 text-xs font-medium"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex items-start gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="regAgree"
                    checked={regAgree}
                    onChange={(e) => setRegAgree(e.target.checked)}
                    className="mt-0.5 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                  />
                  <label htmlFor="regAgree" className="text-[11px] text-slate-600 cursor-pointer">
                    Saya berkomitmen memilah sampah organik dan anorganik dari sumber rumah/toko saya sesuai Peraturan Desa Sukamaju.
                  </label>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold rounded-xl text-xs cursor-pointer shadow-md transition text-center mt-2"
                >
                  Daftar & Masuk Sekarang
                </button>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
