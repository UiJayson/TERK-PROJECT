/*
 * ScriptedChat: a simulated, front-end-only conversation player.
 *
 * It replays a hard-coded script (see landingData.ts) with a typing indicator.
 * It never talks to a backend or a real agent. This is a real interactive React
 * component used as a product preview, not a static fake screenshot.
 */
import { useEffect, useRef } from "react";
import { AGENTS, type AgentId, type ScriptLine } from "./landingData";
import { Icon } from "./icons";
import { useScriptedPlayer } from "./hooks";

type AgentRecord = (typeof AGENTS)[number];

const AGENT_BY_ID = Object.fromEntries(
  AGENTS.map((agent) => [agent.id, agent] as const),
) as Record<AgentId, AgentRecord>;

interface ScriptedChatProps {
  script: ScriptLine[];
  title: string;
  /** Re-mounts the player when this key changes (used by the tab switcher). */
  playKey?: string;
}

export function ScriptedChat({ script, title, playKey }: ScriptedChatProps) {
  const { revealed, typing } = useScriptedPlayer(script.length);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = bodyRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [revealed, typing]);

  const lines = script.slice(0, revealed);
  const typingAgent = (() => {
    if (!typing || revealed >= script.length) return null;
    const next = script[revealed];
    return next && next.speaker === "agent" ? next.agent ?? null : null;
  })();

  return (
    <div className="lp-chat" key={playKey}>
      <div className="lp-chat__bar" aria-hidden="true">
        <span className="lp-chat__dot" />
        <span className="lp-chat__dot" />
        <span className="lp-chat__dot" />
        <span className="lp-chat__title">{title}</span>
      </div>

      <div className="lp-chat__body" ref={bodyRef}>
        {lines.map((line, index) => {
          if (line.speaker === "note") {
            return (
              <div className="lp-chat__note" key={index}>
                <Icon name="route" size={13} strokeWidth={2.25} />
                <span>{line.text}</span>
              </div>
            );
          }

          if (line.speaker === "customer") {
            return (
              <div className="lp-msg lp-msg--customer" key={index}>
                <div className="lp-bubble">{line.text}</div>
              </div>
            );
          }

          const agent = line.agent ? AGENT_BY_ID[line.agent] : undefined;
          return (
            <div className={`lp-msg lp-msg--agent lp-agent-${line.agent ?? "reception"}`} key={index}>
              <span className="lp-msg__avatar" aria-hidden="true">
                <Icon name={agent?.icon ?? "bot"} size={15} strokeWidth={2} />
              </span>
              <div className="lp-msg__stack">
                {agent ? <span className="lp-msg__name">{agent.name}</span> : null}
                <div className="lp-bubble lp-bubble--agent">{line.text}</div>
              </div>
            </div>
          );
        })}

        {typingAgent ? (
          <div className={`lp-msg lp-msg--agent lp-agent-${typingAgent}`} aria-live="polite">
            <span className="lp-msg__avatar" aria-hidden="true">
              <Icon name={AGENT_BY_ID[typingAgent]?.icon ?? "bot"} size={15} strokeWidth={2} />
            </span>
            <div className="lp-bubble lp-bubble--agent lp-bubble--typing">
              <span className="lp-typing">
                <span />
                <span />
                <span />
              </span>
            </div>
          </div>
        ) : null}
      </div>

      <div className="lp-chat__footer" aria-hidden="true">
        <div className="lp-chat__input">Message your team</div>
        <span className="lp-chat__send">
          <Icon name="send" size={16} strokeWidth={2} />
        </span>
      </div>
    </div>
  );
}
