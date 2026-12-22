import { lazy } from 'react';

import {
  Routes,
  Route,
} from 'react-router-dom';

import MainLayout from '../components/layout/MainLayout';

import HomePage from '../pages/HomePage';

import NotFoundPage from '../pages/NotFoundPage';

import ProtectedRoute from './ProtectedRoute';

import GuestRoute from './GuestRoute';

import AdminRoute from './AdminRoute';

// Authentication pages.
const LoginPage = lazy(
  () => import('../pages/auth/LoginPage'),
);

const RegisterPage = lazy(
  () => import('../pages/auth/RegisterPage'),
);

// Account pages.
const DashboardPage = lazy(
  () => import('../pages/dashboard/DashboardPage'),
);

const ProfilePage = lazy(
  () => import('../pages/profile/ProfilePage'),
);

const MyVehiclesPage = lazy(
  () => import('../pages/vehicles/MyVehiclesPage'),
);

// Ride pages.
const FindRidePage = lazy(
  () => import('../pages/rides/FindRidePage'),
);

const OfferRidePage = lazy(
  () => import('../pages/rides/OfferRidePage'),
);

const RideDetailsPage = lazy(
  () => import('../pages/rides/RideDetailsPage'),
);

const MyRidesPage = lazy(
  () => import('../pages/rides/MyRidesPage'),
);

const EditRidePage = lazy(
  () => import('../pages/rides/EditRidePage'),
);

// Booking pages.
const MyBookingsPage = lazy(
  () => import('../pages/bookings/MyBookingsPage'),
);

const DriverBookingsPage = lazy(
  () => import('../pages/bookings/DriverBookingsPage'),
);

// Chat, reviews and safety reporting.
const ChatPage = lazy(
  () => import('../pages/chat/ChatPage'),
);

const UserReviewsPage = lazy(
  () => import('../pages/reviews/UserReviewsPage'),
);

const MyReportsPage = lazy(
  () => import('../pages/reports/MyReportsPage'),
);

// Administration.
const AdminPage = lazy(
  () => import('../pages/admin/AdminPage'),
);

// Development tools.
const ApiTestPage = lazy(
  () => import('../pages/ApiTestPage'),
);

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<MainLayout />}>

        {/* Public routes */}

        <Route
          index
          element={<HomePage />}
        />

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

        {/* Authenticated routes */}

        <Route element={<ProtectedRoute />}>

          {/* Administrator routes */}

          <Route element={<AdminRoute />}>

            <Route
              path="admin"
              element={<AdminPage />}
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

        {/* Fallback */}

        <Route
          path="*"
          element={<NotFoundPage />}
        />

      </Route>
    </Routes>
  );
}
