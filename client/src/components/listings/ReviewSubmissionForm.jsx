import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, LoaderCircle, Star, Upload, X } from 'lucide-react';
import api from '../../api/axios';

const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const CATEGORY_RATINGS = [
  ['cleanliness', 'Cleanliness'],
  ['checkin', 'Check-in'],
  ['communication', 'Communication'],
  ['location', 'Location'],
  ['valueRating', 'Value'],
];

const StarRating = ({ label, value, onChange, size = 'h-7 w-7', showValue = true }) => (
  <div className="flex items-center gap-1" role="group" aria-label={label}>
    {[1, 2, 3, 4, 5].map((star) => (
      <button
        key={star}
        type="button"
        aria-pressed={value === star}
        aria-label={`${label}: ${star} star${star === 1 ? '' : 's'}`}
        onClick={() => onChange(star)}
        className="rounded p-1 text-amber-500 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-400"
      >
        <Star className={`${size} ${star <= value ? 'fill-current' : ''}`} />
      </button>
    ))}
    {showValue && (
      <span className="ml-2 text-sm text-slate-600">{value ? `${value} out of 5` : 'Choose a rating'}</span>
    )}
  </div>
);

// Two sections in one submission: review the stay, then review the
// host. mode='host' is for guests who already reviewed the stay.
const ReviewSubmissionForm = ({
  listingId, bookingId, hostName = 'your host', mode = 'both', onSubmitted, onCancel,
}) => {
  const hostFirstName = String(hostName).split(' ')[0];
  const [rating, setRating] = useState(0);
  const [categoryRatings, setCategoryRatings] = useState({});
  const [comment, setComment] = useState('');
  const [hostRating, setHostRating] = useState(0);
  const [communication, setCommunication] = useState(0);
  const [hospitality, setHospitality] = useState(0);
  const [accuracy, setAccuracy] = useState(0);
  const [hostComment, setHostComment] = useState('');
  const [staySubmitted, setStaySubmitted] = useState(mode === 'host');
  const [photos, setPhotos] = useState([]);
  const [photoPreviews, setPhotoPreviews] = useState([]);
  const [photoError, setPhotoError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const previewUrls = useRef(new Set());

  useEffect(() => () => {
    for (const preview of previewUrls.current) URL.revokeObjectURL(preview);
    previewUrls.current.clear();
  }, []);

  const handlePhotoSelection = (event) => {
    const selected = Array.from(event.target.files || []);
    const availableSlots = MAX_PHOTOS - photos.length;
    const accepted = [];
    let issue = '';

    for (const file of selected) {
      if (!ACCEPTED_PHOTO_TYPES.has(file.type)) {
        issue = 'Choose JPEG, PNG, or WebP photos.';
      } else if (file.size > MAX_PHOTO_BYTES) {
        issue = 'Each photo must be 5 MB or smaller.';
      } else if (accepted.length < availableSlots) {
        accepted.push(file);
      } else {
        issue = `You can add up to ${MAX_PHOTOS} photos.`;
      }
    }

    const newPreviews = accepted.map((photo) => URL.createObjectURL(photo));
    newPreviews.forEach((preview) => previewUrls.current.add(preview));
    setPhotos((current) => [...current, ...accepted]);
    setPhotoPreviews((current) => [...current, ...newPreviews]);
    setPhotoError(issue);
    event.target.value = '';
  };

  const removePhoto = (index) => {
    const preview = photoPreviews[index];
    if (preview) {
      URL.revokeObjectURL(preview);
      previewUrls.current.delete(preview);
    }
    setPhotos((current) => current.filter((_, photoIndex) => photoIndex !== index));
    setPhotoPreviews((current) => current.filter((_, photoIndex) => photoIndex !== index));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitError('');
    if (!staySubmitted && (rating < 1 || rating > 5)) {
      setSubmitError('Choose a star rating for your stay before submitting.');
      return;
    }
    if (hostRating < 1 || hostRating > 5) {
      setSubmitError(`Choose a star rating for ${hostFirstName} before submitting.`);
      return;
    }

    setSubmitting(true);
    try {
      let stayResult = null;
      if (!staySubmitted) {
        const formData = new FormData();
        formData.append('bookingId', bookingId);
        formData.append('rating', String(rating));
        for (const [field] of CATEGORY_RATINGS) {
          if (categoryRatings[field]) formData.append(field, String(categoryRatings[field]));
        }
        formData.append('comment', comment);
        photos.forEach((photo) => formData.append('photos', photo));
        const { data } = await api.post(`/listings/${listingId}/reviews`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        stayResult = data.data;
        setStaySubmitted(true);
      }
      const { data: hostData } = await api.post('/reviews/host', {
        bookingId,
        rating: hostRating,
        ...(communication ? { communication } : {}),
        ...(hospitality ? { hospitality } : {}),
        ...(accuracy ? { accuracy } : {}),
        comment: hostComment,
      });
      onSubmitted({ stay: stayResult, host: hostData.data });
    } catch (error) {
      setSubmitError(
        error.response?.data?.message
        || (staySubmitted
          ? 'Your stay review is saved, but the host review could not be submitted. Try again.'
          : 'Could not submit your review.'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-6 rounded-2xl border border-slate-200 bg-white p-4">
      {!staySubmitted && (
        <>
          <h3 className="text-base font-bold text-slate-900">Review your stay</h3>
          <fieldset>
            <legend className="text-sm font-medium text-slate-700">Your rating</legend>
            <div className="mt-1">
              <StarRating label="Stay rating" value={rating} onChange={setRating} />
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-medium text-slate-700">
              Rate the details <span className="font-normal text-slate-500">(optional)</span>
            </legend>
            <div className="mt-2 grid gap-x-6 gap-y-2 sm:grid-cols-2">
              {CATEGORY_RATINGS.map(([field, label]) => (
                <div key={field} className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-700">{label}</span>
                  <StarRating
                    label={label}
                    value={categoryRatings[field] || 0}
                    onChange={(value) => setCategoryRatings((current) => ({ ...current, [field]: value }))}
                    size="h-5 w-5"
                    showValue={false}
                  />
                </div>
              ))}
            </div>
          </fieldset>

      <label className="block text-sm font-medium text-slate-700">
        Your review <span className="font-normal text-slate-500">(optional)</span>
        <textarea
          value={comment}
          onChange={(event) => setComment(event.target.value)}
          maxLength={2000}
          rows={4}
          placeholder="What should future guests know about their stay?"
          className="mt-1 block w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-100"
        />
        <span className="mt-1 block text-right text-xs text-slate-500">{comment.length}/2000</span>
      </label>

      <div>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-slate-700">Add photos <span className="font-normal text-slate-500">(optional, up to 6)</span></span>
          <span className="text-xs text-slate-500">{photos.length}/{MAX_PHOTOS}</span>
        </div>
        <label
          htmlFor={`review-photos-${bookingId}`}
          className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <Upload className="h-4 w-4" />
          Choose photos
        </label>
        <input
          id={`review-photos-${bookingId}`}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={handlePhotoSelection}
          disabled={photos.length >= MAX_PHOTOS}
          className="sr-only"
        />
        <p className="mt-1 text-xs text-slate-500">JPEG, PNG, or WebP; up to 5 MB each.</p>
        {photoError && <p role="alert" className="mt-1 text-sm text-rose-700">{photoError}</p>}
        {photoPreviews.length > 0 && (
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {photoPreviews.map((preview, index) => (
              <div key={preview} className="relative aspect-square overflow-hidden rounded-xl border border-slate-200">
                <img src={preview} alt={`Review upload preview ${index + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label={`Remove photo ${index + 1}`}
                  onClick={() => removePhoto(index)}
                  className="absolute right-1 top-1 rounded-full bg-white/90 p-1 text-slate-700 shadow hover:bg-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

        </>
      )}

      <section className={staySubmitted ? '' : 'border-t border-slate-200 pt-5'}>
        <h3 className="text-base font-bold text-slate-900">Review your host</h3>
        <p className="mt-1 text-sm text-slate-500">
          How was {hostFirstName} as a host? This is shown on their host profile.
        </p>
        <fieldset className="mt-3">
          <legend className="text-sm font-medium text-slate-700">Overall host rating</legend>
          <div className="mt-1">
            <StarRating label="Host rating" value={hostRating} onChange={setHostRating} />
          </div>
        </fieldset>
        <div className="mt-4 space-y-3">
          {[
            ['Communication', communication, setCommunication],
            ['Hospitality', hospitality, setHospitality],
            ['Accuracy of the listing', accuracy, setAccuracy],
          ].map(([label, value, setter]) => (
            <div key={label} className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-slate-700">
                {label} <span className="font-normal text-slate-400">(optional)</span>
              </span>
              <StarRating label={label} value={value} onChange={setter} size="h-5 w-5" />
            </div>
          ))}
        </div>
        <label className="mt-4 block text-sm font-medium text-slate-700">
          About {hostFirstName} <span className="font-normal text-slate-500">(optional)</span>
          <textarea
            value={hostComment}
            onChange={(event) => setHostComment(event.target.value)}
            maxLength={2000}
            rows={3}
            placeholder={`What should future guests know about ${hostFirstName}?`}
            className="mt-1 block w-full resize-y rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-800 outline-none focus:border-slate-500 focus:ring-2 focus:ring-slate-100"
          />
          <span className="mt-1 block text-right text-xs text-slate-500">{hostComment.length}/2000</span>
        </label>
      </section>

      {submitError && (
        <p role="alert" className="flex items-center gap-2 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {submitError}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting || hostRating < 1 || (!staySubmitted && rating < 1)}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {submitting ? 'Submitting…' : mode === 'host' ? 'Submit host review' : 'Submit reviews'}
        </button>
        <button
          type="button"
          onClick={onCancel}
          disabled={submitting}
          className="rounded-xl border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          Cancel
        </button>
      </div>
    </form>
  );
};

export default ReviewSubmissionForm;
