import React from 'react';
import { Link } from 'react-router-dom';

// Last line of defence: a render crash anywhere below shows a
// friendly recovery screen instead of React unmounting the whole
// app to a blank page. `resetKey` (usually the route path) clears
// the error when the user navigates somewhere else.
class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, resetKey: props.resetKey };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  static getDerivedStateFromProps(props, state) {
    if (props.resetKey !== state.resetKey) {
      return { error: null, resetKey: props.resetKey };
    }
    return null;
  }

  componentDidCatch(error, info) {
    console.error('Staynest render error:', error, info?.componentStack || '');
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <p className="text-sm font-semibold uppercase tracking-wide text-rose-500">Something went wrong</p>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
          This page hit a snag
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-slate-600">
          The rest of Staynest is fine — reload this page, or head back home
          and try again.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-full bg-rose-500 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-600"
          >
            Reload page
          </button>
          <Link
            to="/"
            onClick={() => this.setState({ error: null })}
            className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
          >
            Back to home
          </Link>
        </div>
      </div>
    );
  }
}

export default ErrorBoundary;
