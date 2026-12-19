import { useState } from 'react';
import { Linking, Pressable, Text, View, StyleSheet } from 'react-native';
import Feather from '@expo/vector-icons/Feather';
import type { Account } from './auth-api';
import { s } from './farm-styles';

const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();

export type AccountActions = {
  account: Account;
  edit: () => void;
  leave: () => void;
  busy: boolean;
  error?: string;
};

export function AccountMenu({
  account,
  edit,
  leave,
  busy,
  error,
  close,
}: AccountActions & { close: () => void }) {
  const [help, setHelp] = useState(false);
  const [failed, setFailed] = useState(false);
  async function contact() {
    if (!support) return;
    setFailed(false);
    try {
      await Linking.openURL(
        'mailto:' +
          support +
          '?subject=' +
          encodeURIComponent('Suporte AgroManage AI'),
      );
    } catch {
      setFailed(true);
    }
  }
  function action(
    icon: 'edit-2' | 'help-circle' | 'log-out',
    label: string,
    press: () => void,
  ) {
    const color = icon === 'log-out' ? '#993928' : '#096342';
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        disabled={busy}
        style={m.item}
        onPress={press}
      >
        <Feather name={icon} size={19} color={color} />
        <Text style={[s.label, { flex: 1, color }]}>{label}</Text>
        {icon !== 'log-out' && (
          <Feather name="chevron-right" size={18} color="#6b8378" />
        )}
      </Pressable>
    );
  }
  const back = help ? 'Minha conta' : 'Minhas roças';
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={back}
        disabled={busy}
        style={s.back}
        onPress={() => (help ? setHelp(false) : close())}
      >
        <Feather name="arrow-left" size={18} color="#096342" />
        <Text style={s.backLabel}>{back}</Text>
      </Pressable>
      <Text accessibilityRole="header" style={s.title}>
        {help ? 'Ajuda e suporte' : 'Minha conta'}
      </Text>
      {help ? (
        <View style={{ gap: 12 }}>
          <Text style={s.note}>
            Tem uma dúvida ou encontrou um problema? Conte o que aconteceu e em
            qual tela.
          </Text>
          {support ? (
            <>
              <Text selectable style={s.label}>
                {support}
              </Text>
              <Text style={s.description}>
                Não envie senhas, códigos de verificação ou dados financeiros.
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Escrever e-mail"
                onPress={contact}
                style={[s.action, { marginTop: 4 }]}
              >
                <Feather name="mail" size={18} color="white" />
                <Text style={s.actionLabel}>Escrever e-mail</Text>
              </Pressable>
              {failed && (
                <Text accessibilityRole="alert" style={s.error}>
                  Copie o endereço acima e abra seu aplicativo de e-mail.
                </Text>
              )}
            </>
          ) : (
            <Text style={s.note}>
              O contato de suporte ainda não foi configurado.
            </Text>
          )}
        </View>
      ) : (
        <>
          <View style={m.profile}>
            <View style={m.avatar}>
              <Feather name="user" size={22} color="#096342" />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.name}>{account.name}</Text>
              <Text selectable style={s.description}>
                {account.email}
              </Text>
            </View>
          </View>
          {action('edit-2', 'Editar nome', edit)}
          {action('help-circle', 'Ajuda e suporte', () => setHelp(true))}
          {action('log-out', busy ? 'Saindo…' : 'Sair da conta', leave)}
          {error && (
            <Text accessibilityRole="alert" style={s.error}>
              {error}
            </Text>
          )}
        </>
      )}
    </>
  );
}
const m = StyleSheet.create({
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 58,
    borderTopWidth: 1,
    borderColor: '#e1e9e5',
  },
  profile: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 24,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#e8f4ed',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
