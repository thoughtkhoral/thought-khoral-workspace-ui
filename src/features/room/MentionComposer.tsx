import { Alert, Button, FormGroup, TextArea } from '@patternfly/react-core';
import { useMemo, useState, type KeyboardEvent } from 'react';

import type { ChatMention, ChatSendValues, RoomParticipant } from '../../api';
import { CODEX_AGENT_ID, isDirectAgentMention, isDirectCodexMention } from './conversationApi';
import type { AgentConversation } from './useAgentConversation';
import { PI_AGENT_ID, PI_TOKEN, type PiRoomTurn } from './usePiRoomTurn';
import {
  activeMentionQuery,
  insertMention,
  mentionTokens,
  mentionOptions,
  unresolvedMentionTokens,
  type MentionOption,
} from './mentions';

export interface MentionComposerProps {
  participants: readonly RoomParticipant[];
  isConnected: boolean;
  onSend: (values: ChatSendValues) => void | boolean | Promise<void | boolean>;
  conversation?: AgentConversation;
  pi?: PiRoomTurn;
}

const maxResolvedTargets = 50;
const mentionSuggestionsId = 'mention-suggestions';

function mentionOptionId(option: MentionOption): string {
  return `mention-option-${option.token}`;
}

function selectedMentions(value: string, options: readonly MentionOption[]): ChatMention[] {
  const usedTokens = new Set(mentionTokens(value).map((mention) => mention.token));
  const unique = new Set<string>();
  const mentions: ChatMention[] = [];
  for (const option of options) {
    if (!usedTokens.has(option.token) || unique.has(option.token)) continue;
    unique.add(option.token);
    mentions.push(option.type === 'participant'
      ? { type: 'participant', id: option.participant.id, token: option.token }
      : { type: 'alias', alias: option.alias });
  }
  return mentions;
}

