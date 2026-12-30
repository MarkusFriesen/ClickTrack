'use client';

import { FreePlayLink } from '@/components/shared/FreePlayLink';
import { InstallHint } from '@/components/shared/InstallHint';
import { UpdateReady } from '@/components/shared/UpdateReady';
import { Wordmark } from '@/components/shared/Wordmark';
import { useHubMode } from '@/lib/client/hubMode';
import type { SessionUser } from '@/lib/types';
import { HubJoinForm } from './HubJoinForm';
import { LoginForm } from './LoginForm';
import { SavedServices } from './SavedServices';
import { SignInChurch } from './SignInChurch';

/** The sign-in screen; what works without signing in is offered below the form. */
export function Login({ onSignedIn }: { onSignedIn: (user: SessionUser) => void }) {
  const hub = useHubMode();
  return (
    <main className="login">
      <Wordmark />
      <UpdateReady />
      {hub ? (
        <HubJoinForm />
      ) : (
        <>
          <SignInChurch />
          <LoginForm onSignedIn={onSignedIn} />
        </>
      )}
      <SavedServices />
      <FreePlayLink marginTop={8} />
      <InstallHint />
    </main>
  );
}
