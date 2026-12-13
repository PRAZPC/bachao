import { createElement, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { buildHomeMapHtml, homeMapShellReady, homeMapUpdate, type HomeMapState } from '../../app/services/homeMapHtml';

import { loadMapAmbulance } from '../../app/services/homeMapVehicles';

const html = buildHomeMapHtml(Platform.OS === 'android');
const source = { html };
const origins = ['*'];
const allowMapDocument = ({ url }: { url: string }) => url === 'about:blank';

export const HomeMap = memo(function HomeMap({ state }: { state: HomeMapState }) {
  const native = useRef<WebView>(null);
  const browser = useRef<HTMLIFrameElement>(null);
  const [ambulanceImage, setAmbulanceImage] = useState<string>();
  const wantsAmbulance = state.tracking?.vehicle === 'ambulance';
  const latest = useRef(state);
  latest.current = state.tracking && wantsAmbulance && ambulanceImage
    ? { ...state, tracking: { ...state.tracking, ambulanceImage } }
    : state;

  useEffect(() => {
    if (!wantsAmbulance || ambulanceImage) return;
    let active = true;
    void loadMapAmbulance().then(image => { if (active) setAmbulanceImage(image); }).catch(() => {});
    return () => { active = false; };
  }, [wantsAmbulance, ambulanceImage]);

  const update = useCallback(() => {
    if (Platform.OS === 'web') {
      const frame = browser.current?.contentWindow as (Window & {
        updateHomeMap?: (state: HomeMapState) => void;
      }) | null | undefined;
      frame?.updateHomeMap?.(latest.current);
    } else {
      native.current?.injectJavaScript(homeMapUpdate(latest.current));
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onShellReady = (event: MessageEvent) => {
      if (event.source === browser.current?.contentWindow && event.data === homeMapShellReady) update();
    };
    window.addEventListener('message', onShellReady);
    return () => window.removeEventListener('message', onShellReady);
  }, [update]);

  useEffect(() => { update(); }, [state, ambulanceImage, update]);
  return (
    <View style={styles.map} pointerEvents={state.activity ? 'none' : 'auto'}>
      {Platform.OS === 'web' ? createElement('iframe', {
        ref: browser, srcDoc: html, title: 'Emergency map', onLoad: update,
        style: { width: '100%', height: '100%', border: 0 },
      }) : (
        <WebView
          ref={native}
          source={source}
          originWhitelist={origins}
          onLoadEnd={update}
          onMessage={event => { if (event.nativeEvent.data === homeMapShellReady) update(); }}
          onShouldStartLoadWithRequest={allowMapDocument}
          style={styles.browser}
          setSupportMultipleWindows={false}
          nestedScrollEnabled
          setBuiltInZoomControls={false}
          setDisplayZoomControls={false}
          scrollEnabled={false}
          overScrollMode="never"
          bounces={false}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  map: { ...StyleSheet.absoluteFillObject, backgroundColor: '#ECE9E2' },
  browser: { flex: 1, backgroundColor: 'transparent' },
});
