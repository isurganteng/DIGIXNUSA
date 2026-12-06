import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { FullPageLoader } from './components/ui';
import { Layout } from './components/Layout';
import { homePathFor, useAuth } from './lib/auth';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { StoresPage } from './pages/StoresPage';
import { UsersPage } from './pages/UsersPage';
import { MerchantsPage } from './pages/MerchantsPage';
import { MarketsPage } from './pages/MarketsPage';
import { ReviewsPage } from './pages/ReviewsPage';
import { VerificationsPage } from './pages/VerificationsPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { InvoicesPage } from './pages/InvoicesPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { MerchantOverviewPage } from './pages/merchant/MerchantOverviewPage';
import { MerchantStoresPage } from './pages/merchant/MerchantStoresPage';
import { MerchantStoreDetailPage } from './pages/merchant/MerchantStoreDetailPage';
import { MerchantProductsPage } from './pages/merchant/MerchantProductsPage';
import { MerchantProductPage } from './pages/merchant/MerchantProductPage';
import { NotFoundPage } from './pages/NotFoundPage';

function RequireRole({ allowed }: { allowed: string[] }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return <FullPageLoader label="Menyiapkan console…" />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!allowed.includes(user.role)) {
    return <Navigate to={homePathFor(user.role)} replace />;
  }
  return <Outlet />;
}

export function App() {
  const { user, loading } = useAuth();

  return (
    <Routes>
      <Route
        path="/login"
        element={
          loading ? (
            <FullPageLoader />
          ) : user ? (
            <Navigate to={homePathFor(user.role)} replace />
          ) : (
            <LoginPage />
          )
        }
      />

      <Route element={<RequireRole allowed={['ADMIN']} />}>
        <Route element={<Layout />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/stores" element={<StoresPage />} />
          <Route path="/users" element={<UsersPage />} />
          <Route path="/merchants" element={<MerchantsPage />} />
          <Route path="/markets" element={<MarketsPage />} />
          <Route path="/reviews" element={<ReviewsPage />} />
          <Route path="/verifications" element={<VerificationsPage />} />
          <Route path="/subscriptions" element={<SubscriptionsPage />} />
          <Route path="/invoices" element={<InvoicesPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
        </Route>
      </Route>

      <Route element={<RequireRole allowed={['MERCHANT']} />}>
        <Route element={<Layout />}>
          <Route path="/merchant" element={<MerchantOverviewPage />} />
          <Route path="/merchant/stores" element={<MerchantStoresPage />} />
          <Route path="/merchant/stores/:storeId" element={<MerchantStoreDetailPage />} />
          <Route path="/merchant/products" element={<MerchantProductsPage />} />
          <Route path="/merchant/products/:productId" element={<MerchantProductPage />} />
        </Route>
      </Route>

      <Route
        path="/"
        element={<Navigate to={user ? homePathFor(user.role) : '/login'} replace />}
      />
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
