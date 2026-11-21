import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/axios';
import { CATEGORIES } from '../components/listings/CategoryFilter';
import {
  UploadCloud,
  Plus,
  Trash2,
  CheckCircle,
  AlertCircle,
  ArrowLeft,
  Wifi,
  CookingPot,
  Car,
  Wind,
  BriefcaseBusiness,
  Waves,
  Flame,
  Sofa,
  Heater,
  Gamepad2,
  Umbrella,
  Coffee,
  Footprints,
  Building2,
  Tv,
  WashingMachine,
  Utensils,
  LockKeyhole,
  Bike,
  Fish,
  Martini,
  ShipWheel,
  TreePine,
} from 'lucide-react';

const COMMON_AMENITIES = [
  'Wifi',
  'Kitchen',
  'Free parking',
  'Air conditioning',
  'Dedicated workspace',
  'Pool',
  'Hot tub',
  'EV charger',
  'Patio or balcony',
  'BBQ grill',
  'Indoor fireplace',
  'Beach access',
  'Bonfire area',
  'Outdoor seating',
  'Heating',
  'Board games',
  'Private deck',
  'Kitchenette',
  'Nature trails',
  'River views',
  'Coffee plantation views',
  'Fireplace',
  'Balcony',
  'Breakfast',
  'Hiking trails',
];

const AMENITY_ICONS = {
  Wifi,
  Kitchen: CookingPot,
  'Free parking': Car,
  'Air conditioning': Wind,
  'Dedicated workspace': BriefcaseBusiness,
  Pool: Waves,
  'Hot tub': Waves,
  'EV charger': Car,
  'Patio or balcony': Umbrella,
  'BBQ grill': Flame,
  'Indoor fireplace': Flame,
  'Beach access': Umbrella,
  'Bonfire area': Flame,
  'Outdoor seating': Sofa,
  Heating: Heater,
  'Board games': Gamepad2,
  'Private deck': Sofa,
  Kitchenette: CookingPot,
  'Nature trails': Footprints,
  'River views': Waves,
  'Coffee plantation views': TreePine,
  Fireplace: Flame,
  Balcony: Building2,
  Breakfast: Coffee,
  'Hiking trails': Footprints,
  'Smart TV': Tv,
  'Washing machine': WashingMachine,
  'Outdoor dining': Utensils,
  'Digital keypad': LockKeyhole,
  'Smart door lock': LockKeyhole,
  'Bicycle rental': Bike,
  Fishing: Fish,
  Bar: Martini,
  'Boat tours': ShipWheel,
};

