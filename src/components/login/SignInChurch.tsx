'use client';

import { useState, useEffect } from 'react';
import { api } from '@/lib/client/api';

/**
 * Whose ChurchTools the sign-in goes to: the ChurchTools mark and the church name (CHURCH_NAME, else the siteName
 * of the ChurchTools instance, from GET /api/branding). Without a name (switched off, unknown, request failed,
 * offline) the line stays empty; it keeps its height in every state, so nothing below it moves.
 */
export function SignInChurch() {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.branding().then(
      (b) => {
        if (live) setName(b.churchName);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, []);

  return (
    <p className="signin-church">
      {name && (
        <>
          {/* the symbol of the ChurchTools logo (cropped from it, not redrawn) */}
          {/* eslint-disable-next-line @next/next/no-img-element -- static file, no image optimizer in this app */}
          <img src="/churchtools-mark.png" alt="ChurchTools" width={95} height={92} />
          <span>{name}</span>
        </>
      )}
    </p>
  );
}
