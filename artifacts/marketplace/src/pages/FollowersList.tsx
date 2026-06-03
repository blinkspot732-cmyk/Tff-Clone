import { useEffect, useState } from 'react';
import { useParams, useLocation } from 'wouter';
import { ArrowLeft, Users } from 'lucide-react';
import { Layout } from '@/components/layout/Layout';
import { getFollowers, getFollowing, avatarUrl } from '@/services/users';
import type { Profile } from '@/lib/supabase';

type Tab = 'followers' | 'following';

export default function FollowersList() {
  const { id } = useParams<{ id: string }>();
  const [location, setLocation] = useLocation();
  const initialTab: Tab = location.endsWith('/following') ? 'following' : 'followers';
  const [tab, setTab] = useState<Tab>(initialTab);
  const [followers, setFollowers] = useState<Profile[]>([]);
  const [following, setFollowing] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([getFollowers(id), getFollowing(id)])
      .then(([f1, f2]) => {
        setFollowers(f1);
        setFollowing(f2);
      })
      .finally(() => setLoading(false));
  }, [id]);

  const list = tab === 'followers' ? followers : following;

  return (
    <Layout>
      {/* Header */}
      <div className="sticky top-0 z-30 bg-background/90 backdrop-blur-md border-b border-border px-4 py-3 flex items-center gap-3">
        <button onClick={() => setLocation(`/profile/${id}`)}
          className="w-9 h-9 rounded-xl bg-secondary flex items-center justify-center">
          <ArrowLeft size={18} />
        </button>
        <h1 className="text-base font-bold text-foreground">Connections</h1>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-border">
        {(['followers', 'following'] as Tab[]).map(t => (
          <button key={t} onClick={() => setTab(t)}
            className={`flex-1 py-3 text-sm font-semibold capitalize transition-colors ${
              tab === t ? 'text-primary border-b-2 border-primary' : 'text-muted-foreground'
            }`}>
            {t} ({t === 'followers' ? followers.length : following.length})
          </button>
        ))}
      </div>

      {/* List */}
      <div className="divide-y divide-border">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 p-4 animate-pulse">
              <div className="w-12 h-12 rounded-full bg-secondary flex-shrink-0" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 bg-secondary rounded-full w-1/3" />
                <div className="h-3 bg-secondary rounded-full w-1/2" />
              </div>
            </div>
          ))
        ) : list.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
            <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center mb-4">
              <Users size={28} className="text-muted-foreground" />
            </div>
            <p className="font-semibold text-foreground">No {tab} yet</p>
            <p className="text-sm text-muted-foreground mt-1">
              {tab === 'followers'
                ? 'When people follow this account, they will appear here.'
                : 'This account has not followed anyone yet.'}
            </p>
          </div>
        ) : (
          list.map(profile => (
            <button key={profile.id}
              onClick={() => setLocation(`/profile/${profile.id}`)}
              className="w-full flex items-center gap-3 p-4 hover:bg-secondary/40 transition-colors text-left">
              <img
                src={avatarUrl(profile, 96)}
                alt={profile.display_name ?? profile.handle}
                className="w-12 h-12 rounded-full object-cover border border-border flex-shrink-0"
              />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="font-semibold text-foreground text-sm truncate">
                    {profile.display_name ?? profile.handle}
                  </p>
                  {profile.verified && (
                    <span className="flex-shrink-0 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                      <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">@{profile.handle}</p>
                {profile.bio && <p className="text-xs text-muted-foreground mt-0.5 truncate">{profile.bio}</p>}
              </div>
              {(profile.total_sales ?? 0) > 0 && (
                <span className="text-xs text-muted-foreground flex-shrink-0">{profile.total_sales} sales</span>
              )}
            </button>
          ))
        )}
      </div>
    </Layout>
  );
}
