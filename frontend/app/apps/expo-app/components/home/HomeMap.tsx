import { createElement, memo, useCallback, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { WebView } from 'react-native-webview';

import { buildHomeMapHtml, homeMapShellReady, homeMapUpdate, type HomeMapState } from '../../app/services/homeMapHtml';

import { mapUserPoseScript, type MapUserPose } from '../../app/services/mapUserMarker';
import { useMapUserPose } from '../useMapUserPose';
import { loadMapAmbulance } from '../../app/services/homeMapVehicles';

const html = buildHomeMapHtml(Platform.OS === 'android');
const source = { html };
const origins = ['*'];
const allowMapDocument = ({ url }: { url: string }) => url === 'about:blank';

export const HomeMap = memo(function HomeMap({ state, keepLocationActive = false }: { state: HomeMapState; keepLocationActive?: boolean }) {
  const native = useRef<WebView<object>>(null);
  const browser = useRef<HTMLIFrameElement>(null);
  const [ambulanceImage, setAmbulanceImage] = useState<string>();
  const latestPose = useRef<MapUserPose | null>(null);
  const pushPose = useCallback((pose: MapUserPose | null) => {
    latestPose.current = pose;
    if (Platform.OS === 'web') {
      const frame = browser.current?.contentWindow as (Window & { updateUserPose?: (pose: MapUserPose | null) => void }) | null;
      frame?.updateUserPose?.(pose);
    } else {
      native.current?.injectJavaScript(mapUserPoseScript(pose));
    }
  }, []);
  useMapUserPose(pushPose, keepLocationActive || !state.activity, !!state.point);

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

  const resize = useCallback(() => {
    if (Platform.OS === 'web') {
      const frame = browser.current?.contentWindow as (Window & { resizeHomeMap?: () => void }) | null;
      frame?.resizeHomeMap?.();
    } else {
      native.current?.injectJavaScript('window.resizeHomeMap?.(); true;');
    }
  }, []);

  const initialize = useCallback(() => {
    update();
    pushPose(latestPose.current);
    resize();
  }, [pushPose, resize, update]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onShellReady = (event: MessageEvent) => {
      if (event.source === browser.current?.contentWindow && event.data === homeMapShellReady) initialize();
    };
    window.addEventListener('message', onShellReady);
    return () => window.removeEventListener('message', onShellReady);
  }, [initialize]);

  useEffect(() => { update(); }, [state, ambulanceImage, update]);
  return (
    <View style={styles.map} onLayout={resize} pointerEvents={state.activity ? 'none' : 'auto'}>
      {Platform.OS === 'web' ? createElement('iframe', {
        ref: browser, srcDoc: html, title: 'Emergency map', onLoad: initialize,
        style: { width: '100%', height: '100%', border: 0 },
      }) : (
        <WebView<object>
          ref={native}
          source={source}
          originWhitelist={origins}
          onLoadEnd={initialize}
          onMessage={event => { if (event.nativeEvent.data === homeMapShellReady) initialize(); }}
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
  map: { ...StyleSheet.absoluteFill, backgroundColor: '#ECE9E2' },
  browser: { flex: 1, backgroundColor: 'transparent' },
});
