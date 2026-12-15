import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { BackHandler, Keyboard, StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmergencySheet, emergencySheetHeight, type EmergencySheetState } from '../../components/home/EmergencySheet';
import { HomeMap } from '../../components/home/HomeMap';
import { HomeNavigation } from '../../components/home/HomeControls';
import { HomeTabPane } from '../../components/home/HomeTabPane';
import { useHomeTileEntrance } from '../../components/home/useHomeTileEntrance';
import { useReportViewport } from '../../components/home/useReportViewport';
import { SOSReview } from '../../components/reporting/SOSReview';
import type { HomeCategory, HomeProblem } from '../data/homeEmergencies';
import { ServiceDirectory } from '../../components/services/ServiceDirectoryPanel';
import { reportCategoryForService } from '../../components/services/serviceDirectory';
import { useServiceLocation } from '../../components/services/useServiceLocation';

export default function OfflineServicesScreen() {
  const router = useRouter();
  const { top, bottom } = useSafeAreaInsets();
  const navBottom = Math.max(22, bottom + 8);
  const reduced = useReducedMotion();
  const [report, setReport] = useState<{ category: HomeCategory; problem?: HomeProblem } | null>(null);
  const [picker, setPicker] = useState<EmergencySheetState | null>(null);
  const [categoryQuery, setCategoryQuery] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const { height, keyboardShown, onLayout } = useReportViewport();
  const tileEntrance = useHomeTileEntrance(reduced);
  const { location: point, locating } = useServiceLocation(!report);
  const editing = !!report && keyboardShown;
  const sheetBottom = editing ? 10 : navBottom + 74;
  const hasReport = !!report;
  const mapState = useMemo(() => ({
    point: point ? { lat: point.latitude, lng: point.longitude } : null,
    bottom: sheetBottom + (hasReport ? 487 : 0), activity: !hasReport, recenter: 0, reducedMotion: reduced,
  }), [hasReport, point, reduced, sheetBottom]);

  const closeReport = useCallback(() => {
    setPicker(null);
    setReport(null);
  }, []);
  const changeProblem = useCallback(() => {
    setCollapsed(false);
    setPicker({ kind: 'search' });
  }, []);

  function selectReport(category: HomeCategory, problem?: HomeProblem) {
    Keyboard.dismiss();
    setReport({ category, problem });
    setPicker(null);
  }

  useFocusEffect(useCallback(() => {
    if (!picker) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      setPicker(null);
      return true;
    });
    return () => subscription.remove();
  }, [picker]));

  return <View style={styles.screen} onLayout={onLayout}>
    <StatusBar style="dark" />
    <HomeMap state={mapState} />
    <HomeTabPane name="offline-services" active={!report} reduced={reduced}>
      <ServiceDirectory top={Math.max(60, top + 18)} bottom={navBottom + 108}
        reduced={reduced} location={point} locating={locating} onReport={kind => selectReport(reportCategoryForService(kind))} />
    </HomeTabPane>
    {picker ? (
      <EmergencySheet bottom={sheetBottom}
        height={Math.min(emergencySheetHeight(picker), Math.max(0, height - sheetBottom - top - 12))}
        state={picker} collapsed={collapsed} reduced={reduced} tileEntrance={tileEntrance}
        categoryQuery={categoryQuery} onCategoryQuery={setCategoryQuery} onCollapse={setCollapsed}
        onState={next => {
          if (next.kind === 'category') setCategoryQuery('');
          setPicker(next);
        }} onReport={selectReport} />
    ) : report && (
      <SOSReview key={report.category.key + ':' + (report.problem?.key ?? '')}
        params={{ homeCategory: report.category.key, homeProblem: report.problem?.key, delivery: 'sms' }}
        home={{ bottom: sheetBottom, offline: true, mapLocation: null, onBack: closeReport, onChange: changeProblem }} />
    )}
    {!editing && <HomeNavigation selected="services" bottom={navBottom} reduced={reduced} onSelect={tab => {
      if (tab === 'services') { closeReport(); return; }
      if (tab === 'home') {
        if (router.canGoBack()) router.back();
        else router.replace('/(offline)/emergency-type');
      }
      if (tab === 'activity') router.replace({ pathname: '/(online)/home', params: { tab: 'activity' } });
      if (tab === 'profile') router.push('/(online)/profile');
    }} />}
  </View>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#ECE9E2', overflow: 'hidden' },
});
