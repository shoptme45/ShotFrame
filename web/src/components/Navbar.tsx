import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Calendar,
  ChevronDown,
  DownloadCloud,
  Film,
  FolderOpen,
  Moon,
  Plus,
  RefreshCw,
  Scissors,
  SlidersHorizontal,
  Sun,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { Job } from '../types';

export interface NavbarProps {
  screen: string;
  setScreen: (screen: 'editor' | 'posting' | 'automation' | 'manual-editor') => void;
  hasActiveJob: boolean;
  onNewProject: () => void;
  jobs: Job[];
  activeId: string | null;
  onSelectJob: (job: Job) => void;
  onDeleteJob: (jobId: string) => void;
  isJobBusy: (job: Job) => boolean;
  onOpenSettings: () => void;
  onOpenFunctions: () => void;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
  activeAutomationCount?: number;
  youtubeConnected?: boolean;
  updateAvailable?: boolean;
  updaterState?: string;
  onOpenUpdates?: () => void;
  studioSlotRef?: React.Ref<HTMLDivElement>;
}

export function Navbar({
  screen,
  setScreen,
  onNewProject,
  jobs,
  activeId,
  onSelectJob,
  onDeleteJob,
  isJobBusy,
  onOpenSettings,
  onOpenFunctions,
  theme,
  onToggleTheme,
  activeAutomationCount = 0,
  youtubeConnected = false,
  updateAvailable = false,
  updaterState = 'idle',
  onOpenUpdates,
  studioSlotRef,
}: NavbarProps) {
  const [projectsOpen, setProjectsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const inStudio = screen === 'manual-editor';

  useEffect(() => {
    if (!projectsOpen) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setProjectsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setProjectsOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [projectsOpen]);

  const activeJob = jobs.find((j) => j.id === activeId);

  return (
    <header className={`sf-topbar ${inStudio ? 'is-studio-mode' : ''}`}>
      <div className="sf-topbar-left">
        <button
          type="button"
          className="sf-brand"
          aria-label="ShotFrame Home"
          onClick={() => {
            onNewProject();
            setScreen('editor');
          }}
          title="Return to ShotFrame Home"
        >
          <span className="sf-brand-mark" aria-hidden="true">
            <svg width="17" height="17" viewBox="0 0 64 64" fill="none">
              <path
                d="M14 26 V17 a4 4 0 0 1 4-4 h9 M50 38 V47 a4 4 0 0 1-4 4 h-9"
                stroke="currentColor"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M27.5 22.8 c0-1.45 1.6-2.32 2.82-1.54 l14.1 9.0 c1.12.72 1.12 2.36 0 3.08 l-14.1 9.0 c-1.22.78-2.82-.09-2.82-1.54 Z"
                fill="currentColor"
              />
              <circle cx="47.5" cy="16.5" r="3.2" fill="currentColor" />
            </svg>
          </span>
          <span className="sf-brand-label">ShotFrame</span>
        </button>

        <nav className="sf-nav" aria-label="Primary workspace navigation">
          <button
            type="button"
            aria-label="Clip Generator"
            title="Clip Generator"
            className={`sf-nav-tab ${screen === 'editor' ? 'is-active' : ''}`}
            onClick={() => setScreen('editor')}
          >
            <Scissors size={14} aria-hidden="true" />
            {!inStudio && <span>Clip Generator</span>}
          </button>

          <button
            type="button"
            aria-label="Studio Editor"
            title="Studio Editor"
            className={`sf-nav-tab ${screen === 'manual-editor' ? 'is-active' : ''}`}
            onClick={() => setScreen('manual-editor')}
          >
            <Film size={14} aria-hidden="true" />
            <span>{inStudio ? 'Studio' : 'Studio Editor'}</span>
          </button>

          <button
            type="button"
            aria-label="Posting Calendar"
            title="Posting Calendar"
            className={`sf-nav-tab ${screen === 'posting' ? 'is-active' : ''}`}
            onClick={() => setScreen('posting')}
          >
            <Calendar size={14} aria-hidden="true" />
            {!inStudio && <span>Posting Calendar</span>}
          </button>

          <button
            type="button"
            aria-label="Automations"
            title="Automations"
            className={`sf-nav-tab ${screen === 'automation' ? 'is-active' : ''}`}
            onClick={() => setScreen('automation')}
          >
            <Bot size={14} aria-hidden="true" />
            {!inStudio && <span>Automations</span>}
            {activeAutomationCount > 0 && (
              <span className="sf-nav-badge" aria-label={`${activeAutomationCount} active automations`}>
                {activeAutomationCount}
              </span>
            )}
          </button>
        </nav>

        <div className="sf-projects-wrap" ref={menuRef}>
          <button
            type="button"
            className={`btn btn-ghost btn-sm sf-projects-btn ${projectsOpen ? 'is-active' : ''}`}
            aria-expanded={projectsOpen}
            aria-haspopup="menu"
            title={activeJob ? activeJob.title || 'Current Project' : `Projects (${jobs.length})`}
            onClick={() => setProjectsOpen((v) => !v)}
          >
            <FolderOpen size={14} aria-hidden="true" />
            <span className="sf-projects-label">
              {activeJob ? activeJob.title || 'Current Project' : `Projects (${jobs.length})`}
            </span>
            <ChevronDown size={13} aria-hidden="true" />
          </button>

          {projectsOpen && (
            <div className="sf-projects-menu" role="menu" aria-label="Saved projects">
              <div className="sf-projects-menu-head">
                <strong>Projects ({jobs.length})</strong>
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={() => {
                    setProjectsOpen(false);
                    onNewProject();
                  }}
                >
                  <Plus size={13} aria-hidden="true" />
                  <span>New</span>
                </button>
              </div>

              {jobs.length === 0 ? (
                <div className="sf-projects-empty">No projects yet. Import a link or video file to start.</div>
              ) : (
                <div className="sf-projects-list">
                  {jobs.map((j) => {
                    const busy = isJobBusy(j);
                    const selected = j.id === activeId;
                    return (
                      <div key={j.id} className={`sf-projects-row ${selected ? 'is-selected' : ''}`}>
                        <button
                          type="button"
                          role="menuitem"
                          className="sf-projects-select"
                          onClick={() => {
                            onSelectJob(j);
                            if (!inStudio) setScreen('editor');
                            setProjectsOpen(false);
                          }}
                        >
                          <span
                            className={`history-dot ${busy ? 'processing' : j.status === 'failed' ? 'failed' : ''}`}
                            aria-hidden="true"
                          />
                          <span>
                            <strong>{j.title || j.source?.name || 'Untitled Project'}</strong>
                            <small>
                              {j.clips?.length || 0} clips · {j.status}
                            </small>
                          </span>
                        </button>
                        {!busy && (
                          <button
                            type="button"
                            className="icon-button"
                            aria-label={`Delete project ${j.title || j.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteJob(j.id);
                            }}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {inStudio && <div className="sf-navbar-studio-slot" ref={studioSlotRef} />}

      <div className="sf-topbar-right">
        <button
          type="button"
          className={`sf-status-pill ${youtubeConnected ? 'is-online' : ''} ${inStudio ? 'is-compact' : ''}`}
          onClick={() => setScreen('automation')}
          aria-label={youtubeConnected ? 'YouTube Linked' : 'Local Mode'}
          title={youtubeConnected ? 'YouTube Linked — Configure automation connection' : 'Local Mode — Configure YouTube connection'}
        >
          <span className="sf-status-dot" aria-hidden="true" />
          <span className="sf-status-label">{youtubeConnected ? 'YouTube Linked' : 'Local Mode'}</span>
        </button>

        <button
          type="button"
          className={`icon-button ${updateAvailable ? 'sf-update-btn has-update' : updaterState === 'updating' || updaterState === 'restarting' ? 'sf-update-btn is-busy' : 'sf-update-btn'}`}
          onClick={onOpenUpdates || onOpenSettings}
          aria-label={
            updaterState === 'updating' || updaterState === 'restarting'
              ? 'Updating ShotFrame'
              : updateAvailable
                ? 'Update Available — Open Updates'
                : 'Check for Updates'
          }
          title={
            updaterState === 'updating' || updaterState === 'restarting'
              ? 'Updating ShotFrame…'
              : updateAvailable
                ? 'Update Available — Click to update on the fly'
                : 'Updates & Desktop App'
          }
        >
          {updaterState === 'updating' || updaterState === 'restarting' ? (
            <RefreshCw size={15} className="spin" aria-hidden="true" />
          ) : (
            <DownloadCloud size={15} aria-hidden="true" />
          )}
          {updateAvailable && <span className="sf-update-dot" aria-hidden="true" />}
        </button>

        <button
          type="button"
          className="icon-button"
          onClick={onToggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        >
          {theme === 'dark' ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
        </button>

        <button
          type="button"
          className={inStudio ? 'icon-button' : 'btn btn-ghost btn-sm'}
          onClick={onOpenFunctions}
          aria-label="Modules"
          title="Studio Modules"
        >
          <Wrench size={15} aria-hidden="true" />
          {!inStudio && <span>Modules</span>}
        </button>

        <button
          type="button"
          className={inStudio ? 'icon-button' : 'btn btn-secondary btn-sm'}
          onClick={onOpenSettings}
          aria-label="Settings"
          title="Pipeline and Workspace Settings"
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          {!inStudio && <span>Settings</span>}
        </button>
      </div>
    </header>
  );
}
