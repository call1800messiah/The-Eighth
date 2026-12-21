import { imageLabel } from './image-label';

describe('imageLabel', () => {
  const image = (extra: object) => ({ altText: '', caption: '', kind: 'scene', ...extra }) as any;

  it('prefers the alt text', () => {
    expect(imageLabel(image({ altText: 'Katun am Kai', caption: 'Anderes' }))).toBe('Katun am Kai');
  });

  it('falls back to the caption as plain text', () => {
    expect(imageLabel(image({ caption: 'Am **Kai**' }))).toBe('Am Kai');
  });

  it('falls back to the kind', () => {
    expect(imageLabel(image({}))).toBe('Szene');
  });
});
