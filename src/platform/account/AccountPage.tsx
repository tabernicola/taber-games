import { useEffect, useState, type FormEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole, Mail, UserRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { SiteHeader } from "@/platform/layout/SiteHeader";
import { useAuth } from "@/platform/hooks/useAuth";
import { useI18n } from "@/platform/i18n";
import { getAccountCopy } from "./accountCopy";
import {
  hasPasswordIdentity,
  normalizeDisplayName,
  validateDisplayName,
  validatePasswordChange,
} from "./accountRules";
import { updateProfileName } from "./profile";
import { useProfile } from "./useProfile";

const INPUT_CLASS =
  "mt-2 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground outline-none transition-colors focus:border-neon-pink";
const BUTTON_CLASS =
  "rounded-lg border border-neon-pink bg-neon-pink/15 px-4 py-2.5 text-sm font-semibold text-neon-pink transition-colors hover:bg-neon-pink/25 disabled:cursor-not-allowed disabled:opacity-50";

/** Render the private profile and password forms for the signed-in user. */
export function AccountPage() {
  const { slug } = useI18n();
  const tx = getAccountCopy(slug);
  const { user } = useAuth();
  const profile = useProfile(user);
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);

  useEffect(() => {
    if (!nameTouched) setName(profile.displayName);
  }, [profile.displayName, nameTouched]);

  if (!user) return null;
  const nameError = validateDisplayName(name);
  const unchanged = normalizeDisplayName(name) === profile.displayName;

  return (
    <div className="min-h-screen bg-background">
      <SiteHeader />
      <main className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
        <h1 className="font-display text-3xl tracking-wide text-neon-pink text-glow-pink">
          {tx.title}
        </h1>
        <p className="mt-3 text-sm text-muted-foreground">{tx.description}</p>
        <div className="mt-5 flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm">
          <Mail className="h-4 w-4 text-neon-cyan" aria-hidden="true" />
          <span className="text-muted-foreground">{tx.email}</span>
          <span className="min-w-0 flex-1 truncate text-right text-foreground">{user.email}</span>
        </div>
        <ProfileForm
          userId={user.id}
          name={name}
          setName={setName}
          nameError={nameError}
          unchanged={unchanged}
          onEdit={() => setNameTouched(true)}
        />
        {hasPasswordIdentity(user) ? <PasswordForm /> : <GooglePasswordNote />}
      </main>
    </div>
  );
}

type ProfileFormProps = {
  userId: string;
  name: string;
  setName: (name: string) => void;
  nameError: ReturnType<typeof validateDisplayName>;
  unchanged: boolean;
  onEdit: () => void;
};

/** Save only the profile; existing score rows are deliberately left untouched. */
function ProfileForm({ userId, name, setName, nameError, unchanged, onEdit }: ProfileFormProps) {
  const { slug } = useI18n();
  const tx = getAccountCopy(slug);
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);
  const mutation = useMutation({
    mutationFn: () => updateProfileName(userId, name),
    onSuccess: (savedProfile) => {
      queryClient.setQueryData(["profile", userId], savedProfile);
      setSaved(true);
    },
  });
  const errorMessage =
    nameError === "required" ? tx.nameRequired : nameError === "tooLong" ? tx.nameTooLong : null;

  /** Validate and submit the current display-name form. */
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSaved(false);
    if (!nameError && !unchanged) mutation.mutate();
  };

  return (
    <section className="mt-8 rounded-2xl border border-border bg-card p-5 shadow-xl sm:p-6">
      <div className="flex items-center gap-3">
        <UserRound className="h-5 w-5 text-neon-pink" aria-hidden="true" />
        <h2 className="font-display text-lg text-foreground">{tx.profileTitle}</h2>
      </div>
      <form onSubmit={submit} className="mt-5">
        <label htmlFor="display-name" className="text-sm font-medium text-foreground">
          {tx.nameLabel}
        </label>
        <input
          id="display-name"
          value={name}
          onChange={(event) => {
            onEdit();
            setSaved(false);
            setName(event.target.value);
          }}
          maxLength={24}
          autoComplete="nickname"
          className={INPUT_CLASS}
        />
        <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{tx.nameHint}</p>
        {errorMessage && <p className="mt-3 text-sm text-destructive">{errorMessage}</p>}
        {mutation.isError && <p className="mt-3 text-sm text-destructive">{tx.saveError}</p>}
        {saved && <p className="mt-3 text-sm text-neon-cyan">{tx.nameSaved}</p>}
        <button
          type="submit"
          disabled={Boolean(nameError) || unchanged || mutation.isPending}
          className={`${BUTTON_CLASS} mt-5`}
        >
          {mutation.isPending ? tx.saving : tx.saveName}
        </button>
      </form>
    </section>
  );
}

