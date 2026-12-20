import { mapMarkerColors } from './mapTheme';

export type MapUserPose = {
  point: { lat: number; lng: number };
  heading: number | null;
};

export function mapUserPoseScript(pose: MapUserPose | null) {
  return 'window.updateUserPose?.(' + JSON.stringify(pose) + '); true;';
}

export const mapUserMarkerCss = `
.map-user{pointer-events:none;z-index:3;color:var(--map-user-color,${mapMarkerColors.reporter})}
.leaflet-marker-icon .map-user{position:relative}
.map-user::before{content:'';display:block;position:absolute;inset:7px;border:3px solid #fff;border-radius:50%;background:currentColor;box-shadow:0 1px 5px #122a5352}
.map-user svg{display:none;width:32px;height:32px;transform:rotate(var(--heading,0deg));transition:transform 130ms linear;will-change:transform;filter:drop-shadow(0 1px 3px #122a5360)}
.map-user.has-heading::before{display:none}
.map-user.has-heading svg{display:block}
body.reduced-motion .map-user svg{transition:none}
@media(prefers-reduced-motion:reduce){.map-user svg{transition:none}}
`;

export const mapUserMarkerRuntime = `
function installMapUserMarker(move, remove, showFallback) {
  let node;
  let renderedHeading = null;
  let previousPoint = null;
  window.updateUserPose = pose => {
    if (!pose) {
      if (previousPoint) remove();
      previousPoint = null;
      renderedHeading = null;
      showFallback(true);
      return;
    }
    if (!node) {
      node = document.createElement('div');
      node.className = 'map-user';
      node.style.width = '32px';
      node.style.height = '32px';
      node.setAttribute('aria-hidden', 'true');
      node.innerHTML = '<svg viewBox="0 0 32 32"><path d="M14.4 4.8a1.8 1.8 0 0 1 3.2 0l7.7 18.3a1.6 1.6 0 0 1-2.2 2l-7.1-3.4-7.1 3.4a1.6 1.6 0 0 1-2.2-2z" fill="currentColor" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>';
    }
    const { heading, point } = pose;
    const hadHeading = renderedHeading !== null;
    if (Number.isFinite(heading)) {
      const wrapped = renderedHeading === null ? 0 : ((renderedHeading % 360) + 360) % 360;
      renderedHeading = hadHeading ? renderedHeading + ((heading - wrapped + 540) % 360) - 180 : heading;
      node.style.setProperty('--heading', renderedHeading + 'deg');
    } else {
      renderedHeading = null;
    }
    if (hadHeading !== (renderedHeading !== null)) node.classList.toggle('has-heading', renderedHeading !== null);
    if (!previousPoint || point.lat !== previousPoint.lat || point.lng !== previousPoint.lng) {
      move(point, node);
      if (!previousPoint) showFallback(false);
      previousPoint = point;
    }
  };
}
`;
