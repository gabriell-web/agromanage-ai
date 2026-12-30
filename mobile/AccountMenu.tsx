import { Privacy } from './Privacy';
import { profilePhoto } from './auth-api';
import { pickPhoto } from './pick-photo';
import { useEffect, useState } from 'react';
import {
  Image,
  Linking,
  Pressable,
  Text,
  View,
  StyleSheet,
} from 'react-native';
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
  busy: leaving,
  expired,
  error,
  close,
}: AccountActions & { close: () => void; expired: () => void }) {
  const [photo, setPhoto] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const busy = leaving || saving;
  useEffect(() => {
    let active = true;
    profilePhoto()
      .then((result) => {
        if (!active) return;
        if (!result) return expired();
        setPhoto(result.photo);
      })
      .catch(() => {
        if (active) setPhotoError('Não foi possível carregar sua foto.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [expired]);
  async function choose() {
    setPhotoError('');
    try {
      const selected = await pickPhoto();
      if (selected) setDraft(selected);
    } catch {
      setPhotoError(
        'Não foi possível abrir a imagem. Tente uma foto JPG ou PNG.',
      );
    }
  }
  async function confirm() {
    if (draft === undefined || saving) return;
    setSaving(true);
    setPhotoError('');
    try {
      const result = await profilePhoto(draft);
      if (!result) return expired();
      setPhoto(result.photo);
      setDraft(undefined);
    } catch {
      setPhotoError(
        'Não foi possível salvar. Confira a conexão e tente novamente.',
      );
    } finally {
      setSaving(false);
    }
  }
  const avatar = draft ?? photo;
  const label = photo ? 'Trocar foto' : 'Adicionar foto';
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
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={label}
              disabled={loading || busy || draft !== undefined}
              style={m.avatar}
              onPress={choose}
            >
              {avatar ? (
                <Image
                  source={{ uri: 'data:image/jpeg;base64,' + avatar }}
                  accessibilityLabel="Foto de perfil"
                  style={m.photo}
                />
              ) : (
                <Feather name="user" size={28} color="#096342" />
              )}
              {draft === undefined && (
                <View style={m.camera}>
                  <Feather name="camera" size={13} color="white" />
                </View>
              )}
            </Pressable>
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={s.name}>{account.name}</Text>
              <Text selectable style={s.description}>
                {account.email}
              </Text>
            </View>
          </View>
          {photoError !== '' && (
            <Text style={s.error} accessibilityRole="alert">
              {photoError}
            </Text>
          )}
          {draft === undefined ? (
            <View style={m.options}>
              <Pressable
                accessibilityRole="button"
                disabled={busy || loading}
                onPress={choose}
                style={s.back}
              >
                <Text style={s.backLabel}>
                  {loading ? 'Carregando foto…' : label}
                </Text>
              </Pressable>
              {photo && (
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setPhotoError('');
                    setDraft(null);
                  }}
                  style={s.back}
                >
                  <Text style={[s.backLabel, { color: '#993928' }]}>
                    Remover foto
                  </Text>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={{ marginBottom: 12 }}>
              {draft === null && (
                <Text style={s.note}>Remover sua foto de perfil?</Text>
              )}
              <View style={m.options}>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={confirm}
                  style={s.back}
                >
                  <Text
                    style={[
                      s.backLabel,
                      draft === null && { color: '#993928' },
                    ]}
                  >
                    {saving
                      ? 'Salvando…'
                      : draft === null
                        ? 'Confirmar remoção'
                        : 'Salvar foto'}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  disabled={busy}
                  onPress={() => {
                    setDraft(undefined);
                    setPhotoError('');
                  }}
                  style={s.back}
                >
                  <Text style={s.note}>Cancelar</Text>
                </Pressable>
              </View>
            </View>
          )}
          {action('edit-2', 'Editar nome', edit)}
          {action('help-circle', 'Ajuda e suporte', () => setHelp(true))}
          <Privacy account onClosed={leave} />
          {action('log-out', leaving ? 'Saindo…' : 'Sair da conta', leave)}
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
    marginBottom: 6,
  },
  options: {
    flexDirection: 'row',
    gap: 20,
    flexWrap: 'wrap',
    marginBottom: 10,
  },
  camera: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    borderRadius: 14,
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#096342',
    borderColor: 'white',
    borderWidth: 2,
  },
  photo: { width: 68, height: 68, borderRadius: 34 },
  avatar: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#e8f4ed',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
