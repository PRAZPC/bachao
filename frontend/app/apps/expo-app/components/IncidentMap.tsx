// A small map card: pins and, when given, a centre and zoom.
// Web draws it in an iframe, a phone in a WebView. Pins and the view move in place; the page is not reloaded.
import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { buildMapHtml, cleanPins, cleanView, incidentMapRoute, pinsUpdateScript, routeUpdateScript, viewUpdateScript } from '../app/services/mapHtml';
import { mapUserPoseScript, type MapUserPose } from '../app/services/mapUserMarker';
import { useMapUserPose } from './useMapUserPose';
import type { MapPin, MapRoute, MapView } from '../app/services/mapHtml';

interface IncidentMapProps {
  pins: MapPin[];
  height?: number;
  view?: MapView | null; // when given, the map is centred there at that zoom and follows changes
  fill?: boolean; // fill the parent instead of using a fixed height
  route?: [number, number][] | null; // road path to draw as a line
}

type IncidentMapWindow = Window & {
  updateUserPose?: (pose: MapUserPose | null) => void;
  __setPins?: (pins: MapPin[]) => void;
  __setView?: (lat: number, lng: number, zoom: number, token?: number) => void;
  __setRoute?: (route: MapRoute | null) => void;
};

export default function IncidentMap({ pins, height = 220, view = null, fill = false, route = null }: IncidentMapProps) {
  const webRef = useRef<WebView>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latestPose = useRef<MapUserPose | null>(null);
  const pushPose = useCallback((pose: MapUserPose | null) => {
    latestPose.current = pose;
    if (Platform.OS === 'web') {
      const frame = frameRef.current?.contentWindow as IncidentMapWindow | undefined;
      frame?.updateUserPose?.(pose);
    } else {
      webRef.current?.injectJavaScript(mapUserPoseScript(pose));
    }
  }, []);
  useMapUserPose(pushPose, true, pins.some(pin => pin.kind === 'me'));
  const overlay = useMemo(() => incidentMapRoute(pins, route), [pins, route]);
  const latest = useRef({ pins, view, overlay });
  latest.current = { pins, view, overlay };
  // Built once from the first pins and view; later changes are pushed into the running page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildMapHtml(pins, view), []);
  const key = JSON.stringify(cleanPins(pins));
  const viewKey = JSON.stringify(view);
  const routeKey = JSON.stringify(overlay);

  // When the page has finished loading, give it the newest pins and view (they may have changed while it loaded).
  const pushLatest = () => {
    const current = latest.current;
    const cv = cleanView(current.view);
    if (Platform.OS === 'web') {
      try {
        const w = frameRef.current?.contentWindow as IncidentMapWindow | undefined;
        if (w && typeof w.__setPins === 'function') w.__setPins(cleanPins(current.pins));
        if (w && cv && typeof w.__setView === 'function') w.__setView(cv.lat, cv.lng, cv.zoom, cv.token);
        if (w && typeof w.__setRoute === 'function') w.__setRoute(current.overlay);
      } catch {
        // the page is not ready; it holds the first pins
      }
    } else if (webRef.current) {
      webRef.current.injectJavaScript(pinsUpdateScript(current.pins) + (cv ? viewUpdateScript(cv) : '') + routeUpdateScript(current.overlay));
    }
    pushPose(latestPose.current);
  };

  useEffect(() => {
    if (Platform.OS === 'web') {
      try {
        const w = frameRef.current?.contentWindow as IncidentMapWindow | undefined;
        if (w && typeof w.__setPins === 'function') w.__setPins(cleanPins(pins));
      } catch {
        // the page is not ready yet; it already holds the first pins
      }
    } else if (webRef.current) {
      webRef.current.injectJavaScript(pinsUpdateScript(pins));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    const cv = cleanView(view);
    if (!cv) return;
    if (Platform.OS === 'web') {
      try {
        const w = frameRef.current?.contentWindow as IncidentMapWindow | undefined;
        if (w && typeof w.__setView === 'function') w.__setView(cv.lat, cv.lng, cv.zoom, cv.token);
      } catch {
        // the page is not ready yet; pushLatest runs when it loads
      }
    } else if (webRef.current) {
      webRef.current.injectJavaScript(viewUpdateScript(cv));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewKey]);

  useEffect(() => {
    if (Platform.OS === 'web') {
      try {
        const w = frameRef.current?.contentWindow as IncidentMapWindow | undefined;
        if (w && typeof w.__setRoute === 'function') w.__setRoute(overlay);
      } catch {
        // the page is not ready yet; pushLatest runs when it loads
      }
    } else if (webRef.current) {
      webRef.current.injectJavaScript(routeUpdateScript(overlay));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey]);

  return (
    <View style={[styles.box, fill ? styles.fill : { height }]}>
      {Platform.OS === 'web' ? (
        (React.createElement as any)('iframe', {
          ref: frameRef,
          srcDoc: html,
          title: 'Map',
          onLoad: pushLatest,
          style: { width: '100%', height: '100%', border: 0 },
        })
      ) : (
        <WebView
          ref={webRef}
          source={{ html }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          onLoadEnd={pushLatest}
          style={styles.web}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f2' },
  fill: { flex: 1, borderRadius: 0 },
  web: { flex: 1 },
});
