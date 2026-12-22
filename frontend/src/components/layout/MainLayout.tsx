import { Suspense } from 'react';

import { Outlet } from 'react-router-dom';

import Navbar from './Navbar';

import Footer from './Footer';

import Spinner from '../ui/Spinner';

export default function MainLayout() {
  return (
    <div className="flex min-h-screen flex-col">

      <Navbar />

      <main className="flex-1">

        <Suspense
          fallback={
            <div
              className="flex min-h-[60vh] flex-col items-center justify-center gap-4"
              role="status"
            >
              <Spinner
                size="lg"
                label="Loading page"
              />

              <p className="text-sm text-muted">
                Loading page...
              </p>
            </div>
          }
        >
          <Outlet />
        </Suspense>

      </main>

      <Footer />

    </div>
  );
}
