import { useWindowDimensions } from 'react-native';
import { useSafeAreaFrame, useSafeAreaInsets } from 'react-native-safe-area-context';
import { rotatedWindow, windowLayout } from '../core/layout-model';

/** Window size that stays right after a rotation: Android can keep reporting the size from before the turn. */
export function useWindowSize() {
  const { width, height, fontScale } = useWindowDimensions();
  return { ...rotatedWindow(width, height, useSafeAreaFrame().width), fontScale };
}

/** Breakpoints: phone < 700, tablet/landscape >= 700, large >= 1000. */
export function useLayout() {
  const { width, height, fontScale } = useWindowSize();
  return windowLayout(width, height, useSafeAreaInsets(), fontScale);
}
