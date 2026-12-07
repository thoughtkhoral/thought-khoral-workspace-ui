import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

import {
  CONTRACT_VERSION,
  ROOM_V2,
  createRpcRequest,
  isRoomEvent,
  isParticipantUpdate,
  projectRoomParticipants,
  readGatewayError,
  readParticipants,
  readSkillAgents,
  type GatewayError,
  type RoomEvent,
  type RoomParticipant,
  type RoomSkillAgent,
  type RpcRequest,
} from '../../api';

export interface RoomWebSocket {
  readonly readyState: number;
  readonly protocol?: string;
  addEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  removeEventListener(type: string, listener: EventListenerOrEventListenerObject): void;
  send(data: string): void;
  close(): void;
}

export type AuthenticatedSocketFactory = (
  url: string,
  accessToken: string,
  protocols: readonly string[],
) => RoomWebSocket;

export interface UseRoomSocketOptions {
  roomId?: string;
  getAccessToken: () => Promise<string>;
  createSocket: AuthenticatedSocketFactory;
  url?: string;
  reconnectDelayMs?: number;
}

export type ConnectionStatus =
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'disconnected';

function defaultSocketUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeEventParticipants(
  current: readonly RoomParticipant[],
  events: readonly RoomEvent[],
): RoomParticipant[] {
  const participants = new Map(current.map((participant) => [participant.id, participant]));
  for (const participant of projectRoomParticipants(events)) {
    const prior = participants.get(participant.id);
    participants.set(participant.id, {
      ...participant,
      online: prior?.online ?? false,
    });
  }
  return [...participants.values()];
}

