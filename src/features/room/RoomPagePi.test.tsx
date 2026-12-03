import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { MentionComposer } from './MentionComposer';
import { RoomPage } from './RoomPage';
import type { RoomWebSocket } from './useRoomSocket';

const roomId = '09301130-2026-4000-8000-000000000001';
const agentId = '74686f75-6768-746b-686f-72616c000005';
const taskId = 'a7b349b5-28ec-4df6-a0c9-4f71832856c0';
const replyId = 'a7b349b5-28ec-4df6-a0c9-4f71832856c1';
const triggerEventId = 'a7b349b5-28ec-4df6-a0c9-4f71832856c2';
const profileVersion = 'thought-khoral.room-text-turn.v1';
const admission = { profileVersion, roomId, agentId, displayName: 'Pi Agent' };

class Socket extends EventTarget implements RoomWebSocket {
  readyState = 0;
  sent: string[] = [];
  send(data: string) { this.sent.push(data); }
  close() { this.readyState = 3; }
  disconnect() { this.close(); this.dispatchEvent(new Event('close')); }
  open() { this.readyState = 1; this.dispatchEvent(new Event('open')); }
  receive(data: unknown) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(data) }));
  }
}
const token = async () => 'synthetic-token';
const response = (value: unknown, status = 200) => Response.json(value, { status });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function enter(fetcher: ReturnType<typeof vi.fn>, role: 'human' | 'agent' = 'human') {
  vi.stubGlobal('fetch', fetcher);
  const socket = new Socket();
  const createSocket = vi.fn(() => socket);
  render(<Suspense fallback={null}>
    <RoomPage roomId={roomId} participantRole={role} getAccessToken={token}
      createSocket={createSocket} piRoomTurns />
  </Suspense>);
  fireEvent.click(screen.getByRole('button', { name: 'Enter room' }));
  await waitFor(() => expect(createSocket).toHaveBeenCalledOnce(), { timeout: 3_000 });
  act(() => socket.open());
  await screen.findByRole('combobox', { name: 'Message' });
  return { socket, createSocket };
}

const send = (text: string) => {
  fireEvent.change(screen.getByRole('combobox', { name: 'Message' }), { target: { value: text } });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
};

it('withholds Pi when the broker denies the human and room', async () => {
  const fetcher = vi.fn(async (_url: string) => response({}, 403));
  await enter(fetcher);
  await waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  expect(String(fetcher.mock.calls[0]![0])).toContain(`/rooms/${roomId}/admission`);
  expect(screen.queryByRole('option', { name: 'Pi Agent' })).toBeNull();
});

it('publishes quoted mentions as ordinary chat and holds drafts with targeted Pi delivery', async () => {
  const fetcher = vi.fn(async () => response(admission));
  const { socket } = await enter(fetcher);
  await screen.findByRole('option', { name: 'Pi Agent' });
  send('Please quote "@pi-agent"');
  const chatRequests = () => socket.sent.map(item => JSON.parse(item)).filter(item => item.method === 'chat.send');
  expect(chatRequests()).toEqual([expect.objectContaining({
    params: expect.objectContaining({ text: 'Please quote "@pi-agent"', mentions: [], delivery: 'room' }),
  })]);
  await waitFor(() => expect((screen.getByRole('combobox', { name: 'Message' }) as HTMLTextAreaElement).value).toBe(''));
  fireEvent.change(screen.getByRole('combobox', { name: 'Message delivery' }), { target: { value: 'mentioned' } });
  send('Keep this quote "@pi-agent"');
  expect(chatRequests()).toHaveLength(1);
  expect((screen.getByRole('combobox', { name: 'Message' }) as HTMLTextAreaElement).value).toBe('Keep this quote "@pi-agent"');
  send('@pi-agent private fixture draft');
  await screen.findByText(/Pi replies are shared with everyone/);
  expect((screen.getByRole('combobox', { name: 'Message' }) as HTMLTextAreaElement).value).toContain('private fixture draft');
  expect(fetcher).toHaveBeenCalledOnce();
});

it('keeps a draft for a selected Pi target if admission is withdrawn', () => {
  const onSend = vi.fn();
  const props = { participants: [], isConnected: true, onSend };
  const pi = { admitted: true, submit: vi.fn(), status: null, error: null };
  const { rerender } = render(<MentionComposer {...props} pi={pi} />);
  fireEvent.change(screen.getByRole('combobox', { name: 'Conversation target' }), { target: { value: agentId } });
  rerender(<MentionComposer {...props} />);
  send('Retain this draft');
  expect(screen.getByText('Pi is unavailable in this room.')).toBeTruthy();
  expect((screen.getByRole('combobox', { name: 'Message' }) as HTMLTextAreaElement).value).toBe('Retain this draft');
  expect(onSend).not.toHaveBeenCalled();
});

it('retries the same reservation after a socket disconnect and displays one broker reply', async () => {
  const bodies: Record<string, unknown>[] = [];
  const fetcher = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'POST') {
      bodies.push(JSON.parse(String(init.body)));
      if (bodies.length === 1) throw new Error('lost response');
      return response({ profileVersion, roomId, agentId, triggerEventId, taskId }, 202);
    }
    if (url.endsWith('/admission')) return response(admission);
    return response({ profileVersion, roomId, agentId, taskId, triggerEventId,
      state: 'completed', replyEventId: replyId, failure: null });
  });
  const { socket, createSocket } = await enter(fetcher);
  await screen.findByRole('option', { name: 'Pi Agent' });
  fireEvent.change(screen.getByRole('combobox', { name: 'Conversation target' }), { target: { value: agentId } });
  send('Fixture question');
  await screen.findByText(/Pi could not accept the message/);
  act(() => socket.disconnect());
  await waitFor(() => expect(createSocket).toHaveBeenCalledTimes(2), { timeout: 2_000 });
  act(() => socket.open());
  await screen.findByRole('option', { name: 'Pi Agent' });
  fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
  await waitFor(() => expect(bodies).toHaveLength(2));
  expect(bodies[0]).toEqual(bodies[1]);
  expect(bodies[0]).toMatchObject({ roomId, agentId, text: '@pi-agent Fixture question', delivery: 'room' });
  await screen.findByText('Pi turn completed');
  act(() => socket.receive({
    contractVersion: 'n2n.room.v1', roomId, sequence: 1, eventId: replyId, requestId: bodies[0]!.requestId,
    occurredAt: new Date().toISOString(), eventType: 'message.created',
    actor: { id: agentId, role: 'agent', displayName: 'Pi Agent' },
    payload: { text: 'Persisted Pi reply', mentions: [], audienceIds: [], delivery: 'room' },
  }));
  await waitFor(() => expect(document.getElementById(replyId)?.textContent).toContain('Persisted Pi reply'));
  expect(document.querySelectorAll(`[id="${replyId}"]`)).toHaveLength(1);
  expect(socket.sent.filter(item => JSON.parse(item).method === 'chat.send')).toHaveLength(0);
});
