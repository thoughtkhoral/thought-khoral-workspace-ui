// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef, useState } from 'react';

import { readResponse } from './conversationApi';

export const PI_AGENT_ID = '74686f75-6768-746b-686f-72616c000005';
export const PI_TOKEN = 'pi-agent';
const PROFILE = 'thought-khoral.room-text-turn.v1';
const API = '/api/room-text-turns/v1';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const isId = (value: unknown): value is string => typeof value === 'string' && uuid.test(value);

interface View {
  roomId: string;
  taskId: string;
  triggerEventId: string;
  state: 'reserved' | 'running' | 'completed' | 'failed' | 'expired';
}

async function request(path: string, getAccessToken: () => Promise<string>, signal: AbortSignal, body?: unknown) {
  const token = await getAccessToken();
  if (signal.aborted) throw new Error('stale room request');
  return fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, Accept: 'application/json',
      ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal, cache: 'no-store', credentials: 'omit', mode: 'same-origin', redirect: 'error',
  });
}

async function boundResponse(response: Response, roomId: string, code: number): Promise<Record<string, unknown>> {
  if (response.status !== code) throw new Error('Pi room request failed');
  const body = await readResponse(response) as Record<string, unknown> | null;
  if (body?.profileVersion !== PROFILE || body.roomId !== roomId || body.agentId !== PI_AGENT_ID) {
    throw new Error('Pi room response binding mismatch');
  }
  return body;
}

export function usePiRoomTurn(roomId: string | undefined, enabled: boolean, getAccessToken: () => Promise<string>) {
  const [admittedRoom, setAdmittedRoom] = useState<string>();
  const [view, setView] = useState<View>();
  const [error, setError] = useState<string | null>(null);
  const active = useRef<{ roomId: string; controller: AbortController }>(null);
  const retry = useRef<{ text: string; requestId: string }>(null);

  useEffect(() => {
    setAdmittedRoom(undefined);
    setView(undefined);
    setError(null);
    retry.current = null;
    if (!enabled || !isId(roomId)) return;
    const controller = new AbortController();
    active.current = { roomId, controller };
    const { signal } = controller;
    void request(`/rooms/${roomId}/admission`, getAccessToken, signal)
      .then(response => boundResponse(response, roomId, 200))
      .then(body => {
        if (!signal.aborted && body.displayName === 'Pi Agent') setAdmittedRoom(roomId);
      }).catch(() => {});
    return () => {
      controller.abort();
      active.current = null;
    };
  }, [enabled, roomId, getAccessToken]);

  const task = view?.roomId === roomId && view && ['reserved', 'running'].includes(view.state) ? view : null;
  const taskId = task?.taskId;
  const triggerEventId = task?.triggerEventId;
  useEffect(() => {
    if (!enabled || !roomId || !taskId) return;
    const controller = new AbortController();
    const { signal } = controller;
    let timer: ReturnType<typeof setTimeout>;
    const stopAt = Date.now() + 125_000;
    async function poll() {
      try {
        const response = await request(`/rooms/${roomId!}/tasks/${taskId}`, getAccessToken, signal);
        const result = await boundResponse(response, roomId!, 200);
        const state = result.state as View['state'];
        if (result.taskId !== taskId || result.triggerEventId !== triggerEventId ||
            !['reserved', 'running', 'completed', 'failed', 'expired'].includes(state)) throw new Error('invalid Pi view');
        if (signal.aborted) return;
        setView(previous => previous && previous.taskId === taskId ? { ...previous, state } : previous);
        if (state === 'failed' || state === 'expired') setError('Pi could not complete the turn.');
        if (!['reserved', 'running'].includes(state)) return;
      } catch {
        if (signal.aborted) return;
      }
      if (Date.now() < stopAt) timer = setTimeout(poll, 650);
      else setError('Pi turn status is unavailable. Check the room for a reply.');
    }
    void poll();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [enabled, roomId, taskId, triggerEventId, getAccessToken]);

  async function submit(text: string): Promise<boolean> {
    const context = active.current;
    if (!enabled || !context || context.roomId !== roomId || admittedRoom !== roomId) return false;
    const { signal } = context.controller;
    setError(null);
    const requestId = retry.current?.text === text ? retry.current.requestId : crypto.randomUUID();
    retry.current = { text, requestId };
    try {
      const response = await request('/turns', getAccessToken, signal, {
        profileVersion: PROFILE, roomId, agentId: PI_AGENT_ID, requestId, delivery: 'room', text,
      });
      const body = await boundResponse(response, context.roomId, 202);
      if (!isId(body.taskId) || !isId(body.triggerEventId)) throw new Error('invalid Pi reservation');
      if (signal.aborted) return false;
      retry.current = null;
      setView({ roomId: context.roomId, taskId: body.taskId, triggerEventId: body.triggerEventId, state: 'reserved' });
      return true;
    } catch {
      if (!signal.aborted) setError('Pi could not accept the message. Your draft is retained.');
      return false;
    }
  }

  return {
    admitted: Boolean(enabled && admittedRoom === roomId && roomId),
    submit,
    status: view?.roomId !== roomId || !view ? null
      : view.state === 'completed' ? 'Pi turn completed'
      : ['reserved', 'running'].includes(view.state) ? 'Pi is working' : null,
    error,
  };
}

export type PiRoomTurn = ReturnType<typeof usePiRoomTurn>;
