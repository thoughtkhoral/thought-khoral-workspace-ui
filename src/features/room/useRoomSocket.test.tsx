import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';

import { REFERENCE_AGENT_ID, createRpcRequest } from '../../api';
import { useRoomSocket, type RoomWebSocket } from './useRoomSocket';

afterEach(cleanup);

const roomId = '10000000-0000-4000-8000-000000000001';
const agent = {
  agentId: '20000000-0000-4000-8000-000000000001',
  displayName: 'Brief Agent',
  skills: ['publish-brief'],
};
const reference = { agentId: REFERENCE_AGENT_ID, displayName: 'Reference Agent', skills: ['summarize-context'] };

class Socket extends EventTarget implements RoomWebSocket {
  readyState: number = WebSocket.CONNECTING;
  readonly sent: string[] = [];

  constructor(readonly protocol = '') { super(); }

  open() {
    this.readyState = WebSocket.OPEN;
    this.dispatchEvent(new Event('open'));
  }

  receive(value: object) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(value) }));
  }

  joined(agents: unknown, events: unknown[] = []) {
    this.receive({
      jsonrpc: '2.0', id: JSON.parse(this.sent[0]!).id,
      result: { events, participants: [], skillAgents: agents },
    });
  }

  send(data: string) { this.sent.push(data); }
  close() { this.readyState = WebSocket.CLOSED; }
  disconnect() {
    this.close();
    this.dispatchEvent(new Event('close'));
  }
}

it.each(['n2n.room.v2', 'n2n.room.v1', ''])('limits admitted skills and invocation to negotiated v2 (%s)', async (protocol) => {
  const socket = new Socket(protocol);
  const createSocket = vi.fn(() => socket);
  const getAccessToken = async () => 'fixture-token';
  const { result } = renderHook(() => useRoomSocket({ roomId, getAccessToken, createSocket }));
  await waitFor(() => expect(createSocket).toHaveBeenCalledWith(expect.any(String), 'fixture-token', ['n2n.room.v2', 'n2n.room.v1']));
  act(() => socket.open());
  expect(JSON.parse(socket.sent[0]!).params.contractVersion).toBe('n2n.room.v1');
  act(() => socket.joined([agent, reference]));
  const isV2 = protocol === 'n2n.room.v2';
  expect(result.current.skillAgents).toEqual(isV2 ? [agent, reference] : []);
  const invoke = createRpcRequest('agent.skill.invoke', roomId, {
    agentId: agent.agentId, skillId: 'publish-brief', input: 'Room fixture',
  });
  act(() => expect(result.current.sendRequest(invoke)).toBe(isV2 ? invoke.id : false));
  if (isV2) expect(JSON.parse(socket.sent[1]!).params.contractVersion).toBe('n2n.room.v2');
  else expect(socket.sent).toHaveLength(1);
  const denied = createRpcRequest('agent.skill.invoke', roomId, {
    agentId: agent.agentId, skillId: 'request-summary', input: 'Unadmitted skill',
  });
  act(() => expect(result.current.sendRequest(denied)).toBe(false));
  expect(socket.sent).toHaveLength(isV2 ? 2 : 1);
});

it('resumes the same projection and requests full replay after a protocol change', async () => {
  const sockets = [new Socket(''), new Socket('n2n.room.v1'), new Socket('n2n.room.v2')];
  const createSocket = vi.fn()
    .mockReturnValueOnce(sockets[0]).mockReturnValueOnce(sockets[1]).mockReturnValueOnce(sockets[2]);
  const getAccessToken = async () => 'fixture-token';
  const { result } = renderHook(() => useRoomSocket({ roomId, getAccessToken, createSocket, reconnectDelayMs: 0 }));
  await waitFor(() => expect(createSocket).toHaveBeenCalledTimes(1));
  act(() => {
    sockets[0]!.open();
    sockets[0]!.joined(undefined, [{
      contractVersion: 'n2n.room.v1', roomId, requestId: 'fixture', sequence: 5,
      eventId: 'message-5', occurredAt: '2026-12-07T12:00:00Z', eventType: 'message.created',
      actor: { id: 'human', role: 'human' }, payload: { text: 'Legacy event' },
    }]);
    sockets[0]!.disconnect();
  });
  expect(result.current.lastSequence).toBe(5);
  await waitFor(() => expect(createSocket).toHaveBeenCalledTimes(2));
  act(() => sockets[1]!.open());
  expect(JSON.parse(sockets[1]!.sent[0]!).params.afterSequence).toBe(5);
  act(() => sockets[1]!.disconnect());
  await waitFor(() => expect(createSocket).toHaveBeenCalledTimes(3));
  act(() => sockets[2]!.open());
  expect(JSON.parse(sockets[2]!.sent[0]!).params.afterSequence).toBeUndefined();
  expect(result.current.events).toEqual([]);
});
