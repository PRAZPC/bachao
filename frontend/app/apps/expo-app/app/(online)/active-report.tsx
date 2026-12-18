import { Redirect, useLocalSearchParams } from 'expo-router';

export default function ActiveReportScreen() {
  const { reference } = useLocalSearchParams<{ reference?: string }>();
  return <Redirect href={{ pathname: '/(online)/home', params: {
    tab: 'home', reportLink: '1', reference: typeof reference === 'string' ? reference : undefined,
  } }} />;
}
