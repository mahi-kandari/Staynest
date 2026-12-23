import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, LoaderCircle, Star, Upload, X } from 'lucide-react';
import api from '../../api/axios';

const MAX_PHOTOS = 6;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const ACCEPTED_PHOTO_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

const ReviewSubmissionForm = ({ listingId, bookingId, onSubmitted, onCancel }) => {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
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
    if (rating < 1 || rating > 5) {
      setSubmitError('Choose a star rating before submitting.');
      return;
    }

    const formData = new FormData();
    formData.append('bookingId', bookingId);
    formData.append('rating', String(rating));
    formData.append('comment', comment);
    photos.forEach((photo) => formData.append('photos', photo));

    setSubmitting(true);
    try {
      const { data } = await api.post(`/listings/${listingId}/reviews`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onSubmitted(data.data);
    } catch (error) {
      setSubmitError(error.response?.data?.message || 'Could not submit your review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <fieldset>
        <legend className="text-sm font-medium text-slate-700">Your rating</legend>
        <div className="mt-1 flex items-center gap-1" role="group" aria-label="Star rating">
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              aria-pressed={rating === value}
              aria-label={`${value} star${value === 1 ? '' : 's'}`}
              onClick={() => setRating(value)}
              className="rounded p-1 text-amber-500 transition hover:scale-110 focus:outline-none focus:ring-2 focus:ring-amber-400"
            >
              <Star className={`h-7 w-7 ${value <= rating ? 'fill-current' : ''}`} />
            </button>
          ))}
          <span className="ml-2 text-sm text-slate-600">{rating ? `${rating} out of 5` : 'Choose a rating'}</span>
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

      {submitError && (
        <p role="alert" className="flex items-center gap-2 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {submitError}
        </p>
      )}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={submitting || rating < 1}
          className="inline-flex items-center gap-2 rounded-xl bg-rose-500 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting && <LoaderCircle className="h-4 w-4 animate-spin" />}
          {submitting ? 'Submitting review…' : 'Submit review'}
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
