import React from 'react';
import {
  Captions,
  Crop,
  Film,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useModalDialog } from './utils/dialog';
import { SwitchInput } from './components/SwitchInput';

export interface StudioFunction {
  id: string;
  name: string;
  badge: string;
  desc: string;
  enabled: boolean;
}

interface FunctionsModalProps {
  functions: Record<string, StudioFunction>;
  onToggle: (id: string) => void;
  onClose: () => void;
}

function getFunctionIcon(id: string) {
  switch (id) {
    case 'clipping':
      return <Zap size={16} aria-hidden="true" />;
    case 'reframing':
      return <Crop size={16} aria-hidden="true" />;
    case 'captions':
      return <Captions size={16} aria-hidden="true" />;
    case 'timeline':
      return <Film size={16} aria-hidden="true" />;
    default:
      return <Sparkles size={16} aria-hidden="true" />;
  }
}

export default function FunctionsModal({ functions, onToggle, onClose }: FunctionsModalProps) {
  const dialogRef = useModalDialog(true, onClose);
  const items = Object.values(functions) as StudioFunction[];

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      className="sf-dialog"
      aria-labelledby="functions-modal-title"
    >
      <div className="sf-modal-head">
        <div>
          <h2 id="functions-modal-title">
            <Wrench size={18} aria-hidden="true" />
            <span>ShotFrame Pipeline Modules</span>
          </h2>
          <p className="sf-modal-sub">
            Enable or configure local Whisper transcription, face tracking, captions, and WebAssembly NLE tools.
          </p>
        </div>
        <button type="button" className="icon-button" aria-label="Close modules modal" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="sf-modal-body">
        <div className="sf-functions-grid">
          {items.map((fn) => (
            <div key={fn.id} className={`sf-fn-card ${fn.enabled ? 'is-enabled' : ''}`}>
              <div className="sf-fn-top">
                <h3>
                  {getFunctionIcon(fn.id)}
                  <span>{fn.name}</span>
                </h3>
                <span className={`sf-fn-badge ${fn.enabled ? 'is-ready' : ''}`}>{fn.badge}</span>
              </div>
              <p>{fn.desc}</p>
              <label className="check-option">
                <SwitchInput
                  checked={fn.enabled}
                  onChange={() => onToggle(fn.id)}
                />
                <span>{fn.enabled ? 'Active in pipeline' : 'Disabled'}</span>
              </label>
            </div>
          ))}
        </div>
      </div>

      <div className="sf-modal-footer">
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </dialog>
  );
}
