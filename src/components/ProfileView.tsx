import { useState, type FormEvent } from 'react';
import { Loader2, CheckCircle2, MailWarning, LogOut } from 'lucide-react';
import { sendEmailVerification, type User } from 'firebase/auth';
import { updateUserProfileRecord } from '../lib/firebase.ts';
import type { UserProfile } from '../types.ts';

interface ProfileViewProps {
  user: User;
  profile: UserProfile | null;
  totalPredictions: number;
  onProfileUpdated: (name: string, org: string) => void;
  onLogout: () => Promise<void>;
}

export function ProfileView({
  user,
  profile,
  totalPredictions,
  onProfileUpdated,
  onLogout,
}: ProfileViewProps) {
  const [displayName, setDisplayName] = useState(
    profile?.displayName || user.displayName || user.email?.split('@')[0] || '',
  );
  const [organization, setOrganization] = useState(profile?.organization || '');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [verifySent, setVerifySent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!user.emailVerified) {
      setError('Please verify your email address before saving profile updates.');
      return;
    }
    setSaving(true);
    try {
      await updateUserProfileRecord(user, { displayName, organization });
      onProfileUpdated(displayName.trim(), organization.trim());
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleResendVerification = async () => {
    try {
      await sendEmailVerification(user);
      setVerifySent(true);
    } catch {
      setError('Could not send verification email right now. Please try again later.');
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#0F2942]">User Profile</h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your account details and review assessment activity.
        </p>
      </div>

      {!user.emailVerified && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 text-xs">
          <div className="flex items-start gap-2.5">
            <MailWarning className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Your email address is not yet verified. Verify your inbox to enable saving predictions
              and profile updates to the database.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResendVerification}
            className="px-3 py-1.5 font-semibold bg-white border border-amber-300 rounded-md hover:bg-amber-100 shrink-0 cursor-pointer"
          >
            {verifySent ? 'Email Sent' : 'Resend Verification'}
          </button>
        </div>
      )}

      <div className="bg-white border border-[#D8E6F2] rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex items-center justify-between pb-6 border-b border-slate-100">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#0F2942] text-white flex items-center justify-center text-lg font-bold">
              {(displayName || user.email || 'U').charAt(0).toUpperCase()}
            </div>
            <div>
              <p className="font-semibold text-[#0F2942]">
                {displayName || user.displayName || 'User'}
              </p>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
          </div>
          <div className="text-right">
            <p className="font-mono tabular-nums text-2xl font-bold text-[#0D9488]">
              {totalPredictions}
            </p>
            <p className="text-xs text-slate-500">Saved predictions</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-[#0F2942] mb-1.5"
            >
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          <div>
            <label
              htmlFor="profile-org"
              className="block text-xs font-semibold text-[#0F2942] mb-1.5"
            >
              Institution / Department
            </label>
            <input
              id="profile-org"
              type="text"
              maxLength={120}
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              placeholder="e.g. Department of Computer Science"
              className="w-full px-3.5 py-2.5 text-sm border border-[#D8E6F2] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0D9488]/30 focus:border-[#0D9488]"
            />
          </div>

          {error && <p className="text-xs text-rose-700">{error}</p>}
          {saved && (
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F766E]">
              <CheckCircle2 className="w-4 h-4" />
              Profile updated successfully.
            </p>
          )}

          <div className="pt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#0F2942] rounded-lg hover:bg-[#163A5F] transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              Save Changes
            </button>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
