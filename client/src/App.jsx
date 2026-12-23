import React from 'react';
import { Routes, Route } from 'react-router-dom';
import Navbar from './components/common/Navbar';
import Footer from './components/common/Footer';
import AuthModal from './components/modals/AuthModal';
import HomePage from './pages/HomePage';
import ListingDetailPage from './pages/ListingDetailPage';
import CreateListingPage from './pages/CreateListingPage';
import DashboardPage from './pages/DashboardPage';
import ManageListingsPage from './pages/ManageListingsPage';
import HostReservationsPage from './pages/HostReservationsPage';
import FavoritesPage from './pages/FavoritesPage';
import ProfilePage from './pages/ProfilePage';
import EditListingPage from './pages/EditListingPage';
import ProtectedRoute from './components/common/ProtectedRoute';

function App() {
  return (
    <div className="min-h-screen flex flex-col justify-between">
      <div>
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/listings/:id" element={<ListingDetailPage />} />

          {/* Protected Routes */}
          <Route
            path="/create-listing"
            element={
              <ProtectedRoute roles={['host', 'admin']}>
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
          <Route path="/favorites" element={<ProtectedRoute><FavoritesPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/listings/:id/edit" element={<ProtectedRoute roles={['host', 'admin']}><EditListingPage /></ProtectedRoute>} />
        </Routes>
      </div>

      <Footer />
      <AuthModal />
    </div>
  );
}

export default App;