const CreateListingPage = () => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    title: '',
    description: '',
    category: 'Trending',
    propertyType: 'Entire place',
    address: '',
    city: '',
    state: '',
    country: '',
    price: 150,
    guests: 4,
    bedrooms: 2,
    beds: 2,
    bathrooms: 2,
    checkInTime: '14:00',
    checkOutTime: '11:00',
  });

  const [selectedAmenities, setSelectedAmenities] = useState(['Wifi', 'Kitchen', 'Free parking']);
  const [imageUrl, setImageUrl] = useState('');
  const [images, setImages] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [filePreviews, setFilePreviews] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const imageCount = images.length + selectedFiles.length;

  useEffect(() => {
    const previews = selectedFiles.map((file) => URL.createObjectURL(file));
    setFilePreviews(previews);
    return () => previews.forEach((preview) => URL.revokeObjectURL(preview));
  }, [selectedFiles]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const toggleAmenity = (amenity) => {
    setSelectedAmenities((prev) =>
      prev.includes(amenity) ? prev.filter((a) => a !== amenity) : [...prev, amenity]
    );
  };

  const addImageUrl = () => {
    if (imageUrl.trim() && imageCount < 6) {
      setImages((prev) => [...prev, imageUrl.trim()]);
      setImageUrl('');
    }
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  const handleFileChange = (e) => {
    if (e.target.files) {
      const newFiles = Array.from(e.target.files);
      setSelectedFiles((currentFiles) => {
        const availableSlots = 6 - images.length - currentFiles.length;
        return [...currentFiles, ...newFiles].slice(0, currentFiles.length + Math.max(0, availableSlots));
      });
      e.target.value = '';
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (imageCount < 3 || imageCount > 6) {
      setError('Please add between 3 and 6 property photos.');
      return;
    }

    setLoading(true);

    try {
      // Use FormData if files were selected for Multer upload, or JSON
      const dataPayload = new FormData();
      Object.keys(formData).forEach((key) => {
        dataPayload.append(key, formData[key]);
      });
      dataPayload.append('amenities', JSON.stringify(selectedAmenities));

      // Append image URLs
      images.forEach((img) => {
        dataPayload.append('images', img);
      });

      // Append local file uploads
      selectedFiles.forEach((file) => {
        dataPayload.append('images', file);
      });

      const { data } = await api.post('/listings', dataPayload, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      if (data.success) {
        setSuccess(true);
        setTimeout(() => {
          navigate(`/listings/${data.data._id}`);
        }, 1500);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to create listing. Please check all fields.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <button
        onClick={() => navigate(-1)}
        className="flex items-center space-x-2 text-slate-500 hover:text-slate-900 transition mb-6 text-sm font-medium"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Back</span>
      </button>

      <div className="border-b border-slate-200 pb-5 mb-8">
        <h1 className="text-3xl font-extrabold text-slate-900">Airbnb your home</h1>
        <p className="text-slate-500 text-sm mt-1">
          List your space and welcome travellers from all over the world.
        </p>
      </div>

      {error && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-600 text-sm flex items-center space-x-2">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-700 text-sm flex items-center space-x-2">
          <CheckCircle className="w-5 h-5 shrink-0" />
          <span>Listing created successfully! Redirecting to your property...</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        {/* Step 1: Basic Information */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">1. Property Overview</h2>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Listing Title
            </label>
            <input
              type="text"
              name="title"
              value={formData.title}
              onChange={handleInputChange}
              placeholder="e.g. Luxurious Waterfront Villa with Private Infinity Pool"
              required
              className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
              Description
            </label>
            <textarea
              name="description"
              value={formData.description}
              onChange={handleInputChange}
              rows={4}
              placeholder="Describe what makes your space unique, the surroundings, and key attractions..."
              required
              className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500/20 focus:border-rose-500 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Category
              </label>
              <select
                name="category"
                value={formData.category}
                onChange={handleInputChange}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm bg-white"
              >
                {CATEGORIES.filter((c) => c.id !== 'All').map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Property Type
              </label>
              <select
                name="propertyType"
                value={formData.propertyType}
                onChange={handleInputChange}
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm bg-white"
              >
                <option value="Entire place">Entire place</option>
                <option value="Private room">Private room</option>
                <option value="Shared room">Shared room</option>
                <option value="Villa">Villa</option>
                <option value="Apartment">Apartment</option>
              </select>
            </div>
          </div>
        </div>

        {/* Step 2: Location */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">2. Location Details</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                City
              </label>
              <input
                type="text"
                name="city"
                value={formData.city}
                onChange={handleInputChange}
                placeholder="e.g. Zurich"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Country
              </label>
              <input
                type="text"
                name="country"
                value={formData.country}
                onChange={handleInputChange}
                placeholder="e.g. Switzerland"
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Street Address
              </label>
              <input
                type="text"
                name="address"
                value={formData.address}
                onChange={handleInputChange}
                placeholder="e.g. Limmatquai 4"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                State / Province
              </label>
              <input
                type="text"
                name="state"
                value={formData.state}
                onChange={handleInputChange}
                placeholder="e.g. Zurich Canton"
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Step 3: Capacity & Pricing */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">3. Capacity & Pricing</h2>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Price / Night (₹)
              </label>
              <input
                type="number"
                name="price"
                min="10"
                value={formData.price}
                onChange={handleInputChange}
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Check-in time
                <input
                  type="time"
                  name="checkInTime"
                  value={formData.checkInTime}
                  onChange={handleInputChange}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-rose-500 focus:outline-none"
                />
            </label>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                Check-out time
                <input
                  type="time"
                  name="checkOutTime"
                  value={formData.checkOutTime}
                  onChange={handleInputChange}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 text-sm focus:border-rose-500 focus:outline-none"
                />
            </label>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Guests Max
              </label>
              <input
                type="number"
                name="guests"
                min="1"
                value={formData.guests}
                onChange={handleInputChange}
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Bedrooms
              </label>
              <input
                type="number"
                name="bedrooms"
                min="1"
                value={formData.bedrooms}
                onChange={handleInputChange}
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                Bathrooms
              </label>
              <input
                type="number"
                name="bathrooms"
                min="1"
                value={formData.bathrooms}
                onChange={handleInputChange}
                required
                className="w-full px-4 py-3 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-rose-500 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Step 4: Amenities Selection */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-4">
          <h2 className="text-lg font-bold text-slate-900">4. Amenities Offered</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {COMMON_AMENITIES.map((amenity) => {
              const checked = selectedAmenities.includes(amenity);
              return (
                <button
                  type="button"
                  key={amenity}
                  onClick={() => toggleAmenity(amenity)}
                  className={`p-3 rounded-2xl border text-left text-xs font-semibold flex items-center justify-between transition cursor-pointer ${
                    checked
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 text-slate-700 hover:border-slate-400'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {React.createElement(AMENITY_ICONS[amenity] || CheckCircle, {
                      className: 'w-4 h-4 shrink-0',
                    })}
                    {amenity}
                  </span>
                  {checked && <CheckCircle className="w-4 h-4" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Step 5: Images & Upload */}
        <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-5">
          <h2 className="text-lg font-bold text-slate-900">5. Property Photos</h2>
          <p className="text-xs text-slate-500">
            Provide direct image URLs (Unsplash/online) or upload files from your device.
          </p>

          {/* Add image URL */}
          <div className="flex gap-2">
            <input
              type="url"
              placeholder="Paste image URL (e.g. https://images.unsplash.com/...)"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="flex-1 px-4 py-3 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <button
              type="button"
              onClick={addImageUrl}
              disabled={imageCount >= 6}
              className="px-5 py-3 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-sm font-semibold flex items-center space-x-1 transition cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>Add URL</span>
            </button>
          </div>

          {/* File Upload input */}
          <div className="border-2 border-dashed border-slate-200 rounded-2xl p-6 text-center hover:border-slate-400 transition cursor-pointer relative">
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={handleFileChange}
              disabled={imageCount >= 6}
              className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            />
            <UploadCloud className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <span className="text-xs font-semibold text-slate-700 block">
              Drag and drop or click to upload photos from device (Multer)
            </span>
            <span className="text-[10px] text-slate-400">Add 3–6 photos · JPEG, PNG, WebP up to 5MB</span>
          </div>

          {/* Selected File Previews */}
          {/* Image Previews */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
            {images.map((img, idx) => (
              <div key={idx} className="relative aspect-video rounded-xl overflow-hidden group border border-slate-200">
                <img src={img} alt={`Property preview ${idx}`} className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => removeImage(idx)}
                  className="absolute top-1 right-1 p-1 bg-red-600 text-white rounded-full opacity-0 group-hover:opacity-100 transition shadow"
                  aria-label="Remove image"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            {filePreviews.map((preview, idx) => (
              <div key={preview} className="relative aspect-video overflow-hidden rounded-xl border border-slate-200">
                <img src={preview} alt={`Uploaded property preview ${idx + 1}`} className="h-full w-full object-cover" />
              </div>
            ))}
          </div>
          <p className={`text-xs font-semibold ${imageCount >= 3 ? 'text-emerald-600' : 'text-rose-500'}`}>
            {imageCount}/6 photos selected {imageCount < 3 ? `(${3 - imageCount} more required)` : ''}
          </p>
        </div>

        {/* Submit */}
        <div className="flex justify-end space-x-4 pt-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="px-6 py-3 border border-slate-300 rounded-xl font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer text-sm"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={loading}
            className="px-8 py-3 bg-rose-500 hover:bg-rose-600 text-white font-semibold rounded-xl shadow-lg shadow-rose-500/25 transition cursor-pointer disabled:opacity-50 text-sm"
          >
            {loading ? 'Creating Listing...' : 'Publish Listing'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateListingPage;
