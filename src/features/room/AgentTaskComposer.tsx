import { Button, FormGroup, FormHelperText, HelperText, HelperTextItem, TextArea } from '@patternfly/react-core';
import { useState } from 'react';

import {
  AGENT_TASK_SKILLS,
  createRpcRequest,
  REFERENCE_AGENT_ID,
  type RoomSkillAgent,
  type RpcRequest,
} from '../../api';

export interface AgentTaskComposerProps {
  roomId: string;
  isConnected: boolean;
  skillAgents?: readonly RoomSkillAgent[];
  onStart: (request: RpcRequest) => string | boolean | void;
}

const inputLimit = 8_000;
const sourceId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

export function AgentTaskComposer({
  roomId,
  isConnected,
  skillAgents,
  onStart,
}: AgentTaskComposerProps) {
  const [selectedAgent, setSelectedAgent] = useState('');
  const [selectedSkill, setSelectedSkill] = useState('');
  const [input, setInput] = useState('');
  const trimmedInput = input.trim();
  const agent = skillAgents?.find(({ agentId }) => agentId === selectedAgent) ?? skillAgents?.[0];
  const skills: readonly string[] = agent?.skills ?? AGENT_TASK_SKILLS;
  const skillId = skills.includes(selectedSkill) ? selectedSkill : skills[0]!;
  const publishesBrief = Boolean(agent && skillId === 'publish-brief');
  const needsSource = agent !== undefined && !publishesBrief;
  const canSubmit = isConnected && trimmedInput.length > 0 && (!needsSource || sourceId.test(trimmedInput));

  const submit = () => {
    if (!canSubmit) return;
    const sent = onStart(createRpcRequest(agent ? 'agent.skill.invoke' : 'agent.task.start', roomId, {
      agentId: agent?.agentId ?? REFERENCE_AGENT_ID,
      skillId,
      input: trimmedInput,
    }));
    if (sent !== false) setInput('');
  };

  return (
    <section className="thought-khoral-agent-task-composer" aria-label={agent ? 'Start agent task' : 'Start Reference Agent task'}>
      {agent ? (
        <FormGroup label="Agent" fieldId="agent-task-agent">
          <select
            id="agent-task-agent"
            value={agent.agentId}
            disabled={!isConnected}
            onChange={(event) => {
              setSelectedAgent(event.target.value);
              setSelectedSkill('');
              setInput('');
            }}
          >
            {skillAgents?.map((option) => (
              <option key={option.agentId} value={option.agentId}>{option.displayName}</option>
            ))}
          </select>
        </FormGroup>
      ) : <p>Reference Agent: <code>{REFERENCE_AGENT_ID}</code></p>}
      <FormGroup label="Agent task skill" fieldId="agent-task-skill">
        <select
          id="agent-task-skill"
          aria-label="Agent task skill"
          value={skillId}
          disabled={!isConnected}
          onChange={(event) => {
            setSelectedSkill(event.target.value);
            setInput('');
          }}
        >
          {skills.map((skill) => (
            <option key={skill} value={skill}>{skill}</option>
          ))}
        </select>
      </FormGroup>
      <FormGroup label="Agent task input" fieldId="agent-task-input">
        <TextArea
          id="agent-task-input"
          aria-label="Agent task input"
          aria-describedby={agent ? 'agent-task-input-help' : undefined}
          value={input}
          maxLength={inputLimit}
          isDisabled={!isConnected}
          rows={3}
          resizeOrientation="vertical"
          onChange={(event) => setInput(String(event.target.value).slice(0, inputLimit))}
        />
        {agent && (
          <FormHelperText>
            <HelperText id="agent-task-input-help">
              <HelperTextItem>
                {publishesBrief
                  ? 'The published brief is visible to everyone in the room.'
                  : 'Enter the event ID of a published room brief.'}
              </HelperTextItem>
            </HelperText>
          </FormHelperText>
        )}
        <small>{input.length} / {inputLimit} characters maximum</small>
      </FormGroup>
      <Button
        type="button"
        variant="secondary"
        isDisabled={!canSubmit}
        onClick={submit}
      >
        Start agent task
      </Button>
    </section>
  );
}