export function useRoomSocket({
  roomId,
  getAccessToken,
  createSocket,
  url = defaultSocketUrl(),
  reconnectDelayMs = 1_000,
}: UseRoomSocketOptions) {
  const [events, setEvents] = useState<RoomEvent[]>([]);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [skillAgents, setSkillAgents] = useState<RoomSkillAgent[]>([]);
  const [error, setError] = useState<GatewayError | null>(null);
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [lastSequence, setLastSequence] = useState(0);
  const socketRef = useRef<RoomWebSocket | null>(null);
  const lastSequenceRef = useRef(0);
  const roomProtocolRef = useRef<string | null>(null);
  const acquireToken = useEffectEvent(() => getAccessToken());
  const openSocket = useEffectEvent((endpoint: string, token: string) =>
    createSocket(endpoint, token, [ROOM_V2, CONTRACT_VERSION]));

  useEffect(() => {
    setEvents([]);
    setParticipants([]);
    setSkillAgents([]);
    setError(null);
    setLastSequence(0);
    lastSequenceRef.current = 0;
    roomProtocolRef.current = null;
    if (!roomId) {
      setStatus('disconnected');
    }
  }, [roomId]);

  const appendEvents = useCallback(
    (received: unknown[]) => {
      const normalized = received
        .filter(isRoomEvent)
        .filter((event) => event.roomId === roomId)
        .sort((left, right) => left.sequence - right.sequence)
        .filter((event) => event.sequence > lastSequenceRef.current);
      if (normalized.length === 0) {
        return;
      }

      const newestSequence = normalized.at(-1)!.sequence;
      lastSequenceRef.current = newestSequence;
      setLastSequence(newestSequence);
      setEvents((current) => [...current, ...normalized]);
      setParticipants((current) => mergeEventParticipants(current, normalized));
    },
    [roomId],
  );

  useEffect(() => {
    let cancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let hasConnected = false;

    if (!roomId) {
      socketRef.current?.close();
      socketRef.current = null;
      return () => {
        cancelled = true;
        if (reconnectTimer !== undefined) {
          clearTimeout(reconnectTimer);
        }
        socketRef.current?.close();
        socketRef.current = null;
      };
    }

    const connect = async () => {
      setStatus(hasConnected ? 'reconnecting' : 'connecting');
      try {
        const accessToken = await acquireToken();
        if (cancelled) {
          return;
        }

        const socket = openSocket(url, accessToken);
        socketRef.current = socket;
        let joinId: string | undefined;
        let closed = false;
        const isActive = () => !closed && !cancelled && socketRef.current === socket;

        const onOpen: EventListener = () => {
          if (!isActive()) return;
          const negotiated = socket.protocol === ROOM_V2 ? ROOM_V2 : CONTRACT_VERSION;
          if (roomProtocolRef.current !== null && roomProtocolRef.current !== negotiated) {
            lastSequenceRef.current = 0;
            setLastSequence(0);
            setEvents([]);
            setParticipants([]);
          }
          roomProtocolRef.current = negotiated;
          setSkillAgents([]);
          hasConnected = true;
          setStatus('connected');
          setError(null);
          const afterSequence = lastSequenceRef.current;
          const join = createRpcRequest(
            'room.join',
            roomId,
            afterSequence > 0 ? { afterSequence } : {},
          );
          joinId = join.id;
          socket.send(JSON.stringify(join));
        };
        const onMessage: EventListener = (event) => {
          if (!isActive()) return;
          if (!(event instanceof MessageEvent) || typeof event.data !== 'string') {
            setError({
              code: -32603,
              message: 'The gateway could not complete the request.',
            });
            return;
          }
          let value: unknown;
          try {
            value = JSON.parse(event.data);
          } catch {
            setError({
              code: -32603,
              message: 'The gateway could not complete the request.',
            });
            return;
          }

          const gatewayError = readGatewayError(value);
          if (gatewayError) {
            setError(gatewayError);
            return;
          }
          if (isRoomEvent(value) && (value.contractVersion !== ROOM_V2 || socket.protocol === ROOM_V2)) {
            appendEvents([value]);
            return;
          }
          if (isParticipantUpdate(value)) {
            if (value.params.roomId === roomId) {
              setParticipants(value.params.participants);
            }
            return;
          }
          if (
            isRecord(value) &&
            isRecord(value.result) &&
            Array.isArray(value.result.events)
          ) {
            appendEvents(value.result.events.filter((candidate) => !isRecord(candidate) ||
              candidate.contractVersion !== ROOM_V2 || socket.protocol === ROOM_V2));
            if (value.id === joinId && socket.protocol === ROOM_V2) {
              setSkillAgents(readSkillAgents(value.result.skillAgents));
            }
            const joinedParticipants = readParticipants(value.result.participants);
            if (joinedParticipants) {
              setParticipants(joinedParticipants);
            }
          }
        };
        const onClose: EventListener = () => {
          if (!isActive()) {
            return;
          }
          closed = true;
          setSkillAgents([]);
          setStatus('reconnecting');
          reconnectTimer = setTimeout(connect, reconnectDelayMs);
        };
        const onError: EventListener = () => {
          if (!isActive()) return;
          setError({
            code: -32603,
            message: 'The gateway could not complete the request.',
          });
        };

        socket.addEventListener('open', onOpen);
        socket.addEventListener('message', onMessage);
        socket.addEventListener('close', onClose);
        socket.addEventListener('error', onError);
      } catch {
        if (!cancelled) {
          setStatus('disconnected');
          setError({
            code: -32001,
            message: 'Your session is not authenticated. Sign in again.',
          });
        }
      }
    };

    void connect();
    return () => {
      cancelled = true;
      if (reconnectTimer !== undefined) {
        clearTimeout(reconnectTimer);
      }
      socketRef.current?.close();
      socketRef.current = null;
    };
  }, [appendEvents, reconnectDelayMs, roomId, url]);

  const sendRequest = useCallback(
    (request: RpcRequest) => {
      const socket = socketRef.current;
      const { agentId, skillId } = request.params;
      const canInvokeSkill = socket?.protocol === ROOM_V2 && request.params.contractVersion === ROOM_V2 &&
        skillAgents.some((agent) => agent.agentId === agentId && agent.skills.some((skill) => skill === skillId));
      if (!roomId || request.params.roomId !== roomId || !socket || socket.readyState !== WebSocket.OPEN ||
          (request.method === 'agent.skill.invoke' && !canInvokeSkill)) {
        setError({
          code: -32603,
          message: 'The gateway could not complete the request.',
        });
        return false;
      }
      socket.send(JSON.stringify(request));
      return request.params.requestId;
    },
    [roomId, skillAgents],
  );

  const send = useCallback(
    (
      method: Exclude<RpcRequest['method'], 'room.join' | 'agent.task.start' | 'agent.skill.invoke'>,
      params: object,
    ) => {
      if (!roomId) {
        setError({
          code: -32603,
          message: 'The gateway could not complete the request.',
        });
        return false;
      }
      return sendRequest(createRpcRequest(method, roomId, { ...params }));
    },
    [roomId, sendRequest],
  );

  return { events, participants, skillAgents, error, status, lastSequence, send, sendRequest };
}
