import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
  Star,
  ThumbsDown,
  ThumbsUp,
} from 'lucide-react';
import api from '../../api/axios';

const formatDate = (value) => (
  value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
    : ''
);

const getRequestError = (error, fallback) => error.response?.data?.message || fallback;

const ListingReviews = ({ listingId }) => {
  const [reviews, setReviews] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(true);
  const [reviewsError, setReviewsError] = useState('');
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState('');
  const [summaryRetry, setSummaryRetry] = useState(0);
  const [expandedTopic, setExpandedTopic] = useState(null);

  useEffect(() => {
    let active = true;
    api.get(`/listings/${listingId}/reviews`)
      .then(({ data }) => {
        if (!active) return;
        setReviews(data.data.reviews);
        setTotalCount(data.data.totalCount);
      })
      .catch((error) => {
        if (active) setReviewsError(getRequestError(error, 'Could not load property reviews.'));
      })
      .finally(() => {
        if (active) setReviewsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [listingId]);

  useEffect(() => {
    let active = true;
    api.get(`/listings/${listingId}/reviews/summary`)
      .then(({ data }) => {
        if (active) setSummary(data.data);
      })
      .catch((error) => {
        if (active) setSummaryError(getRequestError(error, 'Could not load the review summary.'));
      })
      .finally(() => {
        if (active) setSummaryLoading(false);
      });

    return () => {
      active = false;
    };
  }, [listingId, summaryRetry]);

  const topicChips = (summary?.topics || []).flatMap((topic, topicIndex) => (
    ['positive', 'negative'].flatMap((sentiment) => {
      const mentions = (topic.mentions || []).filter((mention) => mention.sentiment === sentiment);
      if (mentions.length === 0) return [];
      return [{
        id: `${topicIndex}-${sentiment}`,
        topic,
        sentiment,
        mentions,
      }];
    })
  ));
  const expandedChip = topicChips.find((chip) => chip.id === expandedTopic);
  const reviewsById = new Map(reviews.map((review) => [String(review._id), review]));

  return (
    <section className="space-y-6 border-t border-slate-200 pt-8" aria-labelledby="listing-reviews-heading">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="listing-reviews-heading" className="text-xl font-semibold text-slate-900">
            Guest reviews
          </h2>
          <span className="text-sm text-slate-500">({totalCount})</span>
        </div>
        {reviews.some((review) => review.isSample) && (
          <p className="mt-2 text-xs text-slate-500">
            Demo preview includes fictional sample reviews.
          </p>
        )}

        {(summaryLoading || summaryError || summary?.available) && (
          <div className="mt-4 rounded-2xl border border-violet-100 bg-violet-50/70 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-slate-900">AI review summary</h3>
              {summary?.source === 'demo' && (
                <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                  Demo preview
                </span>
              )}
            </div>
            {summaryLoading ? (
              <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
                <LoaderCircle className="h-4 w-4 animate-spin" />
                Gathering guest feedback…
              </p>
            ) : summaryError ? (
              <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-rose-700">
                <span>{summaryError}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSummaryError('');
                    setSummaryLoading(true);
                    setSummaryRetry((current) => current + 1);
                  }}
                  className="font-semibold underline"
                >
                  Try again
                </button>
              </div>
            ) : (
              <>
                <p
                  className="mt-3 truncate text-sm font-semibold leading-6 text-slate-800"
                  title={summary.verdict}
                >
                  {summary.verdict}
                </p>
                {topicChips.length > 0 && (
                  <div className="mt-4">
                    <div role="group" aria-label="Review topics" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                      {topicChips.map((chip) => {
                        const isExpanded = expandedTopic === chip.id;
                        const sentimentLabel = chip.sentiment === 'positive' ? 'Positive' : 'Negative';
                        const SentimentIcon = chip.sentiment === 'positive' ? ThumbsUp : ThumbsDown;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            aria-label={`${chip.topic.name}: ${sentimentLabel}, ${chip.mentions.length} ${chip.mentions.length === 1 ? 'mention' : 'mentions'}`}
                            aria-expanded={isExpanded}
                            aria-controls={isExpanded ? 'review-topic-quotes' : undefined}
                            onClick={() => setExpandedTopic(isExpanded ? null : chip.id)}
                            className={`flex min-h-11 w-full items-center gap-2 rounded-full border bg-white px-3 py-2 text-left text-xs font-medium text-slate-800 shadow-sm transition hover:border-violet-300 hover:bg-violet-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 sm:w-auto ${isExpanded ? 'border-violet-400 ring-1 ring-violet-200' : 'border-violet-100'}`}
                          >
                            <span aria-hidden="true" className="text-base">{chip.topic.icon}</span>
                            <span className="font-semibold">{chip.topic.name}</span>
                            <span aria-hidden="true" className="text-slate-400">·</span>
                            <span className="flex items-center gap-1">
                              <SentimentIcon aria-hidden="true" className="h-3.5 w-3.5" />
                              {sentimentLabel}
                              <span aria-hidden="true">·</span>
                              {chip.mentions.length}
                            </span>
                            {isExpanded
                              ? <ChevronUp aria-hidden="true" className="h-3.5 w-3.5" />
                              : <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />}
                          </button>
                        );
                      })}
                    </div>
                    {expandedChip && (
                      <div
                        id="review-topic-quotes"
                        role="region"
                        aria-label={`${expandedChip.topic.name} ${expandedChip.sentiment} review quotes`}
                        className="mt-3 rounded-xl border border-violet-100 bg-white p-4"
                      >
                        <ul className="space-y-3">
                          {expandedChip.mentions.map((mention) => {
                            const sourceReview = reviewsById.get(mention.review_id);
                            return (
                              <li key={`${mention.review_id}-${mention.quote}`} className="min-w-0">
                                <blockquote className="text-sm leading-6 text-slate-700">
                                  “{mention.quote}”
                                </blockquote>
                                {sourceReview && (
                                  <p className="mt-1 text-xs text-slate-500">
                                    {sourceReview.guest.name}
                                    {sourceReview.isSample ? ' · Demo review' : ''}
                                  </p>
                                )}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
                {(summary.loved?.length > 0 || summary.headsUp?.length > 0) && (
                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    {[
                      { title: 'Loved', icon: ThumbsUp, items: summary.loved },
                      { title: 'Heads-up', icon: ThumbsDown, items: summary.headsUp },
                    ].map(({ title, icon: Icon, items }) => items?.length > 0 && (
                      <div key={title} className="rounded-xl border border-violet-100 bg-white p-3">
                        <h4 className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                          <Icon aria-hidden="true" className="h-4 w-4" />
                          {title}
                        </h4>
                        <ul className="mt-2 space-y-2 text-sm text-slate-700">
                          {items.slice(0, 2).map((item) => (
                            <li key={`${item.topic}-${item.quote}`}>
                              <span className="font-semibold">{item.topic}:</span> “{item.quote}”
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
                <p className="mt-3 text-xs text-slate-500">
                  {summary.source === 'demo'
                    ? 'Preview summary generated from fictional demo reviews.'
                    : `AI-generated from ${summary.summarizedReviews} of ${summary.totalReviews} guest reviews. Check individual reviews for details.`}
                </p>
              </>
            )}
          </div>
        )}
      </div>

      {reviewsLoading ? (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <LoaderCircle className="h-4 w-4 animate-spin" />
          Loading reviews…
        </p>
      ) : reviewsError ? (
        <p role="alert" className="flex items-center gap-2 text-sm text-rose-700">
          <AlertCircle className="h-4 w-4" />
          {reviewsError}
        </p>
      ) : reviews.length === 0 ? (
        <p className="text-sm text-slate-600">No guest reviews yet.</p>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          {reviews.map((review) => (
            <article key={review._id} className="min-w-0">
              <div className="flex items-center gap-3">
                {review.guest.avatar ? (
                  <img src={review.guest.avatar} alt="" className="h-10 w-10 rounded-full object-cover" />
                ) : (
                  <div aria-hidden="true" className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-600">
                    {review.guest.name.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-slate-900">{review.guest.name}</p>
                  </div>
                  <p className="text-xs text-slate-500">{formatDate(review.createdAt)}</p>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <Star key={value} className={`h-4 w-4 text-amber-500 ${value <= review.rating ? 'fill-current' : ''}`} />
                ))}
              </div>
              {review.comment && <p className="mt-2 whitespace-pre-line text-sm leading-6 text-slate-700">{review.comment}</p>}
              {review.photos?.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {review.photos.map((photo, index) => (
                    <a key={`${photo}-${index}`} href={photo} target="_blank" rel="noreferrer" className="block">
                      <img
                        src={photo}
                        alt={`Guest review photo ${index + 1}`}
                        loading="lazy"
                        className="h-20 w-20 rounded-lg object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      {!reviewsLoading && !reviewsError && totalCount > reviews.length && (
        <p className="text-xs text-slate-500">Showing the latest {reviews.length} of {totalCount} reviews.</p>
      )}
    </section>
  );
};

export default ListingReviews;
