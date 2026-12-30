import { Privacy } from './Privacy';
import { Farms } from './Farms';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import Feather from '@expo/vector-icons/Feather';

import {
  type Account,
  currentAccount,
  login,
  logout,
  type Attempt,
  registerAccount,
  requestRecovery,
  resetPassword,
  saveName,
  verifyEmail,
} from './auth-api';

type Field = 'email' | 'password' | 'code' | 'name';
type Feedback = { field?: Field; message: string };

const green = '#096342';
const ink = '#152d26';

export default function App() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    ...Feather.font,
  });
  const { width, height } = useWindowDimensions();
  const narrow = width < 520;
  const short = height < 620;
  const [account, setAccount] = useState<Account | null>(null);
  const [name, setName] = useState('');
  const [editingName, setEditingName] = useState(false);
  const askingName = !account?.name || editingName;
  const expireSession = useCallback(() => {
    setAccount(null);
    setEmail('');
    setFeedback({ message: 'Sua sessão expirou. Entre novamente.' });
  }, []);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    currentAccount()
      .then((user) => {
        if (active) setAccount(user);
      })
      .catch(() => {
        if (active)
          setFeedback({
            message:
              'Não foi possível consultar sua sessão. Tente entrar novamente.',
          });
      })
      .finally(() => {
        if (active) setChecking(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const [recovering, setRecovering] = useState(false);
  const [register, setRegister] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState<Field | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [pending, setPending] = useState<Attempt | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [seconds, setSeconds] = useState(60);

  useEffect(() => {
    if (!pending) return;
    const tick = () =>
      setSeconds(Math.max(0, Math.ceil((pending.retryAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [pending]);

  const emailRef = useRef<React.ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<React.ComponentRef<typeof TextInput>>(null);

  function switchMode() {
    if (busy) return;
    setConfirmed(false);
    setPending(null);
    setCode('');
    setRegister(!register);
    setPassword('');
    setVisible(false);
    setFeedback(null);
    setFocus(null);
  }

  async function checkForm() {
    if (busy) return;
    const address = email.trim();
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      setFeedback({ field: 'email', message: 'Informe um e-mail válido.' });
      emailRef.current?.focus();
      return;
    }
    const length = Array.from(password).length;
    if (!password.trim() || (register && (length < 8 || length > 128))) {
      setFeedback({
        field: 'password',
        message: register
          ? 'Use uma senha de 8 a 128 caracteres.'
          : 'Digite sua senha.',
      });
      passwordRef.current?.focus();
      return;
    }
    setVisible(false);
    setPassword('');
    setFeedback(null);
    setBusy(true);
    try {
      if (!register) {
        setAccount(await login(address.toLowerCase(), password));
        return;
      }
      const attempt = await registerAccount(address.toLowerCase(), password);
      setEmail(attempt.email);
      setSeconds(60);
      setPending(attempt);
    } catch (err) {
      setFeedback({
        message: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusy(false);
    }
  }

  function resetProfileForm() {
    setEditingName(false);
    setName('');
    setFeedback(null);
    setFocus(null);
  }

  async function submitName() {
    if (!account || busy) return;
    const preferred = name.normalize('NFC').trim().replace(/\s+/gu, ' ');
    if (!preferred || Array.from(preferred).length > 60) {
      setFeedback({
        field: 'name',
        message: 'Informe um nome ou apelido de até 60 caracteres.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const updated = await saveName(preferred);
      resetProfileForm();
      setAccount(updated);
      if (!updated) {
        setEmail('');
        setFeedback({ message: 'Sua sessão expirou. Entre novamente.' });
      }
    } catch (err) {
      setFeedback({
        field: 'name',
        message: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await logout();
      resetProfileForm();
      setAccount(null);
      setEmail('');
    } catch {
      setFeedback({
        message: 'Não foi possível sair. Confira a conexão e tente de novo.',
      });
    } finally {
      setBusy(false);
    }
  }

  async function confirm() {
    if (!pending || busy) return;
    if (code.length !== 6) {
      setFeedback({
        field: 'code',
        message: 'Digite os seis números do código.',
      });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await verifyEmail(pending, code);
      setPending(null);
      setCode('');
      setConfirmed(true);
    } catch (err) {
      setFeedback({
        field: 'code',
        message: err instanceof Error ? err.message : 'Tente novamente.',
      });
    } finally {
      setBusy(false);
    }
  }

  function editRegistration(resend: boolean) {
    setPending(null);
    setCode('');
    setFeedback(
      resend
        ? { message: 'Digite sua senha novamente para solicitar outro código.' }
        : null,
    );
  }

  function fieldStyle(field: Field) {
    return [
      s.field,
      focus === field && s.focus,
      feedback?.field === field && s.invalid,
    ];
  }

  if (!loaded && !error) return null;
  return (
    <KeyboardAvoidingView
      style={[s.page, narrow && s.plain]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar style="dark" />
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[s.content, short && { paddingVertical: 18 }]}
      >
        <View style={[s.panel, !narrow && s.card]}>
          <Image
            source={require('./assets/logo-agromanage-ai.png')}
            accessibilityLabel="AgroManage AI"
            resizeMode="contain"
            style={[
              s.brand,
              short && { width: 172, height: 57, marginBottom: 10 },
            ]}
          />
          {checking ? (
            <Text style={s.description}>Verificando sessão…</Text>
          ) : account ? (
            <>
              {askingName ? (
                <>
                  <Text
                    accessibilityRole="header"
                    style={[s.heading, { marginBottom: 10 }]}
                  >
                    Como podemos te chamar?
                  </Text>
                  <Text style={s.description}>
                    Pode ser seu primeiro nome ou apelido.
                  </Text>
                  <Text style={[s.label, { marginTop: 24 }]}>
                    Nome ou apelido
                  </Text>
                  <View style={fieldStyle('name')}>
                    <Feather name="user" size={19} color="#667b71" />
                    <TextInput
                      style={s.input}
                      accessibilityLabel="Nome ou apelido"
                      value={name}
                      autoCapitalize="words"
                      autoCorrect={false}
                      editable={!busy}
                      returnKeyType="done"
                      onFocus={() => setFocus('name')}
                      onBlur={() => setFocus(null)}
                      onChangeText={(text) => {
                        setName(text);
                        setFeedback(null);
                      }}
                      onSubmitEditing={submitName}
                    />
                  </View>
                  {feedback && (
                    <Text accessibilityRole="alert" style={s.error}>
                      {feedback.message}
                    </Text>
                  )}
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={submitName}
                    style={s.submit}
                  >
                    <Text style={s.buttonLabel}>
                      {editingName ? 'Salvar nome' : 'Continuar'}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={editingName ? resetProfileForm : leave}
                    style={[s.switch, { alignSelf: 'center', marginTop: 8 }]}
                  >
                    <Text style={s.link}>
                      {editingName ? 'Cancelar' : 'Sair da conta'}
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Farms
                  account={account}
                  expired={expireSession}
                  leave={leave}
                  busy={busy}
                  error={feedback?.message}
                  edit={() => {
                    setFeedback(null);
                    setName(account.name ?? '');
                    setEditingName(true);
                  }}
                />
              )}
            </>
          ) : recovering ? (
            <RecoveryForm
              initial={email}
              back={(address, done) => {
                setEmail(address);
                setRecovering(false);
                setFocus(null);
                setFeedback(
                  done
                    ? { message: 'Senha redefinida. Entre com sua nova senha.' }
                    : null,
                );
              }}
            />
          ) : confirmed ? (
            <>
              <View style={s.badge}>
                <Feather name="check" size={26} color={green} />
              </View>
              <Text
                accessibilityRole="header"
                style={[s.heading, { marginBottom: 12 }]}
              >
                E-mail confirmado
              </Text>
              <Text style={s.description}>
                Seu cadastro foi confirmado com sucesso.
              </Text>
              <Pressable
                accessibilityRole="button"
                style={s.submit}
                onPress={switchMode}
              >
                <Text style={s.buttonLabel}>Voltar ao login</Text>
              </Pressable>
            </>
          ) : pending ? (
            <>
              <Text
                accessibilityRole="header"
                style={[s.heading, { marginBottom: 12 }]}
              >
                Confirme seu e-mail
              </Text>
              <Text style={s.description}>
                Digite o código de seis dígitos enviado para{' '}
                <Text style={s.address}>{pending.email}</Text>.
              </Text>
              <Text style={[s.label, { marginTop: 24 }]}>
                Código de confirmação
              </Text>
              <View style={[fieldStyle('code'), { paddingLeft: 0 }]}>
                <TextInput
                  style={[s.input, s.code]}
                  accessibilityLabel="Código de confirmação"
                  value={code}
                  placeholder="000000"
                  placeholderTextColor="#86988f"
                  autoComplete="one-time-code"
                  keyboardType="number-pad"
                  editable={!busy}
                  returnKeyType="done"
                  onFocus={() => setFocus('code')}
                  onBlur={() => setFocus(null)}
                  onChangeText={(text) => {
                    setCode(text.replace(/[^0-9]/g, '').slice(0, 6));
                    setFeedback(null);
                  }}
                  onSubmitEditing={confirm}
                />
              </View>
              {feedback ? (
                <Text accessibilityRole="alert" style={s.error}>
                  {feedback.message}
                </Text>
              ) : (
                <Text style={s.hint}>O código vale por 10 minutos.</Text>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={confirm}
                style={s.submit}
              >
                <Text style={s.buttonLabel}>
                  {busy ? 'Confirmando…' : 'Confirmar e-mail'}
                </Text>
              </Pressable>
              <View style={{ alignItems: 'center', marginTop: 12 }}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy || seconds > 0}
                  onPress={() => editRegistration(true)}
                  style={s.switch}
                >
                  <Text style={seconds ? s.prompt : s.link}>
                    {seconds
                      ? 'Novo código em ' + seconds + ' s'
                      : 'Solicitar outro código'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => editRegistration(false)}
                  style={s.switch}
                >
                  <Text style={s.link}>Alterar e-mail</Text>
                </Pressable>
              </View>
            </>
          ) : (
            <>
              <Text
                accessibilityRole="header"
                style={[s.heading, short && { marginBottom: 22 }]}
              >
                {register ? 'Criar conta' : 'Entrar na sua conta'}
              </Text>
              <Text style={s.label} onPress={() => emailRef.current?.focus()}>
                E-mail
              </Text>
              <View style={fieldStyle('email')}>
                <Feather name="mail" size={18} color="#688078" />
                <TextInput
                  ref={emailRef}
                  editable={!busy}
                  accessibilityLabel="E-mail"
                  value={email}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  placeholder="seu@email.com"
                  placeholderTextColor="#798982"
                  onFocus={() => setFocus('email')}
                  onBlur={() => setFocus(null)}
                  onChangeText={(value) => {
                    setEmail(value);
                    setFeedback(null);
                  }}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  style={s.input}
                />
              </View>
              {feedback?.field === 'email' && (
                <Text accessibilityRole="alert" style={s.error}>
                  {feedback.message}
                </Text>
              )}

              <Text
                style={[s.label, { marginTop: 20 }]}
                onPress={() => passwordRef.current?.focus()}
              >
                Senha
              </Text>
              <View style={fieldStyle('password')}>
                <Feather name="lock" size={18} color="#688078" />
                <TextInput
                  ref={passwordRef}
                  editable={!busy}
                  accessibilityLabel="Senha"
                  value={password}
                  secureTextEntry={!visible}
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoComplete="off"
                  placeholder={register ? 'Crie uma senha' : 'Digite sua senha'}
                  placeholderTextColor="#798982"
                  onFocus={() => setFocus('password')}
                  onBlur={() => setFocus(null)}
                  onChangeText={(value) => {
                    setPassword(value);
                    setFeedback(null);
                  }}
                  returnKeyType="done"
                  onSubmitEditing={checkForm}
                  style={s.input}
                />
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    visible ? 'Ocultar senha' : 'Mostrar senha'
                  }
                  onPress={() => setVisible(!visible)}
                  style={s.eye}
                >
                  <Feather
                    name={visible ? 'eye-off' : 'eye'}
                    size={19}
                    color="#566c64"
                  />
                </Pressable>
              </View>
              {feedback?.field === 'password' ? (
                <Text accessibilityRole="alert" style={s.error}>
                  {feedback.message}
                </Text>
              ) : (
                register && (
                  <Text style={s.hint}>Use de 8 a 128 caracteres.</Text>
                )
              )}
              {register && <Privacy />}
              {!register && (
                <Pressable
                  accessibilityRole="button"
                  style={[s.switch, { alignSelf: 'flex-end' }]}
                  disabled={busy}
                  onPress={() => {
                    setPassword('');
                    setVisible(false);
                    setFeedback(null);
                    setRecovering(true);
                  }}
                >
                  <Text style={s.link}>Esqueci minha senha</Text>
                </Pressable>
              )}
              <Pressable
                accessibilityRole="button"
                disabled={busy}
                onPress={checkForm}
                style={({ pressed }) => [
                  s.submit,
                  !register && { marginTop: 6 },
                  pressed && { backgroundColor: '#084530' },
                ]}
              >
                <Text style={s.buttonLabel}>
                  {busy
                    ? register
                      ? 'Enviando…'
                      : 'Entrando…'
                    : register
                      ? 'Criar conta'
                      : 'Entrar'}
                </Text>
              </Pressable>
              {feedback && !feedback.field && (
                <Text accessibilityRole="alert" style={s.hint}>
                  {feedback.message}
                </Text>
              )}
              <View
                style={[s.footer, short && { marginTop: 18, paddingTop: 8 }]}
              >
                <Text style={s.prompt}>
                  {register ? 'Já tem uma conta?' : 'Ainda não tem conta?'}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={switchMode}
                  disabled={busy}
                  style={s.switch}
                >
                  {({ pressed }) => (
                    <Text
                      style={[
                        s.link,
                        pressed && { textDecorationLine: 'underline' },
                      ]}
                    >
                      {register ? 'Entrar' : 'Criar conta'}
                    </Text>
                  )}
                </Pressable>
              </View>
            </>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function RecoveryForm({
  initial,
  back,
}: {
  initial: string;
  back: (email: string, done: boolean) => void;
}) {
  const [email, setEmail] = useState(initial);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [seconds, setSeconds] = useState(60);
  const [visible, setVisible] = useState(false);
  const [focus, setFocus] = useState('');
  useEffect(() => {
    if (!attempt) return;
    const tick = () =>
      setSeconds(Math.max(0, Math.ceil((attempt.retryAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [attempt]);
  function clear() {
    setCode('');
    setPassword('');
    setRepeat('');
    setMessage('');
    setVisible(false);
    setFocus('');
  }
  async function send() {
    if (busy) return;
    const address = email.trim().toLowerCase();
    if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))
      return setMessage('Informe um e-mail válido.');
    setBusy(true);
    setMessage('');
    try {
      const next = await requestRecovery(address);
      clear();
      setSeconds(60);
      setAttempt(next);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    if (!attempt || busy) return;
    if (code.length !== 6)
      return setMessage('Digite os seis números do código.');
    const size = Array.from(password).length;
    if (!password.trim() || size < 8 || size > 128)
      return setMessage('Use uma senha de 8 a 128 caracteres.');
    if (password !== repeat) return setMessage('As senhas não coincidem.');
    setBusy(true);
    setMessage('');
    try {
      await resetPassword(attempt, code, password);
      back(attempt.email, true);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Tente novamente.');
    } finally {
      setBusy(false);
    }
  }
  function input(
    label: string,
    value: string,
    change: (text: string) => void,
    kind: 'email' | 'code' | 'password',
  ) {
    return (
      <>
        <Text style={[s.label, { marginTop: 16 }]}>{label}</Text>
        <View
          style={[
            s.field,
            focus === label && s.focus,
            kind === 'code' && { paddingLeft: 0 },
          ]}
        >
          {kind !== 'code' && (
            <Feather
              name={kind === 'email' ? 'mail' : 'lock'}
              size={18}
              color="#688078"
            />
          )}
          <TextInput
            accessibilityLabel={label}
            style={[s.input, kind === 'code' && s.code]}
            value={value}
            editable={!busy}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete={
              kind === 'email'
                ? 'email'
                : kind === 'code'
                  ? 'one-time-code'
                  : 'new-password'
            }
            keyboardType={
              kind === 'email'
                ? 'email-address'
                : kind === 'code'
                  ? 'number-pad'
                  : 'default'
            }
            secureTextEntry={kind === 'password' && !visible}
            placeholder={
              kind === 'code'
                ? '000000'
                : kind === 'email'
                  ? 'seu@email.com'
                  : ''
            }
            placeholderTextColor="#798982"
            onFocus={() => setFocus(label)}
            onBlur={() => setFocus('')}
            onChangeText={(text) => {
              change(
                kind === 'code' ? text.replace(/\D/g, '').slice(0, 6) : text,
              );
              setMessage('');
            }}
            onSubmitEditing={
              kind === 'email'
                ? send
                : label === 'Confirmar nova senha'
                  ? save
                  : undefined
            }
          />
          {label === 'Nova senha' && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={visible ? 'Ocultar senhas' : 'Mostrar senhas'}
              style={s.eye}
              onPress={() => setVisible(!visible)}
            >
              <Feather
                name={visible ? 'eye-off' : 'eye'}
                size={19}
                color="#566c64"
              />
            </Pressable>
          )}
        </View>
      </>
    );
  }
  return (
    <>
      <Text
        accessibilityRole="header"
        style={[s.heading, { marginBottom: 10 }]}
      >
        {attempt ? 'Crie uma nova senha' : 'Recuperar senha'}
      </Text>
      {attempt ? (
        <>
          <Text style={s.description}>
            Se <Text style={s.address}>{attempt.email}</Text> estiver cadastrado
            e confirmado, você receberá um código válido por 10 minutos.
          </Text>
          {input('Código de recuperação', code, setCode, 'code')}
          {input('Nova senha', password, setPassword, 'password')}
          <Text style={s.hint}>Use de 8 a 128 caracteres.</Text>
          {input('Confirmar nova senha', repeat, setRepeat, 'password')}
        </>
      ) : (
        <>
          <Text style={s.description}>
            Informe o e-mail da sua conta para receber um código de recuperação.
          </Text>
          {input('E-mail', email, setEmail, 'email')}
        </>
      )}
      {!!message && (
        <Text accessibilityRole="alert" style={s.error}>
          {message}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={s.submit}
        onPress={attempt ? save : send}
      >
        <Text style={s.buttonLabel}>
          {busy ? 'Aguarde…' : attempt ? 'Redefinir senha' : 'Enviar código'}
        </Text>
      </Pressable>
      <View style={{ alignItems: 'center', marginTop: 10 }}>
        {attempt && (
          <>
            <Pressable
              accessibilityRole="button"
              disabled={busy || seconds > 0}
              style={s.switch}
              onPress={send}
            >
              <Text style={seconds ? s.prompt : s.link}>
                {seconds
                  ? 'Novo código em ' + seconds + ' s'
                  : 'Reenviar código'}
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={busy}
              style={s.switch}
              onPress={() => {
                clear();
                setAttempt(null);
              }}
            >
              <Text style={s.link}>Alterar e-mail</Text>
            </Pressable>
          </>
        )}
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          style={s.switch}
          onPress={() => back(email, false)}
        >
          <Text style={s.link}>Voltar ao login</Text>
        </Pressable>
      </View>
    </>
  );
}

const s = StyleSheet.create({
  badge: {
    alignSelf: 'center',
    padding: 12,
    borderRadius: 28,
    backgroundColor: '#eaf6ec',
    marginBottom: 18,
  },
  description: {
    fontFamily: 'Inter_400Regular',
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    color: '#53645c',
  },
  address: { fontFamily: 'Inter_600SemiBold', color: ink },
  code: {
    textAlign: 'center',
    fontSize: 24,
    letterSpacing: 7,
    fontFamily: 'Inter_500Medium',
  },
  page: { flex: 1, backgroundColor: '#f4f7f5' },
  plain: { backgroundColor: '#fff' },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 44,
  },
  panel: { width: '100%', maxWidth: 384 },
  card: {
    maxWidth: 440,
    backgroundColor: 'white',
    paddingHorizontal: 38,
    paddingTop: 30,
    paddingBottom: 22,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#e1e8e3',
    boxShadow:
      '0 8px 32px rgba(24, 56, 40, 0.055), 0 2px 4px rgba(24, 56, 40, 0.03)',
  },
  brand: {
    width: 196,
    maxWidth: '100%',
    height: 65,
    alignSelf: 'center',
    marginBottom: 18,
  },
  heading: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 25,
    letterSpacing: -0.85,
    lineHeight: 33,
    color: ink,
    textAlign: 'center',
    marginBottom: 30,
  },
  label: {
    fontFamily: 'Inter_500Medium',
    fontSize: 15,
    lineHeight: 21,
    color: ink,
    marginBottom: 8,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#cbd6cf',
    borderRadius: 10,
    paddingLeft: 15,
    minHeight: 52,
    backgroundColor: 'white',
  },
  input: {
    flex: 1,
    minWidth: 0,
    color: ink,
    fontSize: 16,
    fontFamily: 'Inter_400Regular',
    paddingHorizontal: 11,
    paddingVertical: 13,
    outlineWidth: 0,
  },
  eye: {
    width: 46,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  focus: { borderColor: green, boxShadow: '0 0 0 3px rgba(9,99,66,.10)' },
  invalid: { borderColor: '#af382a' },
  error: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 20,
    color: '#a32e20',
    marginTop: 7,
  },
  hint: {
    fontFamily: 'Inter_400Regular',
    fontSize: 14,
    lineHeight: 21,
    color: '#52665c',
    marginTop: 8,
  },
  submit: {
    backgroundColor: green,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    borderRadius: 10,
    marginTop: 26,
  },
  buttonLabel: {
    fontFamily: 'Inter_600SemiBold',
    fontSize: 16,
    color: 'white',
  },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderColor: '#e7ece9',
    marginTop: 27,
    paddingTop: 13,
  },
  prompt: { color: '#53645c', fontFamily: 'Inter_400Regular', fontSize: 15 },
  switch: { minHeight: 44, justifyContent: 'center', paddingLeft: 6 },
  link: { fontFamily: 'Inter_600SemiBold', fontSize: 15, color: green },
});
