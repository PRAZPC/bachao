import { type CSSProperties, useEffect, useState } from 'react';

import { entryColors, entryFonts } from '../../app/config/entryTheme';
import { splashTiming, tideLayers, tidePath } from './splashMotion';
import './launch-splash.css';

const splashStyle = {
  '--entry-splash-red': entryColors.red,
  '--entry-splash-paper': entryColors.paper,
  '--entry-splash-font': entryFonts.wordmark,
  '--entry-splash-reveal-delay': `${splashTiming.revealDelay}ms`,
  '--entry-splash-reveal-duration': `${splashTiming.revealDuration}ms`,
  '--entry-splash-rise-delay': `${splashTiming.riseDelay}ms`,
  '--entry-splash-rise-duration': `${splashTiming.riseDuration}ms`,
} as CSSProperties;

export function LaunchSplash({ onDone }: { onDone: () => void }) {
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const fade = setTimeout(() => setFading(true), splashTiming.fadeStart);
    const finish = setTimeout(onDone, splashTiming.finish);
    return () => {
      clearTimeout(fade);
      clearTimeout(finish);
    };
  }, [onDone]);

  return (
    <div className="entry-splash" style={splashStyle} data-fading={fading} aria-label="Bachau">
      <div className="entry-splash__wordmark entry-splash__wordmark--white" aria-hidden="true">Bachau</div>
      <div className="entry-splash__tide" aria-hidden="true">
        {tideLayers.map((layer) => (
          <svg
            key={layer.duration}
            className="entry-splash__tide-layer"
            viewBox="0 0 1200 120"
            preserveAspectRatio="none"
            style={{ top: layer.top, animationDuration: `${layer.duration}ms`, animationDirection: layer.reverse ? 'reverse' : 'normal' }}
          >
            <path d={tidePath(layer)} fill="white" fillOpacity={layer.opacity} />
          </svg>
        ))}
      </div>
      <div className="entry-splash__wordmark entry-splash__paper" aria-hidden="true">
        <span>Bachau</span>
      </div>
    </div>
  );
}
