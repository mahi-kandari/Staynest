import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Home as HomeIcon,
  IndianRupee,
  Minus,
  Plus,
  Trash2,
  UploadCloud,
  Users,
} from 'lucide-react';
import api from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES } from '../components/listings/CategoryFilter';
import LocationPicker from '../components/listings/LocationPicker';
import { formatINR } from '../utils/currency';
import {
  CANCELLATION_POLICIES,
  HOST_AMENITY_GROUPS,
  HOST_WIZARD_STEPS,
  emptyHostDraft,
  validateHostStep,
} from '../utils/hostWizard';

const PROPERTY_TYPES = ['Entire place', 'Private room', 'Shared room', 'Villa', 'Apartment', 'Cabin', 'Cottage'];

const inputClass =
  'w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-rose-500 focus:outline-none focus:ring-2 focus:ring-rose-500/20';
const labelClass = 'mb-2 block text-xs font-bold uppercase tracking-wider text-slate-700';

const Stepper = ({ label, hint, value, min = 0, max = 16, onChange }) => (
  <div className="flex items-center justify-between border-b border-slate-100 py-4 last:border-0">
    <div>
      <p className="text-base font-semibold text-slate-900">{label}</p>
      {hint && <p className="text-sm text-slate-500">{hint}</p>}
    </div>
    <div className="flex items-center gap-3">
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 text-slate-600 transition hover:border-slate-900 disabled:opacity-30"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className="w-6 text-center font-semibold">{value}</span>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={value >= max}
        onClick={() => onChange(value + 1)}
        className="flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 text-slate-600 transition hover:border-slate-900 disabled:opacity-30"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  </div>
);

