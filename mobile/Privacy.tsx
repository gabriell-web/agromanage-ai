import { useState } from 'react';
import { closeAccount } from './auth-api';
import { Pressable, Text, TextInput, View, Linking } from 'react-native';
import { s } from './farm-styles';
export function Privacy({
  account = false,
  onClosed,
}: {
  account?: boolean;
  onClosed?: () => void;
}) {
  const [open, toggle] = useState(false);
  const [failed, fail] = useState(false);
  const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
  return (
    <View style={{ gap: 8 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={s.back}
        onPress={() => toggle(!open)}
      >
        <Text style={s.backLabel}>
          {account ? 'Privacidade e conta' : 'Privacidade e termos de uso'}
        </Text>
      </Pressable>
      {open && (
        <>
          <Text style={s.label}>Seus dados no piloto</Text>
          <Text style={s.description}>
            Usamos e-mail e senha para identificar sua conta. Guardamos a senha
            em forma de hash. Nome e foto personalizam o perfil. O serviço de
            e-mail processa confirmações, recuperação e convites.
          </Text>
          <Text style={s.description}>
            Os participantes da roça podem consultar registros financeiros,
            nomes de quem lançou e de quem pagou. Confira os acessos antes de
            convidar alguém.
          </Text>
          <Text style={s.label}>Uso do aplicativo</Text>
          <Text style={s.description}>
            Registre apenas dados que você pode compartilhar. Confira os saldos
            antes de acertar contas. O aplicativo não transfere dinheiro. É
            preciso internet para salvar.
          </Text>
          <Text style={s.description}>
            Para acessar, corrigir ou solicitar a exclusão de dados, procure o
            suporte. Registros de roças compartilhadas exigem análise para
            preservar o histórico dos outros participantes.
          </Text>
          {support && (
            <Text selectable style={s.label}>
              {support}
            </Text>
          )}
          {account && support && (
            <Pressable
              accessibilityRole="button"
              style={s.back}
              onPress={() => {
                void Linking.openURL(
                  'mailto:' +
                    support +
                    '?subject=' +
                    encodeURIComponent('Solicitação de exclusão de conta'),
                ).catch(() => fail(true));
              }}
            >
              <Text style={s.backLabel}>Solicitar exclusão por e-mail</Text>
            </Pressable>
          )}
          {account && onClosed && <CloseAccount onClosed={onClosed} />}
          {failed && (
            <Text style={s.note}>
              Escreva para o endereço acima. Não envie sua senha.
            </Text>
          )}
        </>
      )}
    </View>
  );
}

function CloseAccount({ onClosed }: { onClosed: () => void }) {
  const [show, setShow] = useState(false),
    [password, setPassword] = useState(''),
    [word, setWord] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  if (!show)
    return (
      <Pressable
        accessibilityRole="button"
        style={s.back}
        onPress={() => setShow(true)}
      >
        <Text style={s.error}>Excluir conta</Text>
      </Pressable>
    );
  async function confirm() {
    if (busy || word !== 'EXCLUIR' || !password) return;
    setBusy(true);
    setError('');
    try {
      await closeAccount(password, word);
      onClosed();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Tente novamente.');
    } finally {
      setPassword('');
      setBusy(false);
    }
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={s.label}>Excluir conta definitivamente?</Text>
      <Text style={s.description}>
        Se não houver roças, convites ou registros vinculados, sua conta e sua
        foto serão apagadas. Essa ação não pode ser desfeita. Contas com
        vínculos precisam do suporte.
      </Text>
      <TextInput
        accessibilityLabel="Senha atual"
        placeholder="Senha atual"
        style={s.input}
        secureTextEntry
        editable={!busy}
        value={password}
        onChangeText={setPassword}
      />
      <TextInput
        accessibilityLabel="Digite EXCLUIR"
        placeholder="Digite EXCLUIR"
        autoCapitalize="characters"
        style={s.input}
        editable={!busy}
        value={word}
        onChangeText={setWord}
      />
      {!!error && (
        <Text accessibilityRole="alert" style={s.error}>
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={busy || !password || word !== 'EXCLUIR'}
        style={[
          s.action,
          {
            backgroundColor: '#963a22',
            opacity: password && word === 'EXCLUIR' ? 1 : 0.45,
          },
        ]}
        onPress={confirm}
      >
        <Text style={s.actionLabel}>
          {busy ? 'Aguarde…' : 'Excluir definitivamente'}
        </Text>
      </Pressable>
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        style={s.back}
        onPress={() => {
          setPassword('');
          setWord('');
          setError('');
          setShow(false);
        }}
      >
        <Text style={s.backLabel}>Cancelar</Text>
      </Pressable>
    </View>
  );
}
