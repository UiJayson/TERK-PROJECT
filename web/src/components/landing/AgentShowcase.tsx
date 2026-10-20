/*
 * AgentShowcase: interactive tab switcher. Pick an agent, watch a scripted
 * conversation for that role. Fully simulated, no backend.
 */
import { useState } from "react";
import { AGENTS, AGENT_SCRIPTS, type AgentId } from "./landingData";
import { Icon } from "./icons";
import { ScriptedChat } from "./ScriptedChat";

export function AgentShowcase() {
  const [active, setActive] = useState<AgentId>("reception");
  const activeAgent = AGENTS.find((agent) => agent.id === active) ?? AGENTS[0];

  return (
    <div className="lp-showcase">
      <div className="lp-showcase__tabs" role="tablist" aria-label="Choose an agent">
        {AGENTS.map((agent) => {
          const selected = agent.id === active;
          return (
            <button
              key={agent.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`lp-tab lp-agent-${agent.id}${selected ? " is-active" : ""}`}
              onClick={() => setActive(agent.id)}
            >
              <span className="lp-tab__icon" aria-hidden="true">
                <Icon name={agent.icon} size={17} strokeWidth={2} />
              </span>
              <span className="lp-tab__label">{agent.name}</span>
            </button>
          );
        })}
      </div>

      <div className="lp-showcase__panel">
        <div className={`lp-showcase__info lp-agent-${activeAgent.id}`}>
          <span className="lp-showcase__role">{activeAgent.role}</span>
          <h3>{activeAgent.name}</h3>
          <p>{activeAgent.summary}</p>
          <div className="lp-chips">
            {activeAgent.handles.map((handle) => (
              <span className="lp-chip" key={handle}>
                {handle}
              </span>
            ))}
          </div>
        </div>

        <div className="lp-showcase__demo">
          <ScriptedChat
            key={active}
            script={AGENT_SCRIPTS[active]}
            title={`${activeAgent.name} agent`}
          />
        </div>
      </div>
    </div>
  );
}
