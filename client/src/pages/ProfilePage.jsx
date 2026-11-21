import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import api from '../api/axios';

const ProfilePage = () => {
  const { user, updateUser } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || '', email: user?.email || '', phone: user?.phone || '',
    bio: user?.bio || '', password: '',
  });
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setStatus('');
    try {
      const payload = { ...form };
      if (!payload.password) delete payload.password;
      const { data } = await api.put('/auth/profile', payload);
      updateUser(data.data);
      setForm((current) => ({ ...current, ...data.data, password: '' }));
      setStatus('Profile updated successfully.');
    } catch (error) {
      setStatus(error.response?.data?.message || 'Unable to update your profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold text-slate-900">Profile settings</h1>
      <p className="mt-2 mb-8 text-slate-500">Update your account details and password.</p>
      <form onSubmit={handleSubmit} className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        {[
          ['name', 'Name', 'text'],
          ['email', 'Email', 'email'],
          ['phone', 'Phone', 'tel'],
        ].map(([name, label, type]) => (
          <label key={name} className="block">
            <span className="mb-2 block text-sm font-semibold text-slate-700">{label}</span>
            <input name={name} type={type} value={form[name]} onChange={updateField} required={name !== 'phone'} className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-rose-500" />
          </label>
        ))}
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-slate-700">Bio</span>
          <textarea name="bio" value={form.bio} onChange={updateField} rows="3" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-rose-500" />
        </label>
        <label className="block">
          <span className="mb-2 block text-sm font-semibold text-slate-700">New password</span>
          <input name="password" type="password" value={form.password} onChange={updateField} minLength="6" placeholder="Leave blank to keep current password" className="w-full rounded-xl border border-slate-300 px-4 py-3 outline-none focus:border-rose-500" />
        </label>
        {status && <p className="text-sm text-slate-600">{status}</p>}
        <button disabled={saving} className="rounded-full bg-rose-500 px-6 py-3 font-semibold text-white hover:bg-rose-600 disabled:opacity-50">
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </form>
    </main>
  );
};

export default ProfilePage;
