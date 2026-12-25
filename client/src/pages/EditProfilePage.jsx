import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Camera, CheckCircle2 } from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import UserAvatar from '../components/common/UserAvatar';

// Edit profile, settings-style: a quiet left nav (Public profile /
// Account) beside one clean form. Saving updates AuthContext so the
// navbar initial/photo change immediately, then returns to the
// public profile.
const EditProfilePage = () => {
  const { user, updateUser } = useAuth();
  const navigate = useNavigate();
  const fileRef = useRef(null);
  // ProtectedRoute waits for auth, so the user is present on mount.
  const [form, setForm] = useState(() => ({
    name: user?.name || '',
    bio: user?.bio || '',
    location: user?.location || '',
    languages: user?.languages || '',
    work: user?.work || '',
    phone: user?.phone || '',
    password: '',
  }));
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  const updateField = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
    setError('');
  };

  const pickAvatar = (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Profile photo must be a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile photo must be 5 MB or smaller.');
      return;
    }
    setError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) {
      setError('Name is required.');
      return;
    }
    if (form.password && form.password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    setSaving(true);
    setError('');
    setStatus('');
    try {
      const payload = new FormData();
      ['name', 'bio', 'location', 'languages', 'work', 'phone'].forEach((field) => {
        payload.append(field, form[field]);
      });
      if (form.password) payload.append('password', form.password);
      if (avatarFile) payload.append('avatar', avatarFile);
      const { data } = await api.put('/auth/profile', payload);
      updateUser(data.data);
      setStatus('Profile updated.');
      navigate(`/users/${data.data._id}`, { state: { profileUpdated: true } });
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to update your profile.');
    } finally {
      setSaving(false);
    }
  };

  const inputClass = 'w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-[15px] text-slate-900 outline-none transition focus:border-rose-500 focus:ring-2 focus:ring-rose-100';
  const labelClass = 'mb-1.5 block text-sm font-semibold text-slate-800';
  const hintClass = 'mt-1.5 text-xs leading-relaxed text-slate-500';

  return (
    <main className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">Edit profile</h1>
          <p className="mt-1 text-slate-500">This is how guests and hosts see you on Staynest.</p>
        </div>
        {user && (
          <Link
            to={`/users/${user._id}`}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-slate-900"
          >
            View public profile
          </Link>
        )}
      </div>

      <div className="mt-8 grid gap-10 md:grid-cols-[200px_minmax(0,1fr)]">
        {/* Settings nav */}
        <nav aria-label="Profile settings" className="md:sticky md:top-24 md:self-start">
          <ul className="flex gap-2 md:flex-col md:gap-1">
            <li>
              <a
                href="#public-profile"
                className="block rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700"
              >
                Public profile
              </a>
            </li>
            <li>
              <a
                href="#account"
                className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100"
              >
                Account
              </a>
            </li>
          </ul>
        </nav>

        <form onSubmit={handleSubmit} className="min-w-0">
          <section id="public-profile" aria-label="Public profile" className="scroll-mt-24">
            <h2 className="text-xl font-bold text-slate-900">Public profile</h2>
            <div className="mt-5 space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              {/* Photo */}
              <div className="flex items-center gap-5">
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt="New profile photo preview"
                    className="h-20 w-20 shrink-0 rounded-full object-cover"
                  />
                ) : (
                  <UserAvatar name={form.name || user?.name} avatar={user?.avatar} seed={user?._id} className="h-20 w-20 text-3xl font-bold" />
                )}
                <div>
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800 transition hover:border-slate-900"
                  >
                    <Camera className="h-4 w-4" /> {avatarFile ? 'Choose a different photo' : 'Upload photo'}
                  </button>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={pickAvatar}
                    aria-label="Upload profile photo"
                  />
                  <p className={hintClass}>
                    JPEG, PNG or WebP, up to 5 MB. Without a photo, your initial is shown.
                  </p>
                </div>
              </div>

              <div>
                <label htmlFor="profile-name" className={labelClass}>Name</label>
                <input
                  id="profile-name"
                  name="name"
                  value={form.name}
                  onChange={updateField}
                  required
                  maxLength={80}
                  className={inputClass}
                />
              </div>

              <div>
                <label htmlFor="profile-bio" className={labelClass}>Bio</label>
                <textarea
                  id="profile-bio"
                  name="bio"
                  value={form.bio}
                  onChange={updateField}
                  rows={4}
                  maxLength={500}
                  placeholder="A few lines about yourself — where you host, what you love, how you travel."
                  className={`${inputClass} resize-y`}
                />
                <p className={`${hintClass} text-right`}>{form.bio.length} / 500</p>
              </div>

              <div className="grid gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="profile-location" className={labelClass}>Lives in</label>
                  <input
                    id="profile-location"
                    name="location"
                    value={form.location}
                    onChange={updateField}
                    maxLength={120}
                    placeholder="Haldwani, Uttarakhand"
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="profile-languages" className={labelClass}>Languages</label>
                  <input
                    id="profile-languages"
                    name="languages"
                    value={form.languages}
                    onChange={updateField}
                    maxLength={120}
                    placeholder="Hindi, English"
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profile-work" className={labelClass}>Work</label>
                <input
                  id="profile-work"
                  name="work"
                  value={form.work}
                  onChange={updateField}
                  maxLength={120}
                  placeholder="Teacher, designer, homestay host…"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <section id="account" aria-label="Account" className="mt-10 scroll-mt-24">
            <h2 className="text-xl font-bold text-slate-900">Account</h2>
            <div className="mt-5 space-y-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <div>
                <label htmlFor="profile-email" className={labelClass}>Email</label>
                <input
                  id="profile-email"
                  type="email"
                  value={user?.email || ''}
                  readOnly
                  className={`${inputClass} bg-slate-50 text-slate-500`}
                />
                <p className={hintClass}>Your login email. It is never shown on your public profile.</p>
              </div>

              <div>
                <label htmlFor="profile-phone" className={labelClass}>Phone</label>
                <input
                  id="profile-phone"
                  name="phone"
                  type="tel"
                  value={form.phone}
                  onChange={updateField}
                  maxLength={20}
                  placeholder="+91 …"
                  className={inputClass}
                />
                <p className={hintClass}>Private — only you can see this. It is not shown publicly.</p>
              </div>

              <div>
                <label htmlFor="profile-password" className={labelClass}>New password</label>
                <input
                  id="profile-password"
                  name="password"
                  type="password"
                  value={form.password}
                  onChange={updateField}
                  minLength={6}
                  placeholder="Leave blank to keep your current password"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {error && (
            <p role="alert" className="mt-6 rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
              {error}
            </p>
          )}
          {status && (
            <p className="mt-6 flex items-center gap-2 rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-700">
              <CheckCircle2 className="h-4 w-4" /> {status}
            </p>
          )}

          <div className="mt-8 flex items-center gap-3 border-t border-slate-200 pt-6">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-rose-500 px-6 py-3 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
            {user && (
              <Link
                to={`/users/${user._id}`}
                className="rounded-xl px-4 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
              >
                Cancel
              </Link>
            )}
          </div>
        </form>
      </div>
    </main>
  );
};

export default EditProfilePage;
