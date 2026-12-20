export type DailyThemeId = 'winter' | 'spring' | 'summer' | 'monsoon' | 'autumn';

export type DailyTheme = {
  id: DailyThemeId;
  name: string;
  scene: string;
  accent: string;
  secondary: string;
  glow: string;
};

// Local calendar seasons keep the game's sky and weather in step with the local date.
// The month ranges follow the northern hemisphere and include India's monsoon.
const SEASON_BY_MONTH: readonly DailyTheme[] = [
  { id: 'winter', name: 'Winter', scene: 'Falling Snow', accent: '#a9dfff', secondary: '#f2fbff', glow: 'rgba(93,169,222,.18)' },
  { id: 'winter', name: 'Winter', scene: 'Falling Snow', accent: '#a9dfff', secondary: '#f2fbff', glow: 'rgba(93,169,222,.18)' },
  { id: 'spring', name: 'Spring', scene: 'Soft Showers', accent: '#a7df9c', secondary: '#9bdcff', glow: 'rgba(92,176,132,.17)' },
  { id: 'spring', name: 'Spring', scene: 'Soft Showers', accent: '#a7df9c', secondary: '#9bdcff', glow: 'rgba(92,176,132,.17)' },
  { id: 'summer', name: 'Summer', scene: 'Warm Sun', accent: '#ffd16e', secondary: '#ff9850', glow: 'rgba(247,177,74,.17)' },
  { id: 'summer', name: 'Summer', scene: 'Warm Sun', accent: '#ffd16e', secondary: '#ff9850', glow: 'rgba(247,177,74,.17)' },
  { id: 'monsoon', name: 'Monsoon', scene: 'Pixel Rain', accent: '#63c9e8', secondary: '#a5ebed', glow: 'rgba(47,143,190,.18)' },
  { id: 'monsoon', name: 'Monsoon', scene: 'Pixel Rain', accent: '#63c9e8', secondary: '#a5ebed', glow: 'rgba(47,143,190,.18)' },
  { id: 'monsoon', name: 'Monsoon', scene: 'Pixel Rain', accent: '#63c9e8', secondary: '#a5ebed', glow: 'rgba(47,143,190,.18)' },
  { id: 'autumn', name: 'Autumn', scene: 'Falling Leaves', accent: '#e8a45b', secondary: '#d96e55', glow: 'rgba(170,87,50,.17)' },
  { id: 'autumn', name: 'Autumn', scene: 'Falling Leaves', accent: '#e8a45b', secondary: '#d96e55', glow: 'rgba(170,87,50,.17)' },
  { id: 'winter', name: 'Winter', scene: 'Falling Snow', accent: '#a9dfff', secondary: '#f2fbff', glow: 'rgba(93,169,222,.18)' }
] as const;

export function getDailyTheme(date = new Date()): DailyTheme {
  return SEASON_BY_MONTH[date.getMonth()];
}