export function MentionComposer({ participants, isConnected, onSend, conversation, pi }: MentionComposerProps) {
  const brokerOptions = useMemo(() => mentionOptions(participants).map(option => {
    if (conversation && option.type === 'participant' &&
        option.participant.role === 'agent' && option.participant.id === CODEX_AGENT_ID) {
      return { ...option, token: 'codex-agent' };
    }
    return option;
  }), [participants, Boolean(conversation)]);
  const options = useMemo<MentionOption[]>(() => {
    if (!pi) return brokerOptions;
    // Admission enables Pi invocation before Pi appears in the broker roster.
    return [{
      type: 'participant',
      participant: { id: PI_AGENT_ID, displayName: 'Pi Agent', role: 'agent', online: true },
      token: PI_TOKEN,
    }, ...brokerOptions.filter(option => option.token !== PI_TOKEN)];
  }, [brokerOptions, Boolean(pi)]);
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [delivery, setDelivery] = useState<'room' | 'mentioned'>('room');
  const [target, setTarget] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const query = activeMentionQuery(text, cursor);
  const suggestions = isMenuOpen && query
    ? options.filter((option) => option.token.startsWith(query.query.toLowerCase()))
    : [];
  const unresolved = unresolvedMentionTokens(text, options);
  const mentions = selectedMentions(text, options);
  const exceedsTargetLimit = mentions.length > maxResolvedTargets;
  const piSelected = target === PI_AGENT_ID;
  const cannotSend = !text.trim() || !isConnected || isSending || unresolved.length > 0 ||
    exceedsTargetLimit || (delivery === 'mentioned' && mentions.length === 0 && !piSelected);

  const choose = (option: MentionOption) => {
    const inserted = insertMention(text, cursor, option);
    setText(inserted.value);
    setCursor(inserted.cursor);
    setActiveIndex(0);
    setIsMenuOpen(false);
  };

  const submit = async () => {
    if (cannotSend) return;
    setSendError(null);
    if (piSelected && !pi) {
      setSendError('Pi is unavailable in this room.');
      return;
    }
    let values: ChatSendValues = { text: text.trim(), mentions, delivery };
    const option = options.find(option => option.type === 'participant' && option.participant.id === target);
    const canSelect = (option?.type === 'participant' && conversation && option.participant.id === CODEX_AGENT_ID) ||
      (option?.type === 'participant' && pi && option.participant.id === PI_AGENT_ID);
    if (canSelect && option?.type === 'participant' &&
        !isDirectAgentMention(values.text, values.mentions, option.participant.id, option.token)) {
      values = {
        ...values,
        text: `@${option.token} ${values.text}`,
        mentions: [
          { type: 'participant', id: option.participant.id, token: option.token },
          ...mentions.filter(mention => mention.type !== 'participant' || mention.id !== option.participant.id),
        ],
      };
    }
    const addressed = isDirectCodexMention(values.text, values.mentions);
    const addressedPi = pi && isDirectAgentMention(values.text, values.mentions, PI_AGENT_ID, PI_TOKEN);
    if (addressed && conversation && addressedPi) {
      setSendError('Choose one conversation target.');
      return;
    }
    if (addressedPi && delivery !== 'room') {
      setSendError('Pi replies are shared with everyone in the room. Choose room delivery.');
      return;
    }
    if (addressed && conversation && delivery !== 'room') {
      setSendError('Codex conversations are available to everyone in the room. Choose room delivery.');
      return;
    }
    const rosterHasPiOption = brokerOptions.some(option =>
      option.type === 'participant' && option.participant.id === PI_AGENT_ID && option.token === PI_TOKEN);
    const brokerValues = pi && !rosterHasPiOption ? {
      ...values,
      mentions: values.mentions.filter(mention =>
        mention.type !== 'participant' || mention.id !== PI_AGENT_ID || mention.token !== PI_TOKEN),
    } : values;
    if (delivery === 'mentioned' && brokerValues.mentions.length === 0) {
      setSendError('Mention a room participant for private delivery.');
      return;
    }
    setIsSending(true);
    try {
      const accepted = addressedPi && pi ? await pi.submit(values.text)
        : addressed && conversation ? await conversation.submit(brokerValues) : await onSend(brokerValues);
      if (accepted !== false) {
        setText('');
        setCursor(0);
      }
    } catch {
      setSendError('The message could not be sent. Your draft is retained.');
    } finally {
      setIsSending(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (suggestions.length > 0) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((index) => (index + 1) % suggestions.length);
        return;
      }
      if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((index) => (index - 1 + suggestions.length) % suggestions.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        event.preventDefault();
        choose(suggestions[activeIndex] ?? suggestions[0]!);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setCursor(0);
        setIsMenuOpen(false);
        return;
      }
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <div className="thought-khoral-mention-composer">
      {(conversation || pi || piSelected) && (
        <FormGroup label="Conversation target" fieldId="conversation-target">
          <select
            id="conversation-target"
            aria-label="Conversation target"
            value={target}
            disabled={!isConnected || isSending}
            onChange={event => setTarget(event.target.value)}
          >
            <option value="">Room chat</option>
            {participants
              .filter(participant => conversation && participant.id === CODEX_AGENT_ID && participant.role === 'agent')
              .map(participant => (
                <option key={participant.id} value={participant.id}>{participant.displayName}</option>
              ))}
            {(pi || piSelected) && <option value={PI_AGENT_ID} disabled={!pi}>Pi Agent</option>}
          </select>
        </FormGroup>
      )}
      {pi?.error && <Alert variant="danger" isInline title={pi.error} role="alert" />}
      {pi?.status && <div role="status">{pi.status}</div>}
      {sendError && (
        <Alert variant="danger" isInline title="Message retained" role="alert">{sendError}</Alert>
      )}
      <FormGroup label="Message delivery" fieldId="message-delivery">
        <select
          id="message-delivery"
          aria-label="Message delivery"
          value={delivery}
          onChange={(event) => setDelivery(event.target.value as 'room' | 'mentioned')}
        >
          <option value="room">Everyone in room</option>
          <option value="mentioned">Mentioned participants only</option>
        </select>
      </FormGroup>
      {unresolved.length > 0 && (
        <Alert variant="danger" isInline title="Unknown mention" role="alert">
          Unknown mention token: {unresolved.join(', ')}
        </Alert>
      )}
      {exceedsTargetLimit && (
        <Alert variant="danger" isInline title="Too many mention targets" role="alert">
          A message can include at most 50 unique mention targets.
        </Alert>
      )}
      <div className="thought-khoral-mention-input">
        <TextArea
          aria-label="Message"
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={suggestions.length > 0}
          aria-controls={suggestions.length > 0 ? mentionSuggestionsId : undefined}
          aria-activedescendant={suggestions.length > 0
            ? mentionOptionId(suggestions[activeIndex] ?? suggestions[0]!)
            : undefined}
          value={text}
          isDisabled={!isConnected || isSending}
          resizeOrientation="vertical"
          rows={3}
          onChange={(event) => {
            setText(String(event.target.value));
            setCursor(event.target.selectionStart ?? event.target.value.length);
            setActiveIndex(0);
            setIsMenuOpen(true);
          }}
          onKeyDown={onKeyDown}
          onClick={(event) => {
            setCursor(event.currentTarget.selectionStart ?? text.length);
            setIsMenuOpen(true);
          }}
          onSelect={(event) => {
            setCursor(event.currentTarget.selectionStart ?? text.length);
            setIsMenuOpen(true);
          }}
        />
        <Button
          aria-label="Send message"
          isDisabled={cannotSend}
          onClick={submit}
          variant="primary"
        >
          Send
        </Button>
        {suggestions.length > 0 && (
          <ul
            id={mentionSuggestionsId}
            className="thought-khoral-mention-menu"
            role="listbox"
            aria-label="Mention suggestions"
          >
            {suggestions.map((option, index) => (
              <li
                key={option.token}
                id={mentionOptionId(option)}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => choose(option)}
              >
                @{option.token}{option.type === 'participant' ? ` — ${option.participant.displayName}` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
