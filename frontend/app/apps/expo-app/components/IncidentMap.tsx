// A small map card: the incident and, when known, the viewer's own position.
// Web draws it in an iframe, a phone in a WebView. Pins move in place; the page is not reloaded.
import React, { useEffect, useMemo, useRef } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { buildMapHtml, cleanPins, pinsUpdateScript } from '../app/services/mapHtml';
import type { MapPin } from '../app/services/mapHtml';

interface IncidentMapProps {
  pins: MapPin[];
  height?: number;
}

export default function IncidentMap({ pins, height = 220 }: IncidentMapProps) {
  const webRef = useRef<WebView>(null);
  const frameRef = useRef<any>(null);
  // Built once from the first pins; later changes are pushed into the running page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const html = useMemo(() => buildMapHtml(pins), []);
  const key = JSON.stringify(cleanPins(pins));

  useEffect(() => {
    if (Platform.OS === 'web') {
      try {
        const w = frameRef.current ? frameRef.current.contentWindow : null;
        if (w && typeof w.__setPins === 'function') w.__setPins(cleanPins(pins));
      } catch {
        // the page is not ready yet; it already holds the first pins
      }
    } else if (webRef.current) {
      webRef.current.injectJavaScript(pinsUpdateScript(pins));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return (
    <View style={[styles.box, { height }]}>
      {Platform.OS === 'web' ? (
        (React.createElement as any)('iframe', {
          ref: frameRef,
          srcDoc: html,
          title: 'Map',
          style: { width: '100%', height: '100%', border: 0 },
        })
      ) : (
        <WebView
          ref={webRef}
          source={{ html }}
          originWhitelist={['*']}
          javaScriptEnabled
          domStorageEnabled
          style={styles.web}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { width: '100%', borderRadius: 12, overflow: 'hidden', backgroundColor: '#eef0f2' },
  web: { flex: 1 },
});
