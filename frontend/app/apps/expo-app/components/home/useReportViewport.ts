import { useEffect, useState } from 'react';
import { Keyboard, useWindowDimensions, type LayoutChangeEvent } from 'react-native';

export function useReportViewport() {
  const { height: windowHeight } = useWindowDimensions();
  const [layoutHeight, setLayoutHeight] = useState(0);
  const [keyboardShown, setKeyboardShown] = useState(false);

  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardShown(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardShown(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  function onLayout(event: LayoutChangeEvent) {
    setLayoutHeight(event.nativeEvent.layout.height);
  }

  return { height: layoutHeight || windowHeight, keyboardShown, onLayout };
}
