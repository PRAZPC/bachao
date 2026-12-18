import { DrawerTabs, type DrawerTabItem } from '../ui/DrawerTabs';

export type HomeDrawerTab = 'emergency' | 'alerts';
export { drawerTabHeight as homeDrawerTabHeight } from '../ui/DrawerTabs';

const items: readonly DrawerTabItem<HomeDrawerTab>[] = [
  { key: 'emergency', label: 'Emergency' },
  { key: 'alerts', label: 'Alerts', closeLabel: 'Close Alerts' },
];

export function HomeDrawerTabs({ selected, onSelect, onClose }: {
  selected: HomeDrawerTab;
  onSelect: (tab: HomeDrawerTab) => void;
  onClose: () => void;
}) {
  return <DrawerTabs items={items} selected={selected} onSelect={onSelect} onClose={onClose} />;
}
