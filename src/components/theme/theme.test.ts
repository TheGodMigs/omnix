import { THEME_STORAGE_KEY, isThemePreference, resolveTheme, themeInitScript } from './theme';

function mockSystemDark(dark: boolean) {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) => ({ matches: dark, media: query }) as MediaQueryList,
  );
}

const runInitScript = () => new Function(themeInitScript)();

describe('theme helpers', () => {
  it('validates preferences', () => {
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
    expect(isThemePreference('sepia')).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it('resolves system preference from the OS setting', () => {
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('light', true)).toBe('light');
  });
});

describe('themeInitScript', () => {
  it('applies a stored explicit preference', () => {
    mockSystemDark(true);
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('falls back to the OS preference', () => {
    mockSystemDark(true);
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('ignores invalid stored values', () => {
    mockSystemDark(false);
    window.localStorage.setItem(THEME_STORAGE_KEY, '"><script>');
    runInitScript();
    expect(document.documentElement.dataset.theme).toBe('light');
  });
});
