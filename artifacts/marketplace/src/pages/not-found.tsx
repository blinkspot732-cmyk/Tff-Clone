import { Link } from 'wouter';
import { ShoppingBag, ArrowLeft } from 'lucide-react';

export default function NotFound() {
  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center w-20 h-20 rounded-full bg-secondary">
          <ShoppingBag size={36} className="text-muted-foreground" />
        </div>
        <h1 className="text-6xl font-bold text-primary">404</h1>
        <p className="text-lg font-semibold text-foreground">Page not found</p>
        <p className="text-sm text-muted-foreground">The page you're looking for doesn't exist</p>
        <Link href="/">
          <button className="btn-primary flex items-center gap-2 mx-auto">
            <ArrowLeft size={16} />Back to Home
          </button>
        </Link>
      </div>
    </div>
  );
}
