import React, { useEffect, useState } from "react";
import { User } from "firebase/auth";
import {
  Award,
  BookOpen,
  CheckCircle2,
  Circle,
  Cloud,
  HardDrive,
  LogIn,
  LogOut,
  MailCheck,
  Play,
  RefreshCw,
  ShieldCheck,
  User as UserIcon,
  X,
} from "lucide-react";
import { Achievement, GameDimension } from "../types/game";
import { TUTORIAL_MODULES, computeTutorialSummary } from "../engine/tutorials";
import {
  formatAuthError,
  reloadCurrentUser,
  resendVerificationEmail,
  sendPasswordReset,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from "../firebase/cloudService";

interface ModalShellProps {
  title: string;
  onClose: () => void;
  maxWidth?: string;
  children: React.ReactNode;
}

const ModalShell: React.FC<ModalShellProps> = ({ title, onClose, maxWidth = "max-w-lg", children }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-label={title}
        className={`bg-white dark:bg-[#141A26] text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-2xl w-full ${maxWidth} max-h-[88vh] flex flex-col shadow-2xl overflow-hidden`}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-bold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto flex-1">{children}</div>
      </div>
    </div>
  );
};

export const AuthModal: React.FC<{
  onClose: () => void;
  onSignedIn: (message: string) => void;
}> = ({ onClose, onSignedIn }) => {
  const [tab, setTab] = useState<"signin" | "signup" | "reset">("signin");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const handleGoogle = async () => {
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await signInWithGoogle();
      onSignedIn("Signed in with Google! Your projects now sync to the cloud.");
      onClose();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }

    if (tab === "reset") {
      setBusy(true);
      try {
        await sendPasswordReset(cleanEmail);
        setInfo("Password reset link sent! Check your inbox.");
      } catch (err) {
        setError(formatAuthError(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setBusy(true);
    try {
      if (tab === "signup") {
        await signUpWithEmail(cleanEmail, password, displayName || cleanEmail.split("@")[0]);
        setInfo(
          "Account created! We sent a verification link to your email. Verify your email to enable cloud syncing across devices.",
        );
      } else {
        const cred = await signInWithEmail(cleanEmail, password);
        if (cred.user.emailVerified) {
          onSignedIn("Signed in! Your cloud projects are ready.");
        } else {
          onSignedIn("Signed in! Check your email to verify your account for cloud sync.");
        }
        onClose();
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell title="Account & Cloud Sync (Optional)" onClose={onClose} maxWidth="max-w-md">
      <div className="space-y-4">
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Sign in to save your games to the cloud and sync across devices, or keep building right away as a guest with local saving.
        </p>

        <button
          type="button"
          data-testid="auth-google-btn"
          disabled={busy}
          onClick={handleGoogle}
          className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:border-amber-500 font-semibold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors disabled:opacity-50"
        >
          <span className="w-5 h-5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold text-xs">
            G
          </span>
          Continue with Google
        </button>

        <div className="flex items-center gap-3 text-[11px] text-slate-400">
          <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
          <span>or use email</span>
          <div className="flex-1 h-px bg-slate-200 dark:bg-slate-800" />
        </div>

        <div className="flex gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setTab("signin");
              setError(null);
              setInfo(null);
            }}
            className={`flex-1 py-1.5 rounded-lg transition-colors ${
              tab === "signin" ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm" : "text-slate-500"
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("signup");
              setError(null);
              setInfo(null);
            }}
            className={`flex-1 py-1.5 rounded-lg transition-colors ${
              tab === "signup" ? "bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm" : "text-slate-500"
            }`}
          >
            Create Account
          </button>
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3">
          {tab === "signup" && (
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Creator Name</span>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Alex Maker"
                maxLength={80}
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
          )}

          <label className="block space-y-1 text-xs">
            <span className="font-medium text-slate-600 dark:text-slate-300">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              maxLength={160}
              className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
            />
          </label>

          {tab !== "reset" && (
            <label className="block space-y-1 text-xs">
              <span className="font-medium text-slate-600 dark:text-slate-300">Password</span>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </label>
          )}

          {error && (
            <div role="alert" className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/40 text-rose-500 text-xs">
              {error}
            </div>
          )}

          {info && (
            <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/40 text-emerald-500 text-xs">
              {info}
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-xl bg-amber-500 text-slate-950 font-semibold text-sm hover:bg-amber-400 disabled:opacity-50"
          >
            {busy
              ? "Please wait..."
              : tab === "signup"
              ? "Create Account"
              : tab === "reset"
              ? "Send Password Reset"
              : "Sign In with Email"}
          </button>
        </form>

        <div className="flex items-center justify-between text-xs pt-1">
          {tab === "signin" ? (
            <button
              type="button"
              onClick={() => {
                setTab("reset");
                setError(null);
                setInfo(null);
              }}
              className="text-slate-500 hover:text-amber-500"
            >
              Forgot password?
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setTab("signin");
                setError(null);
                setInfo(null);
              }}
              className="text-slate-500 hover:text-amber-500"
            >
              Back to Sign In
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="font-semibold text-slate-600 dark:text-slate-300 hover:text-amber-500"
          >
            Continue as Guest
          </button>
        </div>
      </div>
    </ModalShell>
  );
};

export const ProfileModal: React.FC<{
  user: User | null;
  displayName: string;
  cloudProjectCount: number;
  localProjectCount: number;
  completedTutorialIds: string[];
  achievements: Achievement[];
  onClose: () => void;
  onOpenSignIn: () => void;
  onSignOut: () => Promise<void>;
  onUpdateDisplayName: (nextName: string) => Promise<void>;
  onRefreshUser: (nextUser: User | null) => void;
  onToggleTutorial: (tutorialId: string) => void;
  onStartTutorialLesson: (dimension: GameDimension, tutorialId: string) => void;
}> = ({
  user,
  displayName,
  cloudProjectCount,
  localProjectCount,
  completedTutorialIds,
  achievements,
  onClose,
  onOpenSignIn,
  onSignOut,
  onUpdateDisplayName,
  onRefreshUser,
  onToggleTutorial,
  onStartTutorialLesson,
}) => {
  const [nameInput, setNameInput] = useState(displayName);
  const [savingName, setSavingName] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [nameSaved, setNameSaved] = useState(false);

  useEffect(() => {
    setNameInput(displayName);
  }, [displayName]);

  const summary = computeTutorialSummary(completedTutorialIds);
  const initials = (displayName || user?.email || "G")
    .trim()
    .slice(0, 2)
    .toUpperCase();

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !user.emailVerified || !nameInput.trim()) return;
    setSavingName(true);
    try {
      await onUpdateDisplayName(nameInput.trim());
      setNameSaved(true);
      window.setTimeout(() => setNameSaved(false), 2000);
    } finally {
      setSavingName(false);
    }
  };

  const handleResendVerification = async () => {
    if (!user) return;
    try {
      await resendVerificationEmail(user);
      setVerifyMsg("Verification email sent! Check your inbox and click Refresh.");
    } catch (err) {
      setVerifyMsg(formatAuthError(err));
    }
  };

  const handleRefreshVerification = async () => {
    const refreshed = await reloadCurrentUser();
    onRefreshUser(refreshed);
    if (refreshed?.emailVerified) {
      setVerifyMsg("Email verified! Cloud sync is now active.");
    } else {
      setVerifyMsg("Not verified yet. Open the verification link in your inbox, then try Refresh again.");
    }
  };

  return (
    <ModalShell title="Creator Profile & Tutorial Progress" onClose={onClose} maxWidth="max-w-2xl">
      <div className="space-y-6">
        {/* Account Header Card */}
        <div className="p-4 rounded-xl bg-slate-50 dark:bg-[#192030] border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-amber-500/40 shrink-0"
                />
              ) : (
                <div className="w-12 h-12 rounded-full bg-amber-500/20 text-amber-500 flex items-center justify-center font-display font-bold text-base shrink-0">
                  {user ? initials : <UserIcon className="w-5 h-5" />}
                </div>
              )}

              <div className="min-w-0">
                <div className="font-display font-bold text-base truncate">
                  {user ? displayName || "Spark Creator" : "Guest Creator"}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate flex items-center gap-1.5">
                  {user ? (
                    <>
                      {user.emailVerified ? (
                        <Cloud className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <MailCheck className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      <span className="truncate">{user.email}</span>
                    </>
                  ) : (
                    <>
                      <HardDrive className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                      <span>
                        Local browser saving active ({localProjectCount} {localProjectCount === 1 ? "local game" : "local games"})
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {user ? (
              <button
                type="button"
                onClick={async () => {
                  await onSignOut();
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-semibold hover:bg-slate-200/70 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenSignIn();
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-slate-950 text-xs font-semibold hover:bg-amber-400"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In for Cloud Sync
              </button>
            )}
          </div>

          {/* Display Name Editor for Verified Signed-in Users */}
          {user && user.emailVerified && (
            <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-700/70">
              <label className="text-xs text-slate-500 shrink-0" htmlFor="profile-display-name">
                Display Name:
              </label>
              <input
                id="profile-display-name"
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={80}
                className="flex-1 min-w-[160px] px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
              />
              <button
                type="submit"
                disabled={savingName || !nameInput.trim() || nameInput.trim() === displayName}
                className="px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-950 text-xs font-semibold disabled:opacity-40"
              >
                {nameSaved ? "Saved!" : savingName ? "Saving..." : "Update Name"}
              </button>
              <span className="text-[11px] text-emerald-500 flex items-center gap-1 ml-auto">
                <ShieldCheck className="w-3.5 h-3.5" />
                {cloudProjectCount} cloud {cloudProjectCount === 1 ? "project" : "projects"}
              </span>
            </form>
          )}

          {/* Unverified Email Notice */}
          {user && !user.emailVerified && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/40 space-y-2 text-xs">
              <div className="font-semibold text-amber-500">
                Verify your email to unlock cloud sync across devices
              </div>
              <p className="text-slate-600 dark:text-slate-300">
                Your projects continue saving locally in this browser until your email is verified.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResendVerification}
                  className="px-3 py-1 rounded-md bg-amber-500 text-slate-950 font-semibold"
                >
                  Resend Verification Email
                </button>
                <button
                  type="button"
                  onClick={handleRefreshVerification}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded-md border border-slate-300 dark:border-slate-600 font-semibold"
                >
                  <RefreshCw className="w-3 h-3" />
                  I Verified — Refresh
                </button>
              </div>
              {verifyMsg && <div className="text-[11px] text-slate-500 dark:text-slate-300">{verifyMsg}</div>}
            </div>
          )}
        </div>

        {/* Tutorial Progress Section */}
        <section className="space-y-3" data-testid="profile-tutorial-section">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-sky-500" />
              Tutorial Progress
            </h3>
            <span className="text-xs font-semibold tabular-nums text-sky-500">
              {summary.completedCount} / {summary.totalCount} Completed ({summary.percent}%)
            </span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full bg-sky-500 transition-all duration-300"
              style={{ width: `${summary.percent}%` }}
            />
          </div>

          <div className="grid grid-cols-1 gap-2">
            {TUTORIAL_MODULES.map((mod) => {
              const done = completedTutorialIds.includes(mod.id);
              return (
                <div
                  key={mod.id}
                  className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                    done
                      ? "bg-emerald-500/10 border-emerald-500/40"
                      : "bg-slate-50 dark:bg-[#192030] border-slate-200 dark:border-slate-700"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onToggleTutorial(mod.id)}
                    aria-label={done ? `Mark ${mod.title} incomplete` : `Mark ${mod.title} completed`}
                    className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold flex items-center gap-2">
                        <span className={done ? "line-through opacity-80" : ""}>{mod.title}</span>
                        <span className="text-[11px] font-normal text-slate-500">· {mod.duration}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{mod.summary}</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onStartTutorialLesson(mod.dimension, mod.id);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 text-sky-500 hover:bg-sky-500 hover:text-slate-950 text-xs font-semibold shrink-0 transition-colors"
                  >
                    <Play className="w-3 h-3" />
                    Practice
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Creator Achievements */}
        <section className="space-y-2.5">
          <h3 className="font-display font-bold text-sm flex items-center gap-2">
            <Award className="w-4 h-4 text-amber-500" />
            Creator Achievements ({achievements.filter((a) => a.unlockedAt !== null).length}/{achievements.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {achievements.map((a) => (
              <div
                key={a.id}
                className={`p-3 rounded-xl border text-xs ${
                  a.unlockedAt
                    ? "bg-emerald-500/10 border-emerald-500/40"
                    : "bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 opacity-70"
                }`}
              >
                <div className="font-semibold flex items-center justify-between">
                  <span>{a.title}</span>
                  <span>{a.unlockedAt ? "Unlocked" : "Locked"}</span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">{a.description}</p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </ModalShell>
  );
};
