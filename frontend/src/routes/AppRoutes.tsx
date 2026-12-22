import { lazy, Suspense } from 'react';
import Spinner from '../components/ui/Spinner';

import { Routes, Route } from 'react-router-dom';

import MainLayout from '../components/layout/MainLayout';

import HomePage from '../pages/HomePage';
import LoginPage from '../pages/auth/LoginPage';
import RegisterPage from '../pages/auth/RegisterPage';
import DashboardPage from '../pages/dashboard/DashboardPage';
import ProfilePage from '../pages/profile/ProfilePage';
import MyVehiclesPage from '../pages/vehicles/MyVehiclesPage';
import FindRidePage from '../pages/rides/FindRidePage';
import OfferRidePage from '../pages/rides/OfferRidePage';
import RideDetailsPage from '../pages/rides/RideDetailsPage';
import MyRidesPage from '../pages/rides/MyRidesPage';
import MyBookingsPage from '../pages/bookings/MyBookingsPage';
import DriverBookingsPage from '../pages/bookings/DriverBookingsPage';
import ChatPage from '../pages/chat/ChatPage';
import UserReviewsPage from '../pages/reviews/UserReviewsPage';
import MyReportsPage from '../pages/reports/MyReportsPage';
import EditRidePage from '../pages/rides/EditRidePage';
import NotFoundPage from '../pages/NotFoundPage';
import ApiTestPage from '../pages/ApiTestPage';

import ProtectedRoute from './ProtectedRoute';
import AdminRoute from './AdminRoute';

const AdminPage = lazy(
  () => import('../pages/admin/AdminPage'),
);
import GuestRoute from './GuestRoute';

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>

        {/* Public routes */}
        <Route index element={<HomePage />} />

        <Route
          path="rides/find"
          element={<FindRidePage />}
        />

        <Route
          path="rides/:rideId"
          element={<RideDetailsPage />}
        />

        {/* Guest-only routes */}
        <Route element={<GuestRoute />}>

          <Route
            path="login"
            element={<LoginPage />}
          />

          <Route
            path="register"
            element={<RegisterPage />}
          />

        </Route>

        {/* Protected routes */}
        <Route element={<ProtectedRoute />}>

          <Route element={<AdminRoute />}>
            <Route
              path="admin"
              element={
                <Suspense fallback={
                  <div className="flex min-h-64 items-center justify-center">
                    <Spinner size="lg" />
                  </div>
                }>
                  <AdminPage />
                </Suspense>
              }
            />
          </Route>

          <Route
            path="users/:userId/reviews"
            element={<UserReviewsPage />}
          />

          <Route
            path="reports/my"
            element={<MyReportsPage />}
          />

          <Route
            path="chat/:bookingId"
            element={<ChatPage />}
          />

          <Route
            path="dashboard"
            element={<DashboardPage />}
          />

          <Route
            path="profile"
            element={<ProfilePage />}
          />

          <Route
            path="vehicles"
            element={<MyVehiclesPage />}
          />

          <Route
            path="rides/offer"
            element={<OfferRidePage />}
          />

          <Route
            path="rides/my"
            element={<MyRidesPage />}
          />

          <Route
            path="bookings/my"
            element={<MyBookingsPage />}
          />

          <Route
            path="bookings/driver"
            element={<DriverBookingsPage />}
          />

          <Route
            path="rides/:rideId/edit"
            element={<EditRidePage />}
          />

        </Route>

        {/* Development-only route */}
        {import.meta.env.DEV && (
          <Route
            path="api-test"
            element={<ApiTestPage />}
          />
        )}

        {/* 404 route */}
        <Route
          path="*"
          element={<NotFoundPage />}
        />

      </Route>
    </Routes>
  );
}
