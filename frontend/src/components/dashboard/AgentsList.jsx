import React, { useState } from 'react';
import { Search, X, Users } from 'lucide-react';
import Avatar from '../common/Avatar';

const AgentsList = ({ agents = [], selectedAgent, onAgentSelect }) => {
  const [searchTerm, setSearchTerm] = useState('');

  const filteredAgents = agents.filter(
    (agent) =>
      (agent.name || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (agent.email || '').toLowerCase().includes(searchTerm.toLowerCase())
  );

  const grouped = filteredAgents.reduce((acc, agent) => {
    const deptLabel =
      agent?.department?.name ||
      (agent?.is_initial_agent ? 'Initial Support Group' : 'Unassigned');
    if (!acc[deptLabel]) acc[deptLabel] = [];
    acc[deptLabel].push(agent);
    return acc;
  }, {});

  return (
    <div className="flex flex-col h-full">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="Search agents..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="input-field !pl-8 !pr-8 !py-1.5 !text-xs"
          />
        {searchTerm && (
          <button
            type="button"
            onClick={() => setSearchTerm('')}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div className="flex items-center justify-between mb-2 text-[11px] text-gray-400">
        <span className="tabular-nums">
          {filteredAgents.length} {filteredAgents.length === 1 ? 'agent' : 'agents'}
        </span>
        {selectedAgent && (
          <button
            type="button"
            onClick={() => onAgentSelect(null)}
            className="font-medium text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
          >
            Clear
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 max-h-[380px] lg:max-h-none overflow-y-auto rounded-2xl border border-slate-200/80 dark:border-zinc-800 divide-y divide-slate-100 dark:divide-zinc-800 shadow-subtle">
        {filteredAgents.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-400">
            <Users className="h-5 w-5 mx-auto mb-1.5 opacity-50" />
            <span>{searchTerm ? 'No agents match your search' : 'No agents found'}</span>
          </div>
        ) : (
          Object.entries(grouped).map(([deptLabel, deptAgents]) => (
            <div key={deptLabel}>
              <div className="flex items-center justify-between bg-gray-50/90 dark:bg-gray-900 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                <span className="truncate">{deptLabel}</span>
                <span className="tabular-nums">{deptAgents.length}</span>
              </div>
              <div className="divide-y divide-gray-100 dark:divide-gray-800">
                {deptAgents.map((agent) => {
                  const selected = selectedAgent?.id === agent.id;
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => onAgentSelect(agent)}
                      className={`dialer-row flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left ${
                        selected
                          ? 'bg-slate-100/90 dark:bg-zinc-800 font-medium'
                          : 'hover:bg-slate-50 dark:hover:bg-zinc-800/40'
                      }`}
                    >
                      <Avatar name={agent.name} email={agent.email} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-gray-900 dark:text-gray-100 truncate">
                          {agent.name}
                        </div>
                        <div className="text-[11px] text-gray-400 truncate">
                          {agent.team?.name ? `${agent.team.name} · ${agent.email}` : agent.email}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

export default AgentsList;