/** Require the current password before setting a new one. */
function PasswordForm() {
  const { slug } = useI18n();
  const tx = getAccountCopy(slug);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saved, setSaved] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const mutation = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.auth.updateUser({
        password: next,
        current_password: current,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      setCurrent("");
      setNext("");
      setConfirmation("");
      setSubmitted(false);
      setSaved(true);
    },
  });
  const validation = validatePasswordChange(current, next, confirmation);
  const validationMessage = !submitted
    ? null
    : validation === "currentRequired"
      ? tx.currentRequired
      : validation === "tooShort"
        ? tx.passwordTooShort
        : validation === "mismatch"
          ? tx.passwordMismatch
          : null;

  /** Validate the matching passwords and request the authenticated change. */
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    setSaved(false);
    if (!validation) mutation.mutate();
  };

  return (
    <section className="mt-6 rounded-2xl border border-border bg-card p-5 shadow-xl sm:p-6">
      <div className="flex items-center gap-3">
        <LockKeyhole className="h-5 w-5 text-neon-pink" aria-hidden="true" />
        <h2 className="font-display text-lg text-foreground">{tx.passwordTitle}</h2>
      </div>
      <form onSubmit={submit} className="mt-5 space-y-4">
        <PasswordInput
          id="current-password"
          label={tx.currentPassword}
          value={current}
          onChange={setCurrent}
          autoComplete="current-password"
        />
        <PasswordInput
          id="new-password"
          label={tx.newPassword}
          value={next}
          onChange={setNext}
          autoComplete="new-password"
        />
        <PasswordInput
          id="confirm-password"
          label={tx.confirmPassword}
          value={confirmation}
          onChange={setConfirmation}
          autoComplete="new-password"
        />
        {validationMessage && <p className="text-sm text-destructive">{validationMessage}</p>}
        {mutation.isError && <p className="text-sm text-destructive">{tx.passwordError}</p>}
        {saved && <p className="text-sm text-neon-cyan">{tx.passwordSaved}</p>}
        <button type="submit" disabled={mutation.isPending} className={BUTTON_CLASS}>
          {mutation.isPending ? tx.saving : tx.changePassword}
        </button>
      </form>
    </section>
  );
}

type PasswordInputProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
};

/** Render one labelled password field. */
function PasswordInput({ id, label, value, onChange, autoComplete }: PasswordInputProps) {
  return (
    <label htmlFor={id} className="block text-sm font-medium text-foreground">
      {label}
      <input
        id={id}
        type="password"
        required
        value={value}
        onChange={(event) => onChange(event.target.value)}
        autoComplete={autoComplete}
        className={INPUT_CLASS}
      />
    </label>
  );
}

/** Explain password management for accounts without an email identity. */
function GooglePasswordNote() {
  const { slug } = useI18n();
  return (
    <p className="mt-6 rounded-xl border border-border bg-card p-5 text-sm leading-relaxed text-muted-foreground">
      {getAccountCopy(slug).googlePassword}
    </p>
  );
}
