import React, { useEffect } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import ErrorBoundary from './components/common/ErrorBoundary';
import Navbar from './components/common/Navbar';
import Footer from './components/common/Footer';
import AuthModal from './components/modals/AuthModal';
import HomePage from './pages/HomePage';
import ListingDetailPage from './pages/ListingDetailPage';
import CreateListingPage from './pages/CreateListingPage';
import DashboardPage from './pages/DashboardPage';
import ManageListingsPage from './pages/ManageListingsPage';
import HostReservationsPage from './pages/HostReservationsPage';
import MessagesPage from './pages/MessagesPage';
import FavoritesPage from './pages/FavoritesPage';
import ProfilePage from './pages/ProfilePage';
import EditProfilePage from './pages/EditProfilePage';
import { useAuth } from './context/AuthContext';
import EditListingPage from './pages/EditListingPage';
import ProtectedRoute from './components/common/ProtectedRoute';
import AdminPage from './pages/AdminPage';

// /profile is a shortcut to your own public profile page.
function MyProfileRedirect() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-[50vh] flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500" />
      </div>
    );
  }
  if (!user) return <Navigate to="/" replace />;
  return <Navigate to={`/users/${user._id}`} replace />;
}

// Every new screen opens from the top; in-page hash anchors still
// land on their target instead of being forced to the top.
function ScrollToTop() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView();
        return;
      }
    }
    window.scrollTo(0, 0);
  }, [pathname, hash]);
  return null;
}

function App() {
  const location = useLocation();
  return (
    <div className="min-h-screen flex flex-col justify-between">
      <ScrollToTop />
      <div>
        <Navbar />
        {/* Route-level boundary: a page crash shows a recovery
            screen (navbar/footer stay), never a blank app. */}
        <ErrorBoundary resetKey={location.pathname}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/listings/:id" element={<ListingDetailPage />} />

          {/* Protected Routes */}
          {/* Become a host: any signed-in user can list a place;
              publishing their first listing promotes guest -> host. */}
          <Route
            path="/become-a-host"
            element={
              <ProtectedRoute>
                <CreateListingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/create-listing"
            element={
              <ProtectedRoute>
                <CreateListingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/manage-listings"
            element={
              <ProtectedRoute roles={['host', 'admin']}>
                <ManageListingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/host-reservations"
            element={
              <ProtectedRoute roles={['host', 'admin']}>
                <HostReservationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          {/* Legacy host inbox now lives in the unified messages page. */}
          <Route path="/host-inbox" element={<Navigate to="/messages" replace />} />
          <Route path="/favorites" element={<ProtectedRoute><FavoritesPage /></ProtectedRoute>} />
          {/* Public profiles: anyone can view a host or guest. */}
          <Route path="/users/:id" element={<ProfilePage />} />
          <Route path="/profile" element={<ProtectedRoute><MyProfileRedirect /></ProtectedRoute>} />
          <Route path="/profile/edit" element={<ProtectedRoute><EditProfilePage /></ProtectedRoute>} />
          <Route path="/listings/:id/edit" element={<ProtectedRoute roles={['host', 'admin']}><EditListingPage /></ProtectedRoute>} />
          {/* Founder/team control panel; non-admins are redirected home. */}
          <Route path="/admin" element={<ProtectedRoute roles={['admin']}><AdminPage /></ProtectedRoute>} />
        </Routes>
        </ErrorBoundary>
      </div>

      <Footer />
      <AuthModal />
    </div>
  );
}

export default App;
