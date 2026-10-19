export const colors = ['Mint', 'Teal', 'Blue', 'Violet', 'Rose', 'Coral', 'Amber'];

export function appearanceFrom(data: DOMStringMap) {
  const theme = data.theme === 'light' ? 'light' : 'dark';
  const palette = data.palette === 'mono' ? 'mono' : 'accent';
  const accent = colors.find(color => color === data.accent) ?? 'Mint';

  return { theme, palette, accent };
}
