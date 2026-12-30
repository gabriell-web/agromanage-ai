import { launchImageLibraryAsync } from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export async function pickPhoto() {
  const selection = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
  });
  if (selection.canceled) return null;
  const { uri, width, height } = selection.assets[0];
  try {
    const size = Math.min(width, height);
    if (!size) throw new Error('Imagem indisponível.');
    const context = ImageManipulator.manipulate(uri);
    try {
      const image = await context
        .crop({
          originX: Math.floor((width - size) / 2),
          originY: Math.floor((height - size) / 2),
          width: size,
          height: size,
        })
        .resize({ width: 224, height: 224 })
        .renderAsync();
      try {
        const { base64 } = await image.saveAsync({
          format: SaveFormat.JPEG,
          compress: 0.8,
          base64: true,
        });
        if (!base64 || base64.length > 90000)
          throw new Error('Imagem indisponível.');
        return base64;
      } finally {
        image.release();
      }
    } finally {
      context.release();
    }
  } finally {
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
  }
}
