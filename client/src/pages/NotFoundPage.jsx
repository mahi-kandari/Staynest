import React from 'react';
import { Link } from 'react-router-dom';

const NotFoundPage = () => (
  <main className="mx-auto w-full max-w-3xl px-4 py-24 text-center sm:px-6">
    <p className="text-sm font-semibold uppercase tracking-wider text-rose-500">404</p>
    <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
      This page wandered off
    </h1>
    <p className="mx-auto mt-3 max-w-md text-slate-500">
      The page you are looking for does not exist or may have moved.
      Head back home, or search for a stay instead.
    </p>
    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
      <Link
        to="/"
        className="rounded-full bg-slate-900 px-6 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
      >
        Back to home
      </Link>
      <Link
        to="/#trip-fit"
        className="rounded-full border border-slate-300 px-6 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
      >
        Search stays
      </Link>
    </div>
  </main>
);

export default NotFoundPage;
