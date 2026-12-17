// Keep the API and Expo on the same host for the browser session cookie.
const localHost =
  typeof window !== 'undefined' && window.location?.hostname === 'localhost'
    ? 'localhost'
    : '127.0.0.1';
const apiUrl =
  process.env.EXPO_PUBLIC_API_URL ??
  (__DEV__ ? `http://${localHost}:3000` : '');

export type Attempt = { email: string; attemptId: string; retryAt: number };

async function request(
  route: 'register' | 'verify-email' | 'login' | 'logout' | 'me' | 'profile',
  data?: Record<string, string>,
) {
  const unavailable = 'Não foi possível conectar ao servidor. Tente novamente.';
  if (!apiUrl || (!__DEV__ && !apiUrl.startsWith('https://')))
    throw new Error(unavailable);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const result = await fetch(apiUrl + '/auth/' + route, {
      method: route === 'me' ? 'GET' : 'POST',
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(data),
      credentials:
        route === 'register' || route === 'verify-email' ? 'omit' : 'include',
      redirect: 'error',
      signal: controller.signal,
    }).catch(() => {
      throw new Error(unavailable);
    });
    if (
      result.status === 401 &&
      (route === 'me' || route === 'logout' || route === 'profile')
    )
      return result;
    if (route === 'login' && result.status === 401)
      throw new Error('E-mail ou senha incorretos.');
    if (route === 'login' && result.status === 403)
      throw new Error('Confirme seu e-mail antes de entrar.');
    if (result.status === 429)
      throw new Error('Aguarde um minuto antes de tentar novamente.');
    if (route === 'profile' && result.status === 400)
      throw new Error('Informe um nome ou apelido de até 60 caracteres.');
    if (result.status === 400)
      throw new Error(
        route !== 'verify-email'
          ? 'Confira o e-mail e a senha.'
          : 'Código inválido ou expirado. Confira o último e-mail recebido.',
      );
    if (result.status === 503)
      throw new Error('Envio indisponível. Tente novamente mais tarde.');
    const expected = {
      register: 202,
      'verify-email': 204,
      login: 200,
      me: 200,
      profile: 200,
      logout: 204,
    };
    if (result.status !== expected[route]) throw new Error(unavailable);
    return result;
  } finally {
    clearTimeout(timer);
  }
}

export async function registerAccount(
  email: string,
  password: string,
): Promise<Attempt> {
  const response = await request('register', { email, password });
  const data = await response.json().catch(() => null);
  if (typeof data?.attemptId !== 'string' || !data.attemptId) {
    throw new Error('Não foi possível iniciar a confirmação. Tente novamente.');
  }
  return { email, attemptId: data.attemptId, retryAt: Date.now() + 60000 };
}

export async function verifyEmail({ email, attemptId }: Attempt, code: string) {
  await request('verify-email', { email, attemptId, code });
}

export type Account = { email: string; name: string | null };

export async function currentAccount(): Promise<Account | null> {
  const response = await request('me');
  if (response.status === 401) return null;
  const data = await response.json();
  if (typeof data?.email !== 'string')
    throw new Error('Não foi possível consultar a conta.');
  return { email: data.email, name: data.name ?? null };
}

export async function login(email: string, password: string) {
  await request('login', { email, password });
  const account = await currentAccount();
  if (!account)
    throw new Error(
      'Não foi possível manter a sessão. Verifique os cookies do navegador.',
    );
  return account;
}

export async function saveName(name: string): Promise<Account | null> {
  const response = await request('profile', { name });
  if (response.status === 401) return null;
  const data = await response.json().catch(() => null);
  if (
    typeof data?.email !== 'string' ||
    typeof data.name !== 'string' ||
    !data.name.trim()
  )
    throw new Error('Não foi possível salvar o nome. Tente novamente.');
  return { email: data.email, name: data.name };
}

export async function logout() {
  await request('logout', {});
}
