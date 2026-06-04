import { Switch, Route, Router as WouterRouter } from "wouter";
import { Toaster } from "sonner";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { CurrencyProvider } from "@/contexts/CurrencyContext";
import { PushNotificationBanner } from "@/components/ui/PushNotificationBanner";
import HomePage from "@/pages/Home";
import SearchPage from "@/pages/Search";
import ProductDetailPage from "@/pages/ProductDetail";
import PostProductPage from "@/pages/PostProduct";
import EditProductPage from "@/pages/EditProduct";
import ChatsPage from "@/pages/Chats";
import ChatRoomPage from "@/pages/ChatRoom";
import ProfilePage from "@/pages/Profile";
import SellerProfilePage from "@/pages/SellerProfile";
import NotificationsPage from "@/pages/Notifications";
import SettingsPage from "@/pages/Settings";
import Login from "@/pages/Login";
import Register from "@/pages/Register";
import FollowersList from "@/pages/FollowersList";
import KYCPage from "@/pages/KYC";
import OrdersPage from "@/pages/Orders";
import CheckoutPage from "@/pages/Checkout";
import SellerWalletPage from "@/pages/SellerWallet";
import AppealsPage from "@/pages/Appeals";
import TermsPage from "@/pages/Terms";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/search" component={SearchPage} />
      <Route path="/product/:id" component={ProductDetailPage} />
      <Route path="/product/:id/checkout" component={CheckoutPage} />
      <Route path="/product/:id/edit" component={EditProductPage} />
      <Route path="/post" component={PostProductPage} />
      <Route path="/chats" component={ChatsPage} />
      <Route path="/chats/:id" component={ChatRoomPage} />
      <Route path="/profile" component={ProfilePage} />
      <Route path="/profile/:id" component={SellerProfilePage} />
      <Route path="/profile/:id/followers" component={FollowersList} />
      <Route path="/profile/:id/following" component={FollowersList} />
      <Route path="/notifications" component={NotificationsPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/kyc" component={KYCPage} />
      <Route path="/orders" component={OrdersPage} />
      <Route path="/wallet" component={SellerWalletPage} />
      <Route path="/appeals" component={AppealsPage} />
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/terms" component={TermsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <CurrencyProvider>
        <PushNotificationBanner />
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
        </WouterRouter>
        <Toaster
          position="top-center"
          richColors
          toastOptions={{
            style: { fontFamily: 'Inter, sans-serif', fontSize: '14px' },
          }}
        />
        </CurrencyProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
