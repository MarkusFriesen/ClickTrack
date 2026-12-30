'use client';

import { useEffect, useState } from 'react';
import { BEAMER_CHANNEL, EMPTY_STATE, type BeamerMessage, type BeamerState } from '@/lib/beamer/messages';

/**
 * What the stage window says is to be shown. Asks for it when it opens, so a reload goes on where it was;
 * `full`: the window fills its screen, for the operator to know. */
export function useBeamerState(full: boolean): BeamerState {
  const [state, setState] = useState(EMPTY_STATE);
  useEffect(() => {
    const channel = new BroadcastChannel(BEAMER_CHANNEL);
    const post = (message: BeamerMessage) => channel.postMessage(message);
    channel.onmessage = (e: MessageEvent<BeamerMessage>) => {
      const message = e.data;
      if (message.type === 'state') setState(message.state);
      else if (message.type === 'ping') post({ type: 'hello', full });
      else if (message.type === 'close') window.close();
    };
    post({ type: 'hello', full });
    const leave = () => post({ type: 'bye' });
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      channel.close();
    };
  }, [full]);
  return state;
}
