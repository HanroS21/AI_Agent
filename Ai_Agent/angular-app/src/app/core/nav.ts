// The left menu. Each group is one of the three businesses. To move a page to another group, move its line.
export interface NavItem { view: string; label: string; icon: string; admin?: boolean; hidden?: boolean }
export interface NavGroup { company: string; items: NavItem[] }

export const NAV: NavGroup[] = [
  { company: 'exahtech', items: [
    { view: 'overview', label: 'Overview', icon: 'grid' },
    { view: 'clients', label: 'Clients', icon: 'building' },
    { view: 'exodus', label: 'Exodus AI', icon: 'spark' },
    { view: 'people', label: 'People', icon: 'users' },
    { view: 'systems', label: 'Platform health', icon: 'pulse' },
    { view: 'settings', label: 'Settings', icon: 'gear' },
    { view: 'audit', label: 'Audit log', icon: 'shield', admin: true },
    { view: 'account', label: 'Account and security', icon: 'shield', hidden: true },
  ] },
  { company: 'aheeva', items: [
    { view: 'aheeva', label: 'Aheeva overview', icon: 'grid' },
    { view: 'live', label: 'Live supervisor', icon: 'radio' },
    { view: 'perf', label: 'Quality and AI agents', icon: 'check' },
    { view: 'wfm', label: 'Intervals', icon: 'clock' },
    { view: 'roster', label: 'Agents', icon: 'headset' },
  ] },
  { company: 'bulltech', items: [
    { view: 'bulltech', label: 'BullTech overview', icon: 'grid' },
    { view: 'btproducts', label: 'Product deep dives', icon: 'layers' },
  ] },
];

export const NAV_LOOKUP: Record<string, NavItem & { company: string }> = {};
NAV.forEach((g) => g.items.forEach((i) => (NAV_LOOKUP[i.view] = { ...i, company: g.company })));

export const LABEL: Record<string, string> = { handling: 'Handling', available: 'Available', paused: 'Paused', offline: 'Offline' };
export const COLOR: Record<string, string> = { handling: '#6AA10A', available: '#F15519', paused: '#B8860B', offline: '#8A8F7A' };
export const ORDER = ['handling', 'available', 'paused', 'offline'];
