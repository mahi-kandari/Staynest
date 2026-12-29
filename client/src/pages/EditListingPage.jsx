import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import { COMMON_AMENITIES } from '../utils/amenities';
import LocationPicker from '../components/listings/LocationPicker';
import { isValidCoordinatePair } from '../utils/locationPicker';

const EditListingPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [form, setForm] = useState(null);
  const [amenities, setAmenities] = useState([]);
  const [images, setImages] = useState([]);
  const [newFiles, setNewFiles] = useState([]);
  const [status, setStatus] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get(`/listings/${id}`)
      .then(({ data }) => {
        const listing = data.data;
        setForm({
          title: listing.title,
          description: listing.description,
          price: listing.price,
          guests: listing.guests,
          bedrooms: listing.bedrooms,
          totalRooms: listing.totalRooms || 1,
          beds: listing.beds,
          bathrooms: listing.bathrooms,
          address: listing.location?.address || '',
          latitude: listing.latitude ?? '',
          longitude: listing.longitude ?? '',
          city: listing.location?.city || '',
          state: listing.location?.state || '',
          country: listing.location?.country || '',
          checkInTime: listing.checkInTime || '14:00',
          checkOutTime: listing.checkOutTime || '11:00',
          houseRules: listing.houseRules || '',
        });
        setAmenities(listing.amenities || []);
        setImages(listing.images || []);
      })
      .catch(() => setStatus('Unable to load this listing.'));
  }, [id]);

  if (!form) return <main className="mx-auto max-w-3xl px-4 py-16 text-center text-slate-500">{status || 'Loading listing...'}</main>;

  const updateField = (event) => setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  const toggleAmenity = (amenity) => {
    setAmenities((current) => current.includes(amenity)
      ? current.filter((value) => value !== amenity)
      : [...current, amenity]);
  };
  const removeImage = (index) => setImages((current) => current.filter((_, imageIndex) => imageIndex !== index));

  const saveChanges = async (event) => {
    event.preventDefault();
    if (!isValidCoordinatePair(form.latitude, form.longitude)) {
      setStatus('Pin your place on the map so guests can find the area.');
      return;
    }
    if (images.length + newFiles.length < 3 || images.length + newFiles.length > 6) {
      setStatus('A listing must have between 3 and 6 photos.');
      return;
    }
    setSaving(true);
    setStatus('');
    try {
      const payload = new FormData();
      Object.entries(form).forEach(([key, value]) => payload.append(key, value));
      payload.append('amenities', JSON.stringify(amenities));
      images.forEach((image) => payload.append('images', image));
      newFiles.forEach((file) => payload.append('images', file));
      const { data } = await api.put(`/listings/${id}`, payload, { headers: { 'Content-Type': 'multipart/form-data' } });
      if (data.success) navigate(`/listings/${id}`);
    } catch (error) {
      setStatus(error.response?.data?.message || 'Unable to save listing changes.');
    } finally {
      setSaving(false);
    }
  };

  const fields = [
    ['title', 'Title', 'text'], ['price', 'Price per night (₹)', 'number'],
    ['guests', 'Maximum guests', 'number'], ['bedrooms', 'Bedrooms', 'number'],
    ['beds', 'Beds', 'number'], ['bathrooms', 'Bathrooms', 'number'],
    ['totalRooms', 'Identical rooms available (hotels; entire place = 1)', 'number'],
    ['address', 'Address', 'text'], ['city', 'City', 'text'],
    ['state', 'State', 'text'], ['country', 'Country', 'text'],
    ['checkInTime', 'Check-in time', 'time'], ['checkOutTime', 'Check-out time', 'time'],
  ];
  const amenityOptions = [...new Set([...COMMON_AMENITIES, ...amenities])];

  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="mb-2 text-3xl font-bold text-slate-900">Edit listing</h1>
      <p className="mb-8 text-slate-500">Update your property details and save the changes.</p>
      <form onSubmit={saveChanges} className="space-y-6 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          {fields.map(([name, label, type]) => (
            <label key={name} className="text-sm font-semibold text-slate-700">
              {label}
              <input name={name} type={type} min={type === 'number' ? 1 : undefined} value={form[name]} onChange={updateField} required className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-rose-500" />
            </label>
          ))}
        </div>
        <section>
          <h2 className="mb-1 text-sm font-bold text-slate-800">Location pin</h2>
          <p className="mb-3 text-xs text-slate-500">
            Search your address or drag the pin to your exact spot. Guests only see the approximate area until they book.
            {isValidCoordinatePair(form.latitude, form.longitude) ? '' : ' This listing has no pin yet — please add one.'}
          </p>
          <LocationPicker
            latitude={form.latitude}
            longitude={form.longitude}
            onPin={(patch) => setForm((current) => ({ ...current, ...patch }))}
          />
        </section>
        <label className="block text-sm font-semibold text-slate-700">
          Description
          <textarea name="description" rows="5" value={form.description} onChange={updateField} required className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-rose-500" />
        </label>
        <label className="block text-sm font-semibold text-slate-700">
          House rules
          <textarea name="houseRules" rows="4" maxLength={4000} value={form.houseRules} onChange={updateField} placeholder="No smoking inside. No parties or events. Quiet hours after 10 pm." className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 font-normal outline-none focus:border-rose-500" />
          <span className="mt-1 block text-xs font-normal text-slate-500">Shown to guests in &ldquo;Things to know&rdquo; on your listing page.</span>
        </label>
        <section>
          <h2 className="mb-1 text-sm font-bold text-slate-800">Amenities and accessibility</h2>
          <p className="mb-3 text-xs text-slate-500">
            Select only features confirmed for this property; guests use them to compare stays.
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {amenityOptions.map((amenity) => (
              <label key={amenity} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={amenities.includes(amenity)}
                  onChange={() => toggleAmenity(amenity)}
                  className="h-4 w-4 accent-rose-500"
                />
                {amenity}
              </label>
            ))}
          </div>
        </section>
        <div>
          <p className="mb-3 text-sm font-semibold text-slate-700">Photos (3–6)</p>
          <input type="file" accept="image/*" multiple onChange={(event) => setNewFiles(Array.from(event.target.files).slice(0, 6 - images.length))} />
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((image, index) => (
              <div key={`${image}-${index}`} className="relative aspect-video overflow-hidden rounded-xl">
                <img src={image} alt="" className="h-full w-full object-cover" />
                <button type="button" onClick={() => removeImage(index)} className="absolute right-1 top-1 rounded-full bg-rose-500 px-2 py-1 text-xs text-white">Remove</button>
              </div>
            ))}
          </div>
        </div>
        {status && <p className="text-sm text-rose-600">{status}</p>}
        <div className="flex justify-end gap-3">
          <button type="button" onClick={() => navigate(-1)} className="rounded-full border border-slate-300 px-5 py-3 font-semibold text-slate-700">Cancel</button>
          <button disabled={saving} className="rounded-full bg-rose-500 px-6 py-3 font-semibold text-white disabled:opacity-50">{saving ? 'Saving...' : 'Save changes'}</button>
        </div>
      </form>
    </main>
  );
};

export default EditListingPage;
