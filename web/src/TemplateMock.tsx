import type {CSSProperties} from 'react';
import type {EditTemplate} from './types';
import {HookTitle} from './LivePreview';

const FONT: Record<string, string> = {anton: 'Anton', barlow: "'Barlow Condensed'", work: "'Work Sans'"};
const CAPTION: Record<string, string> = {
  impact: 'NO WAY HE DID',
  gaming: 'WAIT FOR IT',
  podcast: 'here’s the thing',
  explain: 'first, explain the',
  story: 'and then it changed',
  editorial: 'the full context',
  reaction: 'watch his face',
};

/** Drawn card art for templates without an original reference: shows each template's layout, font and colours. */
export default function TemplateMock({template}: {template: EditTemplate}) {
  const s = template.settings;
  const font = FONT[String(s.font)] || template.fontFamily;
  const framing = String(s.framing || 'center');
  const caption = CAPTION[String(s.style)] || 'the best part';
  const words = caption.split(' ');
  const hit = Math.min(words.length - 1, 1);

  return (
    <div
      className={`template-mock mock-${framing} caption-${String(s.captionPosition || 'lower')}`}
      style={{'--mock-accent': template.accent, fontFamily: font} as CSSProperties}
      aria-hidden="true"
    >
      {framing === 'stack' ? (
        <div className="mock-scene">
          <div className="mock-cam"><div className="mock-person" /></div>
          <div className="mock-game" />
        </div>
      ) : (
        <div className="mock-scene">
          <div className="mock-person" />
        </div>
      )}
      <div className="mock-hook">
        <HookTitle text={template.sample} accent={template.accent} fontFamily={font} />
      </div>
      <div className="mock-caption">
        {words.map((w, i) => (
          <span key={i} className={i === hit ? 'accent' : undefined}>
            {w}{' '}
          </span>
        ))}
      </div>
    </div>
  );
}
