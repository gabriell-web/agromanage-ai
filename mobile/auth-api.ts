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
  route:
    | 'forgot-password'
    | 'reset-password'
    | 'register'
    | 'verify-email'
    | 'login'
    | 'logout'
    | 'me'
    | 'profile'
    | 'photo'
    | 'split'
    | 'farms'
    | 'access'
    | 'invitations'
    | Decision
    | 'movements',
  data?: Record<string, string | number | null | SplitRule['shares']>,
  resourceId?: string,
  correctionId?: string,
  action: 'corrections' | 'deletions' = 'corrections',
) {
  const unavailable = 'Não foi possível conectar ao servidor. Tente novamente.';
  if (!apiUrl || (!__DEV__ && !apiUrl.startsWith('https://')))
    throw new Error(unavailable);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 35000);
  try {
    const decision =
      route === 'accept' || route === 'decline' || route === 'cancel';
    const invitation =
      decision || route === 'invitations' || route === 'access';
    const id = encodeURIComponent(resourceId ?? '');
    const path = decision
      ? 'invitations/' + id + '/' + route
      : (route === 'invitations' || route === 'access' || route === 'split') &&
          resourceId
        ? 'farms/' + id + '/' + route
        : route === 'movements'
          ? 'farms/' +
            id +
            '/movements' +
            (correctionId
              ? '/' + encodeURIComponent(correctionId) + '/' + action
              : '')
          : route;
    const result = await fetch(apiUrl + '/auth/' + path, {
      method: data ? 'POST' : 'GET',
      headers: data ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(data),
      credentials:
        route === 'register' ||
        route === 'verify-email' ||
        route === 'forgot-password' ||
        route === 'reset-password'
          ? 'omit'
          : 'include',
      redirect: 'error',
      signal: controller.signal,
    }).catch(() => {
      throw new Error(
        route === 'movements' && data && !correctionId
          ? 'Não foi possível confirmar. Tente salvar novamente neste formulário ou confira o resumo.'
          : unavailable,
      );
    });
    if (
      result.status === 401 &&
      (invitation ||
        route === 'me' ||
        route === 'logout' ||
        route === 'profile' ||
        route === 'photo' ||
        route === 'split' ||
        route === 'movements' ||
        route === 'farms')
    )
      return result;
    if (route === 'split' && !result.ok) {
      if (result.status === 409)
        throw new SplitConflict(
          'A partilha mudou. Reabra a versão salva antes de editar.',
        );
      if (result.status === 400)
        throw new Error('Confira os nomes e a soma de 100%.');
      throw new Error('Não foi possível acessar a partilha desta roça.');
    }
    if (route === 'login' && result.status === 401)
      throw new Error('E-mail ou senha incorretos.');
    if (route === 'login' && result.status === 403)
      throw new Error('Confirme seu e-mail antes de entrar.');
    if (result.status === 429)
      throw new Error('Aguarde um minuto antes de tentar novamente.');
    if (route === 'access' && [400, 404, 409].includes(result.status))
      throw new Error('Acesso indisponível ou alterado. Atualize a lista.');
    if (invitation) {
      if (result.status === 400)
        throw new Error('Confira o endereço e use o e-mail de outra pessoa.');
      if (result.status === 404)
        throw new Error('Convite ou roça indisponível. Atualize a lista.');
      if (result.status === 409)
        throw new Error(
          'O convite mudou ou a pessoa já participa. Atualize a lista.',
        );
    }
    if (route === 'photo' && !result.ok)
      throw new Error('Não foi possível atualizar a foto. Tente novamente.');
    if (route === 'profile' && result.status === 400)
      throw new Error('Informe um nome ou apelido de até 60 caracteres.');
    if (route === 'farms' && result.status === 400)
      throw new Error('Confira o nome da roça, a cultura e o município.');
    if (action === 'deletions' && [404, 409].includes(result.status))
      throw new Error(
        'Lançamento alterado ou indisponível. Reabra a roça para atualizar a lista.',
      );
    if (correctionId && result.status === 409)
      throw new Error(
        'Outra correção foi salva. Volte à lista de roças e abra esta roça novamente.',
      );
    if (correctionId && result.status === 400)
      throw new Error('Confira os dados e altere pelo menos um campo.');
    if (route === 'movements' && !correctionId && result.status === 409)
      throw new Error(
        'Este envio já foi registrado ou excluído. Volte ao resumo e confira a lista antes de lançar novamente.',
      );
    if (route === 'movements' && result.status === 404)
      throw new Error('Roça indisponível. Volte à lista de roças.');
    if (route === 'movements' && result.status === 400)
      throw new Error('Confira o valor, a data e a categoria.');
    if (route === 'forgot-password' && result.status === 400)
      throw new Error('Informe um e-mail válido.');
    if (route === 'reset-password' && result.status === 400)
      throw new Error(
        'Código inválido ou expirado. Confira o último e-mail ou peça um novo código.',
      );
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
      'forgot-password': 202,
      'reset-password': 204,
      'verify-email': 204,
      login: 200,
      me: 200,
      profile: 200,
      photo: 200,
      split: data ? 201 : 200,
      farms: data ? 201 : 200,
      movements: data ? 201 : 200,
      access: 200,
      invitations: data ? 201 : 200,
      accept: 200,
      decline: 200,
      cancel: 200,
      logout: 204,
    };
    if (result.status !== expected[route]) throw new Error(unavailable);
    return result;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestRecovery(email: string): Promise<Attempt> {
  const response = await request('forgot-password', { email });
  const data = await response.json();
  if (typeof data?.attemptId !== 'string' || !data.attemptId)
    throw new Error('Não foi possível solicitar o código.');
  return { email, attemptId: data.attemptId, retryAt: Date.now() + 60000 };
}
export async function resetPassword(
  { email, attemptId }: Attempt,
  code: string,
  password: string,
) {
  await request('reset-password', { email, attemptId, code, password });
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

export async function profilePhoto(
  photo?: string | null,
): Promise<{ photo: string | null } | null> {
  const response = await request(
    'photo',
    photo === undefined ? undefined : { photo },
  );
  if (response.status === 401) return null;
  const data = await response.json();
  if (data.photo !== null && typeof data.photo !== 'string')
    throw new Error('Foto indisponível.');
  return { photo: data.photo };
}

export type SplitRule = {
  version: number;
  shares: { name: string; share: number }[];
};
export class SplitConflict extends Error {}
export async function farmSplit(
  id: string,
  data?: SplitRule,
): Promise<SplitRule | null> {
  const response = await request('split', data, id);
  if (response.status === 401) return null;
  const rule = await response.json();
  if (!Array.isArray(rule?.shares) || !Number.isInteger(rule.version))
    throw new Error('Partilha indisponível.');
  return rule;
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

export type FarmInput = {
  name: string;
  crop: string;
  municipality: string;
  description: string;
};
export type Farm = Omit<FarmInput, 'description'> & {
  role: 'owner' | InviteRole;
  canCreate?: boolean;
  id: string;
  description: string | null;
};

export async function listFarms(): Promise<Farm[] | null> {
  const response = await request('farms');
  if (response.status === 401) return null;
  const rows = await response.json();
  if (!Array.isArray(rows))
    throw new Error('Não foi possível carregar as roças.');
  return rows;
}

export async function createFarm(data: FarmInput): Promise<Farm | null> {
  const response = await request('farms', data);
  if (response.status === 401) return null;
  return response.json();
}

export type InviteRole = 'reader' | 'contributor';
type Decision = 'accept' | 'decline' | 'cancel';
type InviteBase = { id: string; role: InviteRole; expiresAt: string };
export type Received = InviteBase & {
  sender: { name: string | null };
  farm: Pick<Farm, 'name' | 'crop' | 'municipality'>;
};
export type Sent = InviteBase & { email: string };

export type Participant = { name: string | null; email: string } & (
  { role: 'owner' } | { role: InviteRole; userId: string; joinedAt: string }
);
export type Member = Extract<Participant, { role: InviteRole }>;
export async function changeAccess(
  farmId: string,
  member: Member,
  action: InviteRole | 'revoke',
) {
  const result = await request(
    'access',
    {
      userId: member.userId,
      joinedAt: member.joinedAt,
      currentRole: member.role,
      action,
    },
    farmId,
  );
  return result.status !== 401;
}
export async function listAccess(
  farmId: string,
): Promise<{ participants: Participant[]; invitations: Sent[] } | null> {
  const response = await request('access', undefined, farmId);
  if (response.status === 401) return null;
  const data = await response.json();
  if (!Array.isArray(data?.participants) || !Array.isArray(data?.invitations))
    throw new Error('Não foi possível carregar os participantes.');
  return data;
}
export async function listInvitations(): Promise<Received[] | null> {
  const response = await request('invitations');
  if (response.status === 401) return null;
  const rows = await response.json();
  if (!Array.isArray(rows))
    throw new Error('Não foi possível carregar os convites.');
  return rows;
}

export async function invite(
  farmId: string,
  email: string,
  role: InviteRole,
): Promise<(Sent & { notification: 'sent' | 'failed' }) | null> {
  const response = await request('invitations', { email, role }, farmId);
  if (response.status === 401) return null;
  return response.json();
}

export async function decideInvitation(id: string, decision: Decision) {
  const response = await request(decision, {}, id);
  return response.status !== 401;
}

export type MovementInput = {
  type: 'receita' | 'despesa';
  amountCents: number;
  category: string;
  description: string;
  date: string;
};
export type Movement = Omit<MovementInput, 'description'> & {
  id: string;
  description: string | null;
  version?: number;
  authorName?: string | null;
  history: Array<
    Omit<MovementInput, 'description'> & {
      description: string | null;
      changedAt: string;
      changedBy?: string | null;
    }
  >;
};

export async function deleteMovement(farmId: string, row: Movement) {
  if (row.version === undefined)
    throw new Error('Apenas o responsável pode alterar lançamentos.');
  const response = await request(
    'movements',
    { version: row.version },
    farmId,
    row.id,
    'deletions',
  );
  if (response.status === 401) return null;
  const result = await response.json();
  if (result.id !== row.id || result.deleted !== true)
    throw new Error('Reabra a roça para conferir a exclusão.');
  return result.id as string;
}

export async function correctMovement(
  farmId: string,
  row: Movement,
  data: MovementInput,
): Promise<Movement | null> {
  if (row.version === undefined)
    throw new Error('Apenas o responsável pode alterar lançamentos.');
  const response = await request(
    'movements',
    { ...data, version: row.version },
    farmId,
    row.id,
  );
  if (response.status === 401) return null;
  return response.json();
}

export async function listMovements(
  farmId: string,
): Promise<Movement[] | null> {
  const response = await request('movements', undefined, farmId);
  if (response.status === 401) return null;
  const rows = await response.json();
  if (!Array.isArray(rows))
    throw new Error('Não foi possível carregar os lançamentos.');
  return rows;
}

export async function addMovement(
  farmId: string,
  data: MovementInput,
  requestId: string,
): Promise<Movement | null> {
  const response = await request('movements', { ...data, requestId }, farmId);
  if (response.status === 401) return null;
  return response.json();
}

export async function logout() {
  await request('logout', {});
}
