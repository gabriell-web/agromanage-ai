if (process.env.EAS_BUILD_PROFILE === 'piloto') {
  const origin = process.env.EXPO_PUBLIC_API_URL;
  if (
    !origin?.startsWith('https://') ||
    new URL(origin).origin !== origin ||
    ['localhost', '127.0.0.1'].includes(new URL(origin).hostname)
  )
    throw Error(
      'Defina EXPO_PUBLIC_API_URL com o endereço HTTPS do piloto, sem barra final.',
    );
  if (!process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.includes('@'))
    throw Error('Configure o contato de suporte do piloto.');
}