// Become a Host: stepped listing flow. Guests list a
// place here; publishing their first listing promotes them to host
// (server-side, in the same transaction). Hosts reuse it to add more.
const CreateListingPage = () => {
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const isHost = ['host', 'admin'].includes(user?.role);
  const draftKey = user ? `staynest:host-draft:${user._id || user.id}` : null;

  const [phase, setPhase] = useState('intro'); // intro | wizard | success
  const [step, setStep] = useState(0);
  const [formData, setFormData] = useState(() => emptyHostDraft().formData);
  const [amenities, setAmenities] = useState([]);
  const [files, setFiles] = useState([]);
  const [error, setError] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [published, setPublished] = useState(null); // { listing, promoted }
  const [draftRestored, setDraftRestored] = useState(false);

  // Restore an autosaved draft (photos can't be stored — re-add them).
  useEffect(() => {
    if (!draftKey) return;
    try {
      const raw = localStorage.getItem(draftKey);
      if (!raw) return;
      const draft = JSON.parse(raw);
      if (draft.formData) setFormData((current) => ({ ...current, ...draft.formData }));
      if (Array.isArray(draft.amenities)) setAmenities(draft.amenities);
      if (Number.isInteger(draft.step)) {
        setStep(Math.min(Math.max(draft.step, 0), HOST_WIZARD_STEPS.length - 1));
      }
      setDraftRestored(true);
    } catch {
      localStorage.removeItem(draftKey);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  // Autosave the draft as they go.
  useEffect(() => {
    if (!draftKey || phase === 'success') return;
    localStorage.setItem(draftKey, JSON.stringify({ formData, amenities, step }));
  }, [draftKey, formData, amenities, step, phase]);

  const previews = useMemo(
    () => files.map((file) => ({ file, url: URL.createObjectURL(file) })),
    [files]
  );
  useEffect(() => () => previews.forEach(({ url }) => URL.revokeObjectURL(url)), [previews]);

  const setField = (name, value) => {
    setFormData((current) => ({ ...current, [name]: value }));
    setError('');
  };

  const toggleAmenity = (amenity) => {
    setAmenities((current) => (
      current.includes(amenity)
        ? current.filter((item) => item !== amenity)
        : [...current, amenity]
    ));
    setError('');
  };

  const addFiles = (event) => {
    const incoming = Array.from(event.target.files || []);
    setFiles((current) => [...current, ...incoming].slice(0, 6));
    event.target.value = '';
    setError('');
  };

  const currentStep = HOST_WIZARD_STEPS[step];
  const stepError = validateHostStep(currentStep.id, formData, amenities, files.length);

  const goNext = () => {
    if (stepError) {
      setError(stepError);
      return;
    }
    setError('');
    setStep((current) => Math.min(current + 1, HOST_WIZARD_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const goBack = () => {
    setError('');
    if (step === 0) {
      setPhase('intro');
      return;
    }
    setStep((current) => current - 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const publish = async () => {
    const reviewError = validateHostStep('review', formData, amenities, files.length);
    if (reviewError) {
      setError(reviewError);
      return;
    }
    setPublishing(true);
    setError('');
    try {
      const payload = new FormData();
      const ruleLines = [
        formData.petsAllowed ? 'Pets are welcome.' : 'No pets, please.',
        formData.smokingAllowed ? 'Smoking is allowed in outdoor areas.' : 'No smoking inside the home.',
        formData.partiesAllowed ? 'Small gatherings are welcome — please tell us first.' : 'No parties or events.',
        formData.houseRules?.trim(),
      ].filter(Boolean);
      Object.entries(formData).forEach(([key, value]) => {
        if (['houseRules', 'petsAllowed', 'smokingAllowed', 'partiesAllowed'].includes(key)) return;
        payload.append(key, value);
      });
      payload.append('houseRules', ruleLines.join('\n'));
      payload.append('amenities', JSON.stringify(amenities));
      files.forEach((file) => payload.append('images', file));

      const { data } = await api.post('/listings', payload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (!data.success) throw new Error(data.message || 'Could not publish your listing.');

      // Role promotion lands with the response — navbar and menus
      // switch to host mode immediately, no relogin.
      if (data.user) updateUser(data.user);
      else if (data.promotedToHost) updateUser({ role: 'host' });
      if (draftKey) localStorage.removeItem(draftKey);
      setPublished({ listing: data.data, promoted: Boolean(data.promotedToHost) });
      setPhase('success');
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to publish. Please check your details and try again.');
    } finally {
      setPublishing(false);
    }
  };

  // ---------- Success ----------
  if (phase === 'success' && published) {
    const { listing, promoted } = published;
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center sm:px-6">
        <img src="/emoji/house.webp" alt="" className="mx-auto h-24 w-24 object-contain" />
        <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-slate-900">
          {promoted ? "You're now a host 🎉" : 'Your listing is live 🎉'}
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">
          {promoted
            ? 'Your first place is published and your account is now a host account. Guests can find it on the homepage right away.'
            : 'Guests can find your new place on the homepage right away.'}
        </p>

        <div className="mx-auto mt-8 max-w-sm overflow-hidden rounded-3xl border border-slate-200 bg-white text-left shadow-sm">
          {listing.images?.[0] && (
            <img src={listing.images[0]} alt={listing.title} className="aspect-[20/19] w-full object-cover" />
          )}
          <div className="p-4">
            <p className="truncate font-semibold text-slate-900">{listing.title}</p>
            <p className="text-sm text-slate-500">
              {listing.location?.city}
              {listing.location?.state ? `, ${listing.location.state}` : ''}
            </p>
            <p className="mt-1 text-sm font-semibold text-slate-900">
              {formatINR(listing.price)}
              <span className="font-normal text-slate-500">/night</span>
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          <Link
            to={`/listings/${listing._id}`}
            className="rounded-full bg-rose-500 px-6 py-3 text-sm font-semibold text-white shadow-md shadow-rose-200 transition hover:bg-rose-600"
          >
            View listing
          </Link>
          <Link
            to="/manage-listings"
            className="rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            Manage my listings
          </Link>
        </div>
      </div>
    );
  }

  // ---------- Intro ----------
  if (phase === 'intro') {
    return (
      <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid items-center gap-10 md:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-rose-500">Hosting on Staynest</p>
            <h1 className="mt-2 text-4xl font-extrabold tracking-tight text-slate-900">
              {isHost ? 'List another place' : 'Become a Staynest host'}
            </h1>
            <p className="mt-3 text-slate-500">
              {isHost
                ? 'Add another stay for guests to discover — it takes a few minutes.'
                : 'Share your home, a spare room, or a getaway with travellers who describe trips in their own words — and get matched to the guests your place actually suits.'}
            </p>

            <div className="mt-8 space-y-5">
              {[
                {
                  icon: HomeIcon,
                  title: 'List your place',
                  text: 'Photos, amenities and price — a short guided flow, saved as you go.',
                },
                {
                  icon: Users,
                  title: 'Welcome guests who fit',
                  text: 'Trip Fit ranks your place for guests whose needs it matches — step-free for parents, quiet for slow weekends, workspace for workations.',
                },
                {
                  icon: IndianRupee,
                  title: 'Earn on your terms',
                  text: 'You set the nightly price and cancellation policy. Hosting starts the moment your first listing is published.',
                },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-4">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                    <Icon className="h-5 w-5" />
                  </span>
                  <div>
                    <p className="font-semibold text-slate-900">{title}</p>
                    <p className="text-sm text-slate-500">{text}</p>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPhase('wizard')}
              className="mt-10 inline-flex items-center gap-2 rounded-full bg-rose-500 px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-rose-200 transition hover:bg-rose-600"
            >
              {draftRestored ? 'Continue your listing' : 'Get started'}
              <ArrowRight className="h-4 w-4" />
            </button>
            {draftRestored && (
              <p className="mt-3 text-xs text-slate-500">
                We saved your draft from last time — photos will need re-adding.
              </p>
            )}
          </div>

          <div className="hidden md:block">
            <img
              src="/emoji/cabin.webp"
              alt=""
              className="mx-auto w-full max-w-md rounded-[2rem] object-contain"
            />
          </div>
        </div>
      </div>
    );
  }

  // ---------- Wizard ----------
  const priceNumber = Number(formData.price) || 0;

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      {/* Progress */}
      <div className="mb-8">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>Step {step + 1} of {HOST_WIZARD_STEPS.length} · {currentStep.label}</span>
          <span>{Math.round(((step + 1) / HOST_WIZARD_STEPS.length) * 100)}%</span>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div
            className="h-full rounded-full bg-rose-500 transition-all duration-500"
            style={{ width: `${((step + 1) / HOST_WIZARD_STEPS.length) * 100}%` }}
          />
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-600">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {currentStep.id === 'type' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">What kind of place is it?</h2>
          <p className="mt-1 text-sm text-slate-500">Pick the category guests would browse for it under.</p>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
            {CATEGORIES.filter((cat) => cat.id !== 'All').map((cat) => {
              const selected = formData.category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setField('category', cat.id)}
                  className={`rounded-3xl border p-4 text-left transition ${
                    selected
                      ? 'border-rose-500 bg-rose-50 ring-1 ring-rose-500'
                      : 'border-slate-200 bg-white hover:border-slate-400'
                  }`}
                >
                  <img src={cat.emoji} alt="" className="h-14 w-14 object-contain" />
                  <span className="mt-2 block text-sm font-semibold text-slate-900">{cat.label}</span>
                </button>
              );
            })}
          </div>
          <div className="mt-8">
            <p className={labelClass}>Guests will have</p>
            <div className="flex flex-wrap gap-2">
              {PROPERTY_TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setField('propertyType', type)}
                  className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                    formData.propertyType === type
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-300 text-slate-700 hover:border-slate-500'
                  }`}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {currentStep.id === 'location' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Where is your place?</h2>
          <p className="mt-1 text-sm text-slate-500">Search your address or drop the pin, like a delivery app. Guests see the city and approximate area — your exact address stays private until they book.</p>
          <div className="mt-6">
            <LocationPicker
              latitude={formData.latitude}
              longitude={formData.longitude}
              onPin={(patch) => {
                setFormData((current) => ({ ...current, ...patch }));
                setError('');
              }}
            />
          </div>
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass} htmlFor="host-city">City</label>
              <input
                id="host-city"
                className={inputClass}
                value={formData.city}
                onChange={(event) => setField('city', event.target.value)}
                placeholder="e.g. Manali"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="host-state">State</label>
              <input
                id="host-state"
                className={inputClass}
                value={formData.state}
                onChange={(event) => setField('state', event.target.value)}
                placeholder="e.g. Himachal Pradesh"
              />
            </div>
            <div className="sm:col-span-2">
              <label className={labelClass} htmlFor="host-address">Street address (optional)</label>
              <input
                id="host-address"
                className={inputClass}
                value={formData.address}
                onChange={(event) => setField('address', event.target.value)}
                placeholder="e.g. Old Manali Road, near the river"
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="host-country">Country</label>
              <input
                id="host-country"
                className={inputClass}
                value={formData.country}
                onChange={(event) => setField('country', event.target.value)}
                placeholder="India"
              />
            </div>
          </div>
        </section>
      )}

      {currentStep.id === 'basics' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">The basics</h2>
          <p className="mt-1 text-sm text-slate-500">How many guests can stay comfortably?</p>
          <div className="mt-4">
            <Stepper label="Guests" hint="Maximum who can stay" value={Number(formData.guests)} min={1} onChange={(v) => setField('guests', v)} />
            <Stepper label="Bedrooms" value={Number(formData.bedrooms)} min={0} onChange={(v) => setField('bedrooms', v)} />
            <Stepper label="Beds" value={Number(formData.beds)} min={1} onChange={(v) => setField('beds', v)} />
            <Stepper label="Bathrooms" value={Number(formData.bathrooms)} min={1} onChange={(v) => setField('bathrooms', v)} />
            <Stepper label="Identical rooms available" hint="Hotels: rooms guests can book at once. Entire place: leave at 1" value={Number(formData.totalRooms) || 1} min={1} onChange={(v) => setField('totalRooms', v)} />
          </div>
          <div className="mt-6 grid grid-cols-2 gap-4">
            <div>
              <label className={labelClass} htmlFor="host-checkin">Check-in from</label>
              <input
                id="host-checkin"
                type="time"
                className={inputClass}
                value={formData.checkInTime}
                onChange={(event) => setField('checkInTime', event.target.value)}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="host-checkout">Check-out by</label>
              <input
                id="host-checkout"
                type="time"
                className={inputClass}
                value={formData.checkOutTime}
                onChange={(event) => setField('checkOutTime', event.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {currentStep.id === 'amenities' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">What does your place offer?</h2>
          <p className="mt-1 text-sm text-slate-500">
            Tick only what's really there — Trip Fit matches guests to these, and honest ticks mean happy guests.
          </p>
          {HOST_AMENITY_GROUPS.map((group) => (
            <div key={group.label} className="mt-6">
              <p className={labelClass}>{group.label}</p>
              <div className="flex flex-wrap gap-2">
                {group.amenities.map((amenity) => {
                  const selected = amenities.includes(amenity);
                  return (
                    <button
                      key={amenity}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => toggleAmenity(amenity)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-semibold transition ${
                        selected
                          ? 'border-rose-500 bg-rose-50 text-rose-700'
                          : 'border-slate-300 text-slate-700 hover:border-slate-500'
                      }`}
                    >
                      {selected && <Check className="h-3.5 w-3.5" />}
                      {amenity}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      )}

      {currentStep.id === 'photos' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Add some photos</h2>
          <p className="mt-1 text-sm text-slate-500">
            3–6 photos. The first one is your cover — make it the view guests fall for.
          </p>
          <label className="relative mt-6 block cursor-pointer rounded-3xl border-2 border-dashed border-slate-200 p-8 text-center transition hover:border-rose-300">
            <input
              type="file"
              multiple
              accept="image/*"
              disabled={files.length >= 6}
              onChange={addFiles}
              className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            />
            <UploadCloud className="mx-auto h-9 w-9 text-slate-400" />
            <span className="mt-2 block text-sm font-semibold text-slate-700">
              Drag photos here or click to upload
            </span>
            <span className="text-xs text-slate-400">JPEG, PNG or WebP, up to 5MB each</span>
          </label>
          <p className={`mt-3 text-xs font-semibold ${files.length >= 3 ? 'text-emerald-600' : 'text-rose-500'}`}>
            {files.length}/6 photos{files.length < 3 ? ` · ${3 - files.length} more needed` : ''}
          </p>
          {previews.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {previews.map(({ url }, index) => (
                <div key={url} className="group relative overflow-hidden rounded-2xl border border-slate-200">
                  <img src={url} alt={`Listing photo ${index + 1}`} className="aspect-[4/3] w-full object-cover" />
                  {index === 0 && (
                    <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-900 shadow">
                      Cover photo
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={`Remove photo ${index + 1}`}
                    onClick={() => setFiles((current) => current.filter((_, i) => i !== index))}
                    className="absolute right-2 top-2 rounded-full bg-slate-900/80 p-1.5 text-white opacity-0 transition group-hover:opacity-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {currentStep.id === 'title' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Give it a title</h2>
          <p className="mt-1 text-sm text-slate-500">Short and specific beats grand — “Sunny cottage near Old Manali” tells a story.</p>
          <div className="mt-6">
            <label className={labelClass} htmlFor="host-title">Title</label>
            <input
              id="host-title"
              className={inputClass}
              value={formData.title}
              maxLength={80}
              onChange={(event) => setField('title', event.target.value)}
              placeholder="e.g. Sunny cottage near Old Manali"
            />
            <p className="mt-1 text-right text-xs text-slate-400">{formData.title.length}/80</p>
          </div>
          <div className="mt-2">
            <label className={labelClass} htmlFor="host-description">Description</label>
            <textarea
              id="host-description"
              className={inputClass}
              rows={6}
              maxLength={1200}
              value={formData.description}
              onChange={(event) => setField('description', event.target.value)}
              placeholder="What makes it special? The light, the quiet, the walk to the river, who it's perfect for…"
            />
            <div className="mt-1 flex justify-between text-xs text-slate-400">
              <span>Tip: mention stairs, noise and workspace honestly — Trip Fit guests thank you for it.</span>
              <span>{formData.description.length}/1200</span>
            </div>
          </div>
        </section>
      )}

      {currentStep.id === 'price' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Set your price</h2>
          <p className="mt-1 text-sm text-slate-500">Per night, before fees. You can change it any time.</p>
          <div className="mt-6 max-w-xs">
            <label className={labelClass} htmlFor="host-price">Price per night (₹)</label>
            <input
              id="host-price"
              type="number"
              min="1"
              className={inputClass}
              value={formData.price}
              onChange={(event) => setField('price', event.target.value)}
              placeholder="e.g. 2800"
            />
            {priceNumber > 0 && (
              <p className="mt-2 text-sm text-slate-500">
                At {formatINR(priceNumber)}/night, 10 booked nights ≈{' '}
                <span className="font-semibold text-slate-900">{formatINR(priceNumber * 10)}</span>{' '}
                before fees and taxes.
              </p>
            )}
          </div>

          <div className="mt-8">
            <p className={labelClass}>Cancellation policy</p>
            <div className="space-y-3">
              {CANCELLATION_POLICIES.map((policy) => {
                const selected = formData.cancellationPolicy === policy.text;
                return (
                  <button
                    key={policy.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setField('cancellationPolicy', policy.text)}
                    className={`w-full rounded-3xl border p-4 text-left transition ${
                      selected
                        ? 'border-rose-500 bg-rose-50 ring-1 ring-rose-500'
                        : 'border-slate-200 bg-white hover:border-slate-400'
                    }`}
                  >
                    <span className="flex items-center justify-between font-semibold text-slate-900">
                      {policy.label}
                      {selected && <Check className="h-4 w-4 text-rose-600" />}
                    </span>
                    <span className="mt-1 block text-sm text-slate-600">{policy.text}</span>
                    <span className="mt-1 block text-xs text-slate-400">{policy.blurb}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {currentStep.id === 'price' && (
        <section className="mt-10">
          <h3 className="text-lg font-bold text-slate-900">House rules</h3>
          <p className="mt-1 text-sm text-slate-500">Guests see these in &ldquo;Things to know&rdquo; before they book.</p>
          <div className="mt-4 space-y-3">
            {[
              ['petsAllowed', 'Pets allowed'],
              ['smokingAllowed', 'Smoking allowed (outdoors)'],
              ['partiesAllowed', 'Parties / events allowed'],
            ].map(([key, label]) => (
              <label key={key} className="flex cursor-pointer items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm font-medium text-slate-800">
                {label}
                <input
                  type="checkbox"
                  checked={Boolean(formData[key])}
                  onChange={(event) => setField(key, event.target.checked)}
                  className="h-5 w-5 accent-rose-500"
                />
              </label>
            ))}
          </div>
          <label className={`${labelClass} mt-6`} htmlFor="host-house-rules">Additional rules from you (optional)</label>
          <textarea
            id="host-house-rules"
            className={inputClass}
            rows={4}
            maxLength={2000}
            value={formData.houseRules || ''}
            onChange={(event) => setField('houseRules', event.target.value)}
            placeholder="e.g. Quiet hours after 10 pm. Please respect the neighbours and the garden."
          />
        </section>
      )}

      {currentStep.id === 'review' && (
        <section>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900">Review and publish</h2>
          <p className="mt-1 text-sm text-slate-500">
            {isHost
              ? 'One last look before your place goes live.'
              : 'One last look — publishing makes you a Staynest host.'}
          </p>
          <div className="mt-6 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm">
            {previews[0] && (
              <img src={previews[0].url} alt="" className="aspect-[16/7] w-full object-cover" />
            )}
            <div className="space-y-3 p-6 text-sm">
              <div>
                <p className="text-lg font-bold text-slate-900">{formData.title || 'Untitled stay'}</p>
                <p className="text-slate-500">
                  {formData.propertyType} · {formData.category} · {formData.city}
                  {formData.state ? `, ${formData.state}` : ''}, {formData.country} · 📍 pinned on map
                </p>
              </div>
              <p className="text-slate-600">{formData.description}</p>
              <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 sm:grid-cols-4">
                <span><strong>{formData.guests}</strong> guests</span>
                <span><strong>{formData.bedrooms}</strong> bedrooms</span>
                <span><strong>{formData.beds}</strong> beds</span>
                <span><strong>{formData.bathrooms}</strong> bathrooms</span>
              </div>
              <p className="border-t border-slate-100 pt-3 text-slate-600">
                {amenities.join(' · ') || 'No amenities selected'}
              </p>
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
                <span className="text-base font-bold text-slate-900">
                  {formatINR(priceNumber)}<span className="text-sm font-normal text-slate-500">/night</span>
                </span>
                <span className="text-xs text-slate-500">
                  Check-in {formData.checkInTime} · Check-out {formData.checkOutTime} · {files.length} photos
                </span>
              </div>
              <p className="text-xs text-slate-500">{formData.cancellationPolicy}</p>
            </div>
          </div>
        </section>
      )}

      {/* Footer nav */}
      <div className="mt-10 flex items-center justify-between border-t border-slate-100 pt-6">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>
        {currentStep.id === 'review' ? (
          <button
            type="button"
            disabled={publishing}
            onClick={publish}
            className="inline-flex items-center gap-2 rounded-full bg-rose-500 px-7 py-3.5 text-sm font-semibold text-white shadow-md shadow-rose-200 transition hover:bg-rose-600 disabled:opacity-50"
          >
            {publishing ? 'Publishing…' : isHost ? 'Publish listing' : 'Publish & become a host'}
          </button>
        ) : (
          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-2 rounded-full bg-slate-900 px-7 py-3.5 text-sm font-semibold text-white transition hover:bg-slate-800"
          >
            Next
            <ArrowRight className="h-4 w-4" />
          </button>
        )}
      </div>
      <p className="mt-4 text-center text-xs text-slate-400">
        Draft saved on this device as you go.
        {' '}
        <button type="button" onClick={() => navigate('/')} className="font-semibold text-slate-500 underline">
          Finish later
        </button>
      </p>
    </div>
  );
};

export default CreateListingPage;
